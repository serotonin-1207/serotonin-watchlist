"""정이수 공개 글의 쌍바닥 사례를 이용한 국내 일봉 관찰용 근사식."""
import json
import statistics
import time
from pathlib import Path

if __package__:
    from . import weinstein
else:
    import weinstein

ROOT = Path(__file__).resolve().parent
API = "https://m.stock.naver.com/api/stock/"
WINDOW = 60
LIMIT = 100


def find_setup(bars):
    """Use confirmed local lows. Freeze the neckline at the high between the lows."""
    if len(bars) < WINDOW:
        return
    b = bars[-WINDOW:]
    lows = [x["low"] for x in b]
    turns = [j for j in range(3, len(b)-2)
             if lows[j] == min(lows[j-2:j+3]) and lows[j] < lows[j+1]]
    last = b[-1]
    price = last["close"]
    for right in reversed(turns):
        if right < len(b)-18:
            break
        if min(lows[right:]) < lows[right] or price <= lows[right]:
            continue
        for left in reversed(turns):
            if not 6 <= right-left <= 40 or not .97 <= lows[right]/lows[left] <= 1.07:
                continue
            if min(lows[left:right+1]) < min(lows[left], lows[right]):
                continue
            peak = max(range(left+1, right), key=lambda i:b[i]["high"])
            line = b[peak]["high"]
            if min(peak-left, right-peak)<2 or line < max(lows[left], lows[right])*1.04:
                continue
            v1, v2 = (sum(x["volume"] for x in b[j-1:j+2]) for j in (left,right))
            if not v1 or not 0 < v2 <= .8*v1 or not .90 <= price/line <= 1.06:
                continue
            crossed = next((i for i in range(right+1,len(b)) if b[i]["close"]>line),None)
            signal = "돌파 대기"
            multiple = None
            if crossed is not None:
                prior = statistics.mean(x["volume"] for x in b[crossed-20:crossed])
                if not prior or min(x["close"] for x in b[crossed:])<line:
                    continue
                bar = b[crossed]
                multiple = round(bar["volume"]/prior,2)
                if bar["volume"] < 1.3*prior or bar["close"]<=bar["open"]:
                    signal = "돌파 미확인"
                elif crossed==len(b)-1:
                    signal = "거래량 돌파"
                elif last["low"] <= line*1.02 and price>=line:
                    signal = "지지 재확인"
                else:
                    signal = "돌파 유지"
            return dict(state=signal, left=left, right=right, peak=peak, line=line,
                        stop=lows[right], first=lows[left], shrink=round(100*(1-v2/v1),1),
                        multiple=multiple, cross=b[crossed]["date"] if crossed is not None else None,
                        gap=round(100*(price/line-1),2))


def chart(code, info, bars, stamp):
    if len(bars)<WINDOW or any(x["volume"]<=0 or x["low"]<=0 for x in bars[-WINDOW:]):
        return
    setup = find_setup(bars)
    if not setup:
        return
    last = bars[-1]
    turnover = statistics.mean(x["close"]*x["volume"] for x in bars[-20:])
    if turnover < 1_000_000_000:
        return
    days = [dict(time=x["date"],close=x["close"],volume=x["volume"]) for x in bars]
    weeks = weinstein.completed(weinstein.weeks_of(days,"KR"),"KR",stamp)
    stage = weinstein.classify(weeks)
    date = last["date"]
    prev = [x for x in bars if x["date"][:7]<date[:7]]
    year = str(int(date[:4])-1)
    old = [x for x in bars if x["date"][:4]==year]
    high = max(x["high"] for x in old) if len(old)>=220 and bars[0]["date"][:4]<year else None
    return dict(code=code,sector=info[0],name=info[1],price=last["close"],high=high,
                stage=stage and stage["stage"], turnover=round(turnover/1e8,1),
                month=round(100*(last["close"]/prev[-1]["close"]-1),1) if prev else None,
                volume=round(last["volume"]/statistics.mean(x["volume"] for x in bars[-21:-1]),2),
                series=[[x["date"],x["open"],x["high"],x["low"],x["close"],x["volume"]] for x in bars[-WINDOW:]],
                **setup)


def number(value):
    try:
        return float(str(value).replace(",",""))
    except (TypeError,ValueError):
        return None


