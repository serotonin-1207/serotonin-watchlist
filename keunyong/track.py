"""공개된 뷰티 지표만 날짜별로 저장한다. 수집 실패 때 이전 관측값과 확인일을 보존한다."""
from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen

BASE = Path(__file__).resolve().parent
KST = timezone(timedelta(hours=9))
MONTHLY = 'https://www.alt2.co.kr/trade/3304'
QUARTER = 'https://m.stock.naver.com/api/stock/{}/finance/quarter'
WORLD = ('https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=410,251,156,842'
         '&cmdCode=3304&flowCode=X&partnerCode=0&period={}&partner2Code=0&customsCode=C00&motCode=0')


def read(url):
    with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; BeautyResearch/1.0)'}), timeout=15) as res:
        return res.read().decode('utf8')


def number(x):
    try:
        val = float(str(x).replace(',', '').replace('−', '-').strip())
        return val if math.isfinite(val) else None
    except ValueError:
        return None


def quarters(raw, code):
    info = json.loads(raw)['financeInfo']
    if not info:
        return {}
    if info['itemCode'] != code:
        raise ValueError('종목 불일치')
    fields = {r['title']: r['columns'] for r in info['rowList']}
    out = {}
    for cell in info['trTitleList']:
        k = cell['key']
        if cell.get('isConsensus') != 'N' or not re.fullmatch(r'20\d\d(03|06|09|12)', k):
            continue
        sales, op, margin = (number(fields.get(field, {}).get(k, {}).get('value'))
                             for field in ('매출액', '영업이익', '영업이익률'))
        if sales and sales > 0 and op is not None:
            out[k[:4]+'Q'+str(int(k[4:])//3)] = dict(sales=sales, op=op,
                margin=margin if margin is not None else round(100*op/sales, 2))
    return out


def monthly(raw):
    out = {}
    for table in re.findall(r'<table\b[^>]*>(.*?)</table>', raw, re.S):
        rows = [re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', tr, re.S)
                for tr in re.findall(r'<tr\b[^>]*>(.*?)</tr>', table, re.S)]
        if not rows or rows[0][:5] != ['기간', '수출액', '전월 대비', '전년 대비', '수출 중량']:
            continue
        for cells in rows[1:]:
            if len(cells) < 5:
                continue
            m = re.fullmatch(r'(20\d\d)년 (1[0-2]|[1-9])월', cells[0])
            v = re.fullmatch(r'([\d.,]+)(억|백만) 달러', cells[1])
            rate = number(cells[3][:-1]) if cells[3].endswith('%') else None
            tons = number(cells[4][:-1]) if cells[4].endswith('t') else None
            if m and v and rate is not None and tons and tons > 0 and number(v[1]):
                out[f'{m[1]}-{int(m[2]):02d}'] = dict(usd100m=number(v[1])/(1 if v[2]=='억' else 100),
                                                       yoy=rate, tons=tons)
    return out


def annual(raw, year):
    out = {}
    for r in json.loads(raw)['data']:
        v = number(r.get('primaryValue'))
        if (str(r['period']) == str(year) and r['freqCode']=='A' and r['cmdCode']=='3304'
                and r['partnerCode']==0 and r['partner2Code']==0 and r['flowCode']=='X'
                and r['reporterCode'] in (410,251,156,842) and v and v > 0):
            out[str(r['reporterCode'])] = round(v)
    return out


def refresh(data, items, today, fetch=read, pause=time.sleep):
    stamp = today.isoformat()
    failed = []
    def collect(key, dest, url, parse):
        try:
            obs = parse(fetch(url))
            if not obs:
                raise ValueError('관측치 없음')
            dest.update(obs)
            data.setdefault('checked', {})[key] = stamp
        except Exception as exc:
            failed.append(key)
            print(f'::warning::{key} {type(exc).__name__} · 직전 자료 유지')
    collect('trade', data.setdefault('trade', {}), MONTHLY, monthly)
    for item in items:
        if item.get('reference'):
            continue
        code = item['code']
        dest = data.setdefault('firms', {}).setdefault(code, {})
        collect(code, dest, QUARTER.format(code), lambda raw: quarters(raw, code))
        pause(.45)
    # Each preview request may contain only one year. Preserve earlier reporters on staggered releases.
    for y in (today.year-1, today.year-2):
        pause(5)
        collect(str(y), data.setdefault('annual', {}).setdefault(str(y), {}), WORLD.format(y),
                lambda raw: annual(raw, y))
    data.update(attempt=stamp, failed=failed)
    return data


if __name__ == '__main__':
    path = BASE / 'history.json'
    data = json.loads(path.read_text('utf8')) if path.exists() else {}
    items = json.loads((BASE/'watchlist.json').read_text('utf8'))['items']
    refresh(data, items, datetime.now(KST).date())
    print('수출', max(data['trade'], default='없음'), '분기 실적', sum(bool(s) for s in data['firms'].values()),
          '실패', data['failed'])
    path.with_suffix('.tmp').write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True)+'\n','utf8')
    path.with_suffix('.tmp').replace(path)
