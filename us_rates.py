"""Public market inputs shared by the watchlist and the Android notifier."""
import json
import math
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
RATES = {"TVC:US10Y": "10", "TVC:US02Y": "2"}
INDICES = {"SPX": "%5EGSPC", "IXIC": "%5EIXIC", "SOX": "%5ESOX"}
LABELS = {
    "up/up": ("warn", "반등 시 비중 축소 검토"),
    "up/down": ("risk", "위험 확대"),
    "down/down": ("warn", "경기·신용 위험 확인"),
    "down/up": ("good", "반등에 우호적"),
    "flat/up": ("good", "상승 추세 전환 확인"),
    "flat/down": ("warn", "금리 안정에도 증시 약세"),
}
WORDS = {"up": "상승", "down": "하락", "flat": "안정", "mixed": "혼조"}
MAX_AGE = 300


def read(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=6) as res:
        return json.load(res)


def fetch(key):
    if key == "rates":
        rows = read("https://scanner.tradingview.com/global/scan", {
            "symbols": {"tickers": list(RATES)}, "columns": ["close", "change_abs", "last_bar_update_time"]})
        result = {}
        for row in rows["data"]:
            value, delta, stamp = row["d"]
            if row["s"] in RATES and None not in (value, delta, stamp):
                result[RATES[row["s"]]] = dict(value=float(value), bp=round(delta * 100, 1), at=int(stamp))
        return result
    data = read("https://query1.finance.yahoo.com/v8/finance/chart/" + INDICES[key] + "?range=1d&interval=1m")
    meta = data["chart"]["result"][0]["meta"]
    prev = meta.get("chartPreviousClose") or meta["previousClose"]
    return {key: dict(pct=round((meta["regularMarketPrice"] / prev - 1) * 100, 2),
                      at=int(meta["regularMarketTime"]),
                      end=int(meta["currentTradingPeriod"]["regular"]["end"]))}


def regular(now):
    local = datetime.fromtimestamp(now, NY)
    return local.weekday() < 5 and (9, 30) <= (local.hour, local.minute) < (16, 0)


def direction(value, threshold):
    return "up" if value >= threshold else "down" if value <= -threshold else "flat"


def evaluate(rows, now):
    local = datetime.fromtimestamp(now, NY)
    snap = dict(at=int(now), rows=rows, status="waiting")
    if not all(k in rows for k in (*RATES.values(), *INDICES)):
        return snap
    stamps = [v["at"] for v in rows.values()]
    if (not all(math.isfinite(n) for v in rows.values() for n in v.values())
            or any(not 0 < rows[k]["value"] < 30 for k in RATES.values())
            or max(stamps) > now + 30 or local.weekday() >= 5
            or any(datetime.fromtimestamp(t, NY).date() != local.date() for t in stamps)):
        return snap
    end = min(rows[k]["end"] for k in INDICES)
    if regular(now) and now < end:
        if now - min(stamps) > MAX_AGE or not all(regular(rows[k]["at"]) for k in INDICES):
            return snap
        snap["status"] = "live"
    elif (end <= now and local.hour < 18 and datetime.fromtimestamp(end, NY).date() == local.date()
          and min(stamps) >= end - MAX_AGE):
        # Reference only. Stocks have closed, Treasuries may still be trading.
        snap["status"] = "reference"
    else:
        return snap
    rates = [direction(rows[k]["bp"], 2) for k in RATES.values()]
    rate = "mixed" if set(rates) == {"up", "down"} else next((r for r in rates if r != "flat"), "flat")
    moves = [direction(rows[k]["pct"], .2) for k in INDICES]
    market = next((m for m in ("up", "down") if moves.count(m) >= 2), "mixed")
    code = rate + "/" + market
    tone, label = LABELS.get(code, ("neutral", "방향 확인 대기"))
    snap.update(code=code, tone=tone, label=label, summary=f"금리 {WORDS[rate]} · 증시 {WORDS[market]}")
    return snap


def collect():
    rows = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        pending = {key: pool.submit(fetch, key) for key in ("rates", *INDICES)}
        for key, job in pending.items():
            try:
                rows.update(job.result())
            except Exception as exc:
                print("US rates unavailable", key, type(exc).__name__)
    return evaluate(rows, time.time())


def hy_snapshot(table):
    """ICE BofA OAS in FRED is percent. Compare published rows, skipping holidays."""
    matches = re.findall(r'<th[^>]*>\s*(\d{4}-\d\d-\d\d)\s*</th>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)\s*</td>', table)
    points = sorted({day: round(float(value) * 100, 1) for day, value in matches}.items())
    if len(points) < 21:
        return None
    day, bp = points[-1]
    return dict(date=day, bp=bp, change=round(bp - points[-21][1], 1), usable=True)


def fred_high_yield():
    try:
        with urllib.request.urlopen("https://fred.stlouisfed.org/data/BAMLH0A0HYM2", timeout=10) as response:
            return hy_snapshot(response.read().decode("utf-8"))
    except (OSError, ValueError) as exc:
        print("FRED high yield unavailable", type(exc).__name__)
        return None


def treasury_history(year):
    url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml"
           f"?data=daily_treasury_yield_curve&field_tdr_date_value={year}")
    with urllib.request.urlopen(url, timeout=10) as response:
        root = ET.fromstring(response.read())
    result = {}
    for node in root.findall(".//{*}properties"):
        day = (node.findtext("{*}NEW_DATE") or "")[:10]
        try:
            curve = {k: float(node.findtext("{*}BC_" + k + "YEAR")) for k in ("10", "2")}
        except (ValueError, TypeError):
            continue
        if day.startswith(str(year) + "-") and all(math.isfinite(v) for v in curve.values()):
            result[day] = curve
    return result


def history(indices, fetch=treasury_history):
    """Only compare common US session dates. Never fill a bond holiday with a stale quote."""
    closes = {x["code"]: x.get("volume", {}).get("closes", {}) for x in indices}
    equity = {key: closes.get(code.replace("%5E", "^"), {}) for key, code in INDICES.items()}
    dates = sorted(set.intersection(*(set(prices) for prices in equity.values())), reverse=True)
    curves, out = {}, []
    for day in dates:
        year = int(day[:4])
        if year not in curves:
            try:
                curves[year] = fetch(year)
            except (OSError, ValueError, ET.ParseError):
                break
        row = curves[year].get(day)
        if row and all((prices[day] or 0) > 0 for prices in equity.values()):
            out.append(dict(date=day, **row, **{k: v[day] for k, v in equity.items()}))
        if len(out) == 61:
            break
    return out[::-1]


if __name__ == "__main__":
    snapshot = collect()
    snapshot["highYield"] = fred_high_yield()
    # Only the public site build needs the daily comparison, never the minute collector.
    try:
        snapshot["history"] = history(json.loads(Path("data.json").read_text(encoding="utf-8"))["indices"])
    except (OSError, KeyError, TypeError, ValueError) as exc:
        print("Daily comparison unavailable", type(exc).__name__)
    with open("us-rates.json", "w", encoding="utf-8") as file:
        json.dump(snapshot, file, ensure_ascii=False, allow_nan=False)
