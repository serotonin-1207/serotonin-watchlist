"""🔍 종목 판단 페이지의 자료 만들기: 국내·미국 전 종목의 마지막 종가 기준 숫자를 하루 두 번.

GitHub Actions(.github/workflows/search.yml)에서 표준 라이브러리와 옆의 build.py·weinstein.py 만으로 돈다. 결과는
`search` 브랜치(커밋 하나, 덮어씀)에 올라간다: index.json(검색 목록) + s/<시장>_<코드>.json(종목 하나의 숫자).
목록은 네이버·KIND·Nasdaq Trader, 일봉은 네이버·Yahoo. 키·계정 없음.

    python search.py --out DIR                        # 전 종목
    python search.py --out DIR --only KR:005930,US:NET  # 시험용
    python search.py --push                           # GitHub Actions: search 브랜치에 올림
"""
from __future__ import annotations

import csv
import io
import json
from html import unescape
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
import valuation  # noqa: E402
import weinstein  # noqa: E402

WORKERS = 8
MIN_OK = 0.7            # 한 시장에서 이만큼도 못 받으면 올리지 않고 지난 자료를 둔다
SPARK = build.SPARK_DAYS
VOLUME_X = 1.3          # 깡토 돌파의 거래량 배수 (trading/kkangto.py 와 같게)
RS_WEIGHTS = ((63, 0.5), (126, 0.3), (252, 0.2))
INDEXES = dict(KOSPI="코스피", KOSDAQ="코스닥", US="S&P 500")


def get(url, params=None, tries=4):
    """build.get with a longer wait when the server says too many requests."""
    for i in range(tries):
        try:
            return build.get(url, params, tries=1)
        except urllib.error.HTTPError as exc:
            if exc.code == 404 or i == tries - 1:
                raise
            time.sleep(15 * (i + 1) if exc.code == 429 else 2 * (i + 1))
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def num(v):
    try:
        return float(str(v).replace(",", ""))
    except (TypeError, ValueError):
        return 0.0


def _pages(url, fetch):
    page = 1
    while True:
        j = json.loads(fetch(url, dict(page=page, pageSize=100)))
        rows = j.get("stocks") or []
        yield from rows
        if not rows or page * 100 >= int(j.get("totalCount") or 0):
            return
        page += 1


def listing_kr(fetch=get):
    out = []
    for market in ("KOSPI", "KOSDAQ"):
        for s in _pages(f"https://m.stock.naver.com/api/stocks/marketValue/{market}", fetch):
            if s.get("stockEndType") in ("stock", "etf") and s.get("itemCode"):
                out.append(dict(m="KR", code=s["itemCode"], name=s.get("stockName") or s["itemCode"], en="", ex=market,
                                etf=s["stockEndType"] == "etf", cap=num(s.get("marketValueRaw"))))
    return out


def listing_us(fetch=get):
    out, seen = [], set()
    for ex in ("NASDAQ", "NYSE", "AMEX"):
        for s in _pages(f"https://api.stock.naver.com/stock/exchange/{ex}/marketValue", fetch):
            code = str(s.get("symbolCode") or "").strip().upper().replace(".", "-").replace("/", "-")
            if re.fullmatch(r"[A-Z]+ [A-Z]", code):  # a share class, "BRK B": Yahoo's BRK-B (preferred shares are left out)
                code = code.replace(" ", "-")
            cap = num(s.get("marketValueRaw"))
            etf = s.get("stockEndType") == "etf"
            if not re.fullmatch(r"[A-Z][A-Z0-9-]{0,9}", code) or code in seen:
                continue
            seen.add(code)
            en = s.get("stockNameEng") or ""
            out.append(dict(m="US", code=code, name=s.get("stockName") or en or code, en=en, ex=ex, etf=etf, cap=cap,
                            reuters=s.get("reutersCode") or ""))
    return out


def konex(fetch=get):
    raw = fetch("https://kind.krx.co.kr/corpgeneral/corpList.do",
                dict(method="download", marketType="konexMkt", searchType="13"))
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", raw.decode("cp949", "replace"), re.I | re.S):
        cells = [unescape(s.strip()) for s in re.findall(r"<td[^>]*>(.*?)</td>", row, re.I | re.S)]
        if len(cells) >= 3 and cells[1] == "코넥스" and re.fullmatch(r"[A-Z0-9]{6}", cells[2]):
            yield dict(m="KR", code=cells[2], name=cells[0], en="", ex="KONEX", etf=False, cap=0)


