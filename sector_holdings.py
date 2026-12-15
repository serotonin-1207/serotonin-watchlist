"""섹터 온도계의 섹터 ETF 구성 종목 전체 (user 2026-12-15 "구성 종목 보이게 만들어줘" → 12-16 "ETF 전체 종목이 다 보이게 해줘").

build.py 의 SECTORS 가 고른 섹터 ETF(한국 20개·미국 18개)마다 구성 종목 전체를 받아 sector_holdings.json 에 둔다. 구성은 천천히
바뀌므로(분기 정기 변경) PC 에서 가끔 새로 받고(scripts/watch_web.py 가 7일이 지났으면 부른다), GitHub 에서는 이 파일을 읽기만 한다.

    한국      네이버 금융의 ETF 페이지(와이즈리포트)가 주는 CU 구성종목 전체: 이름과 비중. 이름은 네이버 검색으로 종목 코드로 바꾼다.
    미국      SPDR(XLK XLC XLV XBI XLF XLI XLY XLP XLE XLB XLU XLRE): State Street 가 매일 올리는 보유 종목 엑셀.
              iShares(SOXX IGV ITA IYT): 보유 종목 CSV.  Global X(BOTZ): 전체 보유 종목 CSV (날짜가 파일 이름에 있어 며칠 전 것까지 찾는다).
              First Trust(CIBR): 사이트가 이 PC 에서 열리지 않아 Yahoo Finance 의 상위 10종목만.
    해외 상장  BOTZ 처럼 미국 밖 거래소 종목은 mk="FX" 로 표시만 하고 가격 카드는 만들지 않는다. 한국 거래소(KS·KQ)는 한국 종목으로 바꾼다.

    python sector_holdings.py [sector_holdings.json]

받지 못한 ETF 는 지난 값을 그대로 둔다 (한 곳이 막혀도 나머지는 바뀐다). 주문이나 계좌와는 상관없는 공개 시세 자료다.
"""
from __future__ import annotations

import http.cookiejar
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
TOP = 10  # Yahoo 만 줄 수 있는 ETF(CIBR)의 상위 종목 수
WISE = "https://navercomp.wisereport.co.kr/v2/ETF/index.aspx?cmp_cd={}&cn="
CU = re.compile(r"var CU_data = (\{.*?\});\s*\n", re.S)
NOT_STOCK = ("예탁금", "원화", "선물", "현금", "설정현금", "추가설정")
TAIL = re.compile(r"(\s+(Ordinary Shares|Common Stock|Class [A-C]|Class|Shares|Shrs|Inc|Corp|Corporation|Co|Cos|Ltd|PLC|Holdings|Cl [A-C])\b\.?|\s*-\s*)+$", re.I)
ACRONYMS = {"GE", "AMD", "KLA", "NXP", "ARM", "HP", "CVS", "HCA", "CME", "PNC", "AON", "KKR", "ABB", "NCR", "ASE", "PTC", "TKO", "AI", "IBM", "ADR"}


def short_name(name):
    """미국 종목 이름을 읽기 좋게: 회사 꼬리(Inc, Corp, Class A, CO/THE ...)를 지우고, 운용사가 'APPLE INC' 처럼 대문자로 주면 'Apple' 로
    ('P+G' 의 + 는 &). 'Palantir Technologies Inc Ordinary Shares - Class A' -> 'Palantir Technologies'."""
    text = re.sub(r"\s*/\s*\w+$", "", (name or "").strip())  # 'BOEING CO/THE' · 'CDW CORP/DE'
    cleaned = TAIL.sub("", text).strip(" ,.-")
    cleaned = re.sub(r"\s+(and|&|\+)$", "", cleaned).strip()  # 'Merck + Co' 에서 Co 만 지워지면 + 가 남는다
    keep_co = bool(re.search(r"(\s+and|\s*&|\s*\+)\s+Co(\s|$)", text, re.I) and cleaned)  # Eli Lilly & Co · Merck & Co: 이름의 일부
    cleaned = (cleaned or name).replace("+", "&")
    if cleaned and cleaned.upper() == cleaned:
        small = {"THE", "AND", "OF", "FOR", "INC"}

        def word(w):
            if w in ACRONYMS or "&" in w or (len(w) <= 3 and w.isalpha() and not re.search("[AEIOUY]", w)):
                return w
            return w if (len(w) <= 3 and w in small) or not re.search("[A-Z]", w) else w.capitalize()
        cleaned = " ".join(word(w) for w in cleaned.split())
    return cleaned + (" & Co" if keep_co else "")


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
    """[{code, name, weight, mk}] 비중순 전체. 비중이 공시되지 않은 ETF 는 빈 목록."""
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
            out.append(dict(code=code, name=name, weight=round(weight, 2), mk="KR"))
    return out


