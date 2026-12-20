/* The live quote and FTD snapshot deliberately retain separate timestamps. */
window.Desk = (() => {
  const seen = new Set();
  const guideUrl = window.location?.protocol === "file:"
    ? "https://serotonin-1207.github.io/serotonin-watchlist/guide/"
    : "guide/";
  function ftd(x,date,price) {
    const f=x.ftd, level=f?.low?.price;
    if (!level || !price) return f;
    const gap=(price/level-1)*100;
    const distance=gap===0?"저점과 동일":"저점보다 "+Math.abs(gap).toFixed(2)+"% "+(gap>0?"위":"아래");
    if (!(f.state==="uptrend" || f.rally_day>0)) return {...f,distance};
    const start=f.day1 || f.low.date, id=[x.code,start,level].join(":");
    if ((date>start && price<level) || (x.lows||[]).some(([day,low])=>day>start && low>0 && low<level)) {
      seen.add(id);
      try {sessionStorage.setItem("ftd:"+id,"1")} catch {}
    }
    let broken=seen.has(id);
    try {broken ||= sessionStorage.getItem("ftd:"+id)==="1"} catch {}
    return {...f,broken,distance};
  }
  function status(code,date,q,stamp=Date.now()) {
    const kr=/^[0-9][0-9A-Z]{5}$|^KOS/.test(code), tz=kr?"Asia/Seoul":"America/New_York";
    const dt=new Date(stamp), local=dt.toLocaleDateString("sv-SE",{timeZone:tz});
    const hhmm=dt.toLocaleTimeString("en-GB",{timeZone:tz,hour:"2-digit",minute:"2-digit"});
    const weekday=new Date(local+"T12:00Z").getUTCDay()%6!==0;
    const open=weekday && hhmm>=(kr?"09:00":"09:30") && hhmm<(kr?"15:30":"16:00");
    if(open && date===local && q?.open && Math.abs(stamp-q.seen)<180000) return q.time+(kr?" KST":" ET")+" 장중";
    if(open) return q?.time ? q.time+" 지연":"갱신 대기";
    if(date===local && hhmm>=(kr?"15:30":"16:00") && (!q || q.open)) return "최근 관측";
    return date<local?"이전 거래일":"마감";
  }
  const ratio=(a,n)=>n?(100*a/n).toFixed(1)+"%":"—";
  const diff=p=>p?.n?((p.after>p.before?"+":"")+(100*(p.after-p.before)/p.n).toFixed(1)+"%p"):"—";
  function breadth(v) {
    if (!v) return '<div class="breadth">상승 추세 집계 중</div>';
    return `<div class="breadth"><span>2단계 종목 <b>${ratio(v.two,v.valid)}</b> · ${v.two}/${v.valid}</span><span>5거래일 전 대비 ${diff(v[5])}</span></div>`;
  }
  function table(m) {
    const funds=D.sectors?.[m]||[];
    $("breadthTable").innerHTML=`<div class="bt-row bt-head"><span>섹터 · 집계/전체</span><span>현재</span><span>1거래일 전</span><span>5거래일 전</span></div>`+funds.slice().sort((a,b)=>(b.breadth?.two/b.breadth?.valid||0)-(a.breadth?.two/a.breadth?.valid||0)).map(x=>{
      const v=x.breadth;
      if(!v)return `<div class="bt-row"><span>${esc(x.name)}</span><span>대기</span></div>`;
      return `<details><summary class="bt-row"><span>${esc(x.name)}<small>${v.valid}/${v.total}</small></span><span><b>${ratio(v.two,v.valid)}</b><small>${v.two}종목</small></span>${[1,5].map(n=>{const p=v[n];return `<span>${ratio(p?.before,p?.n)}<small class="${tone(p?.after-p?.before)}">${diff(p)}</small></span>`}).join("")}</summary>
      <p>${esc(x.code)} · ${v.date} 기준 · 단계 미확인 ${v.total-v.valid}종목<br>${[1,5].map(n=>{const p=v[n];return p?.n?`${p.date} 대비 공통 ${p.n}종목 중 ${p.before} → ${p.after}종목`:"비교 가능한 종목 없음"}).join("<br>")}</p></details>`;
    }).join("");
    document.querySelectorAll("[data-fund]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.fund===m)));
  }
  function levels(r) {
    const resistance=r.canslim?.pivot || r.kk?.pivot || r.referencePivot;
    const pivot=resistance || r.high20, peak=r.pull?.hi60;
    if(!pivot && !peak && !r.searchLabel)return "";
    const val=x=>x?money({...r,price:r.market==="KR"?Math.round(x):x}):"—";
    return `<div class="levels"><span>${r.high20&&!resistance?(r.searchLabel?"직전 20일 고가":"20일 고가"):"돌파 기준가"}<b>${val(pivot)}</b></span><span>눌림 가격대<b>${peak?val(peak*.75)+"~"+val(peak*.85):"—"}</b></span><span>기준가 −8%<b>${val(pivot*.92)}</b></span></div>`;
  }
  const waves={};
  let accumulation={};
  const sectorHistory={};
  const sectorQuotes={KR:new Map(),US:new Map()};
  const marketDays={
    KR:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}),
    US:new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York"})
  };
  const kstStamp=at=>new Date(at+9*3600000).toISOString().slice(5,19).replace("T"," ");
  function prepare(data) {
    accumulation=data.accumulation||{};
    const payment=new Set(["294570","052400","025770","060250","234340","462860","094480","035600","046440","064260","377300","053580"]);
    for(const r of data.rows) {
      if(r.market==="KR" && payment.has(r.code)) r.sector="핀테크·결제";
    }
    for(const m of ["KR","US"]) {
      const all=data.rows.filter(r=>r.market===m && counted(r) && r.date);
      const date=all.reduce((d,r)=>r.date>d?r.date:d,"");
      const unique=new Map();
      for(const r of all) {
        if(r.date!==date || !r.sector || r.sector==="기타" || !Number.isFinite(r.m1) ||
           !Number.isFinite(r.day) || !(r.spark?.at(-6)>0))continue;
        unique.set(r.code,{...r,week:100*(r.price/r.spark.at(-6)-1)});
      }
      const at=Date.parse(data.built_at)||0;
      sectorHistory[m]={date,built:data.built,at,stocks:unique};
      for(const [code,q] of sectorQuotes[m]) {
        if(!unique.has(code)||q.at<=at||q.date<date)sectorQuotes[m].delete(code);
      }
      rankSectors(m);
    }
  }
  function updateSectors(m,ticks) {
    const history=sectorHistory[m],quotes=sectorQuotes[m],now=Date.now();
    if(!history)return false;
    let updated=false;
    for(const {code,price,day,at} of ticks){
      if(!history.stocks.has(code)||!Number.isFinite(at)||Math.abs(now-at)>180000||
          at<=history.at||at<=(quotes.get(code)?.at||0)||!(price>0)||!Number.isFinite(day))continue;
      const date=marketDays[m].format(at);
      if(date<history.date||date<(waves[m]?.date||""))continue;
      quotes.set(code,{price,day,at,date});
      updated=true;
    }
    if(updated)rankSectors(m);
    return updated;
  }
  function rankSectors(m) {
    const h=sectorHistory[m],quotes=sectorQuotes[m];
    const at=Math.max(0,...Array.from(quotes.values(),q=>q.at));
    const date=at?marketDays[m].format(at):h.date;
    const tradingDayChanged=date>h.date;
    const rows=Array.from(h.stocks.values(),r=>{
      const q=quotes.get(r.code);
      if(!tradingDayChanged && q?.date!==date)return r;
      const price=q?.date===date?q.price:r.price;
      const day=q?.date===date?q.day:0;
      const m1Base=r.spark.at(tradingDayChanged?-21:-22);
      const weekBase=r.spark.at(tradingDayChanged?-5:-6);
      const oldHigh=Number.isFinite(r.from_hi)?r.price/(1+r.from_hi/100):null;
      return {...r,price,day,m1:m1Base>0?100*(price/m1Base-1):r.m1,
        week:100*(price/weekBase-1),from_hi:oldHigh?100*(price/Math.max(price,oldHigh)-1):null};
    }).filter(counted);
    const ranked=[];
    for(const g of sectorList(rows)) {
      const {name,rows,n,m1,day}=g;
      if(n<5) continue;
      const two=rows.filter(r=>r.stage?.stage===2).length;
      const high=rows.filter(r=>Number.isFinite(r.from_hi)&&r.from_hi>=-10).length;
      const up=rows.filter(r=>r.day>0).length;
      const week=median(rows.map(r=>r.week));
      const leader=m1>=10 && two/n>=0.4 && high/n>=1/3;
      const rising=week>=5 && up/n>=0.6 && rows.filter(r=>r.week>0).length/n>=0.6;
      if(!leader && !rising)continue;
      const tag=leader ? (day<0?"주도 · 조정":week<0&&day>0?"주도 · 반등":"주도") : "부상";
      const names=rows.slice().sort((a,b)=>leader?
        Number(b.stage?.stage===2)-Number(a.stage?.stage===2)||b.m1-a.m1:b.week-a.week)
        .slice(0,2).map(r=>m==="US"?r.code:r.name).join(" · ");
      ranked.push({name,n,two,up,week,m1,day,leader,tag,names});
    }
    const leads=ranked.filter(x=>x.leader).sort((a,b)=>b.m1-a.m1);
    const rising=ranked.filter(x=>!x.leader).sort((a,b)=>b.week-a.week);
    const top=[leads[0],rising[0],leads[1],rising[1],leads[2],rising[2]].filter(Boolean).slice(0,3);
    const stamp=at?`장중 판정 ${kstStamp(at)} KST`:h.built?`판정 자료 ${h.built} KST`:`판정 자료 ${date||"대기"}`;
    waves[m]={date,stamp,ranked:[...leads,...rising],top:top.sort((a,b)=>Number(b.leader)-Number(a.leader))};
  }
  const signalNames={strength:"ETF 강세",breadth:"상승 확산",stage:"2단계 확산"};
  function signalMembers(data,code){
    return [...new Set((data.sector_tops?.KR?.[code]||[]).filter(x=>x.mk==="KR").map(x=>x.code))];
  }
  function signalCodes(data){
    return Object.keys(data.sector_signals?.funds||{}).flatMap(code=>[code,...signalMembers(data,code)]);
  }
  function fundSignals(data,quotes,at=Date.now()){
    const rules=data.sector_signals;
    if(!rules)return [];
    const date=marketDays.KR.format(at);
    const byCode=new Map((data.sectors?.KR||[]).map(f=>[f.code,f]));
    const quote=code=>{
      const q=quotes[code], age=(at-q?.seen)/1000;
      return q?.open && age>=-5 && age<=rules.max_quote_age ? q : null;
    };
    const week=(fund,q)=>{
      const base=fund?.days?.filter(([day])=>day<date).at(-5)?.[1];
      return base>0 && q ? 100*(q.price/base-1) : null;
    };
    const bench=quote(rules.benchmark);
    const benchWeek=week(data.indices?.find(x=>x.code===rules.benchmark),bench);
    return (rules.order||Object.keys(rules.funds)).map(code=>{
      const [sector,label]=rules.funds[code];
      const fund=byCode.get(code), q=quote(code), recent=week(fund,q);
      const members=signalMembers(data,code), valid=members.map(quote).filter(Boolean);
      const up=valid.filter(x=>x.change>0).length, pair=fund?.breadth?.[5];
      const covered=valid.length>=Math.max(rules.minimum,members.length*rules.coverage);
      const active={
        strength:q && bench && recent!==null && benchWeek!==null ? q.change>Math.max(0,bench.change) && recent>Math.max(0,benchWeek) : null,
        breadth:covered ? up/valid.length>=rules.breadth : null,
        stage:pair && pair.n>=rules.stage_minimum ? pair.after-pair.before>=rules.stage_delta && (pair.after-pair.before)/pair.n>=rules.stage_ratio : null
      };
      return {code,sector,label,fund,day:q?.change??null,week:recent,up,valid:valid.length,active,
        seen:Math.max(q?.seen||0,...valid.map(x=>x.seen))};
    });
  }
  function accumulationLinks(m){
    const scan=accumulation[m];
    if(!scan?.groups)return "";
    const groups=scan.groups.filter(x=>x.active);
    const tracking=scan.groups.filter(x=>!x.active && x.hits && ["사이버 보안","바이오·제약"].includes(x.name));
    const href=name=>"watch/?"+new URLSearchParams({market:m,acc:name})+"#s="+encodeURIComponent("다바스 매집 탐지");
    return `<section class="dnSignals">
      <a href="${href("")}"><b>다바스 매집 후보</b><small>${esc(scan.date)} 주봉 ›</small></a>
      ${groups.map(g=>`<a href="${esc(href(g.name))}"><span>${esc(g.name)} <b>${g.hits}/${g.n}</b></span><small>${esc(g.since.slice(5))}부터 ›</small></a>`).join("") || "<small>동반 신호 없음</small>"}
      ${tracking.map(g=>`<a href="${esc(href(g.name))}"><span>${esc(g.name)} ${g.hits}/${g.n}</span><small>개별 후보 · 확산 전 ›</small></a>`).join("")}
      <small>조건 충족 / 분석 종목 · 기관 매수 미확인</small></section>`;
  }
  function showAccumulation(m,visible,renderChart){
    const panel=$("dnResearch");
    if(!panel)return;
    panel.hidden=!visible;
    if(!visible)return;
    const scan=accumulation[m];
    if(!scan?.groups){panel.textContent="매집 분석 자료 대기";return;}
    const requested=new URLSearchParams(location.search).get("acc");
    const selected=scan.groups.find(g=>g.name===requested)?.name || scan.groups.find(g=>g.picks.length)?.name;
    const link=code=>m==="KR"?"https://stock.naver.com/domestic/stock/"+encodeURIComponent(code)+"/chart":"https://finance.yahoo.com/quote/"+encodeURIComponent(code)+"/chart/";
    const group=g=>`<details ${selected===g.name?"open":""}>
      <summary><b>${esc(g.name)}</b> · ${g.hits}/${g.n}종목 <span>${g.active?esc(g.since.slice(5))+"부터 동반 신호":"확산 전"}</span></summary>
      <p>4주 중앙값 ${pct(g.r4)} · 12주 ${pct(g.r12)} · 20일선 대비 +20% 이상 ${g.hits-g.early}종목</p>
      <div class="dnGrid dnPicks">${g.picks.map(x=>`<a target="_blank" rel="noopener" href="${link(x.code)}">
        <div class="dnName"><b>${esc(x.name)}</b> <small>${m==="KR"?esc(x.code)+" ":""}↗</small> ${x.extended?"<strong>과열</strong>":""}</div>
        ${renderChart?.(x.chart)||""}
        <span>상승 거래량 급증 ${x.bursts}회 · 최근 ${x.multiple}배</span>
        <span>4주 지수 대비 ${x.rs}%p · 20일선 ${pct(x.gap)}</span>
      </a>`).join("")||"<span>해당 종목 없음</span>"}</div></details>`;
    panel.innerHTML=`<h2>다바스 매집 탐지</h2>
      <p>${esc(scan.date)} 마감 기준 · ${scan.total.toLocaleString()}종목 분석 · 매수 신호와 별도</p>
      <p>실선은 종가, 점선은 150일선입니다. 아래 막대는 주간 거래량이며 <b style="color:var(--accent)">강조색</b>은 최근 8주 중 상승 거래량이 급증한 주입니다. 종목을 누르면 상세 차트가 열립니다.</p>
      <details class="dnHelp"><summary>판정 기준과 한계</summary>
      <p>최근 4주 직전 8주 종가 범위 35% 이내. 최근 8주 중 전주보다 종가가 오르고 거래량이 직전 10주 평균의 1.3배 이상인 주가 2회 이상이며 최근 3주에도 발생. 하락 주 평균 거래량은 상승 주의 80% 이하입니다.</p>
      <p>4주 수익률이 양수이고 ${m==="KR"?"코스닥":"나스닥 종합"}보다 강한 종목을 셉니다. 20일 평균 거래대금 ${m==="KR"?"5억원":"500만 달러"} 이상, 분석 가능 5종목 이상인 업종에서 3종목 이상이면서 15% 이상이면 동반 신호입니다. 프로그램 연구 기준이며 매수 주체는 확인할 수 없습니다.</p></details>
      ${scan.groups.filter(g=>g.active).map(group).join("")||"<p>동반 신호 없음</p>"}
      <details ${scan.groups.some(g=>g.name===selected&&!g.active)?"open":""}><summary>확산 전 섹터 보기</summary>${scan.groups.filter(g=>!g.active).map(group).join("")}</details>
      <p>실제 돌파에 가까운 후보는 다바스 V5 탭에서 확인하세요.</p>`;
  }
  function interests(m,funds,uses,themes=[]){
    const w=waves[m], marks=new Map(), links=[];
    if(!w)return {marks,html:""};
    const stageLink = (extra = "") => `<a class="stageGuide${extra}" href="${guideUrl}#stages" aria-label="와인스타인 4단계 설명 보기">와</a>`;
    const fundInfo = fund => `${esc(fund.name)} ETF ${esc(fund.code)} · ${fund.stage ? fund.stage.stage+"단계" : "단계 집계 대기"}`;
    const card = ({mark, target, label, name, two, total, source, details}) => `
      <div class="interest" data-mark="${mark}" ${target}>
        <button type="button" class="interestOpen"><span>${label}</span><b>${esc(name)}</b></button>
        ${stageLink(" cardStageGuide")}
        <small class="interestStats"><strong>2단계 종목 ${two}/${total}</strong><span class="interestSource">${source}</span></small>
        <i aria-hidden="true">›</i>
        <div class="interestDetails">${details}</div>
      </div>`;
    const groupNames=new Set(themes.map(x=>x.sector));
    const themeCodes=new Set(themes.map(x=>x.code));
    for(const name of groupNames){
      const rows=themes.filter(x=>x.sector===name), base=rows.find(x=>x.fund)||rows[0];
      const original=w.ranked.find(x=>x.name===name);
      const breadthCounts=base.fund?.breadth;
      const signals=Object.keys(signalNames).filter(signal=>rows.some(x=>x.active[signal]));
      const label=original?.tag || (signals.length ? "부상" : "관찰");
      const mark=original?.leader ? (original.day<0?"cool":"lead") : signals.includes("stage")?"spread":signals.length||original?"rise":"observe";
      const details=rows.map(x=>{
        if(!x.fund)return `<span>${esc(x.label)} · 자료 대기</span>`;
        const tags=Object.keys(signalNames).filter(signal=>x.active[signal]).map(signal=>signalNames[signal]);
        const state=tags.join(" · ") || (x.seen?"관찰":"장중 시세 대기");
        const counts=x.active.breadth!==null ? ` · 상승 ${x.up}/${x.valid}` : "";
        const hint=`${fundInfo(x.fund)}${x.day===null?"":` · 당일 ${pct(x.day)}`}${x.week===null?"":` · 5거래일 ${pct(x.week)}`}${counts}`;
        if(tags.length)marks.set(x.code,{color:x.active.stage?"spread":"rise",label:tags.join(" · "),reason:counts.slice(3)||"ETF 신호"});
        return `<button type="button" data-interest-fund="${esc(m+":"+x.code)}" title="${esc(hint)}"><b>${esc(x.label)}</b> <span>${esc(state)}${esc(counts)}</span> ›</button>`;
      }).join("");
      links.push(card({mark,label,name,target:original ? `data-interest="${esc(name)}" data-region="${m}"` : `data-fund-jump="${esc(m+":"+base.code)}"`,
        two:original?.two ?? breadthCounts?.two ?? "—",total:original?.n ?? breadthCounts?.valid ?? "—",
        source:original?"감시종목":"대표 ETF 구성종목",details}));
    }
    for(const g of w.ranked){
      if(groupNames.has(g.name))continue;
      const color=!g.leader?"rise":g.day<0?"cool":"lead";
      const fund=uses[g.name]===1 && funds.find(x=>x.sector===g.name);
      if(fund)marks.set(fund.code,{color,label:g.tag,reason:"감시목록 기준"});
      const fundButton=fund
        ? `<button type="button" data-interest-fund="${esc(m+":"+fund.code)}">${fundInfo(fund)} ›</button>`
        : "<span>연결 ETF 없음</span>";
      links.push(card({mark:color, target:`data-interest="${esc(g.name)}" data-region="${m}"`,
        label:g.tag, name:g.name, two:g.two, total:g.n, source:"감시종목",
        details:`<span>5거래일 중앙값 ${pct(g.week)} · 당일 상승 ${g.up}/${g.n}</span>${fundButton}`}));
    }
    for(const x of funds){
      if(themeCodes.has(x.code))continue;
      const p=x.breadth?.[5];
      if(!p || !(p.n>=10 && p.before>=0 && p.after<=p.n && p.after-p.before>=2 &&
          (p.after-p.before)/p.n>=.05) || marks.has(x.code))continue;
      const reason=`5일간 ${p.before}→${p.after}개`;
      marks.set(x.code,{color:"spread",label:"2단계 확산",reason});
      links.push(card({mark:"spread", target:`data-fund-jump="${esc(m+":"+x.code)}"`,
        label:"2단계 확산", name:x.name, two:x.breadth.two, total:x.breadth.valid, source:"ETF 구성종목",
        details:`<span>${fundInfo(x)}</span>`}));
    }
    const themeAt=Math.max(0,...themes.map(x=>x.seen));
    const stamp=themes.length ? (themeAt?`ETF 판정 ${kstStamp(themeAt)} KST`:`ETF 시세 대기 · ${w.stamp}`) : w.stamp;
    const intro=themes.length ? `ETF 강세는 당일·5거래일 코스피 대비 우위, 상승 확산은 구성종목 60% 이상 상승입니다. ${stageLink()} 2단계는 완료 주봉 기준입니다.`
      : `‘부상’은 최근 수익률과 상승 종목 수로 판단합니다. ${stageLink()} 옆 숫자는 와인스타인 2단계에 있는 종목 수입니다.`;
    const html=`<section class="interestList" aria-label="관심 섹터">
      <div><b>관심 섹터</b><small class="interestTime">${esc(stamp)}</small></div>
      <p class="interestIntro">${intro}</p>
      ${accumulationLinks(m)}
      ${links.join("")||'<small>현재 조건을 충족한 섹터가 없습니다.</small>'}</section>`;
    return {marks,html};
  }
  function openSectorWatch(region, filter) {
    const url = new URL("watch/", document.baseURI);
    url.search = new URLSearchParams({market:region,...filter});
    const target = document.body.dataset.page === "sector-panel" ? window.parent : window;
    target.location.assign(url);
  }
  function showWaves(region) {
    const w=waves[region];
    if (!w) return;
    $("waveDate").textContent=(region==="KR"?"국내":"미국")+" 감시목록 · "+w.stamp;
    const html=w.top.map(x=>
      `<button type="button" data-wave="${esc(x.name)}" class="${x.leader?"established":"rising"}">
        <span class="waveName"><em>${x.tag}</em><b>${esc(x.name)}</b><i>종목 보기 ›</i></span>
        <span class="waveReturns">1개월 <b class="${tone(x.m1)}">${pct(x.m1)}</b> 5일 <b class="${tone(x.week)}">${pct(x.week)}</b> 하루 <b class="${tone(x.day)}">${pct(x.day)}</b></span>
        <span class="waveBreadth">2단계 ${x.two}/${x.n} · 상승 ${x.up}/${x.n} <strong>${esc(x.names)}</strong></span>
      </button>`).join("")||"<small>현재 주도·부상 기준을 충족한 섹터가 없습니다.</small>";
    if ($("waveList").innerHTML !== html) $("waveList").innerHTML=html;
  }
  function sync(){
    if (THEME_PAGE || !$("extraHead"))return;
    document.title=(mk==="KR"?"국내":"미국")+" 감시종목 · 주도주 레이더";
    $("extraHead").textContent=grp!=="all"?grp+" · 필터 변경":"필터·정렬";
    $("shortlist").hidden=!$("focus").innerHTML;
  }
  function homeSection(hash) {
    if (!HOME_PAGE) return;
    if (hash === "#sector") {
      const dialog = $("sectorDialog");
      if (!dialog.open) dialog.showModal();
      drawIndices();
    } else if (hash === "#breadth" && D) {
      const dialog = $("compare");
      table(mk);
      if (!dialog.open) dialog.showModal();
    } else {
      const targets = {"#market":"marketDesk", "#flows":"flowsDesk"};
      if (targets[hash]) $(targets[hash]).scrollIntoView({block:"start"});
    }
  }
  function mountSectorTools() {
    document.body.insertAdjacentHTML("beforeend", `
      <dialog id="sectorDialog" aria-labelledby="sectorHeading">
        <div class="dialogHeading"><h2 id="sectorHeading">섹터</h2><button type="button" data-close-sector>닫기</button></div>
        <section id="sectorWave" aria-label="주도·부상 섹터">
          <div class="waveHead"><b>주도·부상 섹터</b><small id="waveDate"></small></div>
          <div id="waveList"></div>
          <a class="waveGuide" href="${guideUrl}#sectors">섹터 판정 기준 보기</a>
        </section>
        <div id="sectorRows" class="ix-strip"></div>
      </dialog>
      <dialog id="compare" aria-labelledby="compareTitle">
        <button id="dismiss">닫기</button><h2 id="compareTitle">상승 추세 종목 비율</h2>
        <p>섹터 ETF 구성종목 중 상승 추세(와인스타인 2단계)에 있는 종목의 비율입니다. 마감된 주봉으로 계산해 주중에는 값이 같을 수 있습니다.</p>
        <button data-fund="KR">국내</button> <button data-fund="US">미국</button><div id="breadthTable"></div>
        <p>현재 구성종목 중 단계를 확인할 수 있는 종목만 집계합니다. 변화폭(%p)은 두 날짜에 모두 집계된 종목 기준입니다. 섹터를 누르면 비교 날짜와 종목 수가 보입니다.</p>
      </dialog>`);
    const sector = $("sectorDialog");
    sector.querySelector(".dialogHeading").after($("ixtabs"));
    sector.querySelector("[data-close-sector]").onclick = () => sector.close();
    $("dismiss").onclick = () => $("compare").close();
    $("compare").querySelectorAll("[data-fund]").forEach(button => button.onclick = () => table(button.dataset.fund));
    for (const [dialog, hash] of [[sector, "#sector"], [$("compare"), "#breadth"]]) {
      dialog.addEventListener("close", () => {
        if (location.hash === hash) history.replaceState(null, "", location.pathname + location.search);
      });
    }
    $("waveList").onclick = event => {
      const button = event.target.closest("[data-wave]");
      if (button) openSectorWatch(ixTab, {sector:button.dataset.wave});
    };
    mountSectorLinks();
  }
  // Keep the form mounted across quote refreshes, including during Korean IME composition.
  function mountStockSearch(host) {
    host.innerHTML = `<form class="stockSearch" role="search" action="watch/" method="get" target="_top">
          <input type="search" name="q" aria-label="국내·미국 전체 종목 검색" placeholder="전체 종목명·코드 검색"
                 enterkeyhint="search" maxlength="80" autocomplete="off" required>
          <button type="submit" aria-label="전체 종목 검색" title="전체 종목 검색">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          </button>
        </form>
      <div class="sectorTop"></div><div class="sectorRanks"></div>`;
    const form = host.querySelector("form"), input = form.elements.q;
    // Other pages use the GET form. Only the watch page supports in-place filtering.
    let watch;
    try { if (SECTOR_EMBED && window.parent !== window) watch = window.parent.Desk?.watchSearch; }
    catch { return; } // Cross-origin embed
    if (!watch) return;
    watch.connect(input);
    input.oninput = e => { if (!e.isComposing) watch.set(input.value); };
    input.oncompositionend = () => watch.set(input.value);
    form.onsubmit = e => { e.preventDefault(); watch.set(input.value); };
  }
  function mountSectorLinks() {
    document.addEventListener("click", event => {
      const button = event.target.closest(".interestOpen,[data-interest-fund]");
      const card = button?.closest(".interest");
      if (!card) return;
      const fundKey = button.dataset.interestFund || card.dataset.fundJump;
      if (!fundKey) {
        openSectorWatch(card.dataset.region, {sector:card.dataset.interest});
        return;
      }
      const [region,fund] = fundKey.split(":");
      openSectorWatch(region, {fund});
    });
  }
  function indexGuide() {
    const tabs = [
      ["ftd", "FTD", `
        <p>FTD(반등 확인일)는 조정 뒤 지수가 거래량을 동반해 상승하면서 반등을 확인한 날입니다.</p>
        <dl>
          <dt>반등 1일째</dt><dd>전 거래일보다 오르거나, 당일 고가와 저가의 중간값 이상에서 마감한 핑크 데이가 나오면 시작합니다. 거래량 최저 조건은 없습니다.</dd>
          <dt>FTD 완성</dt><dd>반등 4거래일째부터 지수가 전 거래일 종가보다 1.5% 이상 오르고 거래량도 늘어난 날을 FTD로 판정합니다. 장중에 반등 1일째 저점 아래로 내려가면 반등을 다시 셉니다.</dd>
          <dt>필요 종가·거래량</dt><dd>직전 확정 일봉을 기준으로 필요한 수치를 보여줍니다. ‘현재 대비’ 상승·하락률은 카드에 표시된 현재 지수값에서 계산합니다.</dd>
        </dl>`],
      ["distribution", "분산일", `
        <p>상승 추세에서 지수가 전 거래일보다 0.2% 이상 내리고 거래량이 늘어난 날입니다. 쌓일수록 상승세가 약해지는 신호로 봅니다.</p>
        <dl>
          <dt>집계 기간</dt><dd>최근 25거래일 안의 분산일을 셉니다. 지수가 해당 분산일 종가보다 5% 이상 오르면 그날은 집계에서 빠집니다.</dd>
          <dt>4회부터</dt><dd>상승 압박으로 표시합니다.</dd>
          <dt>6회에 도달</dt><dd>조정 진입으로 판정합니다.</dd>
        </dl>`],
      ["averages", "20일·50일선", `
        <p>20일선은 최근 20거래일, 50일선은 최근 50거래일의 종가 평균입니다. 카드 오른쪽의 화살표와 퍼센트는 표시된 지수가 각 평균선보다 얼마나 위나 아래인지 보여줍니다.</p>
        <dl>
          <dt>20일 ↓ −1.3%</dt><dd>현재 표시된 지수가 20일선보다 1.3% 아래라는 뜻입니다.</dd>
          <dt>신규 매수 주의</dt><dd>국내·미국 지수 모두 최근 확정 종가가 50일선 아래면 경고가 표시됩니다. 미국 지수는 FTD 미완성, 반등 저점 이탈, 분산일 누적도 경고 이유로 표시합니다.</dd>
          <dt>추가 이동평균선</dt><dd>코스닥에는 120일선도 함께 표시합니다.</dd>
        </dl>`],
      ["card", "카드 읽는 법", `
        <p><strong>코스피 12월 16일 마감 카드</strong>를 예로 들면 이렇게 읽습니다.</p>
        <dl>
          <dt>지수와 이동평균선</dt><dd>5,039.69p로 전 거래일보다 0.59% 올랐습니다. 지수는 20일선보다 1.3%, 50일선보다 7.1% 아래입니다.</dd>
          <dt>FTD와 실패 저점</dt><dd>11월 23일에 반등을 시작해 5거래일째인 11월 27일에 FTD가 완성됐습니다. 카드 기준 완성 후 13거래일이 지났고, 현재 지수에서 8.99% 하락하면 이탈 경계인 4,586.80p에 닿습니다.</dd>
          <dt>분산일</dt><dd>집계에 남은 분산일은 1회입니다. 12월 15일의 −2.36%는 그날 지수의 종가 등락률입니다.</dd>
          <dt>최근 급락일</dt><dd>현재 반등 1일째 이후 종가가 전 거래일보다 3% 이상 내린 가장 최근 날짜입니다. FTD가 확정되면 그 이후부터 새로 기록합니다. 반등이 실패하거나 조정으로 돌아가면 해당 구간의 기록은 카드에서 사라집니다. 현재 진입 조건은 ‘신규 매수 주의’에서 확인하세요.</dd>
          <dt>신규 매수 주의</dt><dd>이 카드에서는 종가가 50일선 아래여서 경고가 표시됐습니다. FTD는 카드에 표시된 대로 유효합니다.</dd>
        </dl>`],
    ];
    const guide = document.createElement("section");
    guide.className = "indexGuide";
    guide.setAttribute("aria-labelledby", "indexGuideHeading");
    guide.innerHTML = `<details>
      <summary id="indexGuideHeading">지수 해석 가이드</summary>
      <div class="guideTabs" role="tablist" aria-label="지수 해석 주제">
        ${tabs.map(([id, title], i) => `<button type="button" role="tab" id="indexGuideTab-${id}" aria-controls="indexGuidePanel-${id}" aria-selected="false" tabindex="${i === 0 ? 0 : -1}">${title}</button>`).join("")}
      </div>
      ${tabs.map(([id, , body]) => `<div class="guidePanel" role="tabpanel" id="indexGuidePanel-${id}" aria-labelledby="indexGuideTab-${id}" tabindex="0" hidden>${body}</div>`).join("")}
    </details>`;
    const disclosure = guide.querySelector("details");
    const tablist = guide.querySelector('[role="tablist"]');
    const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = guide.querySelectorAll('[role="tabpanel"]');
    function select(index) {
      buttons.forEach((button, i) => {
        button.setAttribute("aria-selected", String(i === index));
        button.tabIndex = i === (index < 0 ? 0 : index) ? 0 : -1;
        panels[i].hidden = i !== index;
      });
    }
    disclosure.addEventListener("toggle", () => {
      if (!disclosure.open) select(-1);
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) disclosure.open = false;
    });
    tablist.addEventListener("click", (event) => {
      const index = buttons.indexOf(event.target.closest('[role="tab"]'));
      if (index >= 0) select(index);
    });
    tablist.addEventListener("keydown", (event) => {
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      const last = buttons.length - 1;
      const next = {ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last}[event.key];
      if (next == null) return;
      event.preventDefault();
      select(next);
      buttons[next].focus();
    });
    return guide;
  }
  let rateSnapshot;
  function showRates(next) {
    const panel=$("usRates");
    if (!panel) return;
    if (next?.rows && next.at > (rateSnapshot?.at || 0)) rateSnapshot=next;
    if (!rateSnapshot) return;
    const {at,rows,status,tone,summary,label}=rateSnapshot;
    const clock=t=>new Date(t*1000+32400000).toISOString().slice(5,16).replace("T"," ");
    const signed=(n,d)=>(n>0?"+":"")+n.toFixed(d);
    const now=Date.now()/1000;
    const live=status==="live" && now-Math.min(at,...Object.values(rows).map(x=>x.at))<=300
      && Object.values(rows).every(x=>!x.end || now<x.end);
    const ref=status==="reference" && now-at<3600;
    const valid=live||ref;
    panel.dataset.tone=valid?tone:"neutral";
    panel.querySelector(".rateTime").textContent=(live?"정규장":ref?"장후 · 지수 종가 비교":"최근 조회")+" · "+clock(at)+" KST";
    panel.querySelector(".rateSummary").textContent=valid?summary:"판정 대기";
    panel.querySelector(".rateVerdict").textContent=valid?label:"정규장에 최신 금리와 지수가 모두 들어오면 판정합니다.";
    for (const key of ["10","2"]) {
      const item=panel.querySelector('[data-term="'+key+'"]'), x=rows[key];
      item.querySelector("b").textContent=x?x.value.toFixed(3)+"%":"—";
      item.querySelector("strong").textContent=x?signed(x.bp,1)+"bp":"수신 대기";
      item.querySelector("small").textContent=x?clock(x.at)+" KST":"";
    }
    panel.querySelector(".rateStocks").textContent=[["SPX","S&P 500"],["IXIC","나스닥"],["SOX","SOX"]]
      .map(([key,name])=>name+" "+(rows[key]?signed(rows[key].pct,2)+"%":"—")).join("  ·  ");
  }
  function ratePanel() {
    const panel=document.createElement("section");
    panel.id="usRates";
    panel.setAttribute("aria-label","미국 국채와 증시");
    panel.innerHTML=`
      <div class="rateTitle"><h2>미국 국채와 증시</h2><span class="rateTime">자료 확인 중</span></div>
      <div class="rateBody">
        ${["10","2"].map(k=>`<div class="rateTerm" data-term="${k}"><span>미국 ${k}년물</span><div><b>—</b> <strong></strong></div><small></small></div>`).join("")}
        <div class="rateCall" aria-live="polite"><span class="rateSummary">판정 대기</span><b class="rateVerdict"></b><small class="rateStocks"></small></div>
      </div>
      <details><summary>전일 대비 · 판정 기준</summary>
        <p>금리는 전일 대비 ±2bp 이상이면 해당 방향으로 봅니다. 두 금리가 반대로 움직이면 혼조, 둘 다 2bp 미만이면 안정입니다. 1bp는 0.01%p입니다.</p>
        <p>미국 3개 지수 중 2개 이상이 전일 종가보다 0.2% 이상 같은 방향으로 움직이면 상승 또는 하락으로 봅니다. 나머지는 혼조입니다.</p>
        <p>TradingView 국채 금리 · Yahoo Finance 지수. 정규장 중 5분 넘게 지연되면 판정을 보류합니다. 장후에는 종가와 이후 금리를 비교합니다. 프로그램 참고 신호이며 매매 조건은 별도로 확인하세요.</p>
      </details>`;
    fetch("us-rates.json",{cache:"no-store"}).then(r=>r.json()).then(showRates).catch(()=>{}).finally(()=>{
      if (!rateSnapshot) panel.querySelector(".rateTime").textContent="시세 수신 대기";
    });
    setInterval(()=>showRates(),30000);
    return panel;
  }
  function mountHome(head) {
    const home = document.createElement("main");
    home.id = "homeDesk";
    home.className = "deskHead";
    home.innerHTML = `
      <div class="homeHeading"></div>
      <section id="marketDesk" aria-labelledby="marketHeading">
        <div class="marketTitle"><h2 id="marketHeading">주요 지수</h2>
          <a href="app/#ftd" aria-label="FTD 반등 확인 기록 열기">FTD 기록 ›</a></div>
      </section>
      <div id="flowsDesk"><div class="flowEmpty"><h2>국내 투자자별 수급</h2><span>수급 자료를 불러오는 중입니다. 지연되면 자동으로 다시 확인합니다.</span></div></div>`;
    $("title").textContent = "지수·수급";
    $("reload").textContent = "새로고침";
    home.querySelector(".homeHeading").append($("title"), $("reload"));
    home.querySelector("#marketDesk").append($("ix"), ratePanel(), indexGuide());
    home.querySelector("#flowsDesk").prepend($("flows"));
    mountSectorTools();
    head.replaceWith(home);
    $("list").hidden = true;
    document.querySelector("footer").hidden = true;
  }
  function mount(){
    document.body.classList.add("watchdesk");
    const head=$("title").parentNode;
    if (HOME_PAGE) { mountHome(head); return; }
    const fold=(id,title,children)=>{
      const d=document.createElement("details"); d.className="drawer"; d.id=id;
      d.innerHTML='<summary id="'+id+'Head">'+title+'</summary>';
      children.forEach(el=>d.append(el));head.append(d);return d;
    };
    $("title").insertAdjacentHTML("afterend",'<div id="deskTools"></div>');
    const tools=$("deskTools");
    tools.append($("mk"),$("theme-tools"),$("reload"));
    $("theme-tools").hidden=false;$("theme-priority").hidden=!THEME_PAGE;
    const input = $("theme-search");
    if (THEME_PAGE) {
      input.placeholder = "이 테마에서 검색";
      input.setAttribute("aria-label",input.placeholder);
      input.oninput = () => { if (D) draw(); };
    } else {
      input.value = (pageParams.get("q") || "").slice(0,80);
      input.maxLength = 80;
      const sidebar = () => $("sectorSidebarFrame")?.contentDocument?.querySelector(".stockSearch input");
      const set = value => {
        if (input.value !== value) input.value = value;
        const sidebarInput = sidebar();
        if (sidebarInput && sidebarInput.value !== value) sidebarInput.value = value;
        const address = new URL(location.href);
        if (value.trim()) address.searchParams.set("q", value.trim());
        else address.searchParams.delete("q");
        if (address.href !== location.href) history.replaceState(history.state, "", address);
        if (D) draw();
        window.scrollTo(0,0);
      };
      window.Desk.watchSearch = {set, connect(side) {
        side.value = input.value;
        document.body.classList.add("searchConnected");
      }};
      input.oninput = e => { if (!e.isComposing) set(input.value); };
      input.oncompositionend = () => set(input.value);
      tools.insertAdjacentHTML("beforeend", '<button type="button" class="chip" id="exitSearch">검색 종료</button>');
      $("exitSearch").onclick = () => set("");
    }
    $("reload").textContent="새로고침";$("reload").title="시세와 차트 다시 불러오기";
    $("sort").setAttribute("aria-label","정렬 방식");
    const sort=$("sort").parentNode;
    const more=fold("extra","필터·정렬",[$("view"),$("grp"),sort,$("sum"),$("xnote")]);
    const shortlist=fold("shortlist","주도주 요약",[$("focus")]);
    const line=document.createElement("div");line.className="drawers";
    head.append(line);line.append(more,shortlist);
    const top=document.createElement("div"), lower=document.createElement("div");
    top.className=lower.className="deskHead";
    top.append($("title"));
    if (!THEME_PAGE) top.append($("when"));
    for (const id of ["ixtabs", "ix", "flows"]) if (!THEME_PAGE) $(id).hidden = true;
    lower.append(...Array.from(head.children).filter(el=>el!==tools&&!el.matches("nav")));
    head.append(top,tools,lower);
    document.addEventListener("click",e=>{
      if(e.target.closest("[data-clear]")){
        $("theme-search").value="";box=strat="";grp="all";priorityOnly=false;$("sort").value="";
        $("theme-priority").classList.remove("on");$("theme-priority").setAttribute("aria-pressed","false");
        history.replaceState(null,"",location.pathname);init();
      }
      if(e.target.closest("[data-go]"))shortlist.open=false;
    });
  }
  return {mount,mountStockSearch,showRates,prepare,updateSectors,sync,breadth,levels,status,ftd,interests,signalCodes,fundSignals,homeSection,showWaves,mountSectorLinks,showAccumulation};
})();
