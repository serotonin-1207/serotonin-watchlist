"""관심 종목 공개 웹의 자료 만들기: watchlist.json -> data.json.

Runs on GitHub Actions on a schedule (.github/workflows/pages.yml) and on the PC (scripts/watch_web.py), with only
the standard library and weinstein.py next to it. Prices: Naver (fchart daily bars, and the real-time quote for
today in the session) for Korea, Yahoo's chart for the US. No key, no account.

    python build.py [watchlist.json] [data.json]
"""
from __future__ import annotations

import json
import re
import shutil
from math import floor, fsum
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html import escape, unescape
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import weinstein  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
US_EASTERN = ZoneInfo("America/New_York")
THEME_PAGES = {
    "robot": ("로봇", "KR"),
    "robot-us": ("미국 로봇", "US"),
    "holdings": ("지주사", "KR"),
    "chip-ip": ("반도체 IP", "US"),
    "chip-security": ("보안반도체", "US"),
}
LIST_PATHS = ("watchlist.json", "keunyong/watchlist.json", "seongjin/watchlist.json", "semi/watchlist.json", *(f"{page}/watchlist.json" for page in THEME_PAGES))
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36"}
SPARK_DAYS = 130  # about half a year of sessions
MA_DAYS = 150     # about the 30-week average, on daily bars


def get(url, params=None, tries=3, timeout=20):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


def kr_days(code):
    # 330 bars: the 주도주 test of the 눌림 marks looks for a one-year high in the last 60 sessions (310 closes).
    raw = get("https://fchart.stock.naver.com/sise.nhn", dict(symbol=code, timeframe="day", count=330, requestType=0))
    out = []
    for node in ET.fromstring(raw.decode("euc-kr", "replace")).iter("item"):
        parts = node.attrib.get("data", "").split("|")
        if len(parts) != 6 or "null" in parts:
            continue
        try:
            high, low, close, volume = map(float, parts[2:6])
        except ValueError:
            continue
        if close > 0:
            out.append(dict(time=f"{parts[0][:4]}-{parts[0][4:6]}-{parts[0][6:8]}", high=high, low=low, close=close, volume=volume))
    return out


EXT_SESSIONS = {}  # Evidence from the same KR quotes as market cap
CAPS = {}  # {code: market value in won}, filled by kr_live from the same answer


def usdkrw():
    j = json.loads(get("https://query1.finance.yahoo.com/v8/finance/chart/KRW=X", dict(range="5d", interval="1d")))
    return float(j["chart"]["result"][0]["meta"]["regularMarketPrice"])


def add_caps(rows, fx=None):
    """row["cap"] in won: Naver's market value for Korea; for the US the price x the share count the list carries x the
    exchange rate. A stock without either, or a rate that cannot be read, just has no cap."""
    us = [r for r in rows if r["market"] == "US" and r.get("ok") and r.get("shares")]
    if us and fx is None:
        try:
            fx = usdkrw()
        except Exception:
            fx = None
    for r in rows:
        if r["market"] == "KR" and CAPS.get(r["code"]):
            r["cap"] = CAPS[r["code"]]
    for r in us if fx else []:
        r["cap"] = round(r["price"] * r["shares"] * fx)
    for r in rows:
        r.pop("shares", None)
    return rows


def kr_live(codes):
    """{code: (price, prev, change %)} from Naver's real-time list, for today's bar while the market is open."""
    out = {}
    for i in range(0, len(codes), 20):
        j = json.loads(get("https://polling.finance.naver.com/api/realtime/domestic/stock/" + ",".join(codes[i:i + 20])))
        quotes = j.get("datas") or []
        # Missing after-market information across the batch can mean an inactive feed.
        has_nxt = any(q.get("overMarketPriceInfo") for q in quotes)
        for d in quotes:
            try:
                price = float(str(d["closePriceRaw"]).replace(",", ""))
                diff = float(str(d.get("compareToPreviousClosePriceRaw") or 0).replace(",", ""))
                out[d["itemCode"]] = (price, price - diff, float(d.get("fluctuationsRatioRaw") or 0), str(d.get("localTradedAt") or "")[:10])
                if has_nxt and "overMarketPriceInfo" in d:
                    EXT_SESSIONS[d["itemCode"]] = "nxt" if d["overMarketPriceInfo"] else "krx"
                CAPS[d["itemCode"]] = int(float(str(d.get("marketValueFullRaw") or 0)))
            except (KeyError, TypeError, ValueError):
                continue
    return out


def us_days(code):
    j = json.loads(get(f"https://query1.finance.yahoo.com/v8/finance/chart/{code}", dict(range="2y", interval="1d")))
    res = j["chart"]["result"][0]
    meta = res["meta"]
    tz = ZoneInfo(meta.get("exchangeTimezoneName") or "America/New_York")
    q = res["indicators"]["quote"][0]
    out = []
    timestamps = res.get("timestamp") or []
    missing = [None] * len(timestamps)
    regular_at = meta.get("regularMarketTime")
    regular_price = meta.get("regularMarketPrice") or 0
    regular_day = datetime.fromtimestamp(regular_at, tz).date().isoformat() if regular_at and regular_price > 0 else ""
    for t, c, v, h, low in zip(timestamps, q.get("close") or missing, q.get("volume") or missing,
                                q.get("high") or missing, q.get("low") or missing):
        day = datetime.fromtimestamp(t, tz).date().isoformat()
        if day == regular_day:
            c = regular_price
            h, low = h or meta.get("regularMarketDayHigh"), low or meta.get("regularMarketDayLow")
            v = v or meta.get("regularMarketVolume")
        if c:
            out.append(dict(time=day, close=float(c), volume=float(v or 0), high=float(h or 0), low=float(low or 0)))
    # A quote can arrive before its daily candle. Never change the close of the preceding session.
    if regular_day and (not out or regular_day > out[-1]["time"]):
        out.append(dict(time=regular_day, close=float(regular_price), volume=float(meta.get("regularMarketVolume") or 0),
                        high=float(meta.get("regularMarketDayHigh") or 0), low=float(meta.get("regularMarketDayLow") or 0)))
    return out


def _pct(a, b):
    return round((a / b - 1) * 100, 2) if a and b else None


LEADER_MULT = 1.3  # 주도주: at least this many times the one-year low (Minervini)
BAND = (15.0, 25.0)  # the 눌림 구간 under the 60-day high close
FLOOR = dict(KR=(1000, 1e9), US=(5, 5e6))  # lowest price and 20-day average traded value of a buy


