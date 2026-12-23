"""Fiscal-year SEC facts -> stand-alone quarters. Both companies close in December."""
import json
import math
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

if __package__:
    from . import build
else:
    import build

ROOT = Path(__file__).resolve().parent / "future2030"
CIKS = {"TSLA": 1318605, "SPCX": 1181412}
FUNDS = ("0048K0", "0053L0")
FIELDS = {
    "sales": ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues"),
    "operating": ("OperatingIncomeLoss",),
    "net": ("NetIncomeLoss",),
    "cash": ("NetCashProvidedByUsedInOperatingActivities",),
    "capex": ("PaymentsToAcquirePropertyPlantAndEquipment",),
}
# Q1 preceded the first 10-Q. IPO prospectus and Q2 release, USD millions.
IPO = dict(period="2026Q1", sales=4694, operating=-1943, net=-4276, cash=1047,
           capex=10107, source="000162828026040364")
ENDS = ("03-31", "06-30", "09-30", "12-31")


def quarters(symbol, payload):
    """Use the newest filing per YTD duration. Never subtract across missing periods."""
    if int(payload["cik"]) != CIKS[symbol]:
        raise ValueError("CIK")
    facts = payload["facts"]["us-gaap"]
    cumulative = {}
    if symbol == "SPCX":
        cumulative[IPO["period"]] = {k: ("", IPO[k], IPO["source"]) for k in FIELDS}
    for key, tags in FIELDS.items():
        for tag in tags:
            for x in facts.get(tag, {}).get("units", {}).get("USD", []):
                end = x["end"]
                if end < "2026-03-31" or end[5:] not in ENDS or x.get("start") != end[:4] + "-01-01":
                    continue
                q = ENDS.index(end[5:]) + 1
                if x["form"].split("/")[0] != ("10-K" if q == 4 else "10-Q"):
                    continue
                acc = x["accn"].replace("-", "")
                if not re.fullmatch(r"\d{18}", acc) or not math.isfinite(x["val"]):
                    continue
                item = cumulative.setdefault(f"{end[:4]}Q{q}", {})
                if key not in item or x["filed"] > item[key][0]:
                    item[key] = (x["filed"], x["val"] / 1e6, acc)
    result = []
    for p, cur in sorted(cumulative.items()):
        q = int(p[-1])
        prev = cumulative.get(p[:-1] + str(q-1), {})
        if len(cur) != len(FIELDS) or (q > 1 and len(prev) != len(FIELDS)):
            continue
        row = {k: round(cur[k][1] - (prev[k][1] if q > 1 else 0), 4) for k in FIELDS}
        if row["capex"] < 0 or row["sales"] <= 0:
            continue
        result.append(dict(period=p, source=max(cur.values())[2], **row))
    return result


def read(url, agent="Mozilla/5.0"):
    with urlopen(Request(url, headers={"User-Agent": agent}), timeout=10) as r:
        return json.load(r)


def update_filings(data, agent=None, fetch=read):
    for symbol, cik in CIKS.items():
        old = data[symbol].get("quarters", [])
        try:
            url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json"
            payload = fetch(url, agent or os.getenv("SEC_USER_AGENT") or
                            "Serotonin Watchlist research serotonin-1207@users.noreply.github.com")
            fresh = quarters(symbol, payload)
            if not fresh or not {r["period"] for r in old}.issubset({r["period"] for r in fresh}):
                raise ValueError("incomplete SEC history")
            data[symbol].update(quarters=fresh, checked=datetime.now(timezone.utc).date().isoformat(), cached=False)
        except Exception as e:
            if not old:
                raise
            print(f"::warning::{symbol} SEC {type(e).__name__}, keeping {old[-1]['period']}")
            data[symbol]["cached"] = True


def market(symbol):
    us = symbol in CIKS
    days = build.us_days(symbol) if us else build.kr_days(symbol)
    now = time.time()
    zone = build.US_EASTERN if us else build.KST
    local = datetime.fromtimestamp(now, zone)
    # Exclude incomplete sessions, including pre-market or out-of-hours quotes.
    close = (16, 0) if us else (15, 30)
    if (local.hour, local.minute) < close:
        days = [r for r in days if r["time"][:10] < local.date().isoformat()]
    if us:
        # During the US session Yahoo's 2y feed sometimes skips yesterday.
        try:
            last_closes = read(f"https://api.stock.naver.com/stock/{symbol}.O/price?pageSize=4")
            bars = {r["time"]: r for r in days}
            for item in last_closes:
                day = item["localTradedAt"][:10]
                if day < local.date().isoformat() and day not in bars:
                    bars[day] = dict(time=day, close=float(item["closePrice"].replace(",", "")), volume=0)
            days = [bars[day] for day in sorted(bars)]
        except (OSError, ValueError, KeyError, TypeError):
            pass
    stage = build.weinstein.of_days(days, "US" if us else "KR", now)
    last = days[-1]
    result = dict(date=last["time"][:10], price=round(last["close"], 2),
                  stage=stage["stage"] if stage else None, week=stage["week"] if stage else None,
                  ma50=round(sum(x["close"] for x in days[-50:])/50, 2) if len(days) >= 50 else None)
    if not math.isfinite(result["price"]) or result["price"] <= 0:
        raise ValueError(symbol)
    if us:
        stock = read(f"https://api.stock.naver.com/stock/{symbol}.O/basic")
        result["shares"] = int(stock["countOfListedStock"])
        if result["shares"] <= 0:
            raise ValueError("shares")
    else:
        info = read(f"https://m.stock.naver.com/api/stock/{symbol}/etfAnalysis")
        if info["itemCode"] != symbol:
            raise ValueError("ETF")
        names = [r["itemName"] for r in info["etfTop10MajorConstituentAssets"] if r.get("itemName")]
        if not names:
            raise ValueError("ETF holdings")
        result.update(fee=float(info["totalFee"]), names=names[:10], volume=int(last["volume"]))
    return result


def refresh(data, agent=None, fetch=read, quote=market):
    today = datetime.now(timezone.utc).date().isoformat()
    if any(data[s].get("checked") != today for s in CIKS):
        update_filings(data, agent, fetch)

    def refresh_one(symbol):
        old = data[symbol].get("market", {})
        try:
            new = quote(symbol)
            if new["date"] < old.get("date", ""):
                raise ValueError("stale")
            data[symbol]["market"] = new
        except Exception as e:
            if not old:
                raise
            print(f"::warning::{symbol} quote {type(e).__name__}, retaining dated data")
            old["cached"] = True

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(refresh_one, data))
    return data


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)+"\n", encoding="utf-8")
    tmp.replace(path)


def refresh_seed(agent):
    path = ROOT / "snapshot.json"
    data = json.loads(path.read_bytes())
    today = datetime.now(timezone.utc).date().isoformat()
    if any(data[s].get("checked") != today for s in CIKS):
        save(path, refresh(data, agent))


if __name__ == "__main__":
    save(ROOT / "data.json", refresh(json.loads((ROOT / "snapshot.json").read_bytes())))
