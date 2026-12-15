"""반도체 지수 ETF의 와인스타인 단계와 다음 단계로 갈 확률 (user 2026-12-15: "soxx과 kodex 반도체 지수를 와인스타인 몇 단계인지도
판별해주고 / 바닥에서 1단계 / 1단계에서 2단계로 갈 확률을 예측해 보자").

    python semi_odds.py semi/odds.json

The stage is weinstein.py's (the same rules as every card: 30-week average of completed weekly closes). The odds are
not a forecast model but a count of the past: every time the index stood where it stands now (same stage, same number
of weeks into it), what happened next. 미국: the PHLX Semiconductor index (^SOX, from 1994; SOXX itself only from 2001
and moves with it) · 한국: KODEX 반도체 itself (from 2006). Samples are small (tens of cases) and overlap nothing else;
semiconductors are an index that has always come back so far, which is survivorship, said on the page.

Run by the pages workflow with the page, so it is current while the PC is off. Sources: Yahoo Finance, Naver.
"""
from __future__ import annotations

import json
import statistics
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import weinstein as W  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
DEEP = -15.0  # "깊은 4단계": the week's close this far (%) or more under the 30-week average [클로드]
HORIZONS = (13, 26, 52)  # weeks: about 3 months, 6 months, a year
UA = {"User-Agent": "Mozilla/5.0"}
MARKETS = dict(
    US=dict(name="SOXX", code="SOXX", history="^SOX", basis="필라델피아 반도체지수(SOX) 1994년부터"),
    KR=dict(name="KODEX 반도체", code="091160", history="091160", basis="KODEX 반도체 2006년부터"),
)


def _get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return json.loads(r.read())


def yahoo_days(symbol):
    j = _get(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.request.quote(symbol)}?period1=0&period2={int(time.time())}&interval=1d")
    res = j["chart"]["result"][0]
    tz = ZoneInfo(res["meta"].get("exchangeTimezoneName") or "America/New_York")
    q = res["indicators"]["quote"][0]
    return [dict(time=datetime.fromtimestamp(t, tz).date().isoformat(), close=float(c), volume=float(v or 0))
            for t, c, v in zip(res.get("timestamp") or [], q.get("close") or [], q.get("volume") or []) if c]


def naver_days(code):
    end = datetime.now(KST).strftime("%Y%m%d") + "2359"
    rows = _get(f"https://api.stock.naver.com/chart/domestic/item/{code}/day?startDateTime=200001010000&endDateTime={end}")
    return [dict(time=f"{x['localDate'][:4]}-{x['localDate'][4:6]}-{x['localDate'][6:8]}", close=float(x["closePrice"]),
                 volume=float(x.get("accumulatedTradingVolume") or 0)) for x in rows if x.get("closePrice")]


def days_of(symbol, region):
    return naver_days(symbol) if region == "KR" else yahoo_days(symbol)


def stages(days, region, now=None):
    """[{week, stage, close, dist}] for every completed week from the first that has a stage."""
    weeks = W.completed(W.weeks_of(days, region), region, now or time.time())
    out = []
    for i in range(W.MA_WEEKS + W.SLOPE_WEEKS, len(weeks) + 1):
        s = W.classify(weeks[:i])
        if s:
            out.append(dict(week=s["week"], stage=s["stage"], close=s["close"], dist=s["dist"]))
    return out


def _pct(flags):
    flags = list(flags)
    return round(100 * sum(flags) / len(flags)) if flags else None


def _median(values):
    values = [v for v in values if v is not None]
    return round(statistics.median(values), 1) if values else None


def _first(seq, k, stage):
    return next((i - k for i in range(k, len(seq)) if seq[i]["stage"] == stage), None)


