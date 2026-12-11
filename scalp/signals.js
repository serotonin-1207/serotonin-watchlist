/* 초단타 스캘핑 신호 (user 2026-12-11: "초 단타 단기 스켈핑 방법에 대해 모바일고 웹으로 만들어줘 가장 유명한 기술과 매수 신호
   매도 신호를 주게 soxl을 대상으로 먼저 해줘").

   One file for the page (scalp/index.html) and for the check on past bars (node scalp/backtest.js): the same rules.
   Bars: [epoch s, open, high, low, close, volume], one minute each. Only the regular session counts (New York
   09:30-16:00): VWAP and the opening range start again each day; the EMAs, RSI, ATR and Bollinger bands run on.

   A signal is read on a finished bar and bought at its close. Each trade then ends at the first of: the stop
   (손절), the target (목표가), the technique's own sell signal, or 15:55 (no position kept overnight). */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.Scalp = make();
})(typeof self !== "undefined" ? self : this, function () {
  // Every number with where it comes from: the technique's usual setting, or 클로드 (chosen here).
  const P = {
    emaFast: 9, emaSlow: 20,        // 9·20 EMA: the usual pair on the 1-minute chart
    bbN: 20, bbK: 2,                // 볼린저 밴드 20·2: John Bollinger's own setting
    rsiN: 7, rsiLow: 25,            // RSI 7 under 25: a faster RSI than Wilder's 14 for 1-minute bars (클로드)
    atrN: 14,                       // ATR 14: Wilder's setting
    vwapTouch: 0.15,                // the bar's low within 0.15% of VWAP counts as a touch (클로드)
    vwapBreak: 0.1,                 // a close 0.1% under VWAP ends a VWAP trade (클로드)
    orMin: 5,                       // opening range = the first 5 minutes (클로드; Crabel's ORB uses the opening range)
    orVol: 1.5,                     // the breakout bar's volume at least 1.5x the last 20 bars' average (클로드)
    stopAtr: 1.0, minStopPct: 0.3,  // stop = 1 ATR under the entry, at least 0.3% (클로드)
    rr: 1.5,                        // target = 1.5 times the risk (클로드)
    lastEntry: 15 * 60 + 45,        // no new entry after 15:45 New York (클로드)
    flat: 15 * 60 + 55,             // everything sold by 15:55 (클로드)
    cost: 0.02,                     // % slippage and fees per side in the past-bar check (클로드)
    fresh: 3,                       // a signal of the last 3 finished bars is "now" (클로드)
  };
  const OPEN = 9 * 60 + 30, CLOSE = 16 * 60;

  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function et(t) {
    const p = {};
    for (const x of fmt.formatToParts(new Date(t * 1000))) p[x.type] = x.value;
    return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
  }

  /** Regular-session bars by New York day: [{day, bars:[{t,o,h,l,c,v,m}]}], oldest first. */
  function sessions(raw) {
    const out = [];
    let cur = null;
    const seen = new Set();
    for (const r of raw.slice().sort((a, b) => a[0] - b[0])) {
      if (seen.has(r[0])) continue;
      seen.add(r[0]);
      const e = et(r[0]);
      if (e.min < OPEN || e.min >= CLOSE) continue;
      if (!cur || cur.day !== e.day) { cur = { day: e.day, bars: [] }; out.push(cur); }
      cur.bars.push({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] || 0, m: e.min });
    }
    return out;
  }

  /** VWAP (per day), 9·20 EMA, RSI, ATR, Bollinger bands on every bar; the opening range on every day. */
  function indicators(days) {
    let e9 = null, e20 = null, prev = null, atr = null, gain = null, loss = null;
    const win = [], a9 = 2 / (P.emaFast + 1), a20 = 2 / (P.emaSlow + 1);
    for (const d of days) {
      let pv = 0, vv = 0;
      for (const b of d.bars) {
        e9 = e9 == null ? b.c : e9 + a9 * (b.c - e9);
        e20 = e20 == null ? b.c : e20 + a20 * (b.c - e20);
        const tr = prev == null ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
        atr = atr == null ? tr : (atr * (P.atrN - 1) + tr) / P.atrN;
        if (prev != null) {
          const ch = b.c - prev, g = Math.max(ch, 0), l = Math.max(-ch, 0);
          gain = gain == null ? g : (gain * (P.rsiN - 1) + g) / P.rsiN;
          loss = loss == null ? l : (loss * (P.rsiN - 1) + l) / P.rsiN;
        }
        b.rsi = gain == null ? 50 : loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
        win.push(b.c);
        if (win.length > P.bbN) win.shift();
        const mean = win.reduce((s, x) => s + x, 0) / win.length;
        const sd = Math.sqrt(win.reduce((s, x) => s + (x - mean) ** 2, 0) / win.length);
        b.mid = mean; b.up = mean + P.bbK * sd; b.lo = mean - P.bbK * sd;
        const tp = (b.h + b.l + b.c) / 3;
        pv += tp * b.v; vv += b.v;
        b.vwap = vv ? pv / vv : (b.vwapPrev ?? tp);
        b.e9 = e9; b.e20 = e20; b.atr = atr;
        prev = b.c;
      }
      // a bar without volume (the page's own running minute) keeps the VWAP of the bar before
      for (let i = 1; i < d.bars.length; i++) if (!d.bars[i].v && d.bars[i - 1].vwap) d.bars[i].vwap = d.bars[i - 1].vwap;
      const or = d.bars.filter((b) => b.m < OPEN + P.orMin);
      d.orH = or.length ? Math.max(...or.map((b) => b.h)) : null;
      d.orL = or.length ? Math.min(...or.map((b) => b.l)) : null;
      d.orDone = d.bars.some((b) => b.m >= OPEN + P.orMin);
    }
    return days;
  }

  function avgVol(d, i, n) {
    const xs = d.bars.slice(Math.max(0, i - n), i).map((b) => b.v).filter((v) => v > 0);
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;
  }
  const pct = (a, b) => (a / b - 1) * 100;

  // The techniques. entry(d, i) on a finished bar; exit(d, i) -> {why, px} or null; hint(d, i) -> the state in words.
  const STRATS = [
    {
      key: "vwap", name: "VWAP 눌림",
      how: "VWAP 위에서 오르던 중 VWAP까지 내려와 닿고 양봉으로 위에서 마감하면 매수. VWAP 아래로 마감하면 매도.",
      entry(d, i) {
        const b = d.bars[i], p = d.bars[i - 1];
        return !!p && p.c > p.vwap && b.l <= b.vwap * (1 + P.vwapTouch / 100) && b.c > b.vwap && b.c > b.o && b.e9 > b.e20;
      },
      exit(d, i) {
        const b = d.bars[i];
        return b.c < b.vwap * (1 - P.vwapBreak / 100) ? { why: "VWAP 아래로 마감", px: b.c } : null;
      },
      hint(d, i) {
        const b = d.bars[i], g = pct(b.c, b.vwap);
        if (g < 0) return `VWAP 아래 ${g.toFixed(2)}% · 위로 올라설 때까지 쉼`;
        return `VWAP 위 +${g.toFixed(2)}%` + (b.e9 > b.e20 ? " · 오름 흐름 · VWAP까지 눌림 기다림" : " · 9 EMA가 20 EMA 아래 · 쉼");
      },
    },
    {
      key: "ema", name: "9·20 EMA 교차",
      how: "1분봉 9 EMA가 20 EMA를 위로 뚫고 가격이 VWAP 위면 매수. 9 EMA가 20 EMA 아래로 내려가면 매도.",
      entry(d, i) {
        const b = d.bars[i], p = d.bars[i - 1];
        return !!p && p.e9 <= p.e20 && b.e9 > b.e20 && b.c > b.vwap;
      },
      exit(d, i) {
        const b = d.bars[i], p = d.bars[i - 1];
        return p && p.e9 >= p.e20 && b.e9 < b.e20 ? { why: "9 EMA가 20 EMA 아래로", px: b.c } : null;
      },
      hint(d, i) {
        const b = d.bars[i], g = pct(b.e9, b.e20);
        return b.e9 > b.e20 ? `9 EMA가 20 EMA 위 (+${g.toFixed(2)}%) · 새 교차 기다림` : `9 EMA가 20 EMA 아래 (${g.toFixed(2)}%) · 위로 교차하면 매수`;
      },
    },
    {
      key: "orb", name: "오프닝 레인지 돌파", once: true,
      how: "장 시작 5분의 고가를 거래량(최근 20분 평균의 1.5배 이상)과 함께 넘어 마감하면 매수 (하루 한 번). 다시 그 고가 아래로 마감하면 매도.",
      entry(d, i) {
        const b = d.bars[i], p = d.bars[i - 1];
        if (!p || b.m < OPEN + P.orMin || d.orH == null) return false;
        const avg = avgVol(d, i, 20);
        return p.c <= d.orH && b.c > d.orH && (!avg || b.v >= P.orVol * avg);
      },
      exit(d, i) {
        const b = d.bars[i];
        return b.c < d.orH ? { why: "레인지 고가 아래로 되돌아옴", px: b.c } : null;
      },
      hint(d, i) {
        if (!d.orDone) return "장 시작 5분 레인지를 만드는 중";
        const b = d.bars[i];
        return `레인지 ${d.orL.toFixed(2)}~${d.orH.toFixed(2)} · 지금 ` + (b.c > d.orH ? `고가 위 +${pct(b.c, d.orH).toFixed(2)}%` : `고가까지 ${pct(d.orH, b.c).toFixed(2)}%`);
      },
    },
    {
      key: "mr", name: "볼린저·RSI 반등",
      how: "볼린저 밴드 아래로 마감하고 RSI(7)가 25 아래였다가, 다음 봉이 양봉으로 밴드 안에 들어오면 매수. 밴드 가운데선에 닿으면 매도.",
      entry(d, i) {
        const b = d.bars[i], p = d.bars[i - 1];
        return !!p && p.c < p.lo && p.rsi < P.rsiLow && b.c > b.lo && b.c > b.o;
      },
      exit(d, i) {
        const b = d.bars[i];
        return b.h >= b.mid ? { why: "볼린저 가운데선 도달", px: Math.max(b.o, b.mid) } : null;
      },
      hint(d, i) {
        const b = d.bars[i];
        return `RSI(7) ${b.rsi.toFixed(0)} · 아래 밴드까지 ${pct(b.c, b.lo).toFixed(2)}%` + (b.rsi < P.rsiLow ? " · 과매도, 반등 봉 기다림" : "");
      },
    },
  ];

  /** Every technique's trades over the days: [{key, name, how, trades:[{day,t,px,stop,target,exit?,ret?,open?}]}]. */
  function run(days) {
    indicators(days);
    return STRATS.map((s) => {
      const trades = [];
      for (const d of days) {
        let pos = null, used = false;
        for (let i = 1; i < d.bars.length; i++) {
          const b = d.bars[i];
          if (pos) {
            let px = null, why = null;
            if (b.l <= pos.stop) { px = Math.min(b.o, pos.stop); why = "손절"; }
            else if (b.h >= pos.target) { px = Math.max(b.o, pos.target); why = "목표가"; }
            else {
              const x = s.exit(d, i);
              if (x) { px = x.px; why = x.why; }
              else if (b.m >= P.flat) { px = b.c; why = "장 마감 전 정리"; }
            }
            if (why) {
              Object.assign(pos, { exit: { t: b.t, px, why }, ret: pct(px, pos.px) - 2 * P.cost });
              trades.push(pos);
              pos = null;
            }
            continue;
          }
          if (b.m >= P.lastEntry || (s.once && used)) continue;
          if (s.entry(d, i)) {
            const risk = Math.max(b.atr * P.stopAtr, (b.c * P.minStopPct) / 100);
            pos = { day: d.day, t: b.t, px: b.c, stop: b.c - risk, target: b.c + P.rr * risk, i };
            used = true;
          }
        }
        if (pos) { pos.open = true; trades.push(pos); }
      }
      return { key: s.key, name: s.name, how: s.how, trades };
    });
  }

  /** {n, wins, win, avg, sum, pf} of the finished trades. */
  function stats(trades) {
    const done = trades.filter((t) => !t.open);
    const wins = done.filter((t) => t.ret > 0);
    const up = wins.reduce((s, t) => s + t.ret, 0), down = -done.filter((t) => t.ret <= 0).reduce((s, t) => s + t.ret, 0);
    const sum = done.reduce((s, t) => s + t.ret, 0);
    return { n: done.length, wins: wins.length, win: done.length ? (wins.length / done.length) * 100 : null,
      avg: done.length ? sum / done.length : null, sum, pf: down ? up / down : (up ? Infinity : null) };
  }

  /** The last day's state of each technique, for the page: hold / buy now / sell now / wait. */
  function now(days, results) {
    const d = days[days.length - 1];
    if (!d || d.bars.length < 2) return [];
    const last = d.bars.length - 1;
    return STRATS.map((s, k) => {
      const today = results[k].trades.filter((t) => t.day === d.day);
      const open = today.find((t) => t.open);
      const lastTrade = today[today.length - 1];
      const freshIn = open && last - open.i < P.fresh;
      const freshOut = lastTrade && !lastTrade.open && lastTrade.exit &&
        d.bars.findIndex((b) => b.t === lastTrade.exit.t) >= last - P.fresh + 1;
      const state = open ? (freshIn ? "buy" : "hold") : freshOut ? "sell" : "wait";
      return { key: s.key, name: s.name, state, open, last: lastTrade, today, hint: s.hint(d, last) };
    });
  }

  return { P, STRATS, sessions, indicators, run, stats, now, et };
});