SPDR = "https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-{}.xlsx"
ISHARES = "https://www.ishares.com/us/products/{}/latest-holdings.csv"
GLOBALX = "https://assets.globalxetfs.com/funds/holdings/{}_full-holdings_{}.csv"
SPDR_ETFS = ("XLK", "XLC", "XLV", "XBI", "XLF", "XLI", "XLY", "XLP", "XLE", "XLB", "XLU", "XLRE")
ISHARES_IDS = {"SOXX": "239705/ishares-semiconductor-etf", "IGV": "239771/ishares-north-american-techsoftware-etf",
               "ITA": "239502/ishares-us-aerospace-defense-etf", "IYT": "239501/ishares-transportation-average-etf"}
TICKER = re.compile(r"^[A-Z]{1,5}([.\-][A-Z])?$")  # 숫자가 든 줄(IXCH7 같은 선물)은 주식이 아니다


def _us_entry(ticker, name, weight):
    """미국 상장 주식 한 줄. 점이 든 티커(BRK.B)는 Yahoo 표기(BRK-B)로. 현금·선물·알 수 없는 줄은 None."""
    ticker = (ticker or "").strip().upper()
    if not TICKER.match(ticker) or ticker in ("USD", "CASH") or not weight or weight <= 0:
        return None
    return dict(code=ticker.replace(".", "-"), name=short_name(name or ticker), weight=round(float(weight), 2), mk="US")


def spdr_holdings(etf, fetch=None):
    import openpyxl  # PC 에서만 쓴다 (GitHub 는 완성된 json 을 읽기만 한다)

    ws = openpyxl.load_workbook(io.BytesIO((fetch or _read)(SPDR.format(etf.lower()))), read_only=True).active
    rows, started = [], False
    for r in ws.iter_rows(values_only=True):
        if not started:
            started = r and r[0] == "Name"
            continue
        e = _us_entry(r[1], r[0], r[4]) if r and r[0] else None
        if e:
            rows.append(e)
    return sorted(rows, key=lambda x: -x["weight"])


def ishares_holdings(etf, fetch=None):
    import csv

    text = (fetch or _read)(ISHARES.format(ISHARES_IDS[etf])).decode("utf-8-sig", "ignore")
    lines = text.splitlines()
    head = next(i for i, line in enumerate(lines) if line.startswith("Ticker,"))
    rows = []
    for r in csv.DictReader(lines[head:]):
        if (r.get("Asset Class") or "") != "Equity":
            continue
        try:
            weight = float((r.get("Weight (%)") or "0").replace(",", ""))
        except ValueError:
            continue
        e = _us_entry(r.get("Ticker"), r.get("Name"), weight)
        if e:
            rows.append(e)
    return sorted(rows, key=lambda x: -x["weight"])


def globalx_holdings(etf, fetch=None, today=None):
    """Global X 는 파일 이름에 날짜가 있고 하루쯤 늦게 올라온다: 오늘부터 거꾸로 일주일 안에서 받아지는 첫 파일."""
    import csv

    today = today or datetime.now(KST).date()
    text = None
    for back in range(8):
        day = today - timedelta(days=back)
        try:
            text = (fetch or _read)(GLOBALX.format(etf.lower(), day.strftime("%Y%m%d"))).decode("utf-8-sig", "ignore")
            break
        except OSError:
            continue
    if text is None:
        raise OSError("Global X 보유 종목 파일을 찾지 못함")
    lines = text.splitlines()
    head = next(i for i, line in enumerate(lines) if line.startswith("% of Net Assets"))
    rows = []
    for r in csv.DictReader(lines[head:]):
        try:
            weight, ticker = float(r["% of Net Assets"]), (r.get("Ticker") or "").strip()
        except (ValueError, KeyError, TypeError):
            continue
        name = r.get("Name") or ticker
        if " " in ticker:  # '6861 JP' · '090360 KS': 미국 밖 거래소. 한국 거래소만 가격 카드를 만든다
            code, exch = ticker.rsplit(" ", 1)
            if exch in ("KS", "KQ") and code.isdigit():
                rows.append(dict(code=code.zfill(6), name=name.title(), weight=round(weight, 2), mk="KR"))
            else:
                rows.append(dict(code=ticker, name=short_name(name), weight=round(weight, 2), mk="FX"))
            continue
        e = _us_entry(ticker, name, weight)
        if e:
            rows.append(e)
    return sorted(rows, key=lambda x: -x["weight"])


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
        out.append(dict(code=sym, name=short_name(h.get("holdingName") or sym), weight=round(h["holdingPercent"]["raw"] * 100, 2), mk="US"))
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
    yahoo = None
    for _, etf, _ in build.SECTORS["US"]:
        try:
            if etf in SPDR_ETFS:
                rows = spdr_holdings(etf)
            elif etf in ISHARES_IDS:
                rows = ishares_holdings(etf)
            elif etf == "BOTZ":
                rows = globalx_holdings(etf)
            else:  # CIBR: First Trust 사이트가 열리지 않아 Yahoo 의 상위 10종목
                yahoo = yahoo or yahoo_session()
                rows = us_holdings(etf, *yahoo)
        except Exception as exc:  # noqa: BLE001 - 한 ETF 가 막혀도 나머지는 계속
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
