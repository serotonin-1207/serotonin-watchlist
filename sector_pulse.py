"""Close refresh reuses search bars. Live checks only update a temporary view."""
import json
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path
import time
import urllib.request
from zoneinfo import ZoneInfo

if __package__:
    from . import sector_life as engine
else:
    import sector_life as engine

HERE=Path(__file__).resolve().parent
REPO="serotonin-1207/serotonin-watchlist"
RAW=f"https://raw.githubusercontent.com/{REPO}"
ZONE={"KR":ZoneInfo("Asia/Seoul"),"US":ZoneInfo("America/New_York")}
HOURS={"KR":(540,930),"US":(570,960)}
INTERVAL=120


def get(url):
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0","Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=12) as r:
        return json.load(r)


def load_seed():
    payload=json.loads((HERE/"life-seed.json").read_bytes())
    try:
        online=get(f"{RAW}/search/life-seed.json?v={int(time.time()//600)}")
        for m in payload:
            if online[m]["date"]>payload[m]["date"]:
                payload[m].update({k:v for k,v in online[m].items() if k!="catalog"})
    except Exception as e:
        print("using bundled sector seed",type(e).__name__,flush=True)
    return payload


def base(g, name, b, i):
    return [g,name,b[i-1]["close"],b[i-5]["close"],sum(x["close"] for x in b[i-19:i])/19,
            max(x["high"] for x in b[i-20:i]),sum(x["volume"] for x in b[i-50:i])/50]


def advance(m, state, bars, days):
    # Rebuild only the missing dates, never increment the age on a second run of the same session.
    catalog=state["catalog"]
    for day in days:
        if day<=state["date"]:continue
        rows,seed={},{}
        for code,b in bars.items():
            if code not in catalog:continue
            i=len(b)-1
            while i>=50 and b[i]["date"]>day:i-=1
            if i<50 or b[i]["date"]!=day:continue
            try:
                x=b[i]
                row=base(*catalog[code],b,i+1)
                if min(row[2:])>0:seed[code]=row
                r=engine.observe(base(*catalog[code],b,i),x["close"],x["volume"])
                if r:rows[code]=r
            except (KeyError,ValueError,TypeError):
                continue
        if len(rows)<engine.COVER*len(state["rows"]):break
        prev=state["prior"]
        groups=Counter(r[0] for r in state["rows"].values() if r[0]!="기타")
        new,cards=engine.classify(day,rows,prev,groups)
        state.update(date=day,rows=seed,prior=new,close=engine.snapshot(m,day,rows,len(catalog),cards))
    return state


def save_close(folder, bars, bench):
    payload=load_seed()
    for m in payload:
        dates=[b["date"] for b in bench["KOSPI" if m=="KR" else "US"]]
        advance(m,payload[m],bars[m],dates)
    (folder/"life-seed.json").write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    (folder/"sector-life.json").write_text(json.dumps({m:v["close"] for m,v in payload.items()},
                                            ensure_ascii=False,separators=(",",":")),encoding="utf8")


def number(v):
    return float(str(v or 0).replace(",","").replace("$","").replace("+",""))


def naver(exchange,page):
    path=("m.stock.naver.com/api/stocks/marketValue/"+exchange if exchange in ("KOSPI","KOSDAQ")
          else "api.stock.naver.com/stock/exchange/"+exchange+"/marketValue")
    return get(f"https://{path}?page={page}&pageSize=100")


def kr_quotes(day):
    out={}
    for board in ("KOSPI","KOSDAQ"):
        for page in range(1,45):
            data=naver(board,page)
            for x in data.get("stocks",[]):
                if (x.get("localTradedAt") or "")[:10]!=day or x.get("marketStatus")!="OPEN":continue
                p=number(x["closePriceRaw"])
                out[x["itemCode"]]=(p,number(x["accumulatedTradingVolumeRaw"]),p-number(x["compareToPreviousClosePriceRaw"]))
            if page*100>=data["totalCount"]:break
            time.sleep(.12)
    return out


def us_quotes(day):
    # The Nasdaq bulk feed has no guaranteed asOf value. Verify with dated regular prints.
    ref={x["symbolCode"]:number(x["accumulatedTradingVolumeRaw"]) for x in naver("NASDAQ",1)["stocks"]
         if (x.get("localTradedAt") or "")[:10]==day and x.get("marketStatus")=="OPEN"}
    if len(ref)<15:return {}
    out={}
    data=get("https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true")
    for x in data["data"]["rows"]:
        try:
            p=number(x["lastsale"])
            out[x["symbol"].replace(".","-").replace("/","-")]=(p,number(x["volume"]),p-number(x["netchange"]))
        except (KeyError,ValueError,TypeError):continue
    if sum(1 for k,v in ref.items() if k in out and v>0 and .5*v<out[k][1]<1.5*v)<len(ref)*.6:
        return {}
    return out


