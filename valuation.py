"""Public valuation ratios shared by the Pages build and the all-stock search."""
import json
import math
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html import unescape
from pathlib import Path
from urllib.parse import quote


def number(value):
    try:
        out = float(str(value).strip().removesuffix("배").removesuffix("원").replace(",", ""))
    except (TypeError, ValueError):
        return None
    return out if math.isfinite(out) else None


def multiples(entries):
    values = {row.get("code"): number(row.get("value")) for row in entries or []}
    result = {key: values.get(field) for key, field in (("per", "per"), ("fper", "cnsPer"), ("pbr", "pbr"))}
    for ratio, earnings in (("per", "eps"), ("fper", "cnsEps")):
        value = result[ratio] if result[ratio] is not None else values.get(earnings)
        if value is not None and value < 0:
            result[ratio] = "loss"
    return {key: value for key, value in result.items() if value == "loss" or (value is not None and value > 0)}


def korean_cap(value):
    units = {"조": 10**12, "억": 10**8, "만": 10**4}
    return sum(round(float(amount.replace(",", "")) * units[unit])
               for amount, unit in re.findall(r"(\d[\d,.]*)\s*([조억만])", str(value))) or None


def stats_ratios(raw):
    """Stock Analysis statistics table, including forward P/E when analysts cover the stock."""
    fields = {"PE Ratio": "per", "Forward PE": "fper", "PB Ratio": "pbr"}
    matches = re.findall(r"<td\b[^>]*>(.*?)</td>\s*(?:<!--.*?-->\s*)*<td\b[^>]*>(.*?)</td>",
                         raw, re.S)
    result = {}
    for label, value in matches:
        key = fields.get(unescape(re.sub(r"<[^>]*>", "", label)).strip())
        if key is None:
            continue
        value = number(unescape(re.sub(r"<[^>]*>", "", value)).strip())
        if value is not None and value > 0:
            result[key] = value
        elif value is not None and value < 0 and key in ("per", "fper"):
            result[key] = "loss"
    return result


def lookup(market, code, fetch, *, cap=False, reuters="", etf=False):
    """One stock's multiples. Missing values stay absent and data outages do not hide price cards."""
    code = str(code).upper()
    try:
        if market == "KR" and re.fullmatch(r"[A-Z0-9]{6}", code):
            info = json.loads(fetch(f"https://m.stock.naver.com/api/stock/{code}/integration"))
            entries = info.get("totalInfos") or []
            result = {} if etf or info.get("stockEndType") == "etf" else multiples(entries)
            if cap:
                raw = next((row.get("value") for row in entries if row.get("code") == "marketValue"), None)
                result["cap"] = korean_cap(raw)
            return result
        if market != "US" or not re.fullmatch(r"[A-Z][A-Z0-9-]{0,9}", code):
            return {}
    except (OSError, ValueError, TypeError, AttributeError):
        return {}

    result = {}
    if not etf:
        try:
            raw = fetch(f"https://stockanalysis.com/stocks/{code.lower()}/statistics/")
            result = stats_ratios(raw.decode("utf-8", "replace"))
        except (OSError, ValueError, TypeError):
            pass
    if cap or (not etf and not result):
        # Use the exchange-qualified identifier when the listing supplies it.
        for candidate in dict.fromkeys((reuters, code + ".O", code, code + ".K", code + ".A")):
            if not candidate:
                continue
            try:
                info = json.loads(fetch(f"https://api.stock.naver.com/stock/{quote(candidate, safe='')}/basic"))
                if (info.get("symbolCode") or "").replace(".", "-") != code:
                    continue
                if cap:
                    result["cap"] = number(info.get("marketValueKrwRaw"))
                if not etf and not info.get("isEtf"):
                    for key, value in multiples(info.get("stockItemTotalInfos")).items():
                        result.setdefault(key, value)
                break
            except (OSError, ValueError, TypeError, AttributeError):
                continue
    return result


def main():
    import build

    base = Path(__file__).resolve().parent
    items = {(x["market"], x["code"]) for path in build.LIST_PATHS
             for x in json.loads((base / path).read_text(encoding="utf-8"))["items"]}
    theme_stocks = {(item["market"], item["code"])
                    for route, (_, market) in build.THEME_PAGES.items() if market == "US"
                    for item in json.loads((base / route / "watchlist.json").read_text(encoding="utf-8"))["items"]}
    board = json.loads((base / "lead/data.json").read_text(encoding="utf-8"))
    leaders = {(market, s["code"]) for market, part in board.get("markets", {}).items()
               for group in part["sectors"] for s in group["stocks"]}

    def fetch(url):
        return build.get(url, tries=1, timeout=5)

    def one(symbol):
        market, code = symbol
        return f"{market}:{code}", lookup(market, code, fetch, cap=symbol in caps)

    snapshot = base / "data.json"
    extra = set()
    if snapshot.exists():
        data = json.loads(snapshot.read_text(encoding="utf-8"))
        extra = {(r["market"], r["code"]) for r in data.get("davarsRows", [])}
    caps = leaders | theme_stocks | extra
    with ThreadPoolExecutor(max_workers=8) as pool:
        rows = dict(pool.map(one, sorted(items | leaders | extra)))
    result = dict(at=datetime.now(build.KST).isoformat(timespec="seconds"), rows=rows)
    Path(sys.argv[1]).write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{sum(bool(v) for v in rows.values())}/{len(rows)} stocks with valuation data")


if __name__ == "__main__":
    main()
