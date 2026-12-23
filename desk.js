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
      ${scan.baseInfo?`<a href="${href("")}"><b>장기 매집 유력 이상 ${scan.baseInfo.count}종목</b><small>52주 ›</small></a>${scan.baseInfo.sectors.map(name=>`<a href="${esc(href(name))}">${esc(name)}<small>장기 동반 ›</small></a>`).join("")}`:""}
      ${groups.map(g=>`<a href="${esc(href(g.name))}"><span>${esc(g.name)} <b>${g.hits}/${g.n}</b></span><small>${esc(g.since.slice(5))}부터 ›</small></a>`).join("") || "<small>동반 신호 없음</small>"}
      ${tracking.map(g=>`<a href="${esc(href(g.name))}"><span>${esc(g.name)} ${g.hits}/${g.n}</span><small>개별 후보 · 확산 전 ›</small></a>`).join("")}
      <small>조건 충족 / 분석 종목 · 기관 매수 미확인</small></section>`;
  }
  const baseCache=new Map();
  function basePlot(x,spark){
    const a=x.weekly, n=a.length, dx=300/n;
    const ma=a.map((v,i)=>i<29?null:a.slice(i-29,i+1).reduce((s,x)=>s+x,0)/30);
    const bars=x.volumes.map((v,i)=>{
      const h=Math.min(26,Math.max(1,v*.26)),hot=i===n-1-x.age;
      return `<rect x="${(i*dx+1).toFixed(1)}" y="${(27-h).toFixed(1)}" width="${Math.max(1,dx-2)}" height="${h.toFixed(1)}" rx="1" fill="${hot?"var(--accent)":"var(--sub)"}" opacity="${hot?1:.42}"/>`;
    }).join("");
    return `<div class="dnPlot" role="img" aria-label="${n}주 종가와 거래량">
      ${spark({spark:a,ma,referencePivot:x.pivot})}
      <svg class="dnVol" viewBox="0 0 300 28" preserveAspectRatio="none">${bars}</svg></div>`;
  }
  function baseCard(x,m,labels,{spark,dnHeading}){
    const url=(m==="KR"?"https://stock.naver.com/domestic/stock/":"https://finance.yahoo.com/quote/")+encodeURIComponent(x.code)+"/chart/";
    const benchmark=({KOSPI:"코스피",KOSDAQ:"코스닥",US:"나스닥 종합"})[x.board];
    return `<a class="card dbCard" href="${url}" target="_blank" rel="noopener">
      ${dnHeading(x,m)}${window.SectorFade?.slot(m,x.code)||""}
      <div class="dbLine"><span>${esc(x.group)}</span><b>${esc(labels[x.phase-1])}</b></div>
      ${basePlot(x,spark)}
      <div class="dbLine"><small>${x.weekly.length}주 종가 · 주간 거래량</small><span class="st st${Number(x.stage)||0}">와인스타인 ${x.stage?x.stage+"단계":"자료 부족"}</span></div>
      <div class="dbFacts">${x.burst} 거래량 <b>${x.multiple}배</b> · ${x.age}주 전</div>
      ${x.dry?`<div>${x.dry} 4주 평균 거래량 ${x.shrink}% 감소</div>`:""}
      ${x.held?`<div>${x.ref.slice(5)} → ${x.held.slice(5)} 저점 방어<br>${benchmark} ${pct(x.market)} · 종목 ${pct(x.stock)}</div>`:""}
      ${x.qualified?`<div>매집 유력 첫 관측 ${x.qualified}</div>`:""}
      ${x.again?`<div>상승 거래량 재급증 ${x.again} · ${x.againRatio}배</div>`:""}
      <div>4주 ${benchmark} 대비 ${pct(x.rs)}p · 이번 주 ${x.volume}배</div>
      <div>직전 8주 고가 ${money({market:m,price:x.pivot})} · ${x.over?"상회":"미돌파"}</div>
      <small>${!x.gate?"시장 조건 미충족":x.stage===4?"4단계 매수 제한":!x.stage?"주봉 자료 부족":"시장 조건 충족"} · 연구용</small></a>`;
  }
  async function mountBase(el,m,scan,requested,charts){
    const key=m+scan.week;
    try{
      if(!baseCache.has(key))baseCache.set(key,fetch("davars-"+m+".json?w="+scan.week).then(r=>r.json()));
      const model=await baseCache.get(key);
      if(!el.isConnected)return;
      if(!model.groups||model.week!==scan.week)throw Error();
      const {groups,labels,study}=model;
      const rows=groups.flatMap(g=>g.items.map(x=>({...x,group:g.name}))).sort((a,b)=>b.phase-a.phase||b.rs-a.rs);
      const opts=groups.map(g=>`<option value="${esc(g.name)}">${esc(g.name)} · ${g.hits}/${g.n}${g.active?" 동반":""}</option>`);
      const option=(v,l)=>`<option value="${v}">${l}</option>`;
      el.innerHTML=`<h3>52주 매집 과정</h3><p>실선은 주봉 종가, 회색 점선은 30주선, 가로 점선은 직전 8주 고가입니다. 아래 막대는 주간 거래량입니다.</p>
        <p>${scan.date} 마감 · ${model.listed.toLocaleString()}종목 중 ${model.total.toLocaleString()}종목 분석 · 매수 주체 미확인 · 자동 주문 없음</p>
        <div class="dbFilters"><input aria-label="장기 매집 후보 검색" placeholder="종목명·코드" type="search">
        <select aria-label="장기 매집 구간">${option(0,"매집 유력 이상")}${option(-1,"전 구간")}${labels.map((s,i)=>option(i+1,esc(s))).join("")}</select>
        <select aria-label="장기 매집 섹터"><option value="">모든 섹터</option>${opts.join("")}</select></div>
        <p class="dbCount"></p>
        <details><summary>6개 구간 판정 기준</summary>
        <p>① 상승 주 거래량이 직전 10주 평균의 3배 이상이면 최대 52주 기억합니다. ② 이후 4주 평균 거래량이 최초의 30% 이하면 고갈로 기록합니다. 최소 거래대금 제한은 없습니다.</p>
        <p>③ 최초 급증 이후 4~8주 전 구간에서 종목 저점이 가장 낮았던 주와 비교합니다. ${m==="KR"?"상장 시장의 코스피 또는 코스닥":"나스닥 종합"} 주간 저점이 10% 이상 내려가고 종목은 그동안 기준 저점의 97% 이상을 지켜야 합니다. 이후 97%를 깨면 해당 기록은 폐기합니다.</p>
        <p>④ 급증 7주 후부터 저점 방어 이력이 있고 직전 6주 종가 범위 35% 이내, 4주 지수 대비 수익률이 양수면 매집 유력입니다. ⑤ 여기에 상승 주 거래량이 1.3배 이상이고 직전 8주 고가 아래 5% 이내면 돌파 임박입니다.</p>
        <p>⑥ 같은 거래량으로 주봉 종가가 고가를 넘고 종목이 와인스타인 4단계가 아니며 지수의 유효 FTD·분산일 4회 미만·50일선 및 상승하는 30주선 위를 확인합니다. 가격만 넘은 경우 시장 조건을 따로 확인하세요.</p>
        <p>현재 충족한 가장 높은 구간을 표시합니다. 섹터 옆 숫자는 매집 유력 이상 / 분석 종목입니다. 기타를 제외한 5종목 이상 섹터에서 3개 이상이면서 15% 이상이면 동반으로 봅니다. [프로그램 연구 기준]</p></details>
        <details><summary>과거 신호 이후 20거래일 성과와 하락 위험</summary>
        <p>2026년부터 종목마다 각 구간 이상이 처음 관측되고 20거래일이 있는 경우만 집계했습니다. 다음 거래일 시가 진입 후 20일 종가까지 보유하며, −8% 도달은 장중 저가 기준입니다.</p>
        <div class="dbStudy"><b>구간 이상</b><b>표본</b><b>상승</b><b>중앙값</b><b>−8% 도달</b>
        ${study.map(t=>`<span>${esc(labels[t.phase-1])}</span><span>${t.n}${t.n<20?"*":""}</span><span>${Math.round(100*t.wins/t.n)}%</span><span>${pct(t.median)}</span><span>${Math.round(100*t.stop/t.n)}%</span>`).join("")}</div>
        <p>* 20건 미만 주의 · 현재 상장 목록과 보유 시세만 사용해 생존 편향이 있습니다. 구간 간 중복 가능 · 비용과 손절 미반영 · V5 체결 성과와 별도입니다.</p></details>
        <div class="grid dbGrid"></div><button type="button" class="dbMore">12개 더 보기</button>`;
      const [phase,sector]=el.querySelectorAll("select"),query=el.querySelector("input"), more=el.querySelector("button");
      if(requested && groups.some(g=>g.name===requested)){sector.value=requested;phase.value="-1"}
      let limit=12;
      function paint(){
        const text=query.value.trim().toLowerCase(),p=Number(phase.value);
        const list=rows.filter(x=>(!sector.value||sector.value===x.group)&&(!text||(x.name+" "+x.code).toLowerCase().includes(text))&&(p<0||(p===0?x.phase>=4:x.phase===p)));
        el.querySelector(".dbCount").textContent=`${list.length}종목 · 구간순, 같은 구간은 4주 상대강도순`;
        el.querySelector(".dbGrid").innerHTML=list.slice(0,limit).map(x=>baseCard(x,m,labels,charts)).join("")||"<p>조건에 맞는 후보가 없습니다.</p>";
        more.hidden=limit>=list.length;
      }
      query.oninput=()=>{if(query.value)phase.value="-1";limit=12;paint()};
      sector.onchange=phase.onchange=()=>{limit=12;paint()};
      more.onclick=()=>{limit+=12;paint()};
      paint();
    }catch{baseCache.delete(key);el.textContent="장기 매집 주봉 자료 대기 · 기존 단기 탐지는 아래에서 확인하세요."}
  }
  function showAccumulation(m,visible,renderCard,charts){
    const panel=$("dnResearch");
    if(!panel)return;
    panel.hidden=!visible;
    if(!visible)return;
    const scan=accumulation[m];
    if(!scan?.groups){panel.textContent="매집 분석 자료 대기";return;}
    const requested=new URLSearchParams(location.search).get("acc");
    const selected=scan.groups.find(g=>g.name===requested)?.name || scan.groups.find(g=>g.picks.length)?.name;
    const group=g=>`<details ${selected===g.name?"open":""}>
      <summary><b>${esc(g.name)}</b> · ${g.hits}/${g.n}종목 <span>${g.active?esc(g.since.slice(5))+"부터 동반 신호":"확산 전"}</span></summary>
      <p>4주 중앙값 ${pct(g.r4)} · 12주 ${pct(g.r12)} · 20일선 대비 +20% 이상 ${g.hits-g.early}종목</p>
      <div class="grid dnCards">${g.picks.map(x=>renderCard(x)).join("")||"<span>해당 종목 없음</span>"}</div></details>`;
    panel.innerHTML=`<h2>다바스 매집 탐지</h2>
      ${scan.baseInfo?'<section class="dbBase">장기 매집 과정 확인 중…</section><h3>8주 반복 급증</h3>':""}
      <p>${esc(scan.date)} 마감 기준 · ${scan.total.toLocaleString()}종목 분석 · 매수 신호와 별도</p>
      <p>실선은 종가, 점선은 150일선입니다. 눌림 가격대는 참고용이며 매집 탐지만으로 돌파 기준가는 정하지 않습니다. 아래 막대는 주간 거래량이며 <b style="color:var(--accent)">강조색</b>은 최근 8주 중 상승 거래량이 급증한 주입니다. 종목을 누르면 상세 차트가 열립니다.</p>
      <details class="dnHelp"><summary>판정 기준과 한계</summary>
      <p>최근 4주 직전 8주 종가 범위 35% 이내. 최근 8주 중 전주보다 종가가 오르고 거래량이 직전 10주 평균의 1.3배 이상인 주가 2회 이상이며 최근 3주에도 발생. 하락 주 평균 거래량은 상승 주의 80% 이하입니다.</p>
      <p>4주 수익률이 양수이고 ${m==="KR"?"코스닥":"나스닥 종합"}보다 강한 종목을 셉니다. 20일 평균 거래대금 ${m==="KR"?"5억원":"500만 달러"} 이상, 분석 가능 5종목 이상인 업종에서 3종목 이상이면서 15% 이상이면 동반 신호입니다. 프로그램 연구 기준이며 매수 주체는 확인할 수 없습니다.</p></details>
      ${scan.groups.filter(g=>g.active).map(group).join("")||"<p>동반 신호 없음</p>"}
      <details ${scan.groups.some(g=>g.name===selected&&!g.active)?"open":""}><summary>확산 전 섹터 보기</summary>${scan.groups.filter(g=>!g.active).map(group).join("")}</details>
      <p>실제 돌파에 가까운 후보는 다바스 V5 탭에서 확인하세요.</p>`;
    if(scan.baseInfo)mountBase(panel.querySelector(".dbBase"),m,scan,requested,charts);
  }
  const lifeData={},lifeChoice={},lifeHelp={};
  function lifeBoard(m){
    const view=lifeData[m];
    if(!view)return "";
    const phases=["탄생","확산","성숙","과열","쇠퇴"];
    const colors=["start","grow","steady","hot","fade"];
    const phaseId=p=>colors[phases.indexOf(p)]||"wait";
    const groups=view.groups,active=groups.filter(g=>g.age);
    const filter=lifeChoice[m]||"요약";
    const list=filter==="요약"?active.slice(0,3):filter==="전체"?groups:active.filter(x=>x.phase===filter);
    const quote=Date.parse(view.at), ago=Date.now()-quote;
    const stamp=view.at?`${kstStamp(quote).slice(0,11)} KST · ${ago>6*60000?"장중 기록":"장중 잠정"}`:`${view.date.slice(5)} 종가 확정`;
    const chip=(p,n)=>`<button type="button" data-life-filter="${p}" data-market="${m}" data-life="${phaseId(p)}" aria-pressed="${p===filter}">${p}${n==null?"":" "+n}</button>`;
    const rows=list.map(g=>{
      const title=`<b>${esc(g.name)}</b><span class="lifeTag" data-life="${phaseId(g.phase)}">${esc(g.phase)}</span>`;
      const leaderBoxes=window.SectorFade?.sectorLeaders(m,g.name)||"";
      if(!g.age)return `<article><header>${title}<small>${g.n}/${g.total}종목</small></header>${leaderBoxes}</article>`;
      const candidates=g.leaders.map(z=>`<a target="_top" href="watch/?market=${m}&amp;q=${encodeURIComponent(z.code)}" title="${z.new?"첫 돌파":z.held?"돌파선 유지":"돌파선 이탈"}">${z.new?"＋":""}${esc(z.name)}</a>`).join(" ");
      return `<article><header>${title}<small>${esc(g.start.slice(5))}부터 ${g.age}일째</small></header>
        ${g.fade?`<div class="lifeFade ${g.fade.level===2?"danger":""}">다바스 쇠퇴 경보 · 후발 하락 ${g.watch.down}/${g.watch.peers}</div>`:""}<div>오늘 돌파 <b>${g.hits}</b> · 신규 <b>${g.fresh}</b> · 누적 <b>${g.count}/${g.total}</b></div>
        <small>돌파선 유지 ${g.held}/${g.count} · 5일 상대강도 ${g.rs>0?"+":""}${g.rs}%p</small>
        ${leaderBoxes}${candidates?`<div class="lifeNames">${candidates}</div>`:""}</article>`;
    }).join("");
    return `<section class="lifeBoard" aria-label="전 종목 주도섹터 흐름">
      <header><b>주도섹터 흐름</b><small>${esc(stamp)}</small></header>
      <small>${m==="KR"?"국내":"미국"} 전 종목 · ${view.valid.toLocaleString()} / ${view.total.toLocaleString()} 집계 · ${esc(view.source)}</small>
      <div class="lifeTabs">${phases.map(p=>chip(p,active.filter(x=>x.phase===p).length)).join("")}${chip("전체",groups.length)}</div>
      ${rows||'<small>해당 단계의 섹터가 없습니다.</small>'}
      <div class="lifeFooter"><button type="button" data-life-help="${m}" aria-expanded="${!!lifeHelp[m]}">판정 기준 ${lifeHelp[m]?"접기":"보기"}</button>
      ${filter!=="요약"?chip("요약"):'<small>종목을 누르면 차트로 이동</small>'}</div>
      ${lifeHelp[m]?`<div class="lifeHelp">정규장 중 약 2분마다 확인합니다. 시세와 게시가 지연될 수 있습니다. 누적 거래량이 직전 50일 평균의 1.3배 이상이고 직전 20일 고점을 넘으면 돌파로 셉니다. 종가 집계 전에는 취소될 수 있습니다.<br>
      <b>탄생</b> 같은 날 2종목 이상이면서 섹터의 5% 이상 돌파, 절반 이상 상승, 5일 수익률 중앙값이 시장 중앙값 이상이거나 돌파 비율 15% 이상입니다.<br>
      <b>확산</b> 첫날보다 돌파 종목이 늘었습니다. ＋는 이번 흐름에서 처음 돌파한 종목입니다. 유지 수는 첫 돌파선을 지킨 종목 수입니다.<br>
      <b>성숙</b> 누적 60% 이상 또는 10거래일 경과 시점부터, <b>과열</b> 누적 80% 이상부터입니다. 과열은 자동 매도 신호가 아닙니다.<br>
      <b>쇠퇴</b> 5일 상대강도가 음수이고 20일선 위 비율 40% 미만 또는 돌파선 유지율 50% 미만인 약세가 이틀 지속된 경우입니다. 두 비율 중 하나가 60% 미만이면 신규 돌파가 10일 없고 상대강도가 음수이거나 20일간 신규가 없어도 해당합니다.<br>
      <b>■ 다바스 주도섹터 쇠퇴 경보</b> 같은 흐름에서 전일까지 2거래일 이상, 돌파 3종목 이상을 관찰합니다. 돌파선 대비 전일 종가 상승률 1위를 뺀 후발주 60% 이상이 하락하고 당일 등락률 중앙값이 시장보다 0.5%p 이상 낮을 때, 대장과 3%p 이상 차이 · 돌파선 이탈 35% 이상 · 20일선 위 60% 미만 중 하나면 주황, 기존 쇠퇴까지 겹치면 빨강입니다. 쇠퇴 진입 다음 날까지 점검합니다. 장중 잠정이며 자동 매도 조건은 아닙니다.<br>5종목 미만이거나 장중 시세 확보율이 85% 미만이면 판정을 보류합니다. 미분류 ${view.unclassified}종목은 시장 비교에만 씁니다. 아래 ETF·감시종목 신호는 각각 표본이 다릅니다.</div>`:""}
    </section>`;
}
  function startLife(){
    if(location.protocol==="file:")return;
    const raw="https://raw.githubusercontent.com/serotonin-1207/serotonin-watchlist/";
    let busy=false, cycles=0;
    async function poll(){
      if(document.hidden||busy)return;
      busy=true;
      const urls=[raw+"refs/heads/sector-pulse/sector-life.json?t="+Math.floor(Date.now()/60000)];
      if(cycles%10===0)urls.push(raw+"search/sector-life.json?t="+Math.floor(Date.now()/600000));
      if(!cycles++)urls.push("sector-life.json");
      try{
        await Promise.all(urls.map(async url=>{
          try{
            const res=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
            if(!res.ok)return;
            const payload=await res.json();
            for(const m of ["KR","US"]){
              const cur=lifeData[m],next=payload[m];
              if(!Array.isArray(next?.groups)||!next.date||!next.total)continue;
              if(!cur||next.date>cur.date||(next.date===cur.date&&cur.at&&(!next.at||Date.parse(next.at)>Date.parse(cur.at))))lifeData[m]=next;
            }
          }catch{}
        }));
      }finally{busy=false;window.SectorFade?.update(lifeData);if(SECTOR_EMBED||HOME_PAGE)drawSectorViews()}
    }
    document.addEventListener("visibilitychange",poll);
    setInterval(poll,60000);
    poll();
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
        <div class="interestDetails">${lifeData[m]?.groups?.filter(g=>g.name===name&&g.age).map(g=>`<b>전 종목 · ${esc(g.phase)} · 탄생 후 ${g.age}일째</b>`).join("")||""}${details}</div>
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
      ${lifeBoard(m)}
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
      const targets = {"#market":"marketDesk", "#flows":"flowsDesk", "#usRates":"usRates"};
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
      const life=event.target.closest("[data-life-filter],[data-life-help]");
      if(life){
        const m=life.dataset.lifeHelp||life.dataset.market;
        if(life.dataset.lifeHelp)lifeHelp[m]=!lifeHelp[m];
        else lifeChoice[m]=lifeChoice[m]===life.dataset.lifeFilter?"요약":life.dataset.lifeFilter;
        drawSectorViews();
        return;
      }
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
  const rateIndices={SPX:"S&P 500", IXIC:"나스닥 종합", SOX:"필라델피아 반도체"};
  const rateKeys=["10","2",...Object.keys(rateIndices)];
  const signedRate=(n,d=1)=>(n>0?"+":"")+n.toFixed(d);
  const rateClock=t=>new Date(t*1000+32400000).toISOString().slice(5,16).replace("T"," ");
  const nyDay=t=>new Date(t*1000).toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
  const rateSign=n=>n>0?"pos":n<0?"neg":"";
  function rateView(snap,now) {
    const {at,status,rows}=snap;
    const have=rateKeys.filter(k=>{
      const x=rows[k];
      return x && Number.isFinite(x.at) && x.at>0 && x.at<=now+30 &&
        (k in rateIndices ? Number.isFinite(x.pct) : Number.isFinite(x.value) && Number.isFinite(x.bp));
    });
    if (have.length!==5) return {mode:"수신 대기",why:"금리와 지수 자료가 모두 도착하면 비교합니다."};
    const t=have.map(k=>rows[k].at), day=nyDay(t[0]);
    if (!t.every(x=>nyDay(x)===day)) return {mode:"시점 불일치",why:"서로 다른 미국 거래일의 자료가 섞여 있어 비교를 보류합니다."};
    const end=Math.min(...Object.keys(rateIndices).map(k=>rows[k].end));
    const live=status==="live" && now<end && nyDay(now)===day && now-Math.min(at,...t)<=1500 && at<=now+30;
    const closed=Number.isFinite(end) && nyDay(end)===day && now>=end &&
      Object.keys(rateIndices).every(k=>rows[k].at>=end) && Math.min(...t)>=end-300;
    const ref=status==="reference" && now-at<3600 && now>=end && nyDay(end)===day && Math.min(...t)>=end-300;
    if (!live && !ref && !closed) return {mode:"판정 대기",why:"정규장 중 25분 넘게 지연되거나 종가가 미확정이면 판정을 보류합니다."};
    const rates=["10","2"].map(k=>rows[k].bp);
    const up=rates.some(n=>n>=2), down=rates.some(n=>n<=-2);
    const direction=up&&down?"혼조":up?"상승":down?"하락":"안정";
    const pct=Object.keys(rateIndices).map(k=>rows[k].pct);
    const rising=pct.filter(n=>n>=.2).length, falling=pct.filter(n=>n<=-.2).length;
    const market=rising>=2?"상승":falling>=2?"하락":"혼조";
    const reason=market==="혼조"?"세 지수의 방향이 엇갈리거나 변동 폭이 작습니다."
      :`세 지수 중 ${Math.max(rising,falling)}개가 0.2% 이상 ${market}했습니다.`;
    const diff=+(rows.SOX.pct-rows.IXIC.pct).toFixed(2);
    const sox=diff===0?"반도체와 나스닥의 등락률이 같습니다.":
      `반도체는 나스닥보다 ${Math.abs(diff).toFixed(2)}%p ${diff>0?"강했습니다":"약했습니다"}.`;
    const mode=live?"정규장":ref?"장후 참고":"지난 장 참고";
    return {mode,day,live,market,tone:live?snap.tone:"neutral",summary:`금리 ${direction} · 증시 ${market}`,
      why:reason+" "+sox,spread:true};
  }
  let dailyRates=[], fredHy=null, macroHy=null;
  function freshDate(date,day) {
    const gap=(Date.parse(day)-Date.parse(date))/86400000;
    if(!(gap>=0 && gap<=5)) return false;
    let weekdays=0;
    for(let i=1;i<=gap;i++) if(![0,6].includes(new Date(Date.parse(date)+86400000*i).getUTCDay())) weekdays++;
    return weekdays<=3;
  }
  function creditFor(day,fred,macro) {
    const valid=x=>x?.usable===true && Number.isFinite(x.bp) && x.bp>0 && Number.isFinite(x.change)
      && freshDate(x.date,day);
    const f=valid(fred), m=valid(macro);
    if(f && m && fred.date===macro.date && (Math.abs(fred.bp-macro.bp)>.5 || Math.abs(fred.change-macro.change)>1)) return {error:"출처 간 수치 불일치"};
    if(f && (!m || fred.date>=macro.date)) return {...fred,source:"FRED"};
    if(m) return {...macro,source:"매크로"};
    return {error:"최근 하이일드 확인 대기"};
  }
  function pressure(state,rows,history,fred,macro,today) {
    const day=state.day || today, hy=creditFor(day,fred,macro);
    const data=history.filter(x=>x?.date<=day);
    const last=data.at(-1), changes={};
    for(const n of [5,20]){
      const base=data.at(-1-n);
      if(base && freshDate(last.date,day) && ["10","2"].every(k=>Number.isFinite(last[k])&&Number.isFinite(base[k]))){
        changes[n]=["10","2"].map(k=>+((last[k]-base[k])*100).toFixed(1));
      }
    }
    const rs=state.spread?+(rows.SOX.pct-rows.IXIC.pct).toFixed(2):null;
    const result=(tone,label,reason)=>({tone,label,reason,rs,changes,hy,date:last?.date});
    if(!state.spread || !freshDate(day,today)) return result("wait","판정 대기","같은 거래일의 최신 금리와 지수를 기다립니다.");
    if(hy.error || !changes[20] || !changes[5]) return result("wait","판정 대기",hy.error||"5일·20일 비교 자료 대기");
    const rates=[rows["10"].bp,rows["2"].bp];
    const down=rates.every(n=>n<=-2), up=rates.every(n=>n>=2);
    const rising=changes[5].every(n=>n>=5) || changes[20].every(n=>n>=10);
    const easing=changes[5].every(n=>n<=-5) || changes[20].every(n=>n<=-10);
    const conflicting=rising && easing;
    const ahead=rs>=0 && rows.SOX.pct>0;
    if(hy.bp>=500 || hy.change>=100)
      return result("red","신용 위험 확대",hy.bp>=500?"하이일드가 500bp 이상입니다.":"하이일드가 20관측일간 100bp 이상 확대됐습니다.");
    if(down && state.market==="하락")
      return result("red","경기 둔화 우려","두 금리가 내리는데 주가도 하락했습니다. 경기와 신용 지표를 확인하세요.");
    if(state.market==="하락" && (up || rising))
      return result("red","금리 부담 확대","두 금리의 동반 상승과 증시 약세가 겹쳤습니다.");
    if(hy.bp>=450 || hy.change>=50)
      return result("orange","신용 부담 경계","하이일드 수준 또는 확대 폭이 주의 기준을 넘었습니다.");
    if(up || (rising && !down && !conflicting))
      return result("orange","금리 부담 경계",up?"두 금리가 전일보다 각각 2bp 이상 올랐습니다.":
        (changes[5].every(n=>n>=5)?"5일간 두 금리가 각각 5bp 이상 올랐습니다.":"20일간 두 금리가 각각 10bp 이상 올랐습니다."));
    if((down || (easing && rates.every(n=>n<2))) && !rising && state.market==="상승" && ahead)
      return result("green","금리 부담 완화","두 금리가 하락하고 신용 경보 없이 반도체가 시장 상승에 동참했습니다.");
    if(rising || easing || down || !ahead || state.market!=="상승" || rates.some(n=>Math.abs(n)>=2))
      return result("yellow","신호 혼재",!ahead?"반도체가 하락했거나 나스닥 상승세에 못 미쳤습니다.":"금리 추세와 당일 증시 반응을 더 확인하세요.");
    return result("yellow","금리 안정","두 금리의 일간 변화가 2bp 미만이며 신용 경보가 없습니다.");
  }
  function showRates(next) {
    const panel=$("usRates");
    if (!panel) return;
    if (next?.rows && Number.isFinite(next.at) && next.at>(rateSnapshot?.at||0)) rateSnapshot=next;
    if (!rateSnapshot) return;
    const {rows}=rateSnapshot, state=rateView(rateSnapshot,Date.now()/1000);
    const put=(sel,value)=>{ const el=panel.querySelector(sel); if(el.textContent!==value) el.textContent=value; };
    const signal=pressure(state,rows,dailyRates,fredHy,macroHy,nyDay(Date.now()/1000));
    panel.dataset.pressure=signal.tone;
    put(".pressureName","종합 · "+signal.label);
    put(".pressureWhy",signal.reason);
    for(const n of [5,20]){
      const values=signal.changes[n];
      put("[data-horizon='"+n+"'] b",values?values.map(v=>signedRate(v)+"bp").join(" / "):"—");
      put("[data-horizon='"+n+"'] small",values?signal.date.slice(5)+" 기준 · 10년 / 2년":"비교 대기");
    }
    const {hy,rs}=signal;
    put(".pressureHy b",hy.error?"—":hy.bp+"bp · "+signedRate(hy.change)+"bp");
    put(".pressureHy small",hy.error||hy.date.slice(5)+" · 20관측일 변화 · "+hy.source);
    put(".pressureRs b",rs==null?"—":signedRate(rs,2)+"%p");
    put(".pressureRs small",rs==null?"비교 대기":"당일 · SOX − 나스닥");
    panel.dataset.tone=state.tone||"neutral";
    put(".rateTime",state.day?`${state.mode} · 미국 ${state.day.slice(5)}`:state.mode);
    put(".rateSummary",state.summary?"당일 · "+state.summary:"비교 대기");
    put(".rateVerdict",state.why);
    const term=(key,value,delta,stamp)=>{
      const sel='[data-term="'+key+'"] ';
      put(sel+"b",value);
      put(sel+"strong",delta==null?"—":signedRate(delta)+"bp");
      panel.querySelector(sel+"strong").className=rateSign(delta);
      put(sel+"small",stamp);
    };
    for (const key of ["10","2"]) {
      const x=rows[key];
      if (Number.isFinite(x?.value) && Number.isFinite(x.bp) && x.at>0)
        term(key,x.value.toFixed(3)+"%",x.bp,rateClock(x.at)+" KST");
      else term(key,"—",null,"수신 대기");
    }
    if(state.spread) {
      const curve=+((rows["10"].value-rows["2"].value)*100).toFixed(1);
      const delta=+(rows["10"].bp-rows["2"].bp).toFixed(1);
      term("spread",signedRate(curve)+"bp",delta,curve<0?"장단기 금리 역전":curve===0?"두 금리 동일":"10년물이 더 높음");
    } else term("spread","—",null,"비교 대기");
    const max=Math.max(.2,...Object.keys(rateIndices).map(k=>Math.abs(rows[k]?.pct)||0));
    for(const key of Object.keys(rateIndices)) {
      const row=panel.querySelector('[data-index="'+key+'"]'), x=rows[key];
      const ok=Number.isFinite(x?.pct), n=ok?x.pct:0;
      row.className="rateStock "+rateSign(n);
      row.querySelector("i").style.width=(Math.abs(n)*50/max)+"%";
      row.querySelector("b").textContent=ok?signedRate(n,2)+"%":"—";
      put(".rateSources [data-stamp="+key+"]",x?.at?rateClock(x.at):"대기");
    }
  }
  function rateHistory(panel,history) {
    const host=panel.querySelector(".rateHistory");
    if(!host._layout) host._layout=host.innerHTML;
    if(!host.querySelector("select")) host.innerHTML=host._layout;
    const rows=(history||[]).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d?.date) && rateKeys.every(k=>Number.isFinite(d[k]) && (!(k in rateIndices)||d[k]>0)));
    if (rows.length<6) {
      host.innerHTML="<p>금리와 지수를 함께 비교할 수 있는 일별 자료가 부족합니다.</p>";
      return;
    }
    const equity=host.querySelector("select"), slider=host.querySelector("input");
    const buttons=Array.from(host.querySelectorAll("button"));
    let period=rows.length>=21?20:5, days;
    function draw() {
      days=rows.slice(-period-1);
      for (const b of buttons) {
        b.disabled=+b.value>=rows.length;
        b.setAttribute("aria-pressed",String(period===+b.value));
      }
      const first=days[0], last=days.at(-1);
      const series=key=>days.map(d=>key in rateIndices?(d[key]/first[key]-1)*100:(d[key]-first[key])*100);
      const ten=series("10"),two=series("2"),eq=series(equity.value);
      const bound=(...values)=>Math.max(.01,...values.flat().map(Math.abs));
      const top=bound(ten,two), bottom=bound(eq);
      function path(values,base,mx,cls) {
        const points=values.map((n,i)=>`${i*1000/period},${base-n*36/mx}`).join(" ");
        return `<polyline class="${cls}" points="${points}" fill="none" vector-effect="non-scaling-stroke"/>`;
      }
      host.querySelector("svg").innerHTML=`<path d="M0 44H1000M0 136H1000" stroke="var(--line)" stroke-dasharray="5 4"/>
        ${path(ten,44,top,"ten")}${path(two,44,top,"two")}${path(eq,136,bottom,"eq")}`;
      host.querySelector(".rateRange").textContent=first.date+" ~ "+last.date+" · 미국 거래일";
      const scale=limit=>`<span><i>+${limit}</i><i>0</i><i>−${limit}</i></span>`;
      host.querySelector(".rateScales").innerHTML=scale(top.toFixed(1)+"bp")+scale(bottom.toFixed(2)+"%");
      // The daily feed is published to two decimals. Use integer bp at the threshold.
      let higher=0, rose=0, fell=0;
      for(let i=1;i<days.length;i++){
        const prev=days[i-1], curr=days[i];
        if(Math.round((curr["10"]-prev["10"])*100)<2) continue;
        higher++;
        if(curr[equity.value]>prev[equity.value]) rose++;
        if(curr[equity.value]<prev[equity.value]) fell++;
      }
      const counts=higher ? `${rateIndices[equity.value]} 상승 ${rose}일 · 하락 ${fell}일 · 보합 ${higher-rose-fell}일` : "비교할 날이 없습니다.";
      host.querySelector(".rateStats").innerHTML=`<b>10년물 2bp 이상 상승 ${higher}일</b><span>${counts}</span>`;
      slider.max=period;
      slider.value=period;
      showDay();
    }
    function showDay() {
      const i=+slider.value, d=days[i], first=days[0], key=equity.value;
      const fmt=k=>signedRate(+((d[k]-first[k])*100).toFixed(1))+"bp";
      const ret=signedRate((d[key]/first[key]-1)*100,2)+"%";
      host.querySelector(".rateCursor").style.left=(100*i/period)+"%";
      const legend=host.querySelector(".rateLegend");
      legend.innerHTML=`<b>${d.date.slice(5)}</b><span class="ten">10년 ${fmt("10")}</span><span class="two">2년 ${fmt("2")}</span><span class="eq">${rateIndices[key]} ${ret}</span>`;
      slider.setAttribute("aria-valuetext",d.date+" "+Array.from(legend.querySelectorAll("span"),s=>s.textContent).join(" "));
    }
    for(const b of buttons) b.onclick=()=>{period=+b.value;draw()};
    equity.onchange=draw;
    slider.oninput=showDay;
    const plot=host.querySelector(".ratePlot");
    function point(e) {
      const rect=plot.getBoundingClientRect();
      slider.value=Math.round((e.clientX-rect.left)*period/rect.width);
      showDay();
    }
    plot.onpointerdown=point;
    plot.onpointermove=e=>{if(e.pointerType==="mouse"||e.buttons)point(e)};
    draw();
  }
  function ratePanel() {
    const panel=document.createElement("section");
    panel.id="usRates";
    panel.setAttribute("aria-label","미국 국채와 증시");
    panel.innerHTML=`
      <div class="rateTitle"><h2>미국 국채와 증시</h2><span class="rateTime">자료 확인 중</span></div>
      <div class="pressureBanner" role="status">
        <b class="pressureName">판정 대기</b><span class="pressureWhy">금리·신용·반도체 자료 확인 중</span>
        <a href="macro/">매크로 대시보드 ›</a>
      </div>
      <div class="pressureFactors">
        <div data-horizon="5">5일 금리 변화<b>—</b><small></small></div>
        <div data-horizon="20">20일 금리 변화<b>—</b><small></small></div>
        <div class="pressureHy">하이일드 스프레드<b>—</b><small></small></div>
        <div class="pressureRs">반도체 상대강도<b>—</b><small></small></div>
      </div>
      <div class="rateCall"><b class="rateSummary">비교 대기</b><span class="rateVerdict"></span></div>
      <div class="rateBody">
        <div class="rateTerms">${[["10","미국 10년물"],["2","미국 2년물"],["spread","금리 차 · 10년−2년"]].map(([k,name])=>
          `<div class="rateTerm" data-term="${k}"><span>${name}</span><div><b>—</b> <strong></strong></div><small></small></div>`).join("")}
        </div>
        <div class="rateStocks">${Object.entries(rateIndices).map(([k,name])=>
          `<div class="rateStock" data-index="${k}"><span>${name}</span><div><i></i></div><b>—</b></div>`).join("")}</div>
      </div>
      <div class="rateFoot">전일 대비 · 1bp = 0.01%p · 장후에는 지수 종가와 이후 금리의 시점이 다를 수 있습니다.</div>
      <details class="rateTrend"><summary>금리와 지수 추이 비교</summary>
        <div class="rateHistory">
          <div class="rateControls"><select aria-label="비교할 미국 지수">${Object.entries(rateIndices).map(([k,name])=>`<option value="${k}" ${k==="SOX"?"selected":""}>${name}</option>`).join("")}</select>
            <div role="group" aria-label="비교 기간">${[5,20,60].map(n=>`<button type="button" disabled value="${n}">${n}일</button>`).join("")}</div>
          </div>
          <span class="rateRange">일별 자료 확인 중</span>
          <div class="rateStats"></div><div class="rateLegend"></div>
          <div class="rateLines"><div class="rateScales"></div>
            <div class="ratePlot"><svg viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true"></svg><i class="rateCursor"></i></div>
          </div>
          <input type="range" min="0" aria-label="비교 날짜">
          <small>위쪽은 첫날 대비 금리 변화(bp), 아래쪽은 지수 수익률(%)입니다. 날짜를 움직여 비교하세요.</small>
          <small>상승·하락 일수는 직전 공통 관측일과 비교합니다. 같은 날의 움직임을 집계한 값으로, 이후 상승 확률을 뜻하지 않습니다.</small>
          <small>미 재무부 일별 금리와 지수 종가가 모두 있는 날만 셉니다. 위의 장중 금리와는 출처와 기준 시각이 다릅니다.</small>
        </div>
      </details>
      <details><summary>판정 기준과 시세 시각</summary>
        <p><b>금리 부담 신호등 [프로그램 기본값]</b> · 장중 금리와 지수는 새 시세가 들어올 때 재판정합니다. 5일·20일은 미 재무부 금리와 지수 종가의 최근 공통 관측일 기준입니다. 하이일드는 일별 발표치로, 장중 가격과 다르게 시차가 있습니다.</p>
        <p>두 금리가 각각 당일 2bp, 5일 5bp, 20일 10bp 이상 같은 방향으로 움직이면 해당 기간의 상승·하락으로 봅니다. 반도체 상대강도는 당일 필라델피아 반도체 등락률에서 나스닥 종합 등락률을 뺀 값입니다.</p>
        <p>빨강 · 하이일드 500bp 이상 또는 20관측일간 100bp 이상 확대, 증시 하락과 두 금리 동반 상승, 또는 당일 금리 동반 하락과 증시 하락이 겹친 경우입니다. 경기 둔화 여부는 별도 확인이 필요합니다.</p>
        <p>주황 · 하이일드 450bp 이상 또는 20관측일간 50bp 이상 확대, 두 금리 동반 상승에 주의합니다. 당일 동반 하락이나 5일·20일 방향 충돌 시 중기 금리 상승만으로 주황을 표시하지 않습니다.</p>
        <p>초록 · 두 금리가 하락하고 반대 방향의 상승 추세나 신용 경보가 없으며, 증시 상승과 반도체 상승률이 나스닥 이상인 경우입니다. 노랑은 안정 또는 혼재, 회색은 판정 자료 부족입니다. 신호등은 매매 지시가 아닙니다.</p>
        <p>매크로 대시보드와 <a href="https://fred.stlouisfed.org/series/BAMLH0A0HYM2" target="_blank" rel="noopener">FRED 하이일드 OAS</a>에서 최근 확인된 값을 사용합니다. 일별 자료가 3평일 또는 5일을 넘겨 지연되면 종합 판정을 보류합니다.</p>
        <p>금리는 전일 대비 ±2bp 이상일 때 방향을 반영합니다. 두 금리가 반대 방향으로 기준을 넘으면 혼조, 둘 다 2bp 미만이면 안정입니다.</p>
        <p>세 지수 중 두 개 이상이 전일 종가 대비 0.2% 이상 같은 방향으로 움직이면 상승 또는 하락, 나머지는 혼조입니다.</p>
        <p>정규장 중 5분 넘게 지연되면 판정을 보류합니다. 지난 장은 마감 이후 자료를 요약한 참고용입니다. 금리와 주가의 동반 움직임만으로 원인을 확정할 수 없습니다.</p>
        <p class="rateSources">지수 시세 시각(KST) · ${Object.entries(rateIndices).map(([k,name])=>`${name} <span data-stamp="${k}">대기</span>`).join(" · ")}</p>
        <small>TradingView 국채 금리 · Yahoo Finance 지수 · <a href="https://home.treasury.gov/treasury-daily-interest-rate-xml-feed" target="_blank" rel="noopener">미 재무부 일별 금리</a></small>
      </details>`;
    async function loadDaily(){
      if(document.hidden && dailyRates.length) return;
      const fetchJson=async url=>{
        const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
        if(!r.ok) throw new Error("자료 수신 실패");
        return r.json();
      };
      const credit=fetchJson("https://serotonin-macro-dashboard.vercel.app/credit.json").then(packet=>{
        macroHy=packet.credit?.metrics?.find(m=>m.url?.endsWith("/BAMLH0A0HYM2") && m.comparison==="20관측일");
        showRates();
      }).catch(()=>{macroHy=null;showRates()});
      await fetchJson("us-rates.json").then(snap=>{
        if(Array.isArray(snap?.history) && snap.history.length){
          const changed=JSON.stringify(dailyRates)!==JSON.stringify(snap.history);
          dailyRates=snap.history;
          if(changed) rateHistory(panel,dailyRates);
        } else if(!dailyRates.length) rateHistory(panel,[]);
        fredHy=snap?.highYield;
        showRates(snap);
      }).catch(()=>{if(!dailyRates.length) rateHistory(panel,[]);});
      await credit;
      if (!rateSnapshot) panel.querySelector(".rateTime").textContent="시세 수신 대기";
    }
    loadDaily();
    setInterval(loadDaily,300000);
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
  return {mount,startLife,mountStockSearch,rateView,pressure,showRates,prepare,updateSectors,sync,breadth,levels,status,ftd,interests,signalCodes,fundSignals,homeSection,showWaves,mountSectorLinks,showAccumulation};
})();