def delayed(m,now):
    # Only use dated regular-session bars. Show the delay explicitly.
    url="https://scanner.tradingview.com/"+("america" if m=="US" else "korea")+"/scan"
    body={"columns":["name","close","volume","change_abs","time","last_bar_update_time"],
          "filter":[dict(left="type",operation="in_range",right=["stock","dr"]),
                    dict(left="exchange",operation="in_range",right=["NASDAQ","NYSE","AMEX"] if m=="US" else ["KRX"])],
          "range":[0,10000]}
    request=urllib.request.Request(url,json.dumps(body).encode(),headers={"Content-Type":"application/json","User-Agent":"Mozilla/5.0"})
    with urllib.request.urlopen(request,timeout=15) as r:items=json.load(r)["data"]
    out={}
    for item in items:
        code,p,v,change,start,stamp=item["d"]
        if not p or not v or change is None or not start or not stamp:continue
        if datetime.fromtimestamp(start,ZONE[m]).date()!=now.astimezone(ZONE[m]).date():continue
        if not -60<=now.timestamp()-stamp<=2100:continue
        out[code.replace(".","-")]=(p,v,p-change)
    return out


def pulse(m,state,quotes,now):
    day=now.astimezone(ZONE[m]).date().isoformat()
    if day<=state["date"]:return None
    rows={}
    for code,row in state["rows"].items():
        if code not in quotes:continue
        p,v,prev=quotes[code]
        if abs(prev-row[2])>max(.011,row[2]*.002):continue
        obs=engine.observe(row,p,v)
        if obs:rows[code]=obs
    if len(rows)<engine.COVER*len(state["rows"]):return None
    expected=Counter(r[0] for r in state["rows"].values() if r[0]!="기타")
    _,cards=engine.classify(day,rows,state["prior"],expected)
    x=engine.snapshot(m,day,rows,state["universe"],cards,now.isoformat(timespec="seconds"),
                      "네이버" if m=="KR" else "Nasdaq")
    x["base"]=state["date"]
    return x


def in_session(m,now):
    local=now.astimezone(ZONE[m])
    a,b=HOURS[m]
    return local.weekday()<5 and a<=local.hour*60+local.minute<b


def collect(seeds,previous,now):
    payload={}
    for m,state in seeds.items():
        close=state["close"]
        last=previous.get(m) or {}
        payload[m]=last if last.get("date","")>close["date"] else close
        if not in_session(m,now):continue
        try:
            day=now.astimezone(ZONE[m]).date().isoformat()
            try:
                q=(kr_quotes if m=="KR" else us_quotes)(day)
            except Exception as e:
                print(m,"primary quote feed skipped",type(e).__name__,flush=True)
                q={}
            fresh=pulse(m,state,q,now)
            if not fresh:
                q=delayed(m,now)
                fresh=pulse(m,state,q,now)
                if fresh:fresh["source"]="TradingView · 약 "+("20" if m=="KR" else "15")+"분 지연"
            if fresh:payload[m]=fresh
            print(m,day,"quotes",len(q),"valid",fresh and fresh["valid"],flush=True)
        except Exception as exc:
            print(m,"sector tick skipped",type(exc).__name__,flush=True)
    return payload

def from_repo():
    try:
        return get(f"{RAW}/refs/heads/sector-pulse/sector-life.json?v={int(time.time()//60)}")
    except Exception:
        return {}


def publish(folder, payload):
    """One summary file, append-only on a separate branch. No local data or credentials."""
    import subprocess
    def git(*args,check=True):
        return subprocess.run(["git",*args],cwd=folder,text=True,check=check,capture_output=True)
    if not (folder/".git").exists():
        git("init","-q")
        git("config","user.name","sector-pulse")
        git("config","user.email","sector-pulse@users.noreply.github.com")
        git("remote","add","origin","https://github.com/"+REPO+".git")
        if git("ls-remote","--heads","origin","sector-pulse").stdout:
            git("fetch","--depth=1","origin","sector-pulse")
            git("checkout","-q","-b","sector-pulse","FETCH_HEAD")
    (folder/"sector-life.json").write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf8")
    git("add","sector-life.json")
    if git("diff","--cached","--quiet",check=False).returncode:
        git("commit","-qm","Update sector breadth")
    git("push","-q","origin","HEAD:refs/heads/sector-pulse")


def scheduled():
    import tempfile
    start=time.monotonic()
    last_load=-1000
    prior=from_repo()
    with tempfile.TemporaryDirectory() as tmp:
        while time.monotonic()-start < 5*3600+25*60:
            tick=time.monotonic()
            now=datetime.now().astimezone()
            if tick-last_load>600:
                seeds=load_seed()
                last_load=tick
            current=collect(seeds,prior,now)
            if current!=prior:
                publish(Path(tmp),current)
                prior=current
            if not any(in_session(m,now+timedelta(minutes=i)) for m in ZONE for i in (0,10,20)):
                return
            time.sleep(max(5,INTERVAL-(time.monotonic()-tick)))
    # Continue a regular session past the job limit, with the same concurrency lock.
    if any(in_session(m,datetime.now().astimezone()) for m in ZONE):
        import subprocess
        subprocess.run(["gh","workflow","run","sector-pulse.yml","--repo",REPO],check=True)


if __name__=="__main__":
    if "--serve" in __import__("sys").argv:
        scheduled()
    else:
        seeds=load_seed()
        result={m:v["close"] for m,v in seeds.items()}
        (HERE/"sector-life.json").write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")),encoding="utf8")