def konex_list(log=print, path=HERE / "konex.json", refresh=False):
    """KIND can reject overseas CI requests. Refresh the backup from the domestic publisher."""
    try:
        live = {x["code"]: x["name"] for x in konex() if x["name"]}
    except (OSError, ValueError):
        live = {}
    if live:
        if refresh:
            backup = dict(as_of=datetime.now(build.KST).date().isoformat(), companies=live)
            temp = path.with_suffix(".tmp")
            temp.write_text(json.dumps(backup, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            temp.replace(path)
        companies = live
    else:
        backup = json.loads(path.read_text(encoding="utf-8"))
        log(f"KONEX: using KIND snapshot {backup['as_of']}")
        companies = backup["companies"]
    return [dict(m="KR", code=code, name=name, en="", ex="KONEX", etf=False, cap=0)
            for code, name in companies.items() if re.fullmatch(r"[A-Z0-9]{6}", code) and name]


def us_directory(filename, fetch=get):
    """Include exchange-listed funds and stocks missing from the market-cap feed."""
    raw = fetch("https://www.nasdaqtrader.com/dynamic/SymDir/" + filename)
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig", "replace"), newline=None), delimiter="|"):
        if row.get("Test Issue") != "N":
            continue
        code = (row.get("Symbol") or row.get("ACT Symbol") or "").strip().replace(".", "-").replace("$", "-P")
        name = (row.get("Security Name") or "").strip()
        if not re.fullmatch(r"[A-Z][A-Z0-9-]{0,11}", code) or not name:
            continue
        ex = row.get("Exchange", "NASDAQ")
        yield dict(m="US", code=code, name=name, en=name, etf=row.get("ETF") == "Y", cap=0,
                   ex={"N":"NYSE", "A":"AMEX", "P":"NYSE Arca", "Z":"Cboe", "V":"IEX"}.get(ex, ex))


def all_listings(log=print):
    by_key = {(r["m"], r["code"]): r for r in listing_kr() + listing_us()}
    for src in ("KONEX", "nasdaqlisted.txt", "otherlisted.txt"):
        try:
            rows = konex_list(log) if src == "KONEX" else list(us_directory(src))
        except (OSError, ValueError) as exc:
            log(f"listing unavailable: {src} ({type(exc).__name__})")
            continue
        log(f"{src}: {len(rows)}")
        for r in rows:
            item = by_key.setdefault((r["m"], r["code"]), r)
            if r["etf"]:
                item["etf"] = True
    return list(by_key.values())


def kr_bars(symbol, count=330, fetch=get):
    raw = fetch("https://fchart.stock.naver.com/sise.nhn", dict(symbol=symbol, timeframe="day", count=count, requestType=0))
    out = []
    for node in ET.fromstring(raw.decode("euc-kr", "replace")).iter("item"):
        p = node.attrib.get("data", "").split("|")
        if len(p) != 6 or "null" in p:
            continue
        o, h, l, c, v = (num(x) for x in p[1:])
        if c > 0:  # a halted day comes with zero open/high/low
            out.append(dict(date=f"{p[0][:4]}-{p[0][4:6]}-{p[0][6:8]}", open=o or c, high=h or c, low=l or c, close=c, volume=v))
    return out


def us_bars(symbol, fetch=get):
    j = json.loads(fetch(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}", dict(range="2y", interval="1d")))
    res = j["chart"]["result"][0]
    tz = ZoneInfo(res["meta"].get("exchangeTimezoneName") or "America/New_York")
    q = res["indicators"]["quote"][0]
    out = []
    for i, t in enumerate(res.get("timestamp") or []):
        c = q["close"][i]
        if c:
            out.append(dict(date=datetime.fromtimestamp(t, tz).date().isoformat(), open=float(q["open"][i] or c),
                            high=float(q["high"][i] or c), low=float(q["low"][i] or c), close=float(c),
                            volume=float(q["volume"][i] or 0)))
    return out


def finished(bars, region, now):
    """Without today's bar while the session is still trading."""
    if not bars:
        return bars
    here = datetime.fromtimestamp(now, ZoneInfo(weinstein.ZONES[region]))
    running = bars[-1]["date"] == here.date().isoformat() and (here.hour, here.minute) < weinstein.CLOSE[region]
    return bars[:-1] if running else bars


def mean(a):
    return sum(a) / len(a)


def index_ok(bars):
    """The 깡토 market condition: the index closed above its 60-day average."""
    c = [b["close"] for b in bars]
    return bool(c[-1] > mean(c[-60:])) if len(c) >= 60 else None


def weekly_closes(bars):
    """Closes of the finished calendar weeks (trading/engine.weekly)."""
    last = date.fromisoformat(bars[-1]["date"])
    monday = last - timedelta(days=last.weekday())
    if last.weekday() >= 4:
        monday += timedelta(days=7)
    weeks = {}
    for b in bars:
        d = date.fromisoformat(b["date"])
        if d < monday:
            weeks[d.isocalendar()[:2]] = b["close"]
    return list(weeks.values())


def base_setup(bars):
    """The pause after a rise that 깡토's breakout is bought out of (trading/kkangto.base_setup): None, or
    {high, impulse_low, length, retrace, healthy}."""
    prior = bars[:-1]
    if len(prior) < 65:
        return None
    lo, hi = max(20, len(prior) - 181), len(prior) - 5
    if hi <= lo:
        return None
    peak = max(range(lo, hi), key=lambda i: prior[i]["high"])
    origin = min(range(max(0, peak - 120), peak), key=lambda i: prior[i]["low"])
    high, low = prior[peak]["high"], prior[origin]["low"]
    base = prior[peak + 1:]
    if not base or high <= low:
        return None
    trough = min(b["low"] for b in base)
    retrace, length = (high - trough) / (high - low), len(base)
    flag_low = prior[min(range(max(0, peak - 39), peak), key=lambda i: prior[i]["low"])]["low"]
    flag = (high / flag_low - 1) * 100 >= 100 and 5 <= length <= 15 and (high - trough) / high <= 0.2
    return dict(high=high, impulse_low=low, length=length, retrace=retrace, healthy=retrace <= 0.5 and (length >= 20 or flag))


def kkangto(bars, bench):
    """The parts of 깡토's breakout on the last bar (trading/kkangto.assess): trend, strength, healthy pause, the
    resistance price and today's volume against the 20 days before. None where the history is too short."""
    c = [b["close"] for b in bars]
    weeks = weekly_closes(bars)
    weekly = weeks[-1] > mean(weeks[-10:]) > mean(weeks[-30:]) if len(weeks) >= 30 else None
    daily = mean(c[-20:]) > mean(c[-60:]) > mean(c[-120:]) and c[-1] > mean(c[-60:]) if len(c) >= 120 else None
    day = bars[-1]["date"]
    idx = {b["date"]: b["close"] for b in bench if b["date"] <= day}
    pairs = [(b["close"], idx[b["date"]]) for b in bars if b["date"] in idx]
    rs = None
    if len(pairs) >= 64 and day in idx:
        acc = total = 0.0
        for n, w in RS_WEIGHTS:
            if len(pairs) > n:
                acc += ((pairs[-1][0] / pairs[-n - 1][0]) - (pairs[-1][1] / pairs[-n - 1][1])) * 100 * w
                total += w
        rs = acc / total if total else None
    base = base_setup(bars)
    pause = None
    if base:
        pause = bool(base["healthy"] and bars[-1]["low"] >= base["high"] - (base["high"] - base["impulse_low"]) * 0.5)
    vols = [b["volume"] for b in bars[-21:-1]]
    ratio = bars[-1]["volume"] / mean(vols) if len(vols) == 20 and sum(vols) > 0 else None
    return dict(trend=None if weekly is None or daily is None else bool(weekly and daily),
                strong=None if rs is None else bool(rs > 0), pause=pause,
                pivot=base and round(base["high"], 4), length=base and base["length"],
                retrace=base and round(base["retrace"], 3), ratio=ratio and round(ratio, 2))


def template_numbers(bars):
    """What 미너비니's trend template compares the price with (trading/minervini.template); None under 273 bars."""
    if len(bars) < 273:
        return None
    c = [b["close"] for b in bars]
    year = bars[-253:-1]
    r = lambda v: round(v, 4)  # noqa: E731
    return dict(ma50=r(mean(c[-50:])), ma150=r(mean(c[-150:])), ma200=r(mean(c[-200:])), ma200_before=r(mean(c[-220:-20])),
                low=r(min(b["low"] for b in year)), high=r(max(b["high"] for b in year)))


def weighted_return(bars):
    c = [b["close"] for b in bars]
    if len(c) < 253 or min(c[-253:]) <= 0:
        return None
    back = lambda n: c[-1] / c[-1 - n] - 1  # noqa: E731
    return 0.4 * back(63) + 0.2 * back(126) + 0.2 * back(189) + 0.2 * back(252)


def judge(item, bars, bench, now):
    """One stock's figures for the page from its finished daily bars (oldest first)."""
    region = item["m"]
    days = [dict(time=b["date"], close=b["close"], volume=b["volume"], low=b.get("low")) for b in bars]
    f = build.figures(dict(market=region, code=item["code"], name=item["name"]), days, now)
    f.pop("market", None)
    st = weinstein.of_days(days, region, now)
    if f.get("stage") and st:
        f["stage"]["ma"] = round(st["ma"], 4)
    # Fallback when no base is identifiable. Exclude the evaluated day itself.
    if len(bars) >= 21:
        f["high20"] = max(b["high"] for b in bars[-21:-1])
    digits = 0 if region == "KR" else (4 if f["price"] < 1 else 2)
    short = lambda a: [None if v is None else round(v, digits) if digits else int(round(v)) for v in a]  # noqa: E731
    f["spark"], f["ma"] = short(f["spark"]), short(f["ma"])
    f["price"] = round(f["price"], max(2, digits))
    recent = bars[-20:]
    f.update(m=region, ex=item["ex"], en=item["en"], etf=item["etf"], n=len(bars), value=round(mean([b["close"] * b["volume"] for b in recent])),
             template=template_numbers(bars), kk=kkangto(bars, bench) if len(bars) >= 66 else None)
    return f


def rate(rows):
    """f["rs"]: 0-99, where the stock's weighted 3/6/9/12-month return stands among its market's stocks (not ETFs)."""
    for region in ("KR", "US"):
        pool = sorted(r["_wr"] for r in rows if r["m"] == region and r.get("_wr") is not None and not r["etf"])
        for r in rows:
            if r["m"] != region:
                continue
            wr = r.pop("_wr", None)
            if wr is not None and len(pool) > 1:
                lo, hi = 0, len(pool)
                while lo < hi:
                    mid = (lo + hi) // 2
                    lo, hi = (mid + 1, hi) if pool[mid] < wr else (lo, mid)
                r["rs"] = round(min(lo, len(pool) - 1) / (len(pool) - 1) * 99)


def file_key(m, code):
    return f"{m}_{re.sub(r'[^A-Za-z0-9-]', '_', code)}"


def valuation_fetch(url):
    return build.get(url, tries=1, timeout=4)


def run(out, only=None, now=None, log=print):
    """Writes index.json and s/*.json under out; returns {market: (read, listed)}."""
    now = now or time.time()
    out = Path(out)
    (out / "s").mkdir(parents=True, exist_ok=True)
    items = all_listings(log)
    if only:
        items = [i for i in items if f"{i['m']}:{i['code']}" in only]
    log(f"listed {sum(i['m'] == 'KR' for i in items)} KR, {sum(i['m'] == 'US' for i in items)} US")
    bench = dict(KOSPI=finished(kr_bars("KOSPI"), "KR", now), KOSDAQ=finished(kr_bars("KOSDAQ"), "KR", now),
                 US=finished(us_bars("%5EGSPC"), "US", now))
    try:
        fx = build.usdkrw()
    except Exception:
        fx = None

    # Store only index members, reuse the completed bars already downloaded here.
    member_bars = {}
    jeong_bars = {}
    life_bars = {"KR":{}, "US":{}}
    try:
        import us_market
        spec = us_market.current_groups(get, log) if not only and __name__ == "__main__" else us_market.groups()
        members = {us_market.ticker(x) for a in spec["groups"].values() for x in a}
        members.update(us_market.groups()["groups"]["NDX"])
    except Exception as error:
        log(f"US membership unavailable: {error}")
        members = set()

    def one(item):
        try:
            region = item["m"]
            if region == "KR" and not only and not item.get("etf"):
                history = kr_bars(item["code"], count=520)
                jeong_bars[item["code"]] = finished(history, region, now)
                bars = finished(history[-330:], region, now)
            else:
                bars = finished(kr_bars(item["code"]) if region == "KR" else us_bars(item["code"]), region, now)
            if not bars:
                return None
            if not only and not item.get("etf") and len(bars)>=51:
                life_bars[region][item["code"].replace(".","-")] = bars[-65:]
            if region == "US" and item["code"].replace(".", "-") in members:
                member_bars[item["code"].replace(".", "-")] = bars
            f = judge(item, bars, bench.get(item["ex"] if region == "KR" else "US", []), now)
            f["cap"] = round(item["cap"] * (1 if region == "KR" else fx or 0)) or None
            f["_wr"] = weighted_return(bars)
            f["valuation"] = valuation.lookup(region, item["code"], valuation_fetch,
                                              reuters=item.get("reuters", ""), etf=item["etf"])
            return f
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        results = list(pool.map(one, items))
    if not only:
        try:
            import sector_pulse
            sector_pulse.save_close(out,life_bars,bench)
        except Exception as exc:
            log(f"::warning::Sector close unavailable: {type(exc).__name__}")
    life_bars.clear()
    if jeong_bars:
        try:
            import jeong_scan
            jeong_scan.save(out, jeong_bars, bench, now, get)
        except Exception as exc:
            log(f"::warning::Jeong scan unavailable: {type(exc).__name__}")
        jeong_bars.clear()
    if not only and members:
        dest = out / "us-market.json"
        try:
            us_market.write(dest, member_bars, now, spec=spec)
        except Exception as error:
            log(f"::warning::US close analysis unavailable: {error}")
            # The search branch is replaced in full. Keep the previous successful close.
            try:
                old = get("https://raw.githubusercontent.com/serotonin-1207/serotonin-watchlist/search/us-market.json")
                if json.loads(old).get("cards"):
                    dest.write_text(json.dumps(json.loads(old)), encoding="utf-8")
            except Exception:
                log("US close analysis: use bundled snapshot")
    rows = [r for r in results if r]
    rate(rows)
    for r in rows:
        (out / "s" / f"{file_key(r['m'], r['code'])}.json").write_text(
            json.dumps(r, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    rows.sort(key=lambda r: -(r.get("cap") or 0))
    # The market condition: 깡토 reads the KOSPI for every Korean stock, the S&P 500 for the US.
    market = {g: dict(name=INDEXES[k], ok=index_ok(bench[k]), date=bench[k][-1]["date"]) for g, k in (("KR", "KOSPI"), ("US", "US"))}
    # Keep otherwise searchable listings even when the price source has no usable bars.
    missing = [item for item, result in zip(items, results) if not result]
    index = dict(unavailable=[[r["m"], r["code"], r["name"], r["en"]] for r in missing],
                 at=datetime.fromtimestamp(now, build.KST).isoformat(timespec="seconds"), market=market,
                 items=[[r["m"], r["code"], r["name"], r["en"]] for r in rows])
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {g: (sum(r["m"] == g for r in rows), sum(i["m"] == g for i in items)) for g in ("KR", "US")}
    for g, (read, listed) in counts.items():
        log(f"{g}: {read}/{listed} read")
    return counts


def push(folder, repo, token):
    """The folder as the only commit of the `search` branch (force-pushed, so the branch never grows)."""
    git = lambda *a: subprocess.run(["git", *a], cwd=folder, check=True, capture_output=True)  # noqa: E731
    git("init", "-q")
    git("add", "-A")
    git("-c", "user.name=search", "-c", "user.email=search@users.noreply.github.com", "commit", "-q", "-m", "search data")
    git("push", "-q", "-f", f"https://x-access-token:{token}@github.com/{repo}.git", "HEAD:search")


def main(argv=None):
    argv = list(argv if argv is not None else sys.argv[1:])
    if "--refresh-konex" in argv:
        print(f"KONEX: {len(konex_list(refresh=True))}")
        return 0
    opt = lambda name: argv[argv.index(name) + 1] if name in argv else None  # noqa: E731
    only = set(opt("--only").split(",")) if opt("--only") else None
    out = Path(opt("--out") or tempfile.mkdtemp(prefix="search_"))
    counts = run(out, only)
    if "--push" in argv:
        if any(listed == 0 or read < listed * MIN_OK for read, listed in counts.values()):
            print("too few stocks read: not pushed, the last data stays")
            return 1
        try:
            push(out, os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"])
        finally:
            shutil.rmtree(out, ignore_errors=True)
        print("pushed to the search branch")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
