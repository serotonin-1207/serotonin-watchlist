"""Public DART form readers shared with the mobile notifier. No account access."""
import html
import re

ROOT = "https://dart.fss.or.kr"


def compact(value):
    return re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]*>", " ", value)))


def category(title):
    t = compact(title)
    if re.search("자회사|종속회사|자기주식취득|배당기준일|주주명부|거래계획", t):
        return None
    if re.search("철회|취소|해제|양수결정|취득결정", t):
        return None
    if re.search(r"(?:유형자산|부동산|토지|건물|사옥|토지및건물)(?:의)?(?:처분|매각|양도)(?:결정|계약|공시|$|\))|특수관계인에대한부동산매도", t):
        return "property"
    if "주식소각결정" in t or "자기주식소각결정" in t:
        return "burn"
    if "현금" in t and "배당결정" in t:
        return "div"
    if re.search("대량보유상황보고|특정증권등소유상황보고|최대주주등소유주식변동|최대주주변경보고", t):
        return "gift"
    return None


def parse_page(body, lookup):
    info = re.search(r'pageInfo">\s*\[(\d+)/(\d+)\]\s*\[총\s*([\d,]+)건', body)
    if not info:
        if "조회된 데이터가 없습니다" in body or "검색된 자료가 없습니다" in body:
            return [], 1, 0
        raise ValueError("Unrecognized filing page")
    current, pages, total = [int(x.replace(",", "")) for x in info.groups()]
    results = []
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", body, re.S | re.I):
        link = re.search(r'<a[^>]*id="r_(\d{14})"[^>]*>(.*?)</a>', row, re.S)
        if not link:
            continue
        corp = re.search(r"openCorpInfoNew\('(\d{8})'", row)
        code = lookup.get(corp[1]) if corp else None
        title = compact(link[2])
        clock = re.search(r"\b(\d\d):(\d\d)\b", row)
        results.append(dict(no=link[1], code=code, title=title, kind=category(title),
                            stamp=link[1][:8]+("".join(clock.groups()) if clock else "0000")))
    if total and not results:
        raise ValueError("No receipt numbers")
    return results, current, pages


def document(no, get):
    main = get("/dsaf001/main.do", rcpNo=no)
    # Only the selected receipt and its own document sections, not attachments.
    for node in re.split(r"(?=node\d+\['text'\]\s*=)", main):
        fields = dict(re.findall(r"""node\d+\['(\w+)'\]\s*=\s*"([^"]*)";""", node))
        if fields.get("rcpNo") != no or not re.search("세부변동내역|특정증권등의소유상황|유형자산양도결정", compact(fields.get("text",""))):
            continue
        args = {k:fields[k] for k in ("rcpNo","dcmNo","eleId","offset","length","dtd")}
        break
    else:
        m = re.search(r'viewDoc\("'+no+r'",\s*"(\d+)",\s*"0",\s*"0",\s*"0",\s*"HTML"', main)
        if not m:
            raise ValueError("No matching DART document")
        args = dict(rcpNo=no,dcmNo=m[1],eleId=0,offset=0,length=0,dtd="HTML")
    body = get("/report/viewer.do", **args)
    if len(body)<300 or "<table" not in body.lower():
        raise ValueError("Incomplete DART document")
    return body


def dividend(body, no):
    # For a correction, use the completed form following the before/after table.
    form = compact(body).rsplit("배당구분",1)[-1]
    m = re.search(r"(결산|분기|중간)배당.*?1주당배당금\(원\)보통주(?:식)?([\d,]+(?:\.\d+)?)", form)
    if not m:
        raise ValueError("No common share dividend")
    kind, amount = m[1], float(m[2].replace(",",""))
    date = re.search(r"배당기준일(\d{4})[-.](\d{2})[-.]\d{2}",form)
    board = re.search(r"이사회결의일(?:\(결정일\))?(\d{4})[-.](\d{2})[-.]\d{2}",form)
    year, month = (int(board[1]),int(board[2])) if board else (int(no[:4]),int(no[4:6]))
    if kind=="분기":
        if not date:
            raise ValueError("No quarter for comparison")
        kind += str((int(date[2])-1)//3+1)+"Q"
        year=int(date[1])
    elif kind=="결산":
        year -= int(month<=6)
    return kind, year, amount


def gift_rows(body):
    # Require a dated transaction, not a mention in footnotes or future plans.
    events = set()
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>",body,re.S|re.I):
        cells = [compact(c) for c in re.findall(r"<td\b[^>]*>(.*?)</td>",row,re.S|re.I)]
        if not any(re.match(r"^(?:주식|장외|무상)?(?:증여|수증|증여수취)(?:$|[(/＋+－-]|받|로|에|취득|처분)", c) for c in cells):
            continue
        dates = [re.match(r"(20\d\d)[.년/-](\d{1,2})[.월/-](\d{1,2})",c) for c in cells]
        for d in dates:
            if d and any(re.fullmatch(r"[+-]?[1-9][\d,]*",c) for c in cells):
                events.add("%04d-%02d-%02d" % tuple(map(int,d.groups())))
                break
    return sorted(events)


def property_sale(body):
    """Limit evidence to the disposal object, not collateral or a stated purpose."""
    text = compact(body)
    if re.search(r"(?:자회사|종속회사)인.{1,100}주요경영사항|(?:처분|양도|매각)(?:결정|계약)?(?:의)?(?:취소|철회|해제)", text):
        return False
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", body, re.S | re.I):
        cells = [compact(c) for c in re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", row, re.S | re.I)]
        for i, label in enumerate(cells[:-1]):
            if not re.fullmatch(r"[-\d.]*((처분|양도|매각|매도)(물건|대상|자산|부동산)(명칭|명|구분|의종류)?|자산명|자산구분|대상물|물건명|부동산의종류)",label):
                continue
            obj = "".join(cells[i+1:])
            if (re.search("토지|건물|건축물|부동산|사옥|공장부지|대지|용지|아파트|오피스텔|빌딩|임야", obj)
                    and not re.search("제외|임차권|수익증권|지분증권|이용권|임대차|취소|철회", obj)):
                return True
    return False



def evaluate(row, state, get):
    no, code = row["no"], row["code"]
    base = f"{ROOT}/dsaf001/main.do?rcpNo="
    if row["kind"] == "property":
        if not property_sale(document(no, get)):
            return None
        detail = "부동산 매각 공시 · 처분 대상과 계약 일정을 원문에서 확인하세요"
    elif row["kind"] == "burn":
        detail = "자기주식 소각 결정 공시 · 실행 여부는 원문 확인"
    elif row["kind"] == "div":
        kind, year, amount = dividend(document(no, get), no)
        history = state["dps"]
        key = f"{code}/{kind}/{year}"
        old = history.get(key)
        prior = history.get(f"{code}/{kind}/{year-1}")
        if old and old[1] >= no:
            return None
        history[key] = [amount, no]
        if not prior or amount <= prior[0] or (old and old[0] == amount):
            return None
        detail = (f"배당 확대 · {year}년 {kind} 보통주 1주당\n"
                  f"전년 동기 {prior[0]:,g}원 → {amount:,g}원\n"
                  f"비교 공시 {base}{prior[1]}")
    elif row["kind"] == "gift":
        dates = gift_rows(document(no, get))
        if not dates:
            return None
        detail = "지분 증여·수증 내역 · 변동일 " + ", ".join(dates[:6])
    else:
        return None
    return (f"🔎 깡토 36 · {row['name']} ({code})\n{detail}\n"
            f"{row['title']}\n{base}{no}")
