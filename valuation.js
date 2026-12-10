/* Small valuation line shared by the stock pages. The feed URL follows this script. */
const StockValuation = (() => {
  let catalog = {};
  const formatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
  const whole = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
  const positive = (n) => Number.isFinite(n) && n > 0;
  const marketCap = (n) => n >= 1e13 ? whole.format(n / 1e12) + "조원"
    : n >= 1e12 ? (n / 1e12).toFixed(1) + "조원" : whole.format(n / 1e8) + "억원";
  const ratio = (n) => n === "loss" ? "적자" : positive(n) ? formatter.format(n) + "배" : "—";
  const fields = [
    ["per", "PER", "최근 실적 기준 주가수익비율"],
    ["fper", "F-PER", "예상 실적 기준 주가수익비율"],
    ["pbr", "PBR", "주가순자산비율"],
  ];

  function content(cap, metrics) {
    return (positive(cap) ? `<span>시총 <b>${marketCap(cap)}</b></span>` : "")
      + fields.map(([key, label, title]) => `<span title="${title}">${label} <b>${ratio(metrics[key])}</b></span>`).join("");
  }

  function row(market, code, cap, fallback = {}) {
    const id = `${market}:${code}`.replace(/[^A-Za-z0-9:_-]/g, "");
    const metrics = catalog[id] || fallback || {};
    const amount = positive(cap) ? cap : positive(metrics.cap) ? metrics.cap : 0;
    return `<div class="valuation-row" data-valuation="${id}" data-cap="${amount}">${content(amount, metrics)}</div>`;
  }

  const url = new URL("valuation.json", document.currentScript.src);
  fetch(url).then((response) => {
    if (!response.ok) throw new Error(response.status);
    return response.json();
  }).then((data) => {
    catalog = data.rows || {};
    for (const el of document.querySelectorAll("[data-valuation]")) {
      const metrics = catalog[el.dataset.valuation];
      if (metrics) el.innerHTML = content(Number(el.dataset.cap) || metrics.cap, metrics);
    }
  }).catch(() => {});

  return { row };
})();
