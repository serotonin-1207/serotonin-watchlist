"""관심 종목 웹의 실시간 가격: while a market is open, the list's prices every minute into live.json on the `live`
branch (one commit, pushed over the last), which the page reads through the GitHub API every minute.

GitHub's schedule is unreliable for a new repository (2026-12-07: the 15-minute rebuild did not run for an hour while
LS was up 7% and the page said 2%), so this runs as one long job: up to RUN_LIMIT, then it starts the next run
itself (workflow_dispatch, which GITHUB_TOKEN may trigger) while a market is open or about to open. The page's
fuller figures (stages, half-year line) are rebuilt every REBUILD_EVERY by starting pages.yml.

    python live.py          (GitHub Actions: GITHUB_TOKEN and GITHUB_REPOSITORY set)
    python live.py --once   one look, printed, nothing pushed
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
ET = ZoneInfo("America/New_York")
EVERY = 60
RUN_LIMIT = 5 * 3600 + 40 * 60   # GitHub stops a job at 6 hours
REBUILD_EVERY = 30 * 60
SOON = 40 * 60                    # keep running when a market opens within this
SESSIONS = dict(KR=(KST, (8, 55), (15, 40)), US=(ET, (9, 25), (16, 10)))


def is_open(market, now):
    tz, start, end = SESSIONS[market]
    t = now.astimezone(tz)
    return t.weekday() < 5 and start <= (t.hour, t.minute) <= end


def open_soon(now, within=SOON):
    return any(is_open(m, now) or is_open(m, now + timedelta(seconds=within)) for m in SESSIONS)


def us_quote(code):
    j = json.loads(build.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{code}", dict(range="1d", interval="5m")))
    meta = j["chart"]["result"][0]["meta"]
    price, prev = meta.get("regularMarketPrice"), meta.get("chartPreviousClose") or meta.get("previousClose")
    if not price or not prev:
        return None
    return [float(price), float(prev), round((price / prev - 1) * 100, 2)]


def quotes(items, now):
    """{"KR:006260": [price, previous close, change %]} for the markets open now."""
    out = {}
    kr = [i["code"] for i in items if i["market"] == "KR"]
    if kr and is_open("KR", now):
        try:
            for code, (price, prev, change, _day) in build.kr_live(kr).items():
                out[f"KR:{code}"] = [price, prev, change]
        except Exception as exc:
            print("kr quotes failed:", type(exc).__name__)
    if is_open("US", now):
        for i in items:
            if i["market"] == "US":
                try:
                    q = us_quote(i["code"])
                except Exception as exc:
                    print("us quote failed:", i["code"], type(exc).__name__)
                    q = None
                if q:
                    out[f"US:{i['code']}"] = q
    return out


def flow_rows(market):
    """다음 금융의 오늘 투자자별 순매수(분 단위, 원)."""
    req = urllib.request.Request(f"https://finance.daum.net/api/investor/{market}/times?details=true&perPage=500",
                                 headers=dict(build.UA, Referer="https://finance.daum.net/domestic/investors"))
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read()).get("data") or []


def flows(old=None, read=flow_rows):
    """수급 for the top of the page: {"KOSPI": {date, time, now: [개인, 외국인, 기관], series: [[time, 개인, 외국인,
    기관]]}} in 억 원, a point every 5 minutes. 거래소(KRX) only: 토스 API's combined figures may be used for one's own
    trading only, so they are never published. A market that cannot be read keeps what it had."""
    keys = ("individualStraightPurchasePrice", "foreignStraightPurchasePrice", "institutionStraightPurchasePrice")
    out = dict(old or {})
    for market in ("KOSPI", "KOSDAQ"):
        try:
            rows = sorted(read(market), key=lambda r: (str(r.get("date"))[:10], str(r.get("time") or str(r.get("date"))[11:16])))
            if not rows:
                continue
            day = str(rows[-1]["date"])[:10]
            points = [[str(r.get("time") or str(r["date"])[11:16])[:5]] + [round(float(r.get(k) or 0) / 1e8) for k in keys]
                      for r in rows if str(r["date"])[:10] == day]
            every5 = {int(p[0][:2]) * 60 // 5 + int(p[0][3:]) // 5: p for p in points}
            out[market] = dict(date=day, time=points[-1][0], now=points[-1][1:], series=[every5[k] for k in sorted(every5)])
        except Exception as exc:
            print("flows failed:", market, type(exc).__name__)
    return out


def semi_items():
    """The stocks of semi/ (the semiconductor page): they also get one-minute bars (minute.json)."""
    try:
        return json.loads((HERE / "semi" / "watchlist.json").read_text(encoding="utf-8")).get("items") or []
    except OSError:
        return []


def minute_backfill(items):
    """{"US:NVDA": [[epoch s, open, high, low, close, volume]...]}: the latest session's one-minute bars."""
    out = {}
    for i in items:
        key = f"{i['market']}:{i['code']}"
        try:
            bars = (build.us_minutes if i["market"] == "US" else build.kr_minutes)(i["code"], 1)
            out[key] = bars
        except Exception as exc:
            print("minute backfill failed:", key, type(exc).__name__)
    return out


