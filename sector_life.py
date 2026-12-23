"""All-stock leadership breadth. Each tick is a replay from the last completed close."""
from collections import defaultdict
from math import isfinite
from statistics import median

PHASES = ("탄생", "확산", "성숙", "과열", "쇠퇴")
MIN_GROUP = 5
COVER = .85


def observe(seed, price, volume):
    """Seed = sector, label, prior close, five-day base, SMA19, high20, ADV50."""
    sector, name, prev, five, mean, high, avg = seed
    if not all(isinstance(x,(float,int)) and isfinite(x) and x>0
               for x in (price, prev, five, mean, high, avg, volume)):
        return None
    return (sector, name, price, high, volume/avg, 100*(price/five-1), price>mean, price>prev,prev)


def weakness(old, pool, market):
    """Only earlier breakouts define the leader. Today's winners cannot replace it."""
    seen=old.get("seen",{})
    live=[k for k in seen if k in pool]
    if (old.get("age",0)<2 or len(live)<3 or len(live)<COVER*len(seen)
            or old.get("decay",0)>=2 or any(len(x)<9 for x in pool.values())):
        return None
    lead=max(live,key=lambda k:(pool[k][8]/seen[k],k))
    changes={k:100*(r[2]/r[8]-1) for k,r in pool.items()}
    peers=[v for k,v in changes.items() if k!=lead]
    mid=median(peers)
    return dict(code=lead,label=pool[lead][1],move=round(changes[lead],2),
                gap=round(changes[lead]-mid,2),mid=round(mid,2),relative=round(mid-market,2),
                down=sum(x<0 for x in peers),peers=len(peers),above=pool[lead][6],
                heavy=sum(changes[k]<=-3 and r[4]>=1.5 for k,r in pool.items()),
                failed=sum(pool[k][2]<seen[k] for k in live),tested=len(live))


def fade_level(card):
    w=card.get("watch")
    if not w or w["down"] < .60*w["peers"] or w["relative"]>-.5:
        return 0
    damaged=w["failed"]>=.35*w["tested"] or card["above"]<.6*card["n"]
    if not damaged and w["gap"]<3:
        return 0
    return 2 if card["phase"]=="쇠퇴" else 1


def classify(day, rows, prior, expected=None):
    # Never use a live tick as the previous session. A temporary crossing can vanish.
    groups = defaultdict(dict)
    for code, r in rows.items():
        if r and r[0] and r[0] != "기타":
            groups[r[0]][code] = r
    center = median(r[5] for r in rows.values() if r) if any(rows.values()) else 0
    daily=[100*(r[2]/r[8]-1) for r in rows.values() if r and len(r)>8]
    market=median(daily) if daily else 0
    states, cards = {}, []
    for name in sorted(set(groups) | set(expected or {}) | set(prior)):
        pool = groups[name]
        size = len(pool)
        total = (expected or {}).get(name,size)
        old = prior.get(name,{})
        if size < MIN_GROUP or size < total*COVER:
            if old:
                states[name] = old
            cards.append(dict(name=name,n=size,total=total,phase="자료 부족" if total>=MIN_GROUP else "소수 표본"))
            continue
        rs = median(x[5] for x in pool.values())-center
        above = sum(x[6] for x in pool.values())
        up = sum(x[7] for x in pool.values())
        hits = {k:r[3] for k,r in pool.items() if r[2]>r[3] and r[4]>=1.30}
        trigger = (len(hits)>=2 and len(hits)>=total*.05 and up>=size*.5
                   and (rs>=0 or len(hits)>=total*.15))
        if old.get("decay",0)>=5 or (old.get("decay",0)>=2 and trigger and above>=size*.60):
            old = {}
        card = dict(name=name,n=size,total=total,rs=round(rs,2),above=above,up=up,
                    hits=len(hits),phase="대기",age=0,count=0,fresh=0,leaders=[])
        cards.append(card)
        if not old and not trigger:
            continue
        seen = dict(old.get("seen",{}))
        new = hits.keys()-seen.keys()
        for k in new:
            seen[k] = hits[k]
        active = seen.keys() & pool.keys()
        held = sum(pool[k][2]>=seen[k] for k in active)
        n = len(active)
        age = old.get("age",0)+1
        quiet = 0 if new else old.get("quiet",0)+1
        weak = (above/size < .40 and rs<0) or (n>=2 and held*2<n and rs<0)
        bad = old.get("bad",0)+1 if weak else 0
        prev = old.get("phase")
        # Once every member has broken out, zero new names is inevitable.
        # Require price deterioration as well before downgrading the cycle.
        eroding = above < .60*size or (n>=2 and held < .60*n)
        if prev=="쇠퇴" or bad>=2 or (eroding and quiet>=10 and (rs<0 or quiet>=20)):
            phase="쇠퇴"
        elif n>=total*.8 or prev=="과열":
            phase="과열"
        elif n>=total*.6 or age>=10 or prev=="성숙":
            phase="성숙"
        elif age>1 and (n>old.get("initial",n) or prev=="확산"):
            phase="확산"
        else:
            phase="탄생"
        start = old.get("start",day)
        states[name]=dict(start=start,age=age,phase=phase,seen=seen,quiet=quiet,bad=bad,
                          initial=old.get("initial",n),decay=old.get("decay",0)+1 if phase=="쇠퇴" else 0)
        leaders = sorted(active,key=lambda k:(k not in new,k not in hits,-pool[k][5],k))[:3]
        watch=weakness(old,pool,market)
        if watch:
            card["watch"]=watch
        card.update(phase=phase,age=age,start=start,count=n,fresh=len(new),held=held,quiet=quiet,
                    leaders=[dict(code=k,name=pool[k][1],new=k in new,held=pool[k][2]>=seen[k])
                             for k in leaders])
        level=fade_level(card)
        if level:
            card["fade"]=dict(level=level,members=sorted(pool))
    cards.sort(key=lambda c:(PHASES.index(c["phase"]) if c["phase"] in PHASES else 5,
                             -c.get("fresh",0)/max(c["total"],1),-c.get("rs",-1000),c["name"]))
    return states,cards


def snapshot(m, day, rows, total, cards, at=None, source="마감 일봉"):
    return dict(market=m,date=day,at=at,source=source,valid=sum(bool(r) for r in rows.values()),
                total=total,unclassified=sum(bool(r) and r[0]=="기타" for r in rows.values()),groups=cards)
