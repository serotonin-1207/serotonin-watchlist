"""Build the public comparison of Korean-listed semiconductor ETFs."""
from __future__ import annotations

import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from math import fsum
from pathlib import Path

from build import KST, get, kr_days, kr_live, weinstein

CATALOG = "https://finance.naver.com/api/sise/etfItemList.nhn"
CHIP_NAMES = re.compile(
    r"반도체|HBM|DRAM|필라델피아|낸드메모리|AI메모리|미국CPU|팹리스|파운드리|"
    r"엔비디아|삼성전자|하이닉스|TSMC|마이크론|브로드컴|AI핵심기판|일본반도체", re.I
)


def funds(catalog):
    """An explicitly semiconductor-focused name or an expressly named chip company."""
    rows = []
    seen = set()
    for entry in catalog:
        code = entry["itemcode"]
        name = entry["itemname"]
        if not CHIP_NAMES.search(name) or code in seen:
            continue
        seen.add(code)
        region = "국내"
        for key in ("한중", "아시아", "글로벌", "일본", "차이나"):
            if key in name:
                region = "중국" if key == "차이나" else key
                break
        else:
            if re.search(r"미국(?!채)|엔비디아|브로드컴|마이크론", name):
                region = "미국"
            elif "TSMC" in name:
                region = "아시아"
        kind = next((key for key in ("인버스", "레버리지", "혼합", "커버드콜") if key in name), "일반")
        theme = next((label for pattern, label in (
            ("전공정", "전공정"), ("후공정|기판", "후공정·기판"),
            ("소부장|핵심공정|핵심장비", "장비·소부장"),
            ("HBM|DRAM|메모리|하이닉스|마이크론", "메모리"),
            ("팹리스|맞춤형|CPU|설계", "설계"),
            ("파운드리|TSMC", "파운드리"),
        ) if re.search(pattern, name, re.I)), "반도체·밸류체인")
        rows.append(dict(code=code, name=name, region=region, kind=kind, theme=theme,
                         cap=entry.get("marketSum", 0), turnover=entry.get("amonut", 0)))
    return rows


def change(price, reference):
    return round(100 * (price / reference - 1), 2)


def evaluate(days, quote, now):
    if not days:
        return {}
    if quote and quote[3] >= days[-1]["time"] and quote[0] > 0:
        price, asof = quote[0], quote[3]
    else:
        price, asof = days[-1]["close"], days[-1]["time"]
        quote = None
    preceding = [d["close"] for d in days if d["time"] < asof]
    pending = asof == now.date().isoformat() and (now.hour, now.minute) < (15, 30)
    result = dict(price=price, asof=asof, live=bool(quote and pending), sessions=len(preceding))
    result["returns"] = {str(n): change(price, preceding[-n]) if len(preceding) >= n else None
                         for n in (1, 5, 20, 60)}
    closed = [d for d in days if not pending or d["time"] < asof]
    for n in (20, 50):
        if len(closed) >= n:
            average = fsum(d["close"] for d in closed[-n:]) / n
            result[f"ma{n}"] = round(average, 2)
            result[f"gap{n}"] = change(price, average)
    if len(preceding) >= 20:
        result["recentHigh"] = round(max(preceding[-20:]), 2)
        result["highGap"] = change(price, result["recentHigh"])
    stage = weinstein.of_days(closed, "KR", now.timestamp(), price)
    if stage:
        result["stage"] = {key: stage[key] for key in ("stage", "name", "ma", "slope", "live", "week")}
    return result


def quote_batches(codes):
    live = {}
    for start in range(0, len(codes), 40):
        try:
            live.update(kr_live(codes[start:start + 40]))
        except (OSError, ValueError, KeyError):
            continue
    return live


def collect(previous=(), now=None, workers=6):
    now = now or datetime.now(KST)
    raw = get(CATALOG, tries=2, timeout=9)
    try:
        catalog_data = json.loads(raw)
    except UnicodeDecodeError:
        catalog_data = json.loads(raw.decode("cp949"))
    catalog = catalog_data["result"]["etfItemList"]
    if len(catalog) < 500:
        raise ValueError("ETF catalog incomplete")
    items = funds(catalog)
    live = quote_batches([x["code"] for x in items])
    old = {r["code"]: r for r in previous if r.get("asof")}

    def fetch(item):
        code = item["code"]
        try:
            values = evaluate(kr_days(code), live.get(code), now)
        except (OSError, ValueError, KeyError, SyntaxError):
            values = {}
        if values:
            return dict(item, **values)
        if code in old:
            return dict(old[code], **item, cached=True)
        return dict(item, unavailable=True)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        rows = list(pool.map(fetch, items))
    return dict(updated=now.isoformat(timespec="seconds"), rows=rows, listed=len(catalog))


def main():
    output = Path(sys.argv[1])
    fallback = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    old = json.loads(fallback.read_text(encoding="utf-8")) if fallback and fallback.is_file() else {}
    try:
        snapshot = collect(old.get("rows", []))
        fresh = sum(not r.get("unavailable") and not r.get("cached") for r in snapshot["rows"])
        if not fresh:
            raise ValueError("No ETF charts available")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        if not old.get("rows"):
            raise
        snapshot = dict(old, fallback=True)
        print(f"Using previous ETF snapshot ({type(exc).__name__}).")
    output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(snapshot['rows'])} semiconductor ETFs -> {output}")


if __name__ == "__main__":
    main()
