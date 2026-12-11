/* 스캘핑 신호를 지난 1분봉으로 점검 (scalp/signals.js와 같은 규칙).
     node scalp/backtest.js bars.json [out.json]
   bars.json: [[epoch s, open, high, low, close, volume], ...] (Yahoo 1분봉, 최근 약 30일까지 받을 수 있음).
   out.json: the table the page shows (scalp/backtest.json). */
const fs = require("fs");
const Scalp = require("./signals.js");

const raw = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const days = Scalp.sessions(raw);
// a day still running (its after-market not over) is left out: only whole days are checked
while (days.length && days[days.length - 1].bars.slice(-1)[0].m < 19 * 60 + 50) days.pop();
const results = Scalp.run(days);
const first = days[0].day, last = days[days.length - 1].day;
const reg = (d) => d.bars.filter((b) => b.s === "reg");
const hold = (() => { const a = reg(days[0])[0].o, b = reg(days[days.length - 1]).slice(-1)[0].c; return (b / a - 1) * 100; })();
const rows = results.map((r) => {
  const s = Scalp.stats(r.trades);
  const why = {};
  r.trades.filter((t) => !t.open).forEach((t) => { why[t.exit.why] = (why[t.exit.why] || 0) + 1; });
  // by the session the trade was bought in: 프리마켓 / 정규장 / 애프터마켓
  const parts = {};
  for (const k of ["pre", "reg", "post"]) {
    const st = Scalp.stats(r.trades.filter((t) => Scalp.part(Scalp.et(t.t).min) === k));
    parts[k] = { n: st.n, win: st.win, avg: st.avg, sum: st.sum };
  }
  return { key: r.key, name: r.name, ...s, pf: s.pf === Infinity ? null : s.pf, perDay: s.n / days.length, why, parts };
});
const out = { code: "SOXL", from: first, to: last, days: days.length, hold, cost: Scalp.P.cost, rows,
  made: new Date().toISOString().slice(0, 10) };
console.log(JSON.stringify(out, null, 1));
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out));
