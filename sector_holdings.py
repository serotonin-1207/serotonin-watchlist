"""섹터 온도계의 섹터 ETF 구성 종목 (user 2026-12-15 "구성 종목 보이게 만들어줘"): 비중 큰 순서 10종목.

build.py 의 SECTORS 가 고른 섹터 ETF(한국 20개·미국 18개)마다 구성 종목을 받아 sector_holdings.json 에 둔다. 구성은 천천히 바뀌므로
(분기 정기 변경) PC 에서 가끔 새로 받고(scripts/watch_web.py 가 7일이 지났으면 부른다), GitHub 에서는 이 파일을 읽기만 한다.

    한국  네이버 금융의 ETF 페이지(와이즈리포트)가 주는 CU 구성종목: 이름과 비중. 이름은 네이버 검색으로 종목 코드로 바꾼다.
    미국  Yahoo Finance quoteSummary 의 topHoldings (쿠키·crumb 필요). 해외 상장(점이 들어간 티커)은 뺀다.

    python sector_holdings.py [sector_holdings.json]

받지 못한 ETF 는 지난 값을 그대로 둔다 (한 곳이 막혀도 나머지는 바뀐다). 주문이나 계좌와는 상관없는 공개 시세 자료다.
"""
from __future__ import annotations

import http.cookiejar
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
TOP = 10
WISE = "https://navercomp.wisereport.co.kr/v2/ETF/index.aspx?cmp_cd={}&cn="
CU = re.compile(r"var CU_data = (\{.*?\});\s*\n", re.S)
NOT_STOCK = ("예탁금", "원화", "선물", "현금", "설정현금", "추가설정")
TAIL = re.compile(r"(\s+(Ordinary Shares|Common Stock|Class [A-C]|Inc|Corp|Corporation|Co|Ltd|PLC|Holdings|Cl [A-C])\b\.?|\s*-\s*)+$", re.I)


def short_name(name):
    """미국 종목 이름의 회사 꼬리(Inc, Corp, Class A ...)를 지운다: 'Palantir Technologies Inc Ordinary Shares - Class A' -> 'Palantir Technologies'."""
    cleaned = TAIL.sub("", name or "").strip(" ,.-")
    cleaned = re.sub(r"\s+(and|&)$", "", cleaned).strip()  # 'Eli Lilly and Co' 의 Co 만 지워지면 and 가 남는다
    if (name or "").endswith(" and Co") and cleaned:
        cleaned += " & Co"
    return cleaned or name


def _read(url, headers=None, opener=None, timeout=20):
    req = urllib.request.Request(url, headers=headers or build.UA)
    return (opener.open(req, timeout=timeout) if opener else urllib.request.urlopen(req, timeout=timeout)).read()


def kr_code(name, lookup=None):
    """종목 이름 -> 코드. 이름이 똑같은 코스피·코스닥 종목만 (ETF 등은 건너뜀). None 이면 못 찾음."""
    try:
        data = json.loads((lookup or _read)("https://ac.stock.naver.com/ac?q=" + urllib.parse.quote(name) + "&target=stock"))
    except (OSError, ValueError):
        return None
    for item in data.get("items") or []:
        if item.get("name") == name and item.get("typeCode") in ("KOSPI", "KOSDAQ") and item.get("category") == "stock":
            return item.get("code")
    return None


def kr_holdings(etf, fetch=None, lookup=None):
    """[{code, name, weight}] 비중순. 비중이 공시되지 않은 ETF 는 빈 목록."""
    html = (fetch or _read)(WISE.format(etf)).decode("utf-8", "ignore")
    found = CU.search(html)
    if not found:
        return []
    rows = []
    for g in json.loads(found.group(1)).get("grid_data") or []:
        name, weight = (g.get("STK_NM_KOR") or "").strip(), g.get("ETF_WEIGHT")
        if not name or not weight or any(w in name for w in NOT_STOCK):
            continue
        rows.append((float(weight), name))
    out = []
    for weight, name in sorted(rows, reverse=True):
        code = kr_code(name, lookup)
        if code and all(o["code"] != code for o in out):
            out.append(dict(code=code, name=name, weight=round(weight, 2)))
        if len(out) >= TOP:
            break
    return out


def yahoo_session():
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        _read("https://fc.yahoo.com", opener=opener)
    except OSError:
        pass  # 이 주소는 오류 페이지를 주어도 쿠키는 남긴다
    crumb = _read("https://query1.finance.yahoo.com/v1/test/getcrumb", opener=opener).decode().strip()
    return opener, crumb


def us_holdings(etf, opener, crumb):
    url = f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{etf}?modules=topHoldings&crumb={urllib.parse.quote(crumb)}"
    data = json.loads(_read(url, opener=opener))
    held = data["quoteSummary"]["result"][0]["topHoldings"]["holdings"]
    out = []
    for h in held:
        sym = h.get("symbol") or ""
        if not sym or "." in sym:  # 해외 상장(6861.T 등)은 이 화면의 가격 자료로 읽지 못한다
            continue
        out.append(dict(code=sym, name=short_name(h.get("holdingName") or sym), weight=round(h["holdingPercent"]["raw"] * 100, 2)))
    return out[:TOP]


def collect(old=None, log=print):
    out = dict(at=datetime.now(KST).isoformat(timespec="seconds"), KR={}, US={})
    old = old or {}
    for market in ("KR", "US"):
        out[market] = dict(old.get(market) or {})
    for _, etf, _ in build.SECTORS["KR"]:
        try:
            rows = kr_holdings(etf)
        except Exception as exc:  # noqa: BLE001 - 한 ETF 가 막혀도 나머지는 계속
            log(f"KR {etf} 실패: {type(exc).__name__}")
            continue
        if rows:
            out["KR"][etf] = rows
        else:
            log(f"KR {etf}: 구성종목 없음(비중 미공시)")
    try:
        opener, crumb = yahoo_session()
    except Exception as exc:  # noqa: BLE001
        log(f"US 쿠키 실패: {type(exc).__name__}")
        return out
    for _, etf, _ in build.SECTORS["US"]:
        try:
            rows = us_holdings(etf, opener, crumb)
        except Exception as exc:  # noqa: BLE001
            log(f"US {etf} 실패: {type(exc).__name__}")
            continue
        if rows:
            out["US"][etf] = rows
    return out


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]
    path = Path(argv[0]) if argv else HERE / "sector_holdings.json"
    try:
        old = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        old = {}
    data = collect(old)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"KR {len(data['KR'])}개 · US {len(data['US'])}개 ETF -> {path}")


if __name__ == "__main__":
    main()
