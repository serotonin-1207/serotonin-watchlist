"""Post-disclosure observations for the 36-company list. Only closed sessions."""
import json
import time
from datetime import date, timedelta
from pathlib import Path

import holding_dart as dart
import holding_weekly
import weinstein

SEED = Path(__file__).with_name("holdings") / "events.json"
WINDOW = 90


def collect(picks, cached, now, get):
    def read(path, **params):
        raw = get(dart.ROOT+path, params, tries=1, timeout=8)
        try:
            return raw.decode("utf8")
        except UnicodeDecodeError:
            return raw.decode("cp949", "replace")

    state = cached or json.loads(SEED.read_text(encoding="utf8"))
    floor = (now.date()-timedelta(days=WINDOW-1)).isoformat()
    lookup = {x["corp"]: code for code,x in picks.items()}
    pending, events = state["pending"], state["events"]
    day = max(date.fromisoformat(state["day"]), date.fromisoformat(floor))
    budget = 24
    state["delayed"] = True
    try:
        while day <= now.date() and budget:
            previous = state.get("head") if state["day"] == day.isoformat() else None
            head, page = None, 1
            while True:
                if not budget:
                    raise TimeoutError()
                if budget < 24:
                    time.sleep(.5)
                budget -= 1
                body = read("/dsac001/mainAll.do", selectDate=day.strftime("%Y.%m.%d"), currentPage=page)
                rows, current, pages = dart.parse_page(body, lookup)
                if pages and current != page:
                    raise ValueError("wrong page")
                if rows and page == 1:
                    head = rows[0]["no"]
                for r in rows:
                    no = r["no"]
                    if r["code"] and r["kind"] and no not in state["seen"] and no not in events:
                        pending.setdefault(no, dict(r, date=day.isoformat()))
                if page >= pages or any(r["no"]==previous for r in rows):
                    break
                page += 1
            state.update(day=day.isoformat(),head=head)
            day += timedelta(days=1)
        if day > now.date():
            state.update(delayed=False, checked=now.strftime("%m-%d %H:%M"))
    except Exception as err:
        print("DART collection pending",type(err).__name__)
    for no,row in sorted(list(pending.items()),key=lambda x:(x[1]["date"],x[1]["stamp"])):
        if row["date"] < floor:
            del pending[no]
            continue
        if row.get("retry",0) > now.timestamp():
            continue
        try:
            code = row["code"]
            if dart.evaluate(dict(row,name=picks[code]["name"]),state,read):
                events[no] = dict(code=code,kind=row["kind"],date=row["date"])
            state["seen"].append(no)
            del pending[no]
        except Exception as err:
            print("DART document pending",no,type(err).__name__)
            row["retry"] = now.timestamp()+1800
    state["seen"] = state["seen"][-500:]
    state["events"] = {no:e for no,e in events.items() if e["date"]>=floor}
    return state


def milestones(bars, index, friday, session, start):
    weeks = weinstein.weeks_of(bars, "KR")
    weeks = [w for w in weeks if w["time"] <= friday]
    signals = []
    for _,hit,_ in holding_weekly.track(bars,index):
        if hit and hit["phase"]>=4 and hit["qualified"]==hit["date"] and hit["date"]>start:
            signals.append(dict(day=hit["date"],kind="acc"))
    stage = None
    for n in range(1,len(weeks)+1):
        current = weinstein.classify(weeks[:n])
        if not current:
            continue
        if current["week"]>start and current["stage"]==2 and stage and stage["stage"]!=2:
            signals.append(dict(day=current["week"],kind="rise"))
        stage = current
    for i in range(20,len(bars)):
        b = bars[i]
        if not start < b["date"] <= session:
            continue
        prev = bars[i-20:i]
        pivot = max(d["high"] for d in prev)
        avg = sum(d["volume"] for d in prev)/20
        if avg>0 and pivot>0 and b["close"]>pivot and b["volume"]>=1.5*avg:
            signals.append(dict(day=b["date"],kind="break",price=b["close"],
                                pivot=pivot,ratio=round(b["volume"]/avg,2)))
    return sorted(signals, key=lambda x:x["day"]),stage


def classify(events, signals, stage, last):
    # Later disclosures do not erase progress following an earlier active one.
    path = dict(level=1,events=events,signals=[],asof=last["date"])
    if not events:
        return path
    start = events[0]["date"]
    after = [s for s in signals if s["day"]>start]
    path.update(level=2,signals=after)
    acc = next((s for s in after if s["kind"]=="acc"), None)
    if not acc:
        return path
    path["level"]=3
    if not stage or stage["stage"]!=2 or stage["since"]<=start:
        return path
    if not any(s["kind"]=="rise" and s["day"]==stage["since"] for s in after):
        return path
    ready = max(acc["day"],stage["since"])
    breakout = next((s for s in reversed(after) if s["kind"]=="break" and s["day"]>=ready),None)
    if breakout and last["close"]>breakout["pivot"]:
        path.update(level=4,confirmed=breakout["day"])
    return path


def attach(analysis, picks, histories, indexes, now, get, cached):
    feed = collect(picks,cached,now,get)
    analysis["filings"] = feed
    session, week = analysis["session"],analysis["week"]
    friday = holding_weekly.friday(date.fromisoformat(week)).isoformat() if week else None
    for code,pick in picks.items():
        row = analysis["stocks"][code]
        events = sorted((dict(e,no=no) for no,e in feed["events"].items() if e["code"]==code),
                        key=lambda e:(e["date"],e["no"]))
        row["path"] = dict(events=events,level=2 if events else 1,signals=[],missing=True)
        if not events:
            row["path"]["missing"] = False
            continue
        try:
            bars = [b for b in histories[code] if b["date"]<=session]
            idx = list(holding_weekly.candles(indexes[pick["exchange"]],friday).values())
            if not idx or idx[-1]["last"]!=week or not bars or bars[-1]["date"]!=session:
                continue
            signals,stage = milestones(bars,idx,friday,session,events[0]["date"])
            row["path"] = classify(events,signals,stage,bars[-1])
        except (KeyError,ValueError,ArithmeticError,TypeError):
            continue
