/* 원화 금액 표기. 수급·공시는 억원, 시가총액·거래대금은 원 단위로 받는다. */
const KrwAmount = (() => {
  const compact = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
  const integer = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });

  function eok(value, { signed = false, unit = false } = {}) {
    if (!Number.isFinite(value)) return "—";
    const amount = Math.abs(value);
    // 9,999.95억 이상을 반올림하면 표시 단위도 함께 올린다.
    const trillions = Math.round(amount * 10) >= 100_000;
    const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
    return sign + (trillions ? compact.format(amount / 10_000) + "조" : compact.format(amount) + "억") + (unit ? "원" : "");
  }

  const compactWon = (value, options) => eok(Number.isFinite(value) ? value / 100_000_000 : NaN, options);
  function won(value) {
    if (!Number.isFinite(value)) return "—";
    if (Math.abs(value) >= 1e12) return compactWon(value, { unit: true });
    return integer.format(value) + "원";
  }

  return { eok, compactWon, won };
})();
