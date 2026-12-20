"""US investment page. Reuse the search job's completed member bars. No accounts."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date
import json
from pathlib import Path
from statistics import mean, median
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

import weinstein

HERE = Path(__file__).parent
NY = ZoneInfo("America/New_York")
INDICES = {"SOX": ("^SOX", "SOXX", "SOXL"), "NDX": ("^NDX", "QQQ", "TQQQ"),
           "SPX": ("^GSPC", "SPY", "SPY"), "NASDAQ": ("^IXIC", "QQQ", "TQQQ")}
HORIZONS = (5, 20, 60)
# Use the same benchmarks as the five paper funds, including the Nasdaq Composite.
FTD_FUNDS = {"SOX": ("SOXX", "SOXL"), "NASDAQ": ("QQQ", "QLD", "TQQQ")}


def groups():
    return json.loads((HERE / "us_groups.json").read_text(encoding="utf-8"))


def current_groups(fetch, log=print):
    """Nasdaq publishes an as-of date with its daily NDX list. Keep the dated fallback."""
    spec = groups()
    try:
        data = json.loads(fetch(spec["sources"]["NDX"]))["data"]
        stamp = datetime.strptime(data["date"], "%b %d, %Y").date().isoformat()
        codes = list(dict.fromkeys(x["symbol"] for x in data["data"]["rows"]))
        if stamp >= spec["asof"] and 100 <= len(codes) <= 105 and all(c.isascii() and c.isalnum() for c in codes):
            spec["groups"]["NDX"] = codes
            spec["ndx_date"] = stamp
    except Exception as error:
        log(f"NDX list unavailable, using dated snapshot: {error}")
    return spec


def ticker(code):
    return code.replace(".", "-")


def read_series(symbol, now, cache=None):
    if cache:
        data = json.loads((Path(cache) / (symbol + ".json")).read_bytes())
    else:
        url = "https://query1.finance.yahoo.com/v8/finance/chart/" + symbol.replace("^", "%5E") + "?range=20y&interval=1d"
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=25) as r:
            data = json.load(r)
    res = data["chart"]["result"][0]
    q = res["indicators"]["quote"][0]
    adj = res["indicators"].get("adjclose", [{}])[0].get("adjclose", q["close"])
    rows = {}
    for i, stamp in enumerate(res["timestamp"]):
        d = datetime.fromtimestamp(stamp, NY).date()
        if d > now.date() or (d == now.date() and now.hour < 16):
            continue
        if not all(q[k][i] for k in ("open", "high", "low", "close")):
            continue
        scale = 1 if symbol.startswith("^") else (adj[i] or q["close"][i]) / q["close"][i]
        rows[d.isoformat()] = dict(time=d.isoformat(), volume=q["volume"][i] or 0,
                                   **{k: q[k][i] * scale for k in ("open", "high", "low", "close")})
    return rows


def ftd_series(rows):
    """Same US rules as trading.ftd.analyze. Yield confirmed FTD day and active distributions."""
    first = confirmed = None
    dist = []
    for i, b in enumerate(rows):
        if i:
            prior = rows[i-1]
            change = (b["close"] / prior["close"] - 1) * 100
            heavier = b["volume"] > prior["volume"] > 0
            if confirmed:
                dist = [j for j in dist if i-j < 25 and b["close"] < rows[j]["close"] * 1.05]
                if change <= -0.2 and heavier:
                    dist.append(i)
            if first is not None and (b["low"] < rows[first]["low"] or len(dist) >= 6):
                first = confirmed = None
                dist = []
            if first is None:
                if change > 0 or (b["high"] > b["low"] and b["close"] >= (b["high"] + b["low"]) / 2):
                    first = i
            elif not confirmed and i-first >= 3 and change >= 1.5 and heavier:
                confirmed = b["time"]
        yield confirmed, len(dist), first


def states(rows):
    # A holiday-shortened week is available by the next session. Never use a future Friday.
    weekly = weinstein.weeks_of(rows, "US")
    w = 0
    stage = None
    out = []
    for i, (b, (ftd, count, first)) in enumerate(zip(rows, ftd_series(rows))):
        d = date.fromisoformat(b["time"])
        while w < len(weekly):
            end = date.fromisoformat(weekly[w]["time"])
            if end > d or (end.isocalendar()[:2] == d.isocalendar()[:2] and d.weekday() < 4):
                break
            w += 1
            stage = weinstein.classify(weekly[:w])
        if not stage or i < 50:
            out.append(None)
            continue
        close = b["close"]
        ma20, ma50 = (mean(x["close"] for x in rows[i+1-n:i+1]) for n in (20, 50))
        low = min(x["low"] for x in rows[i-20:i])
        key = (stage["stage"], close > ma20, close > ma50, bool(ftd))
        out.append(dict(day=b["time"], close=close, key=key, stage=stage["stage"], week=stage["week"],
                        weekly=stage["close"], ma30=stage["ma"], slope=stage["slope"], ma20=ma20, ma50=ma50,
                        low=low, ftd=ftd, dist=count, rally=first is not None,
                        drawdown=100*(close/max(x["high"] for x in rows[max(0, i-251):i+1])-1)))
    return out


def history(states, prices):
    """First eligible match, 60-session embargo, common cohort for all horizons."""
    key = states[-1]["key"]
    samples = []
    after = 0
    for i, s in enumerate(states[:-60]):
        if i < after or not s or s["day"] < "2010-01-01" or s["key"] != key:
            continue
        window = states[i+1:i+61]
        bars = [prices.get(t["day"]) for t in window]
        if not all(bars):
            continue
        peak = entry = bars[0]["open"]
        dd = 0
        sample = {"day": s["day"], "failed": next((j for j, t in enumerate(window, 1)
                                                     if s["ftd"] and t["ftd"] != s["ftd"]), None)}
        for j, bar in enumerate(bars, 1):
            peak = max(peak, bar["close"])
            dd = min(dd, (bar["close"]/peak-1)*100)
            if j in HORIZONS:
                sample[j] = ((bar["close"]/entry-1)*100, dd)
        samples.append(sample)
        after = i + 60
    result = {"n": len(samples), "days": [x["day"] for x in samples]}
    if samples:
        for h in HORIZONS:
            r, dd = zip(*(x[h] for x in samples))
            failed = sum((x["failed"] or 999) <= h for x in samples)
            result[str(h)] = dict(avg=round(mean(r), 2), median=round(median(r), 2), worst=round(min(dd), 2),
                                  wins=sum(x > 0 for x in r), fail=failed if key[3] else None)
    return result


def breadth(members, pool, day, prior):
    valid = [pool.get(ticker(s), []) for s in members]
    valid = [a for a in valid if len(a) >= 51 and a[-1]["date"] == day and a[-2]["date"] == prior]
    n = len(valid)
    out = dict(total=len(members), n=n, ready=n >= len(members)*.9)
    if not out["ready"]:
        return out
    up = down = upvol = downvol = highs = lows = long = two = stages = 0
    def above(bars, length, offset=0):
        i = len(bars) - offset
        return bars[i-1]["close"] > mean(b["close"] for b in bars[i-length:i])
    for a in valid:
        b = a[-1]
        if b["close"] > a[-2]["close"]:
            up += 1
            upvol += b["volume"]
        elif b["close"] < a[-2]["close"]:
            down += 1
            downvol += b["volume"]
        if len(a) >= 252:
            long += 1
            highs += b["high"] >= max(x["high"] for x in a[-252:-1])
            lows += b["low"] <= min(x["low"] for x in a[-252:-1])
        days = [dict(time=x["date"], close=x["close"]) for x in a]
        asof = datetime.fromisoformat(day+"T17:00:00").replace(tzinfo=NY)
        st = weinstein.of_days(days, "US", asof.timestamp())
        if st:
            stages += 1
            two += st["stage"] == 2
    pct = lambda length, off: round(100*sum(above(a, length, off) for a in valid)/n, 1)
    return dict(out, up=up, down=down, upvol=upvol, downvol=downvol, highs=highs, lows=lows,
                long=long, two=two, stages=stages, above20=pct(20, 0), above50=pct(50, 0),
                prev20=pct(20, 1), prev50=pct(50, 1))


def alerts(s, breadth):
    flags = []
    if s["weekly"] < s["ma30"]:
        flags.append("exit")
    if s["drawdown"] <= -20 or not s["rally"]:
        flags.append("half")
    if s["close"] < min(s["ma50"], s["low"]):
        flags.append("reduce")
    if s["close"] < s["ma50"] or s["dist"] >= 4 or not s["ftd"]:
        flags.append("pause")
    if s["stage"] == 3:
        flags.append("watch")
    if breadth.get("ready") and breadth["above20"] < breadth["prev20"] and breadth["above50"] < breadth["prev50"]:
        flags.append("weak")
    return flags


def ftd_returns(index, signal, sessions, series):
    """Passive, adjusted USD returns. Never fill on the signal close or skip a missing open."""
    if not sessions or signal not in sessions:
        return None
    start = sessions.index(signal) + 1
    entry = sessions[start] if start < len(sessions) else None
    result = dict(signal=signal, entry=entry, day=sessions[-1], sessions=len(sessions)-start, funds={})
    for symbol in FTD_FUNDS[index]:
        prices = series.get(symbol, {})
        opening = prices.get(entry, {}).get("open") if entry else None
        close = prices.get(sessions[-1], {}).get("close")
        result["funds"][symbol] = (
            dict(entry=round(opening, 4), close=round(close, 4), pct=round((close/opening-1)*100, 2))
            if (opening or 0) > 0 and (close or 0) > 0 else None)
    return result


def generate(pool, now, cache=None, spec=None):
    spec = spec or groups()
    symbols = sorted({s for triple in INDICES.values() for s in triple})
    with ThreadPoolExecutor(4) as workers:
        series = dict(zip(symbols, workers.map(lambda sym: read_series(sym, now, cache), symbols)))
    # QLD is the only additional series. A missing QLD bar must not suppress all market data.
    day = max(series["^GSPC"])
    if any(max(prices) != day for prices in series.values()):
        raise ValueError("US session dates differ")
    for extra in sorted({etf for group in FTD_FUNDS.values() for etf in group} - set(series)):
        try:
            series[extra] = read_series(extra, now, cache)
        except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
            print(f"FTD return unavailable for {extra}: {exc}")
    if spec.get("ndx_date", "") > day:
        spec = groups()
    cards = {}
    for name, (symbol, volume, etf) in INDICES.items():
        rows = list(series[symbol].values())
        proxy = name in ("SOX", "NDX")
        if proxy:
            for row in rows:
                row["volume"] = series[volume].get(row["time"], {}).get("volume", 0)
        if any(not r["volume"] for r in rows[-2:]):
            raise ValueError("missing closing volume " + name)
        timeline = states(rows)
        item = timeline[-1].copy()
        members = spec["groups"].get(name)
        b = breadth(members, pool, day, rows[-2]["time"]) if members else {}
        if b:
            b["asof"] = spec.get("ndx_date", spec["asof"]) if name == "NDX" else spec["asof"]
        item.update(breadth=b, alerts=alerts(item, b), etf=etf, volume=volume if proxy else None,
                    history=history(timeline, series[etf]))
        if name in FTD_FUNDS:
            item["ftdReturns"] = ftd_returns(name, item["ftd"], [r["time"] for r in rows], series)
        cards[name] = item
    def ret(code, n):
        vals = list(series[code].values())
        return 100*(vals[-1]["close"]/vals[-1-n]["close"]-1)
    return dict(day=day, members=spec["asof"], cards=cards,
                relative=[round(ret("SOXX", n)-ret("QQQ", n), 2) for n in (1, 5, 20)])


def write(out, pool, ts, cache=None, spec=None):
    result = generate(pool, datetime.fromtimestamp(ts, NY), cache, spec)
    Path(out).write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    return result