def pullback(days, region, now=None):
    """What the page's 눌림 marks are made from; the page sets them against the latest price.

    hi60    the highest close of the last 60 sessions
    ma50 / ma150
    vol     the average volume of the last 3 finished sessions / of the last 20 (a session still trading is left out)
    leader  주도주 on the finished closes (one-year low x LEADER_MULT, a one-year closing high within 60 sessions,
            50-day over 200-day, 200-day rising); None when the history is too short to tell
    times   the last close over the one-year low
    buy     the date, when the last finished close is the first one inside BAND for a 주도주 with FLOOR met
    now     for the page's judgement on the price right now: hi (the 59 finished closes' highest; with the price it
            makes the 60-day high), fresh (the last finished close is not yet inside BAND, so being there now is new),
            liquid (the traded value floor is met), avgvol (20 finished sessions' average volume)
    """
    c = [float(d["close"]) for d in days]
    n = len(c)
    avg = lambda a: sum(a) / len(a)
    when = datetime.fromtimestamp(now or time.time(), ZoneInfo(weinstein.ZONES[region]))
    trading = days[-1]["time"][:10] == when.date().isoformat() and (when.hour, when.minute) < weinstein.CLOSE[region]
    done = days[:-1] if trading else days
    vols = [float(d.get("volume") or 0) for d in done]
    vol = round(avg(vols[-3:]) / avg(vols[-20:]), 2) if len(vols) >= 20 and avg(vols[-20:]) else None
    d = [float(x["close"]) for x in done]
    m = len(d)
    leader = buy = live = None
    if m >= 60 and len(vols) >= 20:
        live = dict(hi=max(d[-59:]), fresh=bool((d[-1] / max(d[-60:]) - 1) * 100 > -BAND[0]),
                    liquid=bool(avg([a * b for a, b in zip(d[-20:], vols[-20:])]) >= FLOOR[region][1]),
                    avgvol=round(avg(vols[-20:])))
    if m >= 310:
        ma50, ma200, then = avg(d[-50:]), avg(d[-200:]), avg(d[-220:-20])
        new_high = any(d[i] >= max(d[i - 250:i]) for i in range(m - 60, m))
        leader = bool(d[-1] >= LEADER_MULT * min(d[-250:]) and new_high and ma50 > ma200 > then)
        drop = (d[-1] / max(d[-60:]) - 1) * 100
        before = (d[-2] / max(d[-61:-1]) - 1) * 100
        price, value = FLOOR[region]
        if (leader and -BAND[1] < drop <= -BAND[0] < before and d[-1] >= price
                and avg([a * b for a, b in zip(d[-20:], vols[-20:])]) >= value):
            buy = done[-1]["time"][:10]
    return dict(hi60=max(c[-60:]), ma50=round(avg(c[-50:]), 4) if n >= 50 else None,
                ma150=round(avg(c[-150:]), 4) if n >= 150 else None, vol=vol, leader=leader,
                times=round(c[-1] / min(c[-250:]), 1), buy=buy, now=live)


def stage_window(days, market, stamp):
    """Per local session, last completed weekly stage known at that point."""
    weeks = weinstein.completed(weinstein.weeks_of(days, market), market, stamp)
    cache, history = {}, {}
    for day in days[-8:]:
        date = day["time"][:10]
        n = sum(w["time"][:10] <= date for w in weeks)
        if n not in cache:
            cache[n] = (weinstein.classify(weeks[:n]) or {}).get("stage")
        history[date] = cache[n]
    return history


def sector_breadth(rows, held, sectors):
    """Use the same eligible constituents at both ends of each comparison."""
    by = {(r["market"], r["code"]): r for r in rows}
    for group in held["extra"].values():
        by.update({(r["market"], r["code"]): r for r in group})
    for m, funds in sectors.items():
        for fund in funds:
            members = held["tops"].get(m, {}).get(fund["code"], [])
            days = [d[0][:10] for d in fund["days"]]
            if not days or not members:
                continue
            hist = [by.get((h["mk"], h["code"]), {}).get("_history", {}) for h in members]
            cur = [h.get(days[-1]) for h in hist if h.get(days[-1])]
            result = dict(date=days[-1], total=len(hist), valid=len(cur), two=cur.count(2))
            for lag in (1, 5):
                if len(days) <= lag:
                    continue
                date = days[-lag-1]
                paired = [(h[date], h[days[-1]]) for h in hist if h.get(date) and h.get(days[-1])]
                result[str(lag)] = dict(date=date, n=len(paired), before=sum(a == 2 for a, _ in paired),
                                        after=sum(b == 2 for _, b in paired))
            fund["breadth"] = result
    for row in by.values():
        row.pop("_history", None)


def figures(item, days, now=None):
    """One stock's figures from its daily bars ({time, close, volume}, oldest first)."""
    days = [d for d in days or [] if d.get("close")]
    out = dict(item, ok=bool(days))
    if not days:
        return out
    closes = [float(d["close"]) for d in days]
    last, year = closes[-1], closes[-250:]
    st = weinstein.of_days(days, "US" if item["market"] == "US" else "KR", now or time.time())
    ma = [round(sum(closes[i - MA_DAYS + 1:i + 1]) / MA_DAYS, 4) if i + 1 >= MA_DAYS else None for i in range(len(closes))]
    out.update(
        price=last, date=days[-1]["time"][:10],
        day=item.get("day_change", _pct(last, closes[-2]) if len(closes) > 1 else None),
        m1=_pct(last, closes[-22]) if len(closes) > 22 else None,
        m3=_pct(last, closes[-64]) if len(closes) > 64 else None,
        from_hi=_pct(last, max(year)), from_lo=_pct(last, min(year)),
        spark=closes[-SPARK_DAYS:], ma=ma[-SPARK_DAYS:],
        stage=st and dict(stage=st["stage"], name=st["name"], weeks=st["weeks"], slope=st["slope"], live=st["live"]),
        risk=weinstein.stock_risk(days, "US" if item["market"] == "US" else "KR", now or time.time()),
        pull=pullback(days, "US" if item["market"] == "US" else "KR", now),
    )
    if item.get("robot") or item.get("show_high20"):
        us = item["market"] == "US"
        local = datetime.fromtimestamp(now if now is not None else time.time(), US_EASTERN if us else KST)
        today = local.date().isoformat()
        include_today = us and local.hour >= 16
        last20 = [day for day in days if day["time"][:10] < today or (include_today and day["time"][:10] == today)][-20:]
        if len(last20) == 20 and all(day.get("high", 0) > 0 for day in last20):
            out["high20"] = max(day["high"] for day in last20)
    out.pop("day_change", None)
    if item.get("holding_sector"):
        for period in (5, 20):
            out[f"ret{period}"] = _pct(last, closes[-1-period]) if len(closes) > period else None
    return out


