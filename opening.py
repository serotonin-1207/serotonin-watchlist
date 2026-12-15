"""Public regular-session inputs. No account data, actions or API keys."""
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
CODES = ("SOXL", "SOXX", "^SOX", "^IXIC", "NVDA", "MU", "AVGO")
MACRO = "https://serotonin-macro-dashboard.vercel.app/schedule/macro.json"


def read(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=9) as r:
        return json.load(r)


def series(symbol, full):
    url = "https://query1.finance.yahoo.com/v8/finance/chart/" + symbol.replace("^", "%5E")
    obj = read(url + "?range=" + ("5d" if full else "1d") + "&interval=1m&includePrePost=false")["chart"]["result"][0]
    q = obj["indicators"]["quote"][0]
    out = {}
    for i, stamp in enumerate(obj.get("timestamp") or []):
        d = datetime.fromtimestamp(stamp, NY)
        minute = d.hour*60 + d.minute - 570
        if not 0 <= minute < 390 or stamp // 60 >= int(time.time()) // 60:
            continue
        o, h, low, c, v = [q[k][i] for k in ("open", "high", "low", "close", "volume")]
        if None in (o, h, low, c) or not low or not c:
            continue
        day = out.setdefault(str(d.date()), {})
        day.setdefault(minute, [minute, round(o, 4), round(h, 4), round(low, 4), round(c, 4), int(v or 0)])
    return {date: list(bars.values()) for date, bars in out.items()}


def rate():
    data = read("https://scanner.tradingview.com/global/scan",
                {"symbols": {"tickers": ["TVC:US02Y"]}, "columns": ["close", "change_abs", "last_bar_update_time"]})
    y, change, at = data["data"][0]["d"]
    if y and at and change is not None:
        return dict(value=y, bp=round(change*100, 1), at=at)


def collect(full=False):
    def fetch(key):
        try:
            if key == "rate":
                return rate()
            if key == "events":
                return sorted([dict(at=e["at"], title=e["title"]) for e in read(MACRO)["events"]
                               if e.get("important") and e.get("at") and e.get("title")], key=lambda e: e["at"])
            return series(key, full)
        except Exception as exc:
            print("opening feed unavailable", key, type(exc).__name__)
    keys = CODES + ("rate",) + (("events",) if full else ())
    with ThreadPoolExecutor(max_workers=4) as pool:
        return {k: r for k, r in zip(keys, pool.map(fetch, keys)) if r}


if __name__ == "__main__":
    with open("opening.json", "w", encoding="utf-8") as f:
        json.dump(collect(True), f, separators=(",", ":"), ensure_ascii=False)