def cases(seq, stage, age):
    """Each past run of `stage` that lasted at least `age` weeks, seen from its age-th week: what came next."""
    out = []
    starts = [i for i in range(len(seq)) if seq[i]["stage"] == stage and (i == 0 or seq[i - 1]["stage"] != stage)]
    for s in starts:
        k = s + age - 1
        if k >= len(seq) - 1 or any(seq[j]["stage"] != stage for j in range(s, k + 1)):
            continue  # too short, or the run still going now
        t1 = _first(seq, k, 1) if stage == 4 else 0
        t2 = _first(seq, k, 2)
        t4 = _first(seq, k + 1, 4) if stage == 1 else None
        fail = None  # the first stage 1 fell back into 4 before any 2
        if t1 is not None:
            after = next((seq[i]["stage"] for i in range(k + t1, len(seq)) if seq[i]["stage"] != 1), None)
            fail = after == 4 if after else None
        stop = k + t2 if t2 is not None else len(seq)
        low = min(seq[i]["close"] for i in range(k, stop)) / seq[k]["close"] - 1
        out.append(dict(week=seq[s]["week"], dist=seq[k]["dist"], t1=t1, t2=t2, t4=t4, fail=fail, low=round(low * 100, 1)))
    return out


def summary(rows, stage):
    got = dict(n=len(rows))
    if not rows:
        return got
    if stage == 4:
        for h in HORIZONS[:2]:
            got[f"p1_{h}"] = _pct(r["t1"] is not None and r["t1"] <= h for r in rows)
        got["t1"] = _median(r["t1"] for r in rows)
        got["fail"] = _pct(bool(r["fail"]) for r in rows if r["fail"] is not None)
    else:
        got["fail"] = _pct(r["t4"] is not None and (r["t2"] is None or r["t4"] < r["t2"]) for r in rows)
    for h in HORIZONS:
        got[f"p2_{h}"] = _pct(r["t2"] is not None and r["t2"] <= h for r in rows)
    got["t2"] = _median(r["t2"] for r in rows)
    got["low"] = _median(r["low"] for r in rows)
    got["worst"] = min(r["low"] for r in rows)
    return got


def market(key, now=None, fetch=days_of):
    m = MARKETS[key]
    region = key
    days = fetch(m["code"], region)
    stage = W.of_days(days, region, now)
    hist = days if m["history"] == m["code"] else fetch(m["history"], region)
    seq = stages(hist, region, now)
    cur = seq[-1]
    age = next((len(seq) - 1 - i for i in range(len(seq) - 1, -1, -1) if seq[i]["stage"] != cur["stage"]), len(seq)) if seq else 0
    out = dict(name=m["name"], code=m["code"], basis=m["basis"], since=seq[0]["week"] if seq else "",
               stage={k: stage[k] for k in ("stage", "name", "weeks", "since", "week", "close", "ma", "slope", "dist", "live", "price")},
               history=dict(stage=cur["stage"], age=age, dist=cur["dist"]))
    if cur["stage"] in (1, 4):
        rows = cases(seq, cur["stage"], age)
        groups = [dict(label=f"{cur['stage']}단계 {age}주째였던 모든 경우", **summary(rows, cur["stage"]))]
        if cur["stage"] == 4 and cur["dist"] <= DEEP:
            deep = [r for r in rows if r["dist"] <= DEEP]
            groups.append(dict(label=f"그중 지금처럼 30주선 {abs(DEEP):.0f}% 넘게 아래", deep=True, **summary(deep, 4)))
            rows = deep
        out.update(groups=groups, rows=rows[-12:])
    # every stage 1 in the history: how many became 2, how many fell back into 4
    ones = cases(seq, 1, 1)
    out["ones"] = dict(n=len(ones), to2=sum(1 for r in ones if r["t2"] is not None and (r["t4"] is None or r["t2"] < r["t4"])))
    return out


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    dst = Path(argv[0] if argv else "semi/odds.json")
    body = dict(at=datetime.now(KST).strftime("%Y-%m-%d %H:%M"), deep=DEEP)
    for key in MARKETS:
        try:
            body[key] = market(key)
        except Exception as exc:  # one market that cannot be read does not stop the other
            body[key] = dict(error=type(exc).__name__)
    dst.write_text(json.dumps(body, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