def link(item):
    if item["market"] == "US":
        return f"https://finance.yahoo.com/quote/{item['code']}"
    return f"https://m.stock.naver.com/domestic/stock/{item['code']}/total"


MIN_SESSIONS = 3  # one-minute bars kept per stock: this many sessions (the semi page's 1분 chart, minutes.json)


US_MIN_SESSIONS = 2  # with pre- and after-market bars a US session is ~960 bars, so fewer sessions than Korea's 3


def us_minutes(code, sessions=US_MIN_SESSIONS):
    """[[epoch s, open, high, low, close, volume]...] of the last sessions, pre-market and after-market included
    (Yahoo, 04:00-20:00 New York; the overnight session is not in Yahoo's chart; 7 days at most)."""
    j = json.loads(get(f"https://query1.finance.yahoo.com/v8/finance/chart/{code}", dict(range="5d", interval="1m", includePrePost="true")))
    res = j["chart"]["result"][0]
    off = res["meta"].get("gmtoffset") or 0
    q = res["indicators"]["quote"][0]
    bars = []
    for i, t in enumerate(res.get("timestamp") or []):
        o, h, l, c, v = (q[k][i] for k in ("open", "high", "low", "close", "volume"))
        if None not in (o, h, l, c):
            bars.append([t, round(o, 3), round(h, 3), round(l, 3), round(c, 3), int(v or 0), (t + off) // 86400])
    days = sorted({b[6] for b in bars})[-sessions:]
    return [b[:6] for b in bars if b[6] in days]


def kr_minutes(code, sessions=MIN_SESSIONS):
    """The same for Korea. Naver gives a minute's close and the day's running volume only, so the open is the
    previous minute's close and the high/low are the larger/smaller of open and close (bodies without wicks)."""
    raw = get("https://fchart.stock.naver.com/sise.nhn", dict(symbol=code, timeframe="minute", count=1500, requestType=0)).decode("euc-kr", "replace")
    rows = []
    for node in ET.fromstring(raw).iter("item"):
        parts = node.attrib.get("data", "").split("|")
        if len(parts) == 6 and parts[4] != "null" and "0900" <= parts[0][8:12] <= "1530":
            rows.append((parts[0], float(parts[4]), float(parts[5] or 0)))
    days = sorted({r[0][:8] for r in rows})[-sessions:]
    out, prev, cum, day = [], None, 0.0, ""
    for stamp, close, vol in rows:
        if stamp[:8] not in days:
            continue
        if stamp[:8] != day:
            day, prev, cum = stamp[:8], None, 0.0
        o = prev if prev is not None else close
        t = int(datetime.strptime(stamp[:12], "%Y%m%d%H%M").replace(tzinfo=KST).timestamp())
        out.append([t, o, max(o, close), min(o, close), close, int(max(0.0, vol - cum))])
        prev, cum = close, vol
    return out


BARS = False  # --bars: keep each stock's daily closes for chart.json (the semi page's 일·주 charts)


def one(item, live):
    try:
        if item["market"] == "US":
            days = us_days(item["code"])
        else:
            days = kr_days(item["code"])
            if item.get("holding_sector"):
                history = [dict(bar, date=bar["time"]) for bar in days]
            q = live.get(item["code"])
            if q and days and q[3] == days[-1]["time"]:  # today's bar at the real-time price
                days[-1]["close"] = q[0]
                item = dict(item, day_change=q[2])
        row = figures(item, days)
        if item.get("holding_sector"):
            row["_holdingDays"] = history
        if item.get("research") and days:
            row["levels"] = research_levels(days)
        if days and not BARS:
            row["_history"] = stage_window(days, item["market"], time.time())
        if BARS and days:
            row["_days"] = [[d["time"][:10], d["close"]] for d in days[-600:]]
            try:
                row["_mins"] = (us_minutes if item["market"] == "US" else kr_minutes)(item["code"])
            except Exception:
                row["_mins"] = []
    except Exception as exc:  # one stock that cannot be read does not stop the page
        row = dict(item, ok=False, error=type(exc).__name__)
    row.pop("day_change", None)
    row.pop("show_high20", None)
    row["link"] = link(row)
    return row


# 맨 위 지수 줄: (코드, 이름, 장기선 일수). 국내는 네이버, ^ 로 시작하면 Yahoo.
INDEXES = (("KOSPI", "KOSPI", 50), ("KOSDAQ", "KOSDAQ", 120), ("^GSPC", "S&P 500", 50), ("^IXIC", "나스닥 종합", 50),
           ("^SOX", "필라델피아 반도체", 50))


# 섹터 지수 탭 (user 2026-12-15 "위에 탭을 만들어서 섹터 지수를 각 한국 미국에서 파악해서 만들어줘"): 무료로 매번 받을
# 수 있는 섹터 ETF를 섹터 지수 대신 쓴다 (한국 네이버, 미국 Yahoo). (이름, ETF 코드, 감시 목록의 섹터 trading/sectors.py)
SECTORS = {
    "KR": (("반도체", "091160", "반도체"), ("2차전지", "305720", "에너지·소재"), ("바이오·헬스케어", "266420", "바이오·헬스케어"),
           ("자동차", "091180", "자동차·부품"), ("조선", "494670", ""), ("방산", "449450", ""), ("전력설비", "487240", ""),
           ("로봇", "445290", "로봇"), ("소프트웨어", "157490", "소프트웨어·IT"), ("콘텐츠·게임", "266360", "미디어·콘텐츠"),
           ("화장품", "228790", "화장품·뷰티"), ("필수소비재", "266410", "소비재·식품"), ("은행", "091170", "금융·결제"),
           ("증권", "102970", "금융·결제"), ("건설", "117700", "산업재·기계"), ("기계장비", "102960", "산업재·기계"),
           ("철강", "117680", "에너지·소재"), ("에너지화학", "117460", "에너지·소재"), ("운송", "140710", "운송"),
           ("여행·레저", "228800", "여행·외식·레저"),
           ("반도체 전공정", "475300", ""), ("반도체 후공정", "475310", ""),
           ("우주항공", "0207G0", ""), ("휴머노이드", "0148J0", ""), ("광통신", "0219B0", "")),
    "US": (("기술", "XLK", ""), ("반도체", "SOXX", "반도체"), ("소프트웨어", "IGV", "소프트웨어·IT"),
           ("사이버 보안", "CIBR", "사이버 보안"), ("로봇·AI", "BOTZ", "로봇"), ("커뮤니케이션", "XLC", "미디어·콘텐츠"),
           ("헬스케어", "XLV", "바이오·헬스케어"), ("바이오", "XBI", "바이오·헬스케어"), ("금융", "XLF", "금융·결제"),
           ("산업재", "XLI", "산업재·기계"), ("항공·방산", "ITA", "산업재·기계"), ("운송", "IYT", "운송"),
           ("경기소비재", "XLY", "유통"), ("필수소비재", "XLP", "소비재·식품"), ("에너지", "XLE", "에너지·소재"),
           ("소재", "XLB", "에너지·소재"), ("유틸리티", "XLU", ""), ("리츠", "XLRE", "리츠·부동산")),
}

# The ETF ticker identifies each signal. The parent controls display and notification grouping.
SECTOR_SIGNALS = dict(
    funds={"091160": ["반도체", "대표 ETF"], "475300": ["반도체", "전공정"], "475310": ["반도체", "후공정"],
           "0207G0": ["우주항공", "대표 ETF"], "445290": ["로봇", "대표 ETF"], "0148J0": ["로봇", "휴머노이드"],
           "0219B0": ["광통신", "대표 ETF"]},
    benchmark="KOSPI", breadth=0.60, coverage=0.80, minimum=5, stage_minimum=10,
    stage_delta=2, stage_ratio=0.05, max_quote_age=150,
)
SECTOR_SIGNALS["order"] = list(SECTOR_SIGNALS["funds"])


def sector_indices(now=None, kr=None, us=None):
    """{"KR": [...], "US": [...]}: each sector ETF's last 65 closes (the page draws the 20·60 day lines as on the index
    strip) and its Weinstein stage; a sector that cannot be read is left out."""
    kr, us = kr or kr_days, us or us_days

    def one(market, name, code, sector):
        try:
            days = (us if market == "US" else kr)(code)
        except Exception:
            return None
        days = [d for d in days or [] if d.get("close")]
        if len(days) < 21:
            return None
        st = weinstein.of_days(days, market, now or time.time())
        return dict(code=code, name=name, sector=sector, long=60,
                    days=[[d["time"][:10], round(float(d["close"]), 2)] for d in days[-65:]],
                    stage=st and dict(stage=st["stage"], weeks=st["weeks"], live=st["live"], slope=st["slope"]))

    jobs = [(m, *s) for m, rows in SECTORS.items() for s in rows]
    with ThreadPoolExecutor(max_workers=6) as pool:
        done = list(pool.map(lambda j: one(*j), jobs))
    out = {m: [] for m in SECTORS}
    for (m, *_), r in zip(jobs, done):
        if r:
            out[m].append(r)
    return out


# 지수마다 FTD 상태 한 줄 (user 2026-12-15 "각 지수에 핑크데이 FTD 등 정보를 작은 글씨로"): 모의운용 웹의 📊 FTD 탭이
# 쓰는 판정(trading/ftd.py, PC·휴대폰이 app/data.json 으로 올림)을 그대로 가져온다.
FTD_SYMBOLS = {"KOSPI": "^KS11", "KOSDAQ": "^KQ11", "^GSPC": "^GSPC", "^IXIC": "^IXIC", "^SOX": "^SOX"}


def ftd_notes(path=None):
    """{index code: {...}} from app/data.json; {} when it is missing. Besides the one-line `short`, the pieces the card
    shows in order (user 2026-12-15): rally day / pink day / the failing low, the FTD and the days since, the distribution days."""
    try:
        rows = json.loads((path or HERE / "app" / "data.json").read_text(encoding="utf-8"))["ftd"]["indices"]
    except (OSError, ValueError, KeyError, TypeError):
        return {}
    # A provider warning can accompany a valid saved decision. Its date remains visible on the card.
    by = {r.get("symbol"): r for r in rows if isinstance(r, dict) and r.get("date") and r.get("label")
          and r.get("state") in ("uptrend", "correction")}

    def note(r):
        ftd, ref, crash = r.get("ftd") or {}, r.get("ref") or {}, r.get("crash") or {}
        return dict(state=r.get("state", ""), label=r.get("label", ""), short=r.get("short", ""),
                    close=r.get("close"), volume=r.get("last_volume"),
                    today=r.get("today", ""), date=r.get("date", ""),
                    rally_day=r.get("rally_day") or 0, day1=r.get("day1_date", ""), pink=bool(r.get("day1_pink")),
                    ftd=dict(date=ftd["date"], day=ftd.get("day"), since=r.get("since")) if ftd.get("date") else None,
                    low=dict(price=ref.get("price"), date=ref.get("date", ""), title=ref.get("title", ""), gap=ref.get("gap"))
                    if ref.get("price") else None,
                    dist=[dict(date=d["date"], change=d["change"]) for d in r.get("distribution") or []],
                    crash=dict(date=crash["date"], change=crash["change"]) if crash.get("date") else None)

    return {code: note(r) for code, sym in FTD_SYMBOLS.items() if (r := by.get(sym))}


def index_weekly_reclaim(weeks):
    """Minimum next weekly close above its updated 30-week moving average."""
    # The hypothetical close also enters the 30-week average. It must exceed
    # the average of the other 29 closes to finish above the updated line.
    carry = weinstein.MA_WEEKS - 1
    reclaim_ticks = floor(fsum(bar["close"] for bar in weeks[-carry:]) * 100 / carry) + 1
    return reclaim_ticks / 100


def kr_volume_curve(rows, dates, now):
    """KRX index bars are per-minute thousands despite the upstream field name."""
    curves, totals, last = {}, {}, {}
    for row in sorted(rows, key=lambda r: r["localDateTime"]):
        stamp = datetime.strptime(row["localDateTime"], "%Y%m%d%H%M%S").replace(tzinfo=KST)
        day, hm = stamp.date().isoformat(), stamp.strftime("%H:%M")
        if day not in dates or stamp >= now.replace(second=0, microsecond=0):
            continue
        # Do not compare a truncated series or bridge missing minutes.
        minute = stamp.hour * 60 + stamp.minute
        previous = last.get(day, minute - 1 if hm in ("09:00", "10:00") else -1)
        if minute != previous + 1 or row.get("accumulatedTradingVolume") is None:
            last[day] = -1
            continue
        last[day] = minute
        totals[day] = totals.get(day, 0) + int(row["accumulatedTradingVolume"]) * 1000
        curves.setdefault(day, {})[hm] = totals[day]
    return curves


def us_volume_curve(raw, dates, now):
    """US regular-session minute volume, in shares. Do not fill holes with zeros."""
    data = raw["chart"]["result"][0]
    amounts = data["indicators"]["quote"][0]["volume"]
    curves, totals = {}, {}
    for epoch, amount in zip(data["timestamp"], amounts):
        stamp = datetime.fromtimestamp(epoch, US_EASTERN)
        day, hm = stamp.date().isoformat(), stamp.strftime("%H:%M")
        if day not in dates or not "09:30" <= hm < "16:00" or stamp >= now.replace(second=0, microsecond=0):
            continue
        if amount is None or amount < 0:
            continue
        curve = curves.setdefault(day, {})
        if stamp.hour * 60 + stamp.minute != 570 + len(curve):
            continue
        totals[day] = totals.get(day, 0) + int(amount)
        curve[hm] = totals[day]
    return curves


def index_volume(code, days, now, us, minutes):
    """Keep the share count separate from FTD inputs and use its own session dates."""
    domestic = not code.startswith("^")
    cut = (15, 32) if domestic else (16, 0)
    today = now.date().isoformat()
    # Always take points from the index itself, even when SOXX supplies volume.
    completed = [d for d in days[-270:] if d["time"][:10] < today or
                 (d["time"][:10] == today and (now.hour, now.minute) >= cut)]
    closes = {d["time"][:10]: round(d["close"], 2) for d in completed if (d.get("close") or 0) > 0}
    low = min((d for d in completed if d["time"][:4] == today[:4] and (d.get("low") or 0) > 0),
              key=lambda d: d["low"], default=None)
    year_low = dict(date=low["time"][:10], price=round(low["low"], 2)) if low else None
    if code == "^SOX":
        try:
            days = us("SOXX")
        except Exception as exc:
            print(f"SOXX volume unavailable: {type(exc).__name__}")
            days = []
    # The UI selects a calendar year through the latest close. Keep the prior
    # session for comparison and leave room for the live, incomplete bar.
    recent = days[-270:]
    dates = [d["time"][:10] for d in recent]
    daily = {day: int(d["volume"]) * (1000 if domestic else 1)
             for day, d in zip(dates, recent) if (d.get("volume") or 0) > 0}
    result = dict(daily=daily, dates=dates, closes=closes, yearLow=year_low,
                  partial=today if (now.hour, now.minute) < cut else "",
                  stamp=now.strftime("%H:%M"), source="SOXX" if code == "^SOX" else code)
    if len(dates) >= 2 and minutes:
        try:
            if domestic:
                start, end = [day.replace("-", "") for day in dates[-2:]]
                raw = get(f"https://api.stock.naver.com/chart/domestic/index/{code}/minute",
                          dict(startDateTime=start+"0900", endDateTime=end+"1600"), tries=1, timeout=6)
                result["curves"] = kr_volume_curve(json.loads(raw), dates[-2:], now)
            else:
                symbol = urllib.parse.quote(result["source"])
                raw = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
                          dict(range="5d", interval="1m"), tries=1, timeout=7)
                result["curves"] = us_volume_curve(json.loads(raw), dates[-2:], now)
        except Exception as exc:
            print(f"{code} minute volume unavailable: {type(exc).__name__}")
    return result


def indices(kr=None, us=None):
    """Recent closes for the 20- and 50-day lines, plus the 120-day line for KOSDAQ.
    An index that cannot be read is left out."""
    minutes = {"KR": kr is None, "US": us is None}
    kr, us = kr or kr_days, us or us_days
    out = []
    for code, name, long_days in INDEXES:
        try:
            days = us(code.replace("^", "%5E")) if code.startswith("^") else kr(code)
        except Exception:
            continue
        if days:
            market = "US" if code.startswith("^") else "KR"
            now = datetime.now(US_EASTERN if market == "US" else KST)
            final = [d for d in days if d["time"][:10] < str(now.date()) or
                     (d["time"][:10] == str(now.date()) and (now.hour, now.minute) >= weinstein.CLOSE[market])]
            stage = weinstein.of_days(days, market, now.timestamp())
            if stage and stage["stage"] in (3, 4):
                weeks = weinstein.completed(weinstein.weeks_of(days, market), market, now.timestamp())
                stage["reclaim"] = index_weekly_reclaim(weeks)
            last = final[-1] if final else {}
            try:
                volume = index_volume(code, days, now, us, minutes[market])
            except Exception as exc:
                print(f"{code} volume unavailable: {type(exc).__name__}")
                volume = None
            out.append(dict(code=code, name=name, long=long_days, stage=stage,
                            volume=volume,
                            risk=weinstein.index_risk(final, market, now.timestamp()),
                            last_close=last.get("close"), last_close_date=last.get("time", "")[:10],
                            ma50=sum(d["close"] for d in final[-50:])/50 if len(final)>=50 else None,
                            lows=[[d["time"][:10], d["low"]] for d in days[-45:] if d.get("low", 0)>0],
                            days=[[d["time"], round(d["close"], 2)] for d in days[-(long_days + 5):]]))
    return out


HOLDINGS_FILE = HERE / "sector_holdings.json"
SECTOR_DIR = HERE / "sector"  # 섹터마다 구성 종목 카드 자료 한 파일 (섹터 카드를 눌렀을 때만 받는다)
EXTRA_SPARK = 65  # 섹터 구성 종목 카드의 작은 차트는 3개월이면 된다 (자료 크기)


def sector_tops(rows, path=None, make=None):
    """섹터 ETF의 구성 종목 전체 (user 2026-12-15 "구성 종목 보이게 · FTD 등 판정이 우리 기업들 차트처럼", 12-16 "ETF 전체 종목이 다 보이게").

    -> {"tops": {"KR": {ETF 코드: [{code, name, weight, mk}]}, "US": ...}, "extra": {"KR:091160": [행...]}}
    tops 는 비중 큰 순서 전체 목록(mk: KR·US 는 가격 카드, FX 는 해외 상장이라 이름만). 행은 감시 목록 종목과 같은 판정(단계·차트 선)이다.
    감시 목록에 이미 있는 종목은 그 행을 쓰도록 tops 에만 올리고, 없는 종목만 extra[섹터]에 새로 계산해 담는다 (섹터 한 파일).
    구성 종목 자료(sector_holdings.py)가 없으면 둘 다 비어 있다."""
    try:
        held = json.loads((path or HOLDINGS_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return dict(tops={}, extra={})
    have = {(r["market"], r["code"]) for r in rows}
    tops, need = {}, {}
    for market in ("KR", "US"):
        valid = {code for _, code, _ in SECTORS[market]}
        tops[market] = {}
        for etf, lst in (held.get(market) or {}).items():
            if etf not in valid or not lst:
                continue
            tops[market][etf] = [dict(code=h["code"], name=h["name"], weight=h["weight"], mk=h.get("mk") or market) for h in lst]
            for h in tops[market][etf]:
                if h["mk"] in ("KR", "US") and (h["mk"], h["code"]) not in have:
                    need.setdefault((h["mk"], h["code"]), h["name"])
    items = [dict(market=m, code=c, name=n, group="섹터 구성 종목") for (m, c), n in need.items()]
    try:
        live = kr_live([i["code"] for i in items if i["market"] == "KR"])
    except Exception:
        live = {}
    make = make or (lambda it: one(it, live))
    with ThreadPoolExecutor(max_workers=6) as pool:
        made = list(pool.map(make, items))
    by = {}
    for r in made:  # 자료 크기: 작은 차트는 3개월·소수 둘째 자리까지만, 눌림 계산 값은 이 카드에서 쓰지 않는다
        for key in ("spark", "ma"):
            if r.get(key):
                r[key] = [None if v is None else round(v, 2) for v in r[key][-EXTRA_SPARK:]]
        for key in ("pull", "group"):
            r.pop(key, None)
        by[(r["market"], r["code"])] = r
    extra = {}
    for market, etfs in tops.items():
        for etf, lst in etfs.items():
            got = [by[(h["mk"], h["code"])] for h in lst if (h["mk"], h["code"]) in by]
            if got:
                extra[f"{market}:{etf}"] = got
    return dict(tops=tops, extra=extra)


def write_sector_files(extra, at, directory=None):
    """extra -> sector/KR_091160.json ... : {"at", "rows"}. 지난 파일 중 이제 없는 섹터 것은 지운다."""
    directory = Path(directory or SECTOR_DIR)
    directory.mkdir(parents=True, exist_ok=True)
    names = set()
    for key, rows in extra.items():
        name = key.replace(":", "_") + ".json"
        names.add(name)
        (directory / name).write_text(json.dumps(dict(at=at, rows=rows), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for old in directory.glob("*.json"):
        if old.name not in names:
            old.unlink()


def beauty_groups():
    with (HERE / "keunyong/watchlist.json").open(encoding="utf-8") as fp:
        return {x["code"]: x["sector"] for x in json.load(fp)["items"] if not x.get("researchOnly")}


def research_levels(days, now=None):
    """Technical reference levels on the KR regular session only, never a trade signal."""
    stamp = now or time.time()
    local = datetime.fromtimestamp(stamp, KST)
    pending = days[-1]["time"][:10] == local.date().isoformat() and (local.hour, local.minute) < weinstein.CLOSE["KR"]
    done = days[:-1] if pending else days
    result = {"pending": pending}
    if len(done) < 21:
        return result
    window = done[-20:]
    if all(d.get("high", 0) > 0 for d in window):
        result["pivot"] = max(d["high"] for d in window)
    result["ma20"] = sum(d["close"] for d in window) / 20
    vol = [d.get("volume") for d in done[-21:]]
    if all(v is not None for v in vol) and sum(vol[:-1]) > 0:
        result["ratio"] = round(vol[-1] * 20 / sum(vol[:-1]), 2)
    result["date"] = done[-1]["time"][:10]
    if len(done) >= 60:
        result["peak"] = max(d["close"] for d in done[-60:])
    stage = weinstein.of_days(days,"KR",stamp)
    if stage:
        result.update(week=stage["week"], ma30w=round(stage["ma"]))
    return result


def add_leader_risk(path, snapshot):
    """Reuse risk data from matching watch cards and fill the remaining public lead cards."""
    path = Path(path)
    lead = json.loads(path.read_text(encoding="utf-8"))
    primary = json.loads(Path(snapshot).read_text(encoding="utf-8"))
    by_key = {(r["market"], r["code"]): r.get("risk") for r in primary["rows"] if r.get("risk")}
    targets = [(market, stock) for market, part in lead.get("markets", {}).items()
               for sector in part.get("sectors", []) for stock in sector.get("stocks", [])]

    def one_risk(entry):
        market, s = entry
        code = s["code"]
        known = by_key.get((market, code))
        if not known:
            try:
                daily = us_days(code) if market == "US" else kr_days(code)
                known = weinstein.stock_risk(daily, market, time.time())
            except Exception:
                known = None
        if known:
            s["risk"] = known

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(one_risk, targets))
    path.write_text(json.dumps(lead, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build(items, now=None):
    now = now or datetime.now(KST)
    try:
        live = kr_live([i["code"] for i in items if i["market"] == "KR"])
    except Exception:
        live = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = list(pool.map(lambda it: one(it, live), items))
    add_caps(rows)
    return dict(rows=rows, built=now.strftime("%m-%d %H:%M"), built_at=now.isoformat(timespec="seconds"))


def holdings_items(items):
    picks = json.loads((HERE / "holdings/kkangto.json").read_text(encoding="utf-8"))
    combined = {x["code"]: dict(x) for x in items}
    if len(picks) != 36 or len(combined) != len(items):
        raise ValueError("Invalid holdings universe")
    for code, pick in picks.items():
        r = combined.setdefault(code, dict(code=code, name=pick["name"], exchange=pick["exchange"],
                                          sector=pick["industry"], group=pick["industry"], market="KR",
                                          kkOnly=True, show_high20=True))
        if r["exchange"] != pick["exchange"] or r["name"].replace(" ","") != pick["name"].replace(" ",""):
            raise ValueError("Unexpected security: " + code)
        r["kk36"] = {k: pick[k] for k in ("pbr","stake","industry")}
    return [dict(x, holding_sector=True) for x in combined.values()]


def holdings_summary(rows, universe, indexes=None):
    """Compare common-date prices equally across listed companies."""
    session = max((row["date"] for row in rows if row.get("ok")), default="")
    benchmarks = {}
    for code in ("KOSPI", "KOSDAQ"):
        try:
            days = [bar for bar in kr_days(code) if bar["time"] <= session]
            if indexes is not None and days:
                indexes[code] = [dict(bar, date=bar["time"]) for bar in days]
            if days and days[-1]["time"] == session and len(days) > 20:
                benchmarks[code] = {
                    "day": _pct(days[-1]["close"], days[-2]["close"]),
                    "ret20": _pct(days[-1]["close"], days[-21]["close"]),
                }
        except Exception:
            continue

    def measure(group):
        quotes = [r for r in group if r.get("date") == session and r.get("day") is not None]
        staged = [r for r in quotes if r.get("stage")]
        excess = [r["ret20"] - benchmarks[r["exchange"]]["ret20"] for r in quotes
                  if r.get("ret20") is not None and r["exchange"] in benchmarks]
        week = [r["ret5"] for r in quotes if r.get("ret5") is not None]
        month = [r["ret20"] for r in quotes if r.get("ret20") is not None]
        return dict(
            listed=len(group), quotes=len(quotes),
            up=sum(r["day"] > 0 for r in quotes), down=sum(r["day"] < 0 for r in quotes),
            day=median(r["day"] for r in quotes) if quotes else None,
            ret5=median(week) if week else None,
            ret20=median(month) if month else None,
            excess20=median(excess) if excess else None,
            stages=len(staged), stage2=sum(r["stage"]["stage"] == 2 for r in staged),
        )

    groups = ("일반지주", "금융지주", "지주·지배구조 관련", "별도 확인")
    return dict(universe, date=session, benchmarks=benchmarks,
                overall=measure(rows), report=measure([r for r in rows if r.get("priority")]),
                groups=[dict(name=name, **measure(selected)) for name in groups
                        if (selected := [r for r in rows if r["group"] == name])])


def split_base(data, folder):
    """Only the selected market downloads the long weekly charts. Small preview for the phone."""
    for market in ("KR", "US"):
        scan = data.get("accumulation", {}).get(market, {})
        base = scan.pop("base", None)
        target = folder / f"davars-{market}.json"
        if not base:
            target.write_text("{}", encoding="utf-8")
            continue
        base["week"] = scan["week"]
        target.write_text(json.dumps(base, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
        picks = [dict(code=s["code"],name=s["name"],phase=s["phase"],group=g["name"],burst=s["burst"],
                      multiple=s["multiple"],rs=s["rs"],held=s.get("held"),stock=s.get("stock"),market=s.get("market"))
                 for g in base["groups"] for s in g["items"] if s["phase"]>=4]
        picks.sort(key=lambda x:(-x["phase"],-x["rs"]))
        scan["baseInfo"] = dict(labels=base["labels"],total=base["total"],count=len(picks),preview=picks[:10],
                                sectors=[g["name"] for g in base["groups"] if g["active"]])


def davars_rows(data):
    """Supplement chart data without adding research picks to watchlist counts."""
    known = {(r["market"], r["code"]) for r in data["rows"] if r.get("ok")}
    extra = {}
    for market in ("KR", "US"):
        groups = data.get("accumulation", {}).get(market, {}).get("groups", [])
        for group in [data.get("davars5", {}).get(market, {}), *groups]:
            for pick in group.get("picks", []):
                code = pick.get("code")
                if code and (market, code) not in known:
                    extra.setdefault((market, code), dict(market=market, code=code, name=pick.get("name") or code))
    if not extra:
        return []
    rows = build(list(extra.values()))["rows"]
    for row in rows:
        row.pop("_history", None)
        if row["market"] == "KR" and row["code"] in EXT_SESSIONS:
            row["ext"] = EXT_SESSIONS[row["code"]]
    return rows


def install_assets(folder):
    """Publish launcher and link preview metadata for each Pages entry."""
    root = Path(folder)
    prefix = "/serotonin-watchlist/"
    public_url = "https://serotonin-1207.github.io" + prefix
    site_name = "주도주 레이더"
    description = "한국·미국 주도주와 섹터 흐름을 찾고, 주요 지수·수급과 종목별 돌파·눌림 신호를 확인하세요."
    preview_image = public_url + "icons/arrow-512.png"
    shutil.copyfile(HERE / "card-signals.json", root / "card-signals.json")
    (root / "icons").mkdir(exist_ok=True)
    icons = []
    for size, purpose in ((180, "apple"), (192, "any"), (512, "any"), (512, "maskable")):
        name = ("maskable" if purpose == "maskable" else "arrow") + f"-{size}.png"
        shutil.copyfile(HERE / "icons" / name, root / "icons" / name)
        if purpose != "apple":
            icons.append(dict(src=prefix + "icons/" + name, sizes=f"{size}x{size}",
                              type="image/png", purpose=purpose))
    manifest = dict(name="주도주 레이더", short_name="주도주 레이더", lang="ko",
                    start_url="./", scope=prefix, display="standalone",
                    theme_color="#102d3c", background_color="#102d3c", icons=icons)
    for page in root.rglob("index.html"):
        target = page.with_name("manifest.webmanifest")
        target.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
        head = ('<meta name="apple-mobile-web-app-title" content="주도주 레이더">'
                f'<link rel="apple-touch-icon" sizes="180x180" href="{prefix}icons/arrow-180.png">'
                f'<link rel="manifest" href="{prefix}{target.relative_to(root).as_posix()}">')
        html = page.read_text(encoding="utf-8")
        if head not in html:
            html = html.replace("</head>", head + "</head>", 1)
        if 'property="og:title"' not in html:
            route = page.parent.relative_to(root).as_posix()
            heading = re.search(r"<title>([^<]*)</title>", html)
            page_name = unescape(heading[1].strip()) if heading else site_name
            if route == ".":
                page_name = site_name
            elif route == "watch":
                page_name = "감시 종목"
            if not page_name.endswith(site_name):
                page_name += " · " + site_name
            preview = {
                "og:type": "website",
                "og:locale": "ko_KR",
                "og:site_name": site_name,
                "og:title": page_name,
                "og:description": description,
                "og:url": public_url + ("" if route == "." else route + "/"),
                "og:image": preview_image,
                "og:image:width": "512",
                "og:image:height": "512",
                "og:image:alt": "주도주 레이더 로고",
            }
            tags = "".join(f'<meta property="{key}" content="{escape(value)}">\n'
                           for key, value in preview.items())
            html = html.replace("</head>", tags + "</head>", 1)
        page.write_text(html, encoding="utf-8")


def watch_page(template):
    """The watchlist uses the same assets and snapshot as home."""
    return template.replace('<head>', '<head><base href="../">', 1).replace(
        '<body>', '<body data-page="watch">', 1
    )


def theme_page(template, route):
    """Render a themed route from the shared watchlist page."""
    label, market = THEME_PAGES[route]
    title = f"{label} 감시 종목"
    before, nav, after = template.partition('<nav class="pages">')
    links, end, body = after.partition("</nav>")
    if not nav or not end:
        raise ValueError("watchlist navigation not found")
    links = links.replace('href="', 'href="../')
    links = links.replace("<b>📈 감시 종목</b>", '<a href="../watch/">📈 감시 종목</a>')
    links = links.replace(f'<a href="../{route}/">{label}</a>', f'<b aria-current="page">{label}</b>')
    page = (before + nav + links + end + body).replace("<body>", f'<body data-market="{market}" data-theme="{route}">', 1).replace(
        "<title>감시 종목</title>", f"<title>{title}</title>", 1
    ).replace('<h1 id="title">감시 종목</h1>', f'<h1 id="title">{title}</h1>', 1)
    if route in ("robot", "robot-us", "holdings"):
        feature = (HERE / ("holdings/signals.html" if route=="holdings" else "robot/board.html")).read_text(encoding="utf-8")
        if route in ("robot", "robot-us"):
            chain = (HERE / "robot/chain.html").read_text(encoding="utf-8")
            info = json.loads((HERE / "robot/chain.json").read_text(encoding="utf-8"))
            feature += chain.replace("__ROBOT_CHAIN__", json.dumps(info, ensure_ascii=False).replace("<", r"\u003c"))
        page = page.replace("</head>", feature + "</head>", 1)
    for asset in ("desk.css", "shell.js", "desk.js", "krw.js", "stock-risk.js"):
        for suffix in ('"', "?"):
            page = page.replace(f'="{asset}{suffix}', f'="../{asset}{suffix}')
    return page.replace('href="valuation.css"', 'href="../valuation.css"', 1).replace(
        'src="valuation.js"', 'src="../valuation.js"', 1
    )


def main(argv=None):
    global BARS
    argv = argv if argv is not None else sys.argv[1:]
    BARS = "--bars" in argv
    make_robot_page = "--robot-page" in argv
    make_theme_page = "--theme-page" in argv or make_robot_page
    argv = [a for a in argv if a not in ("--bars", "--robot-page", "--theme-page")]
    src = Path(argv[0]) if argv else HERE / "watchlist.json"
    dst = Path(argv[1]) if len(argv) > 1 else HERE / "data.json"
    route = "robot" if make_robot_page else src.parent.name
    body = json.loads(src.read_text(encoding="utf-8"))
    items = body.get("items") or []
    if route == "keunyong":
        references = [dict(item, link=link(item)) for item in items if item.get("reference")]
        items = [dict(item, research=True) for item in items if not item.get("reference")]
    if src.resolve() == (HERE / "watchlist.json").resolve():
        labels = beauty_groups()
        # 감시종목에서는 화장품 갈래를 하나로 묶는다: 갈래마다 한두 종목이면 섹터의 힘을 잴 수 없다 (갈래는 뷰티 페이지에서 본다)
        items = [dict(x, sector="화장품·뷰티") if x["market"] == "KR" and x["code"] in labels else x
                 for x in items]
    if make_theme_page:
        items = [dict(item, show_high20=True) for item in items]
    if route == "holdings":
        items = holdings_items(items)
    data = build(items)
    if route == "holdings":
        from holding_signals import analyze
        indexes = {}
        histories = {row["code"]: row.pop("_holdingDays", []) for row in data["rows"]}
        original = [r for r in data["rows"] if not r.get("kkOnly")]
        data["holdings"] = holdings_summary(original, body["holdings"], indexes)
        data["holdings"]["analysis"] = analyze(items, histories, indexes, datetime.now(KST), get)
    if route == "keunyong":
        data["rows"].extend(references)
    data["listed"] = str(body.get("at") or "")[:16].replace("T", " ")
    data["title"] = str(body.get("title") or "")
    data["focus"] = body.get("focus") or {}
    data["strategies"] = body.get("strategies") or []
    data["strategy_catalog"] = body.get("strategy_catalog") or []
    if src.resolve() == (HERE / "watchlist.json").resolve():
        data["indices"] = indices()
        data["sectors"] = sector_indices()
        held = sector_tops(data["rows"])
        data["sector_tops"] = held["tops"]
        sector_breadth(data["rows"], held, data["sectors"])
        data["sector_signals"] = SECTOR_SIGNALS
        try:
            data["accumulation"] = json.loads((HERE / "accumulation.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data["accumulation"] = {}
        try:
            data["davars5"] = json.loads((HERE / "davars5.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data["davars5"] = {}
        split_base(data, HERE)
        data["davarsRows"] = davars_rows(data)
        write_sector_files(held["extra"], data["built_at"])
        notes = ftd_notes()
        for x in data["indices"]:
            if x["code"] in notes:
                x["ftd"] = notes[x["code"]]
    if BARS:
        chart = {f"{r['market']}:{r['code']}": r.pop("_days") for r in data["rows"] if r.get("_days")}
        dst.with_name("chart.json").write_text(json.dumps(chart, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        mins = {f"{r['market']}:{r['code']}": r.pop("_mins") for r in data["rows"] if r.get("_mins")}
        dst.with_name("minutes.json").write_text(json.dumps(dict(at=data["built_at"], m=mins), separators=(",", ":")), encoding="utf-8")
    dst.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if make_theme_page:
        template = (HERE / "index.html").read_text(encoding="utf-8")
        dst.with_name("index.html").write_text(theme_page(template, route), encoding="utf-8")
    bad = [r.get("name") or r["code"] for r in data["rows"] if not r.get("ok") and not r.get("reference")]
    print(f"{len(data['rows'])} stocks -> {dst}" + (f" (no prices: {', '.join(bad)})" if bad else ""))


if __name__ == "__main__":
    main()
