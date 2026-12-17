"""스탠 와인스타인의 4단계 (Stan Weinstein, Secrets for Profiting in Bull and Bear Markets) from weekly closes.

User 2026-12-02: "고점에서 많이 내려왔다고 싸다며 사면 안 된다" — a stock in stage 4 is not bought however cheap it
looks; a stock in stage 2 is not avoided however high it is. Shown on the chart screen and on the 직접계좌 holdings,
and told on Telegram when a holding falls into stage 4 or a watched stock moves into stage 2 (trading/stop_guard.py).

The stages, by the 30-week moving average of completed weekly closes:
  1 바닥   the average flattens after a decline, the price swings around it
  2 상승   the average rises and the price is above it
  3 천장   the average flattens after an advance, the price swings around it
  4 하락   the average falls and the price is below it

The book gives no numbers; these are this program's assumptions:
- "rising" / "falling": the average moved more than FLAT_PCT over SLOPE_WEEKS weeks, else "flat".
- Stage 2 ends (→ 3) when the average stops rising or the price closes CONFIRM weeks in a row under it; stage 4 ends
  (→ 1) the same way upside down. Stage 1 or 3 becomes 2 above a rising average and 4 under a falling one.
- The breakout week's volume against the VOL_WEEKS before it is reported, not required.
- Only completed weeks count: the current week's bar joins after Friday's close, so the stage does not flip intraday.
  The one look at the running week is the preview shortly before its last close (stop_guard.stage_preview), said
  to be a preview.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

MA_WEEKS = 30
SLOPE_WEEKS = 4
FLAT_PCT = 1.0
CONFIRM = 2
VOL_WEEKS = 10
VOL_MULT = 1.5
ZONES = dict(KR="Asia/Seoul", US="America/New_York")
CLOSE = dict(KR=(15, 30), US=(16, 0))
NAMES = {1: "바닥", 2: "상승", 3: "천장", 4: "하락"}
HINTS = {
    1: "바닥 다지기 · 30주선 위로 거래량 실린 돌파를 기다리는 구간",
    2: "상승기 · 30주선 위에서 오르는 구간",
    3: "천장권 · 30주선이 평평해져 이탈을 조심할 구간",
    4: "하락기 · 싸 보여도 사지 않는 구간",
}


def weeks_of(days, region):
    """Weekly bars (time = the week's last trading day) from daily ones: [{time, close, volume}]."""
    weeks = {}
    for b in days:
        key = datetime.fromisoformat(str(b["time"])[:10]).date().isocalendar()[:2]
        w = weeks.setdefault(key, dict(time=b["time"], close=b["close"], volume=0))
        w.update(time=b["time"], close=b["close"], volume=w["volume"] + (b.get("volume") or 0))
    return [weeks[k] for k in sorted(weeks)]


def completed(weeks, region, now):
    """The weeks without the one still trading (this week before Friday's close)."""
    if not weeks:
        return weeks
    here = datetime.fromtimestamp(now, ZoneInfo(ZONES.get(region, ZONES["KR"])))
    last = datetime.fromisoformat(str(weeks[-1]["time"])[:10]).date()
    if last.isocalendar()[:2] != here.date().isocalendar()[:2]:
        return weeks
    done = here.weekday() >= 5 or (here.weekday() == 4 and (here.hour, here.minute) >= CLOSE.get(region, CLOSE["KR"]))
    return weeks if done else weeks[:-1]


def classify(weeks):
    """The stage after the last of these weekly bars, or None with fewer than MA_WEEKS + SLOPE_WEEKS of them."""
    closes = [float(w["close"]) for w in weeks]
    vols = [float(w.get("volume") or 0) for w in weeks]
    if len(closes) < MA_WEEKS + SLOPE_WEEKS:
        return None
    ma = [None] * len(closes)
    run = sum(closes[:MA_WEEKS])
    ma[MA_WEEKS - 1] = run / MA_WEEKS
    for i in range(MA_WEEKS, len(closes)):
        run += closes[i] - closes[i - MA_WEEKS]
        ma[i] = run / MA_WEEKS
    stage = since = prev = None
    below = above_run = 0
    breakout = None
    for i in range(MA_WEEKS - 1 + SLOPE_WEEKS, len(closes)):
        slope = (ma[i] / ma[i - SLOPE_WEEKS] - 1) * 100
        up, down = slope > FLAT_PCT, slope < -FLAT_PCT
        over = closes[i] > ma[i]
        below = 0 if over else below + 1
        above_run = above_run + 1 if over else 0
        if stage is None:
            new = 2 if over and up else 4 if not over and down else 3 if slope >= 0 else 1
        elif stage == 2:
            new = 4 if not over and down else 3 if not up or below >= CONFIRM else 2
        elif stage == 4:
            new = 2 if over and up else 1 if not down or above_run >= CONFIRM else 4
        else:
            new = 2 if over and up else 4 if not over and down else stage
        if new != stage:
            if stage is not None:
                prev = stage
            since = i
            if new == 2:
                base = vols[max(0, i - VOL_WEEKS):i]
                avg = sum(base) / len(base) if base else 0
                breakout = dict(week=str(weeks[i]["time"])[:10], ratio=round(vols[i] / avg, 2) if avg else None)
            stage = new
    i = len(closes) - 1
    slope = (ma[i] / ma[i - SLOPE_WEEKS] - 1) * 100
    out = dict(
        stage=stage,
        name=NAMES[stage],
        hint=HINTS[stage],
        prev=prev,
        week=str(weeks[i]["time"])[:10],
        close=closes[i],
        ma=ma[i],
        slope=round(slope, 2),
        dist=round((closes[i] / ma[i] - 1) * 100, 2),
        since=str(weeks[since]["time"])[:10],
        weeks=i - since + 1,
    )
    if stage == 2 and breakout and prev == 1:
        out["breakout"] = dict(breakout, volume_ok=bool(breakout["ratio"] and breakout["ratio"] >= VOL_MULT))
    return out


def of_days(days, region="KR", now=None, price=None):
    """The stage from daily bars ({time, close, volume}), with the latest price against the average as `live`."""
    import time

    now = now or time.time()
    days = [d for d in days or [] if d.get("close")]
    if not days:
        return None
    out = classify(completed(weeks_of(days, region), region, now))
    if out is None:
        return None
    last = float(price or days[-1]["close"])
    out["price"] = last
    out["live"] = round((last / out["ma"] - 1) * 100, 2)
    out["text"] = text(out)
    return out


def of_days_now(weeks, price):
    """The stage as if the week still trading closed at its latest price (the preview before the week's close)."""
    out = classify(weeks)
    if out is None:
        return None
    out["price"] = float(price)
    out["live"] = round((out["price"] / out["ma"] - 1) * 100, 2)
    out["text"] = text(out)
    return out


def text(s):
    """One line: "4단계 · 하락 · 30주선 306,710 (4주 −9.7%) · 주가 선 아래 30.4% · 6주째"."""
    side = "위" if s["live"] >= 0 else "아래"
    return (f"{s['stage']}단계 · {s['name']} · 30주선 4주 {_signed(s['slope'])}% · "
            f"주가 선 {side} {abs(s['live']):.1f}% · {s['weeks']}주째")


def _signed(v):
    return f"{'+' if v >= 0 else '−'}{abs(v):.1f}"


def index_risk(days, region, now):
    """Risk signals for confirmed index bars, plus the next session's intraday thresholds."""
    here = datetime.fromtimestamp(now, ZoneInfo(ZONES[region]))
    today = here.date().isoformat()
    days = [b for b in days if b["time"][:10] < today or
            (b["time"][:10] == today and (here.hour, here.minute) >= CLOSE[region])]
    if len(days) < 50:
        return {}
    last = days[-1]
    weeks = weeks_of(days, region)
    fixed = {"KR": {(1, 1), (3, 1), (5, 1), (5, 5), (6, 6), (8, 15), (10, 3), (10, 9), (12, 25), (12, 31)},
             "US": {(1, 1), (6, 19), (7, 4), (12, 25)}}[region]
    end = date.fromisoformat(weeks[-1]["time"][:10])
    later = [end + timedelta(days=i) for i in range(1, 5 - end.weekday())]
    if end.isocalendar()[:2] == here.date().isocalendar()[:2] and any((d.month, d.day) not in fixed for d in later):
        weeks.pop()

    stage = classify(weeks)

    def low20(window):
        lows = [b.get("low") for b in window]
        return min(lows) if len(lows) == 20 and all(v and v > 0 for v in lows) else None

    def daily(window):
        if len(window) < 50:
            return None
        bar = window[-1]
        ma = sum(b["close"] for b in window[-50:]) / 50
        low = low20(window[-21:-1])
        if low and bar["close"] < min(ma, low):
            return dict(kind="reduce", date=bar["time"][:10], price=bar["close"], ma50=ma, low20=low)
        return None

    flags = []
    if stage and stage["stage"] == 3:
        flags.append(dict(kind="watch", date=stage["since"], price=stage["close"], ma30=stage["ma"],
                          slope=stage["slope"], new=stage["since"] == stage["week"]))
    reduction = daily(days)
    if reduction:
        flags.append(dict(reduction, new=not daily(days[:-1])))
    if stage and stage["close"] < stage["ma"]:
        before = weeks[-31:-1]
        new = len(before) == 30 and before[-1]["close"] >= sum(w["close"] for w in before) / 30
        flags.append(dict(kind="exit", date=stage["week"], price=stage["close"], ma30=stage["ma"], new=new))
    return dict(date=last["time"][:10], close=last["close"], flags=flags,
                low20=low20(days[-20:]), prior49=sum(b["close"] for b in days[-49:]))


def index_risk_text(signal):
    kind = signal["kind"]
    if kind == "reduce":
        return f"비중 축소 · 종가 {signal['price']:,.2f}p · 50일선 {signal['ma50']:,.2f}p · 직전 20거래일 저점 {signal['low20']:,.2f}p 이탈"
    if kind == "exit":
        return f"정리 신호 · 주봉 종가 {signal['price']:,.2f}p < 30주선 {signal['ma30']:,.2f}p"
    return (f"경계 · 와인스타인 3단계 · 주봉 {signal['price']:,.2f}p · "
            f"30주선 {signal['ma30']:,.2f}p (4주 {signal['slope']:+.2f}%)")


def stock_risk(days, region, now):
    """The common index/stock thresholds with a stock's regular-session and closing status."""
    if not days:
        return {}
    local = datetime.fromtimestamp(now, ZoneInfo(ZONES[region]))
    day = local.date().isoformat()
    tm = (local.hour, local.minute)
    ready = (15, 45) if region == "KR" else (16, 15)
    completed = [b for b in days if str(b["time"])[:10] < day or
                 (str(b["time"])[:10] == day and tm >= ready)]
    view = index_risk(completed, region, now)
    if not view:
        return {}
    flags = view["flags"]
    if len(completed) >= 51:
        bar, prev = completed[-1], completed[:-1]
        lows = [b.get("low") for b in prev[-20:]]
        low = bar.get("low")
        close = bar["close"]
        past49 = sum(b["close"] for b in prev[-49:])
        if low and all(v and v > 0 for v in lows) and low < min((past49+low)/50, min(lows)):
            ma50, low20 = (past49+close)/50, min(lows)
            if close >= min(ma50, low20):
                flags.append(dict(kind="recovered", date=view["date"], price=close, ma50=ma50, low20=low20,
                                  ma_recovered=close>=ma50, low_recovered=close>=low20))
    start = (9, 0) if region == "KR" else (9, 30)
    current = days[-1]
    if (local.weekday() < 5 and start <= tm < CLOSE[region]
            and str(current["time"])[:10] == day and view["date"] < day):
        price = current["close"]
        low = min(price, current.get("low") or price)
        ma50 = (view["prior49"]+low)/50
        if view["low20"] and low < min(ma50,view["low20"]):
            flags.append(dict(kind="pending", date=day, price=price, ma50=ma50, low20=view["low20"]))
    return view
