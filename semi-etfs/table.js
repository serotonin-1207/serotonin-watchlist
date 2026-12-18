const byId = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const percent = (value) => Number.isFinite(value) ? `${value > 0 ? "+" : ""}${value.toFixed(2)}%` : "—";
const color = (value) => value > 0 ? "pos" : value < 0 ? "neg" : "";
const quoteLink = (fund) => `https://m.stock.naver.com/domestic/stock/${encodeURIComponent(fund.code)}/total`;
const columns = [
  ["현재가", (fund) => KrwAmount.won(fund.price)],
  ["오늘", (fund) => fund.returns?.["1"], true],
  ["5일", (fund) => fund.returns?.["5"], true],
  ["20일", (fund) => fund.returns?.["20"], true],
  ["60일", (fund) => fund.returns?.["60"], true],
  ["50일선 대비", (fund) => fund.gap50, true],
];

function row(fund) {
  const stage = fund.stage;
  const stageLabel = stage ? `${stage.stage}단계 ${escapeHtml(stage.name)}` : "—";
  const metadata = [fund.code, fund.region, fund.kind, fund.theme].map(escapeHtml).join(" · ");
  const marketCap = fund.cap > 0 ? KrwAmount.eok(fund.cap, { unit: true }) : "—";
  const quoteDate = fund.asof ? `${escapeHtml(fund.asof)} ${fund.cached ? "이전 시세" : fund.live ? "장중" : "종가"}` : "시세 미수신";
  const cells = columns.map(([label, getter, isPercent]) => {
    const value = getter(fund);
    return `<span role="cell" class="num ${isPercent ? color(value) : ""}"><span class="mobile-label">${label}</span>${isPercent ? percent(value) : value}</span>`;
  }).join("");
  return `<div class="row" id="fund-${escapeHtml(fund.code)}" role="row">
    <div role="cell"><a href="${quoteLink(fund)}">${escapeHtml(fund.name)}</a>
      <small>${metadata}</small><small>${marketCap} · ${quoteDate}</small></div>
    ${cells}<span role="cell" class="stage" style="color:var(--s${Number(stage?.stage) || 1})"
      title="${stage ? escapeHtml(stage.week + " 확정 주봉") : "주봉 자료 부족"}">${stageLabel}</span>
  </div>`;
}

function sortValue(fund, key) {
  const value = key.startsWith("r") ? fund.returns?.[key.slice(1)] : fund[key];
  return Number.isFinite(value) ? value : -Infinity;
}

function render(data) {
  const funds = data.rows;
  const timestamp = data.updated?.slice(0, 16).replace("T", " ");
  const dates = funds.map((fund) => fund.asof).filter(Boolean).sort();
  const asof = dates.at(-1);
  byId("updated").textContent = `${data.fallback ? "이전 자료 표시 · " : ""}${funds.length}종목 · 조회 ${timestamp ?? "미확인"} KST`;
  const leaders = [["국내 투자 · 5일", true, "5"], ["국내 투자 · 20일", true, "20"],
    ["해외 투자 · 5일", false, "5"], ["해외 투자 · 20일", false, "20"]];
  byId("leaders").innerHTML = leaders.map(([title, domestic, period]) => {
    const top = funds.filter((fund) => fund.kind === "일반" && (fund.region === "국내") === domestic &&
      !fund.cached && fund.asof === asof && Number.isFinite(fund.returns?.[period]))
      .sort((a, b) => b.returns[period] - a.returns[period])[0];
    return `<div class="panel"><small>${title} · 일반형</small>
      ${top ? `<a href="${quoteLink(top)}">${escapeHtml(top.name)}</a><strong class="${color(top.returns[period])}">${percent(top.returns[period])}</strong>` : "<p>자료 부족</p>"}</div>`;
  }).join("");

  for (const key of ["region", "kind"]) {
    for (const item of [...new Set(funds.map((fund) => fund[key]))].sort()) {
      byId(key).add(new Option(item, item));
    }
  }
  function draw() {
    const search = byId("query").value.trim().toLowerCase();
    const key = byId("order").value;
    const filtered = funds.filter((fund) =>
      (!byId("region").value || fund.region === byId("region").value) &&
      (!byId("kind").value || fund.kind === byId("kind").value) &&
      `${fund.name} ${fund.code} ${fund.theme}`.toLowerCase().includes(search))
      .sort((a, b) => sortValue(b, key) - sortValue(a, key) || a.name.localeCompare(b.name, "ko"));
    byId("count").textContent = `${filtered.length} / ${funds.length}종목`;
    byId("rows").innerHTML = filtered.map(row).join("") || '<p class="muted">일치하는 ETF가 없습니다.</p>';
  }
  byId("query").addEventListener("input", draw);
  ["kind", "region", "order"].forEach((key) => byId(key).addEventListener("change", draw));
  draw();
}

fetch("data.json", { cache: "no-cache" })
  .then((response) => {
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  })
  .then(render)
  .catch(() => { byId("updated").textContent = "ETF 시세를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."; });
