"""Price/volume evidence for holdings. Matches trading.davars_weekly and
trading.davars_accumulation for Korea up to the research phase (no order gate).
"""
from datetime import date, timedelta

MIN_VALUE = {"KR": 500_000_000, "US": 5_000_000}
MIN_WEEKS = 18


def friday(day):
    return day + timedelta(days=4-day.weekday())


def weekly(bars, asof):
    """Week ending Friday. A holiday-shortened week is available only from that Friday."""
    result = {}
    for i, b in enumerate(bars):
        if b["date"] > asof:
            break
        end = friday(date.fromisoformat(b["date"])).isoformat()
        if end > asof or not (b.get("close") or 0) > 0 or b.get("volume") is None:
            continue
        result[end] = (b["close"], result.get(end, (0, 0))[1] + b["volume"], i, b["date"])
    return result


def inspect(weeks, index, pos):
    """Same 18 completed weeks for stock and benchmark. No future inputs."""
    if pos < MIN_WEEKS-1:
        return None
    sample = weeks[pos-17:pos+1]
    if any(not row or row[1] <= 0 for row in sample):
        return None
    closes, volumes = zip(*(row[:2] for row in sample))
    base = closes[-12:-4]
    width = (max(base)/min(base)-1)*100
    up, down, bursts = [], [], []
    for j in range(10,18):
        ratio = volumes[j]*10/sum(volumes[j-10:j])
        if closes[j] > closes[j-1]:
            up.append(volumes[j])
            if ratio >= 1.3:
                bursts.append((j,ratio))
        elif closes[j] < closes[j-1]:
            down.append(volumes[j])
    rs = 100*(closes[-1]/closes[-5] - index[pos][0]/index[pos-4][0])
    quiet = bool(down and up and sum(down)/len(down) <= .8*sum(up)/len(up))
    repeated = len(bursts) >= 2 and bursts[-1][0] >= 15
    strong = rs > 0 and closes[-1] > closes[-5]
    hit = width <= 35 and repeated and quiet and strong
    return dict(hit=hit, width=round(width,1), bursts=len(bursts), quiet=quiet,
                rs=round(rs,1), multiple=round(bursts[-1][1],2) if bursts else None,
                age=17-bursts[-1][0] if bursts else None)


def latest(bars, benchmark, market):
    if not bars or len(benchmark) < MIN_WEEKS:
        return None
    ends = sorted(benchmark)[-MIN_WEEKS:]
    index = [benchmark[e] for e in ends]
    for _, signal in stock_track(bars, ends, index, market, len(ends)-1):
        return dict(week=ends[-1], **signal)
    return None


def stock_track(bars, ends, index, market, start):
    by_week = weekly(bars, ends[-1])
    weeks = [by_week.get(day) for day in ends]
    for pos in range(max(17,start),len(ends)):
        w = weeks[pos]
        if not w or w[2] < 20 or bars[w[2]]["date"] != index[pos][3]:
            continue
        i = w[2]
        recent = bars[i-19:i+1]
        if any(not (b.get("close") or 0)>0 or not (b.get("volume") or 0)>0 for b in recent):
            continue
        if sum(b["close"]*b["volume"] for b in recent) < 20*MIN_VALUE[market]:
            continue
        signal = inspect(weeks,index,pos)
        if signal is None:
            continue
        gap = 100*(20*w[0]/sum(b["close"] for b in recent)-1)
        signal.update(gap=round(gap,1), extended=gap>=20,
                      r4=round(100*(w[0]/weeks[pos-4][0]-1),2),
                      r12=round(100*(w[0]/weeks[pos-12][0]-1),2))
        yield pos,signal


def candles(bars, through):
    result = {}
    for i, b in enumerate(bars):
        if b["date"] > through:
            break
        end = friday(date.fromisoformat(b["date"])).isoformat()
        if end > through:
            break
        w = result.setdefault(end, dict(time=end, volume=0, high=0, low=float("inf"), valid=True))
        if not all((b.get(k) or 0) > 0 for k in ("close","low","high")) or b.get("volume") is None:
            w["valid"] = False
            continue
        w.update(last=b["date"], i=i, close=b["close"], low=min(w["low"], b["low"]),
                 high=max(w["high"], b["high"]), volume=w["volume"]+b["volume"])
    return {k:w for k,w in result.items() if w["valid"] and w["volume"] > 0}


def defense(ws, ix, i, start):
    # Fix the reference to the lowest stock low 4–8 weeks ago, not the best-looking pair.
    first = max(start+1, i-8)
    if first > i-4:
        return None
    j = min(range(first,i-3), key=lambda k: ws[k]["low"])
    support = ws[j]["low"]
    floor = min(x["low"] for x in ws[j:i+1])
    change = ix[i]["low"]/ix[j]["low"]-1
    if change > -.10 + 1e-10 or floor < support*.97:
        return None
    return dict(ref=ws[j]["last"], held=ws[i]["last"], support=support,
                market=round(100*change,2), stock=round(100*(ws[i]["low"]/support-1),2))


def track(bars, index):
    """Yield the highest surviving phase for each week. Reset across missing weeks."""
    if not index:
        return
    lookup = candles(bars,index[-1]["time"])
    ws, ix, anchors = [], [], []
    for ref in index:
        b = lookup.get(ref["time"])
        if not b or b["last"] != ref["last"]:
            ws, ix, anchors = [], [], []
            continue
        i = len(ws)
        ws.append(b)
        ix.append(ref)
        if i < 10:
            continue
        multiple = 10*b["volume"]/sum(x["volume"] for x in ws[i-10:i])
        rising = b["close"] > ws[i-1]["close"]
        if rising and multiple >= 3:
            anchors.append(dict(start=i, burst=b["last"], multiple=round(multiple,2)))
        survivors = []
        best = None
        for a in anchors:
            j = a["start"]
            age = i-j
            if age >= 52 or ("support" in a and b["low"] < .97*a["support"]):
                continue
            survivors.append(a)
            if age>=4 and "dry" not in a:
                ratio = sum(x["volume"] for x in ws[i-3:i+1])/(4*ws[j]["volume"])
                if ratio <= .30:
                    a.update(dry=b["last"], shrink=round(100*(1-ratio),1))
            if "dry" in a and "held" not in a:
                found = defense(ws, ix, i, j)
                if found:
                    a.update(found)
            phase = 3 if "held" in a else 2 if "dry" in a else 1
            c = b["close"]
            rs = 100*(c/ws[i-4]["close"]-ref["close"]/ix[i-4]["close"])
            pivot = max(x["high"] for x in ws[i-8:i])
            if phase==3 and age>=7 and rs>0:
                base = [x["close"] for x in ws[i-6:i]]
                if max(base) <= 1.35*min(base):
                    phase = 4
                    a.setdefault("qualified",b["last"])
                    if rising and multiple>=1.3 and "again" not in a:
                        a.update(again=b["last"],againRatio=round(multiple,2))
            if best is None or phase>best["phase"]:
                best = dict(a,phase=phase,age=age,pivot=round(pivot,4),rs=round(rs,2),
                            volume=round(multiple,2),close=round(c,4),date=b["last"],
                            over=c>pivot, gate=ref.get("allow",False))
                best.pop("start")
        anchors=survivors
        yield b["i"], best, ws
