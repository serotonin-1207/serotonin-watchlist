"""Domestic holding-company investor flows and completed-week chart evidence."""
import json
import time
from http.client import HTTPException
from datetime import timedelta
from pathlib import Path
from urllib.error import HTTPError

import holding_weekly as weekly

PUBLIC = "https://serotonin-1207.github.io/serotonin-watchlist/holdings/data.json"
TREND = "https://m.stock.naver.com/api/stock/{}/trend?pageSize=25&page=1"
INITIAL = Path(__file__).with_name("holdings") / "initial.json"


def number(value):
    return int(str(value).replace(",", ""))


def flow(code, raw, sessions):
    """Use the exact last 20 exchange sessions, even if today's provisional row is present."""
    by_day = {x["bizdate"]: x for x in raw if x["itemCode"] == code}
    if len(sessions) != 20 or len(set(sessions)) != 20 or len(by_day) != len(raw):
        raise ValueError("incomplete or duplicate sessions")
    days = [by_day[d.replace("-", "")] for d in reversed(sessions)]
    volume = [0 if x["accumulatedTradingVolume"] == "-" else number(x["accumulatedTradingVolume"]) for x in days]
    if not any(volume):
        return dict(date=sessions[-1], idle=True)
    if min(volume) < 0 or not sum(volume[:5]):
        raise ValueError("missing volume")
    f = [number(x["foreignerPureBuyQuant"]) for x in days]
    i = [number(x["organPureBuyQuant"]) for x in days]
    if any((a or b) and not v for a,b,v in zip(f,i,volume)):
        raise ValueError("inconsistent volume")
    result = dict(date=sessions[-1], positive=sum(a+b>0 for a,b in zip(f,i)),
                  paired=sum(a>0 and b>0 for a,b in zip(f,i)),
                  institutionDays=sum(x>0 for x in i), foreignDays=sum(x>0 for x in f))
    for k in (1, 5, 20):
        result[f"f{k}"], result[f"i{k}"] = sum(f[:k]), sum(i[:k])
        if k > 1:
            result[f"ratio{k}"] = round(100*(sum(f[:k])+sum(i[:k]))/sum(volume[:k]), 2)
    result["joint"] = all(result[key]>0 for key in ("f5","i5","f20","i20"))
    return result


def weekly_signal(bars, benchmark, weeks):
    last = benchmark[-1]["last"]
    if not bars or bars[-1]["date"] < last:
        raise ValueError("stock not updated")
    signal = None
    for pos, s, _ in weekly.track(bars, benchmark):
        if bars[pos]["date"] == last:
            signal = s or {}
    repeated = weekly.latest(bars, weeks, "KR")
    result = dict(date=last, phase=None if signal is None else signal.get("phase", 0),
                  repeat=repeated and repeated["hit"], bursts=repeated and repeated["bursts"])
    if signal:
        for key in ("burst", "multiple", "dry", "held", "rs", "shrink", "qualified"):
            if key in signal:
                result[key] = signal[key]
    return result


def previous(get, filings=None):
    # Reuse yesterday's successful records across ephemeral Pages runners.
    seed = json.loads(INITIAL.read_text(encoding="utf-8"))
    try:
        cached = json.loads(get(f"{PUBLIC}?v={int(time.time())}", tries=2, timeout=6))["holdings"]["analysis"]
        if cached["version"] == seed["version"] and isinstance(cached["stocks"], dict):
            if filings is not None and cached.get("filings"):
                filings.update(cached["filings"])
            return cached["stocks"]
    except Exception:
        print("Holdings: using packaged reference for missing observations")
    return seed["stocks"]


def analyze(items, histories, indexes, now, get, cache=None, pause=time.sleep):
    filings = {}
    old = previous(get, filings) if cache is None else cache
    day = now.date()
    # 18:00 KST is a collection cutoff. Holidays are determined by actual exchange bars.
    cutoff = day if now.hour >= 18 else day-timedelta(days=1)
    friday = cutoff-timedelta(days=(cutoff.weekday()-4)%7)
    market = max(indexes.values(), key=lambda x: x[-1]["date"] if x else "", default=[])
    dates = sorted({b["date"] for b in market if b["date"] <= cutoff.isoformat()})[-20:]
    session = dates[-1] if len(dates)==20 else None
    week = max((b["date"] for b in market if b["date"] <= friday.isoformat()), default=None)
    refs = {}
    for name, bars in indexes.items():
        ix = list(weekly.candles(bars, friday.isoformat()).values())
        if ix and ix[-1]["last"] == week:
            refs[name] = (ix, weekly.weekly(bars, friday.isoformat()))
    stocks = {}
    errors = requests = 0
    for item in items:
        code, exchange = item["code"], item["exchange"]
        row = stocks[code] = dict(old.get(code, {}))
        if session and row.get("flow", {}).get("date", "") < session and errors < 5:
            if requests:
                pause(.35)
            requests += 1
            try:
                raw = json.loads(get(TREND.format(code), tries=1, timeout=6))
                row["flow"] = flow(code, raw, dates)
                errors = 0
            except HTTPError as e:
                errors = 5 if e.code in (403, 429) else errors+1
            except (KeyError, TypeError, ValueError):
                # Published observations can lag the exchange calendar.
                errors += 1
            except (OSError, HTTPException):
                errors += 1
        if exchange in refs:
            try:
                row["chart"] = weekly_signal(histories.get(code), *refs[exchange])
            except (KeyError, ValueError, TypeError, ArithmeticError):
                pass
    fresh = sum(row.get("flow", {}).get("date") == session for row in stocks.values())
    print(f"Holdings: session {session}, {requests} trend requests, {fresh} updated, weekly close {week}")
    result = dict(version=1, session=session, week=week, stocks=stocks)
    if any(i.get("kk36") for i in items):
        import holding_path
        picks = json.loads(INITIAL.with_name("kkangto.json").read_text(encoding="utf8"))
        holding_path.attach(result, picks, histories, indexes, now, get, filings)
    return result