def financials(data, row, year):
    titles = data["trTitleList"]
    last = str(year-1)+"12"
    est = str(year)+"12"
    types = {x["key"]:x["isConsensus"] for x in titles}
    if types.get(last)!="N" or types.get(est)!="Y":
        return {}
    columns = {x["title"]:x["columns"] for x in data["rowList"]}
    def value(name,key):
        return number(columns.get(name,{}).get(key,{}).get("value"))
    base, forecast, previous = [value("영업이익",k) for k in (last,est,str(year-2)+"12")]
    rev, future = [value("매출액",k) for k in (last,est)]
    if base is None or forecast is None:
        return {}
    labels = []
    if base>0 and forecast >= 2*base and row["high"] and row["price"]<row["high"]:
        labels.append("A")
    if base<0<forecast:
        labels.append("C 흑자전환")
    elif previous and previous>base>=0 and forecast>=previous:
        labels.append("C 회복")
    eps = value("EPS",est)
    return dict(eps=eps,per=round(row["price"]/eps,1) if eps and eps>0 else None,
                types=labels,op=base,opEst=forecast,opPrior=previous,
                opGrowth=round(100*(forecast/base-1),1) if base>0 else None,
                salesGrowth=round(100*(future/rev-1),1) if rev and rev>0 and future is not None else None)


def flow(data, sessions):
    days = {x["bizdate"]:x for x in data}
    dates = [x.replace("-","") for x in sessions[-5:]]
    if len(dates)!=5 or any(d not in days for d in dates):
        return {}
    result = {}
    for key,src in (("foreign","foreignerPureBuyQuant"),("institution","organPureBuyQuant")):
        values = [number(days[d].get(src)) for d in dates]
        if None in values:
            return {}
        result[key] = int(sum(values))
    return dict(result, flowDay=sessions[-1])


def market(bars,stamp):
    days = [dict(time=x["date"],close=x["close"],volume=x["volume"]) for x in bars]
    weeks = weinstein.completed(weinstein.weeks_of(days,"KR"),"KR",stamp)
    if len(weeks)<30 or len(days)<50:
        return None
    return dict(close=days[-1]["close"],week=weeks[-1]["time"],weekClose=weeks[-1]["close"],
                ma30=round(statistics.mean(x["close"] for x in weeks[-30:]),2),
                ma50=round(statistics.mean(x["close"] for x in bars[-50:]),2))


def build_report(histories,bench,stamp,fetch):
    catalog = json.loads((ROOT/"life-seed.json").read_bytes())["KR"]["catalog"]
    date = bench["KOSPI"][-1]["date"]
    if date != bench["KOSDAQ"][-1]["date"]:
        raise ValueError("mismatched closes")
    sessions = [b["date"] for b in bench["KOSPI"]]
    valid = {k:b for k,b in histories.items() if k in catalog and len(b)>=WINDOW and b[-1]["date"]==date}
    if len(valid)<.8*len(catalog):
        raise ValueError("partial quotes")
    patterns = [row for k,b in valid.items() if (row:=chart(k,catalog[k],b,stamp))]
    strength = {"거래량 돌파":0,"지지 재확인":1,"돌파 유지":2,"돌파 대기":3,"돌파 미확인":4}
    patterns.sort(key=lambda x:(strength[x["state"]],-x["turnover"],x["code"]))
    checked = patterns[:LIMIT]
    failures = 0
    queried = 0
    for row in checked:
        if failures>=4:
            break
        try:
            queried += 1
            code = row["code"]
            data = fetch(API+code+"/finance/annual")
            row.update(financials(data["financeInfo"],row,int(date[:4])))
            if row.get("types") or (row.get("opGrowth") or 0)>0:
                raw = fetch(API+code+"/trend?pageSize=12")
                days = sessions if any(x["bizdate"]==date.replace("-","") for x in raw) else sessions[:-1]
                row.update(flow(raw,days))
            failures=0
        except (OSError,ValueError,TypeError,KeyError):
            failures+=1
    if len(checked)>=10 and not any("op" in row for row in checked):
        raise ValueError("no estimates")
    valid_rows = [x for x in checked if x.get("types") or (x.get("opGrowth") or 0)>0]
    valid_rows.sort(key=lambda x:(not x["types"],strength[x["state"]],x["stage"]!=2,
                                   not (x.get("foreign",0)>0 and x.get("institution",0)>0),abs(x["gap"])))
    return dict(date=date,total=len(catalog),valid=len(valid),patterns=len(patterns),
                checked=queried,known=sum("op" in x for x in checked),
                market={k:market(bench[k],stamp) for k in ("KOSPI","KOSDAQ")},
                rows=valid_rows)


def save(out,histories,bench,stamp,get):
    def fetch(url):
        time.sleep(.24)
        return json.loads(get(url,tries=1))
    report = build_report(histories,bench,stamp,fetch)
    (out/"jeong.json").write_text(json.dumps(report,ensure_ascii=False,separators=(",",":")),encoding="utf8")
