/* Common display for individual stock risk signals. */
(() => {
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => (
    {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function html(risk, market, {price, at, stage} = {}) {
    if (!risk?.date) return stage === 3
      ? '<div class="stock-risk"><strong>경계 · 와인스타인 3단계</strong><span>가격 기준 자료 없음</span></div>'
      : '<div class="stock-risk"><span>위험 신호 계산 자료 없음</span></div>';
    const usd = market === "US" || market === "USD";
    const value = (n) => usd ? "$" + Number(n).toLocaleString("en-US", {minimumFractionDigits:2,maximumFractionDigits:2})
      : Number(n).toLocaleString("ko-KR", {maximumFractionDigits:0}) + "원";
    const flags = [...(risk.flags || [])];
    if (price > 0 && at > 0 && Date.now() - at < 180000 && at <= Date.now() + 5000 && risk.low20 > 0) {
      const fmt = new Intl.DateTimeFormat("sv-SE", {timeZone:usd ? "America/New_York":"Asia/Seoul",
        year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
      const [day, hm] = fmt.format(at).split(" ");
      const weekday = new Date(day + "T00:00:00Z").getUTCDay();
      const ma50 = (risk.prior49 + price) / 50;
      if (weekday > 0 && weekday < 6 && day > risk.date && hm >= (usd ? "09:30" : "09:00")
          && hm < (usd ? "16:00" : "15:30") && price < Math.min(ma50, risk.low20)
          && !flags.some(s => s.kind === "pending" && s.date === day)) {
        flags.push({kind:"pending",date:day,price,ma50,low20:risk.low20});
      }
    }
    const labels = {
      exit: ["정리 신호", s => "주봉 " + value(s.price) + " < 30주선 " + value(s.ma30)],
      reduce: ["비중 축소 검토", s => "종가 " + value(s.price) + " · 50일선 " + value(s.ma50) + " · 20일 저점 " + value(s.low20) + " 이탈"],
      pending: ["장중 예비 경고", s => "50일선 " + value(s.ma50) + " · 20일 저점 " + value(s.low20) + " 이탈 · 마감 대기"],
      watch: ["경계", s => "와인스타인 3단계 · 30주선 " + value(s.ma30)],
      recovered: ["마감 회복", s => s.ma_recovered && s.low_recovered ? "50일선·20일 저점 모두 회복"
        : s.ma_recovered ? "50일선 회복 · 20일 저점 아래" : "20일 저점 회복 · 50일선 아래"]
    };
    const active = Object.keys(labels).flatMap(kind => flags.filter(s => s.kind === kind));
    const lines = active.map(s => {
      const [name, reason] = labels[s.kind];
      return '<div class="stock-risk-row risk-' + s.kind + '"><strong>' + name + '</strong><span>' +
        esc(reason(s)) + '</span><small>' + esc(s.date.slice(5)) + '</small></div>';
    });
    if (!lines.length) lines.push('<div class="stock-risk-row"><span>이탈 신호 없음</span><small>' +
      esc(risk.date.slice(5)) + ' 종가</small></div>');
    return '<div class="stock-risk" aria-label="종목 위험 신호">' + lines.join("") + "</div>";
  }

  window.StockRisk = {html};
})();