def minute_add(mins, q, items):
    """This minute's price of every quoted stock of the page into its last bar (a new bar opens at the last close)."""
    now_min = int(time.time() // 60 * 60)
    for i in items:
        key = f"{i['market']}:{i['code']}"
        if key not in q:
            continue
        p = q[key][0]
        s = mins.setdefault(key, [])
        if s and s[-1][0] == now_min:
            b = s[-1]
            b[2], b[3], b[4] = max(b[2], p), min(b[3], p), p
        elif not s or s[-1][0] < now_min:
            o = s[-1][4] if s else p
            s.append([now_min, o, max(o, p), min(o, p), p, 0])


def push_live(body, repo, token, minute=None):
    """live.json (and minute.json) as the only commit of the `live` branch (force-pushed, so the branch never grows)."""
    tmp = Path(tempfile.mkdtemp(prefix="live_"))
    try:
        (tmp / "live.json").write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        if minute:
            (tmp / "minute.json").write_text(json.dumps(minute, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        run = lambda *a: subprocess.run(["git", *a], cwd=tmp, check=True, capture_output=True)  # noqa: E731
        run("init", "-q")
        run("add", "live.json", *(["minute.json"] if minute else []))
        run("-c", "user.name=live", "-c", "user.email=live@users.noreply.github.com", "commit", "-q", "-m", "live")
        run("push", "-q", "-f", f"https://x-access-token:{token}@github.com/{repo}.git", "HEAD:live")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def dispatch(repo, token, workflow):
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/actions/workflows/{workflow}/dispatches",
                                 data=json.dumps(dict(ref="main")).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    urllib.request.urlopen(req, timeout=20).read()


def listed():
    """Every page's stocks (the main list and semi/), once each: live.json serves them all."""
    out, seen = [], set()
    for name in ("watchlist.json", "semi/watchlist.json"):
        try:
            rows = json.loads((HERE / name).read_text(encoding="utf-8")).get("items") or []
        except OSError:
            continue
        for i in rows:
            if (i["market"], i["code"]) not in seen:
                seen.add((i["market"], i["code"]))
                out.append(i)
    return out


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]
    items = listed()
    if "--once" in argv:
        print(json.dumps(quotes(items, datetime.now(KST)), ensure_ascii=False))
        print(json.dumps({m: dict(f, series=len(f["series"])) for m, f in flows().items()}, ensure_ascii=False))
        return 0
    repo, token = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"]
    started = time.time()
    last_rebuild = last_list = time.time()
    semi = semi_items()
    mins, last_fill = minute_backfill(semi), time.time()
    money = {}  # 수급, kept between looks (in the US session it is the last Korean day's)
    while time.time() - started < RUN_LIMIT:
        now = datetime.now(KST)
        if time.time() - last_list >= 600:  # a list changed on the PC reaches the running job within 10 minutes
            try:
                subprocess.run(["git", "pull", "-q", "--ff-only"], cwd=HERE, check=True, capture_output=True)
                items = listed() or items
            except Exception as exc:
                print("list refresh failed:", type(exc).__name__)
            last_list = time.time()
        if not open_soon(now):
            print("no market open or opening soon: done")
            return 0
        if any(is_open(m, now) for m in SESSIONS):
            q = quotes(items, now)
            if q:
                if time.time() - last_fill >= 300:  # true bars again (US: real highs and lows) every five minutes
                    mins, last_fill = minute_backfill(semi) or mins, time.time()
                minute_add(mins, q, semi)
                money = flows(money)
                try:
                    push_live(dict(at=now.isoformat(timespec="seconds"), q=q, flows=money), repo, token,
                              dict(at=now.isoformat(timespec="seconds"), m=mins))
                except subprocess.CalledProcessError as exc:
                    print("push failed:", exc.returncode)
            if time.time() - last_rebuild >= REBUILD_EVERY:
                try:
                    dispatch(repo, token, "pages.yml")
                except Exception as exc:
                    print("rebuild dispatch failed:", type(exc).__name__)
                last_rebuild = time.time()
        time.sleep(max(5, EVERY - (time.time() - now.timestamp())))
    if open_soon(datetime.now(KST)):
        dispatch(repo, token, "live.yml")  # the next run carries on
        print("handed over to the next run")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
