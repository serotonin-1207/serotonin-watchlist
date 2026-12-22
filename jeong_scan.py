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


# 아래 수치와 상태 분류는 원문의 관찰 방법을 근사한 [프로그램 기본값]이다.
AGE = 18
PRE = "둘째 바닥 확인(돌파 전)"
STATES = ("거래량 돌파", "지지 재확인", "돌파 유지", PRE, "돌파 미확인",
          "확인 전 돌파", "이미 많이 오름", "돌파선 이탈", "이탈 후 회복")
VOLUME_FACTOR = 1.3


def _register(b, lows, turns, right):
    """둘째 저점이 확인된 뒤 처음 관찰 범위에 든 날의 짝만 등록한다."""
    choices = []
    for left in reversed(turns):
        if not 6 <= right-left <= 40 or not .97 <= lows[right]/lows[left] <= 1.07:
            continue
        if min(lows[left:right+1]) < min(lows[left], lows[right]):
            continue
        peak = max(range(left+1, right), key=lambda i: b[i]["high"])
        line = b[peak]["high"]
        if min(peak-left, right-peak) < 2 or line < max(lows[left], lows[right])*1.04:
            continue
        v1, v2 = (sum(x["volume"] for x in b[j-1:j+2]) for j in (left, right))
        if v1 and 0 < v2 <= .8*v1:
            choices.append((left, peak, line, round(100*(1-v2/v1), 1)))
    for day in range(right+2, len(b)):
        for left, peak, line, shrink in choices:
            if b[day]["close"] >= line*.90:
                return dict(left=left, right=right, peak=peak, line=line, shrink=shrink,
                            first=lows[left], stop=lows[right], confirmed=b[right+2]["date"],
                            observed=b[day]["date"])


def _track(b, setup):
    """매일 종가로 최초 돌파, 후속 거래량, 이탈을 따로 기록한다."""
    line, right = setup["line"], setup["right"]
    last = b[-1]
    price = last["close"]
    cross = multiple = lost = late = largest = None
    qualified = False
    for i in range(right+1, len(b)):
        bar = b[i]
        if cross is None and bar["close"] <= line:
            continue
        prior = statistics.mean(x["volume"] for x in b[i-20:i])
        ratio = bar["volume"]/prior if prior else None
        strong = ratio is not None and ratio >= VOLUME_FACTOR
        if cross is None:
            cross = bar["date"]
            multiple = round(ratio, 2) if ratio is not None else None
            qualified = cross >= setup["confirmed"] and strong and bar["close"] > bar["open"]
        else:
            if strong:
                prev = b[i-1]["close"]
                event = dict(date=bar["date"], multiple=round(ratio, 2),
                             change=round(100*(bar["close"]/prev-1), 1) if prev else None,
                             above=bar["close"] > line, atLine=bar["close"] == line)
                late = late or event
                if not largest or event["multiple"] > largest["multiple"]:
                    largest = event
            if not lost and bar["close"] < line:
                lost = bar["date"]

    if not cross:
        state = PRE
    elif price < line:
        state = "돌파선 이탈"
    elif price/line > 1.06:
        state = "이미 많이 오름"
    elif lost:
        state = "이탈 후 회복"
    elif cross < setup["confirmed"]:
        state = "확인 전 돌파"
    elif not qualified:
        state = "돌파 미확인"
    elif cross == last["date"]:
        state = "거래량 돌파"
    elif (b[-2]["close"] > line and last["low"] < b[-2]["close"]
          and .98 <= last["low"]/line <= 1.02):
        state = "지지 재확인"
    else:
        state = "돌파 유지"
    return dict(setup, state=state, cross=cross, multiple=multiple, qualified=qualified,
                remaining=AGE-(len(b)-right),
                lost=lost, late=late, largest=largest, gap=round(100*(price/line-1), 2))


def find_setup(bars):
    """시간순으로 각 둘째 저점의 선을 고정하고 이전 돌파가 대기로 덮이지 않게 한다."""
    if len(bars) < WINDOW:
        return
    b = bars[-WINDOW:]
    lows = [x["low"] for x in b]
    # 18일차에 저점 간격 40일이어도 첫 저점 왼쪽 2일을 포함한다.
    turns = [i for i in range(2, len(b)-2)
             if lows[i] == min(lows[i-2:i+3]) and lows[i] < lows[i+1]]
    anchors = []
    for right in turns:
        if right < len(b)-AGE:
            continue
        if min(lows[right:]) < lows[right] or any(x["close"] <= lows[right] for x in b[right+2:]):
            continue
        setup = _register(b, lows, turns, right)
        if setup:
            anchors.append(_track(b, setup))
    if not anchors:
        return
    # 첫 돌파 순으로, 아직 돌파하지 않은 짝끼리는 최초 관찰 순으로 유지한다.
    anchors.sort(key=lambda a: (a["cross"] is None, a["cross"] or a["observed"], a["right"]))
    main, *others = anchors
    main["others"] = others
    return main


def _liquid(bars):
    if len(bars)<WINDOW or any(x["volume"]<=0 or x["low"]<=0 for x in bars[-WINDOW:]):
        return False
    return statistics.mean(x["close"]*x["volume"] for x in bars[-20:]) >= 1_000_000_000


def expired_setup(bars):
    """직전 거래일에 실제로 18일차를 마친 짝만 하루 동안 알린다."""
    if len(bars) <= WINDOW:
        return
    prev = bars[-WINDOW-1:-1]
    if not _liquid(prev):
        return
    prior = find_setup(prev)
    if not prior:
        return
    for pair in [prior, *prior["others"]]:
        if pair["remaining"] == 0:
            return dict(line=pair["line"], lastDate=prev[-1]["date"],
                        rightDate=prev[pair["right"]]["date"], state=pair["state"],
                        primary=pair is prior)


def _priority(row):
    """대표선은 고정하되 다른 짝의 당일 돌파도 실적 조회 순서에 반영한다."""
    if any(a["state"] == "거래량 돌파" for a in row["others"]):
        return STATES.index("거래량 돌파")
    return STATES.index(row["state"])


def chart(code, info, bars, stamp):
    if not _liquid(bars):
        return
    setup = find_setup(bars)
    if not setup:
        return
    last = bars[-1]
    turnover = statistics.mean(x["close"]*x["volume"] for x in bars[-20:])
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
    current = {row["code"]:row for row in patterns}
    expired = []
    for code, bars in valid.items():
        if len(sessions)<2 or bars[-2]["date"] != sessions[-2]:
            continue
        ended = expired_setup(bars)
        if ended:
            active = current.get(code)
            expired.append(dict(ended, code=code, name=catalog[code][1],
                                currentLine=active["line"] if active else None))
    expired.sort(key=lambda x:x["code"])
    patterns.sort(key=lambda x:(_priority(x),-x["turnover"],x["code"]))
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
    valid_rows.sort(key=lambda x:(not x["types"],_priority(x),x["stage"]!=2,
                                   not (x.get("foreign",0)>0 and x.get("institution",0)>0),abs(x["gap"])))
    return dict(version=3,date=date,total=len(catalog),valid=len(valid),patterns=len(patterns),
                expired=expired,
                checked=queried,known=sum("op" in x for x in checked),
                market={k:market(bench[k],stamp) for k in ("KOSPI","KOSDAQ")},
                rows=valid_rows)


def save(out,histories,bench,stamp,get):
    def fetch(url):
        time.sleep(.24)
        return json.loads(get(url,tries=1))
    report = build_report(histories,bench,stamp,fetch)
    (out/"jeong.json").write_text(json.dumps(report,ensure_ascii=False,separators=(",",":")),encoding="utf8")
