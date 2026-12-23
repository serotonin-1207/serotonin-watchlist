"""Public company data only. Keep dated observations on errors, never convert missing to zero."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen

BASE = Path(__file__).resolve().parent / "robot"
FILE = BASE / "observations.json"
N = "https://m.stock.naver.com/api/stock/"
CASH = "https://stockanalysis.com/quote/{}/financials/cash-flow-statement/?p=quarterly"
MARKETS = {"108490":"kosdaq","437730":"kosdaq","389500":"kosdaq","058610":"kosdaq",
           "204320":"krx","011070":"krx","012330":"krx"}


def read(url):
    if url.startswith("https://stockanalysis.com/"):
        import requests
        response = requests.get(url, timeout=8)
        response.raise_for_status()
        return response.text
    with urlopen(Request(url, headers={"User-Agent":"Mozilla/5.0"}), timeout=7) as r:
        return r.read().decode("utf8")


def plain(s):
    return " ".join(unescape(re.sub("<[^>]+>", " ", s)).split())


def num(s):
    return float(str(s).replace(",", ""))


def orders(code, get):
    items = json.loads(get(N+code+"/disclosure?pageSize=50&page=1"))
    if not isinstance(items, list) or not items:
        raise ValueError("No filings")
    rows = []
    for d in items:
        t = d["title"]
        if d["itemCode"] != code or not re.search("공급계약|판매계약|수주|시설투자|유형자산.*(?:취득|양수)|생산시설|증설", t):
            continue
        no = int(d["disclosureId"])
        row = dict(date=d["datetime"][:10], title=t, id=no)
        if "계약" in t:
            try:
                doc = json.loads(get(N+code+"/disclosure/"+str(no)))["disclosure"]
                if int(doc["disclosureId"]) == no:
                    body = plain(doc["contents"])
                    for field, pattern in [
                        ("buyer", r"계약\s*상대방\s+(.{1,70}?)\s+(?:-\s*최근|-\s*주요|4\.)"),
                        ("item", r"공급계약\s*내용\s+(.{1,90}?)\s+2\."),
                        ("prior", r"최근\s*3년간\s*동종계약\s*이행여부\s+(미해당|해당|해당없음)\s")]:
                        m = re.search(pattern, body)
                        if m and m[1] not in ("-", "미공개"):
                            row[field] = m[1]
            except Exception:
                pass
        rows.append(row)
        if len(rows) == 5:
            break
    return {"rows":rows, "count":len(items)}


def flows(code, get):
    rows = json.loads(get(N+code+"/trend?pageSize=10&page=1"))
    obs = []
    for r in sorted(rows, key=lambda x:x["bizdate"], reverse=True)[:5]:
        if r["itemCode"] != code:
            raise ValueError(code)
        obs.append([datetime.strptime(r["bizdate"], "%Y%m%d").date().isoformat(),
                    int(r["foreignerPureBuyQuant"].replace(",", "")), int(r["organPureBuyQuant"].replace(",", ""))])
    if len({r[0] for r in obs}) != 5:
        raise ValueError("Need five dates")
    return {"rows":obs}


def revenue(code, get):
    info = json.loads(get(N+code+"/finance/quarter"))["financeInfo"]
    if info["itemCode"] != code:
        raise ValueError(code)
    rev = next(r["columns"] for r in info["rowList"] if r["title"]=="매출액")
    keys = sorted(t["key"] for t in info["trTitleList"] if t["isConsensus"]=="N")
    key = keys[-1]
    prior = str(int(key)-100)
    now, then = num(rev[key]["value"]), num(rev[prior]["value"])
    return {"period":key, "value":now, "growth":round(100*(now/then-1),1)}


def cash(code, get):
    # Standardized quarterly cash flow, KRW millions -> 억원.
    raw = get(CASH.format(MARKETS[code]+"/"+code))
    if "in millions KRW" not in plain(raw) or code not in raw:
        raise ValueError("Currency, units or code missing")
    rows = {}
    for tr in re.findall(r"<tr\b[^>]*>(.*?)</tr>", raw, re.S):
        cells = [plain(s) for s in re.findall(r"<t[hd]\b[^>]*>(.*?)</t[hd]>", tr, re.S)]
        if cells and cells[0] in ("Fiscal Quarter", "Operating Cash Flow"):
            rows[cells[0]] = cells[1:4]
    values = [[q,round(num(x)/100,1)] for q,x in zip(rows["Fiscal Quarter"],rows["Operating Cash Flow"])
              if re.fullmatch(r"Q[1-4] 20\d\d",q)]
    if len(values)!=3:
        raise ValueError("Quarter mismatch")
    return {"rows":values}


def main():
    data = json.loads(FILE.read_text(encoding="utf8")) if FILE.exists() else {}
    stamp = datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m-%d %H:%M")
    def fetch(pair):
        code, fn = pair
        try:
            return code,fn.__name__,dict(fn(code,read),checked=stamp)
        except Exception as exc:
            print(code,fn.__name__,type(exc).__name__)
            return code,fn.__name__,None
    with ThreadPoolExecutor(max_workers=4) as pool:
        for code,k,v in pool.map(fetch, [(c,f) for c in MARKETS for f in [flows,revenue,cash,orders]]):
            out = data.setdefault(code,{})
            if v is None:
                out.setdefault(k,{})["late"] = True
            else:
                out[k] = v
    FILE.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2)+"\n", encoding="utf8")


if __name__ == "__main__":
    main()
