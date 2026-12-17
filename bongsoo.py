"""Build the public, read-only order-cycle research tab. No broker/phone calls."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import build
import valuation

HERE = Path(__file__).resolve().parent
FOLDER = HERE / 'bongsoo'


def industry(item):
    sector = item['sector']
    if sector in ('조선', '선박 엔진', 'LNG 보냉재'):
        return '조선·엔진'
    if sector == '전력기기':
        return sector
    return '기타 비교'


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
    return dict(item, price=row.get('price'), date=row.get('date'),
                day=row.get('day'), stage=row.get('stage'), risk=row.get('risk'), **ratios)


def main(filings_only=False):
    doc = json.loads((FOLDER/'filings.json').read_text(encoding='utf8'))
    rows, markets, at = doc['rows'], {}, None
    if not filings_only:
        market_file = HERE/'data.json'
        indices = (json.loads(market_file.read_text(encoding='utf8'))['indices'] if market_file.exists()
                   else build.indices(us=lambda code: []))
        markets = {x['code']:market_check(x) for x in indices if x['code'] in ('KOSPI','KOSDAQ')}
        with ThreadPoolExecutor(4) as pool:
            rows = list(pool.map(snapshot, rows))
        at = datetime.now(build.KST).strftime('%Y-%m-%d %H:%M')
    rows = [dict(row, industry=industry(row)) for row in rows]
    data = dict(doc, rows=rows, markets=markets, at=at)
    temporary = FOLDER/'data.js.tmp'
    temporary.write_text('window.orderStudy = ' + json.dumps(data, ensure_ascii=False) + ';\n', encoding='utf8')
    temporary.replace(FOLDER/'data.js')


if __name__ == '__main__':
    main(filings_only='--filings-only' in sys.argv[1:])
