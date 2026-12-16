"""Build the public, read-only order-cycle research tab. No broker/phone calls."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import build
import valuation

HERE = Path(__file__).resolve().parent
FOLDER = HERE / 'bongsoo'


def growing(seq):
    return bool(seq and len(seq) == 3 and all(isinstance(v, (int,float)) for v in seq)
                and 0 < seq[0] < seq[1] < seq[2])


def category(item):
    if not growing(item['balances']):
        return '잔고 둔화'
    if item.get('kind') == '신규 수주' and growing(item.get('orders')) and (item.get('div') or 0) > 0:
        return '우선 연구'
    return '추가 확인'


def market_check(index):
    """Previous final close and confirmed weeks, never reopen on stale FTD."""
    stage = index.get('stage') or {}
    price, ma, slow = index.get('last_close'), stage.get('ma'), index.get('ma50')
    if not price or not ma:
        return '자료 대기'
    if price < ma:
        return '30주선 아래 · 관망'
    if not slow or stage.get('slope') is None:
        return '자료 대기'
    if price < slow or stage['slope'] <= 0:
        return '추세 회복 대기'
    note = index.get('ftd') or {}
    latest = (index.get('days') or [[None]])[-1][0]
    if not latest or note.get('date') != latest:
        return 'FTD 갱신 대기'
    if note.get('state') != 'uptrend' or not note.get('ftd') or len(note.get('dist', [])) >= 4:
        return '시장 확인 대기'
    return '시장 조건 충족 · 개별 검토'


def snapshot(item):
    code = item['code']
    row = build.one({'code':code, 'market':'KR'}, {})
    ratios = valuation.lookup('KR', code, lambda url: build.get(url, tries=1, timeout=5), cap=True)
    return dict(item, group=category(item), price=row.get('price'), date=row.get('date'),
                day=row.get('day'), stage=row.get('stage'), **ratios)


def main():
    doc = json.loads((FOLDER/'filings.json').read_text(encoding='utf8'))
    market_file = HERE/'data.json'
    indices = (json.loads(market_file.read_text(encoding='utf8'))['indices'] if market_file.exists()
               else build.indices(us=lambda code: []))
    markets = {x['code']:market_check(x) for x in indices if x['code'] in ('KOSPI','KOSDAQ')}
    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(snapshot, doc['rows']))
    data = dict(doc, rows=rows, markets=markets, at=datetime.now(build.KST).strftime('%Y-%m-%d %H:%M'))
    (FOLDER/'data.js').write_text('window.orderStudy = ' + json.dumps(data,ensure_ascii=False) + ';\n',encoding='utf8')


if __name__ == '__main__':
    main()
