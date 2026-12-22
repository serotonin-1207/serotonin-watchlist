"""관심 종목 웹의 실시간 가격: while a market is open, the list's prices every minute into live.json on the `live`
branch (one commit, pushed over the last), which the page reads every five minutes from the raw address.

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
import us_rates  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
ET = ZoneInfo("America/New_York")
EVERY = 60
RUN_LIMIT = 5 * 3600 + 40 * 60   # GitHub stops a job at 6 hours
REBUILD_EVERY = 30 * 60
RATES_EVERY = 10 * 60             # 금리는 천천히 움직인다 (user 2026-12-22 "자주 할 필요는 없어 보이는데")
SOON = 40 * 60                    # keep running when a market opens within this
SESSIONS = dict(KR=(KST, (8, 55), (15, 40)), US=(ET, (9, 25), (16, 10)),
                # US pre-market to after-market: only the ⚡ 스캘핑 stocks' one-minute bars (user 2026-12-11
                # "정규장 말고 초단위 실시간 판정해줘"); prices of the other lists stay regular-session only
                USX=(ET, (4, 0), (20, 5)))


# 코스피200 야간 선물 (user 2026-12-15 "코스피 200 야간 선물이 웹에 보이게 해줘"): KRX 야간 파생시장
# 18:00~다음 날 06:00 (2025-06-09부터 KRX 자체 운영). 네이버에는 주간 선물만 있어 TradingView 공개 시세(20분 지연)를 쓴다.
NIGHT = ((18, 0), (6, 5))
TV_SCAN = "https://scanner.tradingview.com/futures/scan"
TV_NIGHT = "KRX:K2I1!"   # 최근월 연결
TV_COLUMNS = ["close", "change_abs", "open", "high", "low", "volume", "last_bar_update_time", "description"]


def night_open(now):
    """KRX 야간 파생: 평일 저녁 18:00에 열려 다음 날 06:00에 닫힌다 (금요일 밤은 토요일 아침까지)."""
    t = now.astimezone(KST)
    if (t.hour, t.minute) >= NIGHT[0]:
        return t.weekday() < 5
    return (t.hour, t.minute) <= NIGHT[1] and 1 <= t.weekday() <= 5


def in_night(t):
    return t.hour >= NIGHT[0][0] or (t.hour, t.minute) <= NIGHT[1]


def night_futures(post=None):
    """{"price", "base" (주간 종가), "change" %, "open", "high", "low", "vol", "at"} or None while the last trade is
    still the day session's (the first 20 minutes after 18:00: the quote is 20 minutes late)."""
    post = post or (lambda url, body: urllib.request.urlopen(urllib.request.Request(
        url, data=body, headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"}), timeout=20).read())
    j = json.loads(post(TV_SCAN, json.dumps(dict(symbols=dict(tickers=[TV_NIGHT]), columns=TV_COLUMNS)).encode()))
    price, change, open_, high, low, vol, ts, name = j["data"][0]["d"]
    at = datetime.fromtimestamp(ts, KST)
    if not price or not in_night(at):
        return None
    base = price - (change or 0)
    return dict(name=name, price=round(price, 2), base=round(base, 2), change=round((price / base - 1) * 100, 2),
                open=open_, high=high, low=low, vol=int(vol or 0), at=at.isoformat(timespec="seconds"))


def is_open(market, now):
    tz, start, end = SESSIONS[market]
    t = now.astimezone(tz)
    return t.weekday() < 5 and start <= (t.hour, t.minute) <= end


def open_soon(now, within=SOON):
    later = now + timedelta(seconds=within)
    return night_open(now) or night_open(later) or any(is_open(m, now) or is_open(m, later) for m in SESSIONS)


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


MINUTE_PAGES = ("semi", "scalp")  # pages whose stocks also get one-minute bars (minute.json); scalp/ = ⚡ 스캘핑
EXTRA_LISTS = ("scalp/watchlist.json",)  # quoted every minute too, but not on the valuation list (build.LIST_PATHS)


def semi_items():
    """The stocks of semi/ (the semiconductor page) and scalp/ (스캘핑): they also get one-minute bars (minute.json)."""
    out = []
    for page in MINUTE_PAGES:
        try:
            out += json.loads((HERE / page / "watchlist.json").read_text(encoding="utf-8")).get("items") or []
        except OSError:
            pass
    return out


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


def scalp_items():
    """The ⚡ 스캘핑 stocks (scalp/watchlist.json): their true one-minute bars every minute, pre- and after-market too."""
    try:
        return json.loads((HERE / "scalp" / "watchlist.json").read_text(encoding="utf-8")).get("items") or []
    except OSError:
        return []


def last_live(repo):
    """The live.json now on the `live` branch, kept as it is while only the minute bars change (outside the session)."""
    try:
        return json.loads(build.get(f"https://raw.githubusercontent.com/{repo}/live/live.json", {}))
    except Exception:
        return None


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
        if minute and minute.get("opening"):
            (tmp / "opening.json").write_text(json.dumps(minute["opening"], separators=(",", ":")), encoding="utf-8")
            run("add", "opening.json")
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
    """Every page's stocks, once each: live.json serves them all."""
    out, seen = [], set()
    for name in (*build.LIST_PATHS, *EXTRA_LISTS):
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
        return 0
    repo, token = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"]
    started = time.time()
    last_rebuild = last_list = time.time()
    semi, scalp = semi_items(), scalp_items()
    mins, last_fill = minute_backfill(semi), time.time()
    body = None
    previous = last_live(repo) or {}
    nf = previous.get("nf")  # the last night quote stays in live.json for the morning
    rates = previous.get("rates")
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
        if night_open(now) or any(is_open(m, now) for m in SESSIONS):
            q = quotes(items, now)
            night = None
            if night_open(now):
                try:
                    night = night_futures()
                except Exception as exc:
                    print("night futures failed:", type(exc).__name__)
                night = night if night and night != nf else None
                nf = night or nf
            if q and time.time() - last_fill >= 300:  # true bars again (US: real highs and lows) every five minutes
                mins, last_fill = minute_backfill(semi) or mins, time.time()
            if q:
                minute_add(mins, q, semi)
                body = dict(at=now.isoformat(timespec="seconds"), q=q)
            fresh = minute_backfill(scalp) if is_open("USX", now) else {}  # 스캘핑: true bars every minute, 04:00-20:00
            mins.update(fresh)
            due = not rates or time.time() - rates.get("at", 0) >= RATES_EVERY
            if due:
                try:
                    rates = us_rates.collect()
                except Exception as exc:
                    print("US rates snapshot unavailable:", type(exc).__name__)
            if q or fresh or night or (due and rates):
                body = body or last_live(repo) or dict(at=now.isoformat(timespec="seconds"), q={})
                if is_open("US", now):
                    import opening
                    opening_data = opening.collect()
                else:
                    opening_data = {}
                if nf:
                    body["nf"] = nf
                if rates:
                    body["rates"] = rates
                try:
                    push_live(body, repo, token, dict(at=now.isoformat(timespec="seconds"), m=mins, opening=opening_data))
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
