(() => {
  "use strict";
  const paper = document.getElementById("tab-usindex");
  if (!paper) return;
  const root = document.createElement("section");
  root.id = "usMarket";
  root.hidden = true;
  root.setAttribute("aria-label", "미국 시장 종가 분석");
  paper.before(root);
  const names = {SOX:"필라델피아 반도체", NDX:"나스닥100", SPX:"S&P 500", NASDAQ:"나스닥 종합"};
  const num = (v,n=2) => v.toLocaleString("ko-KR",{minimumFractionDigits:n, maximumFractionDigits:n});
  const pct = (v,n=2) => (v>0?"+":"")+num(v,n)+"%";
  const ratio = (a,n) => n ? num(100*a/n,1)+"%" : "—";
  const escape = s => String(s).replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";");
  const metric = (k,v) => `<div class="umLine"><span>${k}</span><strong>${v}</strong></div>`;
  let active = "SOX", model, busy = false, last = 0;
  const kind = flag => ["exit","half","reduce"].includes(flag) ? "danger" : flag ? "caution" : "neutral";
  const verdict = {exit:"정리 신호", half:"레버리지 중단", reduce:"비중 축소", pause:"신규 매수 주의",
    watch:"3단계 경계", weak:"내부 체력 약화"};
  function reasons(s) {
    const why = {
      exit:`${s.week.slice(5)} 주봉 종가 ${num(s.weekly)}p가 30주선 아래`,
      half:(s.drawdown<=-20?`52주 고점 대비 ${pct(s.drawdown)}`:"조정 진입")+" · 일반 비중 절반",
      reduce:"종가가 50일선과 직전 20일 저점을 모두 이탈",
      pause:[s.close<s.ma50?"50일선 아래":"",s.dist>=4?`분산일 ${s.dist}회`:"",!s.ftd?"유효 FTD 없음":""].filter(Boolean).join(" · "),
      watch:"주봉 상승세 둔화", weak:"20일선과 50일선 위 종목 비율이 동반 하락"
    };
    if(s.alerts.includes("exit")) why.half=why.half.split(" · ")[0]+" · 정리 신호 우선";
    return s.alerts.map(k=>`<div class="umReason ${kind(k)}"><b>${verdict[k]}</b> ${why[k]}</div>`).join("") ||
      '<div class="umReason neutral">해당 경보 없음 · 진입 조건은 별도 확인</div>';
  }
  function breadth(b) {
    if (!b.total) return '<p>나스닥 종합은 기존 모의전략의 기준 지수입니다. 대형 기술주 참여도는 나스닥100에서 확인하세요.</p><button data-us="NDX">나스닥100 보기 →</button>';
    if (!b.ready) return `<p>종가 일치 ${b.n}/${b.total}종목 · 90% 미만으로 판정 보류</p>`;
    const bar = (label,v,prev) => `<div class="umBar"><span>${label}</span><i><i style="width:${v}%"></i></i><strong>${num(v,1)}%</strong><small>${pct(v-prev,1)}p</small></div>`;
    return `<div class="umLine"><b>상승 ${b.up} · 하락 ${b.down} · 보합 ${b.n-b.up-b.down}</b><small>${b.n}/${b.total}종목</small></div>
      <div class="umScale">종가 기준 · 전일 대비</div>
      ${bar("20일선 위",b.above20,b.prev20)}${bar("50일선 위",b.above50,b.prev50)}
      ${metric("와인스타인 2단계",`${b.two}/${b.stages} · ${ratio(b.two,b.stages)}`)}
      ${metric(`52주 신고가 / 신저가 (${b.long}개)`,`${b.highs} / ${b.lows}`)}
      ${metric("상승 / 하락 거래량", `${num(b.upvol/1e8,2)}억 / ${num(b.downvol/1e8,2)}억 주`)}
      <small>${active==="SOX"?"SOXQ 보유 주식으로 근사":"구성 종목 기준"} · 명단 ${b.asof||model.members} 기준</small>`;
  }
  function cases(s) {
    const h = s.history;
    const trend = `${s.stage}단계 · 20일선 ${s.key[1]?"위":"이하"} · 50일선 ${s.key[2]?"위":"이하"} · FTD ${s.ftd?"유효":"미완성"}`;
    const explanation = `<p>${trend}</p>`;
    if (!h.n) return explanation+"<p>같은 조건으로 60거래일을 채운 사례가 없습니다.</p>";
    const rows = [5,20,60].map(t=>{
      const r = h[t];
      return `<div class="umCase"><b>${t}거래일</b>${metric("상승",`${r.wins}/${h.n} · ${ratio(r.wins,h.n)}`)}
      ${metric("평균",pct(r.avg))}${metric("중앙값",pct(r.median))}
      ${metric("최악의 낙폭",pct(r.worst))}${metric("FTD 무효",r.fail==null?"해당 없음":ratio(r.fail,h.n))}</div>`;
    }).join("");
    return explanation+`<div class="umCases">${rows}</div>
      <p>${h.n<20?"표본 20건 미만 · 해석 주의. ":""}과거 상승 비율은 향후 상승 확률을 보장하지 않습니다.</p>
      <details><summary>비교 기준과 기준일 ${h.n}건</summary>
      <p>2010년 이후 미국 종가 기준으로 위 네 조건이 같은 첫날을 선택하고 60거래일 간격을 둡니다. 60거래일이 경과한 사례만 세 기간에 함께 씁니다. 현재 구성 종목의 체력은 과거 조건에서 제외했습니다.</p>
      <p>다음 거래일 ${s.etf} 수정 시가에 진입해 각 기간 종가까지 보유한 수익률입니다. 최악의 낙폭은 진입가와 이후 종가로 계산한 고점 대비 하락률 중 가장 큰 값입니다. 장중 손실·비용·세금·손절은 반영하지 않았습니다. FTD 무효는 기존 FTD가 기간 안에 취소된 비율입니다.</p>
      <p>${h.days.join(" · ")}</p></details>`;
  }
  function detail(){
    const s = model.cards[active];
    const target = (label,price,base=s.close) => metric(label,`${num(price)}p <small>${pct(100*(price/base-1))}</small>`);
    root.querySelector(".umTabs").innerHTML=Object.entries(names).map(([key,name])=>{
      const c=model.cards[key], f=c.alerts[0];
      return `<button data-us="${key}" aria-pressed="${key===active}"><b>${name}</b><span>${num(c.close)}p</span><small class="${kind(f)}">${c.stage}단계 · ${verdict[f]||"경보 없음"}</small></button>`;
    }).join("");
    root.querySelector(".umBody").innerHTML=`<div class="umCols">
      <article><h3>시장 내부 체력 <small>${names[active]}</small></h3>${breadth(s.breadth)}</article>
      <article><h3>하락 조기 경보 <small>종가 기준</small></h3>${reasons(s)}
      ${target("50일선",s.ma50)}${target("직전 20일 저점",s.low)}${target("확정 30주선",s.ma30)}
      <small>표시 종가에서 각 기준까지 거리 · 30주선 4주 변화 ${pct(s.slope)}</small>
      ${metric(s.ftd?"FTD "+s.ftd:"FTD 미완성",s.ftd?`분산일 ${s.dist}회`:s.rally?"반등 시도":"조정")}
      <small>${s.volume?`거래량은 ${s.volume} 사용 · `:""}[와인스타인·클로드·프로그램 기본값]</small></article>
      </div>
      <div class="umRel"><b>반도체 상대강도</b><small>SOXX − QQQ</small>${model.relative.map((v,i)=>`<span>${[1,5,20][i]}일 <b>${pct(v)}p</b></span>`).join("")}</div>
      <article class="umHistory"><h3>과거 유사 사례 <small>${names[active]} → ${s.etf} · ${s.history.n}건</small></h3>${cases(s)}</article>`;
  }
  function ftdFunds(){
    const groups=[["SOX",["SOXX","SOXL"]],["NASDAQ",["QQQ","QLD","TQQQ"]]];
    return `<article class="umFTD"><h3>FTD 이후 ETF 누적 수익률 <small>미국 ${model.day} 종가</small></h3>
      <p>각 지수의 유효 FTD 확정 다음 거래일 시가에 매수해 계속 보유한 경우입니다. 달러 기준 수정주가로 계산하며 수수료·세금·환율은 제외합니다. 실제 모의계좌 성과는 아래에서 확인하세요.</p>
      <div class="umCols">${groups.map(([key,symbols])=>{
        const card=model.cards[key], data=card.ftdReturns;
        const ready=card.ftd && data?.signal===card.ftd && data?.day===model.day;
        const note=!card.ftd?"FTD 미완성":!ready?"자료 대기":!data.entry?"진입 대기":"";
        const when=note || `${data.entry.slice(5)} 시가 → ${model.day.slice(5)} 종가 · ${data.sessions}거래일`;
        return `<section><b>${names[key]}</b> <small>${card.ftd?card.ftd+" FTD":"FTD 미완성"}</small>
         <div class="umPeriod">${when==="진입 대기"?"다음 거래일 시가 기준 · 마감 후 집계":when}</div>
         ${symbols.map(symbol=>{
           const r=ready && data.funds?.[symbol], valid=!note && Number.isFinite(r?.pct);
           return `<div class="umEtf"><b>${symbol}</b><small>${valid?"$"+num(r.entry)+" → $"+num(r.close):""}</small>
             <strong class="${valid && r.pct>0?"umGain":valid && r.pct<0?"umLoss":""}">${valid?pct(r.pct):note||"자료 대기"}</strong></div>`;
         }).join("")}</section>`;
      }).join("")}</div></article>`;
  }
  function funds(){
    const target = root.querySelector(".umFunds");
    if (!target) return;
    const status = a => a?.state?.pending ? "매수 대기" : a?.positions?.length ? "모의 보유" : a?.state?.assessment ? "대기" : "미집계";
    const rows = (paper.usFunds||[]).map(f=>{
      const a=f.accounts, day=a[0]?.state?.assessment?.day;
      return `<button data-fund="${escape(f.symbol)}"><b>${escape(f.symbol)} ›</b><span>${f.index==="SOX"?"SOX":"나스닥 종합"}</span><span>${status(a.find(x=>x.key.endsWith("E")))}</span><span>${status(a.find(x=>x.key.endsWith("C")))}</span><small>${escape(day?.slice(5)||"—")}</small></button>`;
    }).join("");
    target.innerHTML=rows?'<div><span>ETF</span><span>모의 기준</span><span>조기 회복</span><span>확인형</span><span>종가일</span></div>'+rows:"모의계좌 자료를 기다리는 중입니다.";
  }
  function render(){
    const old = Date.now() - Date.parse(model.day+"T21:00:00Z") > 86400000*3;
    root.innerHTML=`<div class="umLine umHeader"><h2>미국 지수 투자</h2><small>미국 ${model.day} 종가${old?" · 갱신 지연":""}</small></div>
      <div class="umTabs" role="group" aria-label="분석 지수"></div><div class="umBody"></div>
      <details class="umHelp"><summary>체력과 경보 읽는 법</summary>
      <p>20일선·50일선 위 종목 비율이 함께 떨어지면 체력 약화로 표시합니다. 2단계는 확정 주봉이 충분한 종목, 신고가·신저가는 252거래일이 있는 종목만 집계합니다. 거래량은 보합을 제외한 주식 수 합계입니다.</p>
      <p>3단계는 경계, 50일선 아래 또는 분산일 4회 이상이나 FTD 미완성은 신규 매수 주의입니다. 50일선과 직전 20일 저점을 종가로 함께 이탈하면 비중 축소, 조정 진입 또는 52주 고점 대비 20% 이상 하락하면 레버리지 중단, 주봉이 30주선 아래에서 마감하면 정리 신호입니다. 여러 신호가 겹치면 정리 신호를 우선합니다.</p>
      <p>재진입은 유효 FTD, 50일선 회복, 30주선 상승을 함께 확인하고 계획 비중의 1/3부터 검토합니다. 레버리지는 2단계도 확인합니다. 모의전략과 별도인 관찰 기준입니다. [와인스타인·클로드·프로그램 기본값]</p>
      <p>미국 정규장 마감 후 전 종목 검색 때 갱신 · Yahoo Finance 일봉 · Nasdaq 및 S&P 500 구성 목록 · SOXQ 보유 주식. 금요일 휴장 주의 주봉은 다음 주 첫 종가부터 반영합니다.</p></details>
      <details class="umOpening"><summary>미국 개장 상세 · SOXX 첫 30분과 거래량, 금리·발표 일정</summary></details>
      ${ftdFunds()}
      <article><h3>ETF 모의전략 현황</h3><p>나스닥100은 비교용입니다. QQQ·QLD·TQQQ 모의매매는 나스닥 종합을 따릅니다.</p><div class="umFunds"></div></article>`;
    detail();
    funds();
    const opening = root.querySelector(".umOpening");
    opening.ontoggle = () => {
      if(!opening.open || root.hidden){ opening.querySelector("iframe")?.remove(); return; }
      const frame=document.createElement("iframe");
      frame.title="미국 개장 분봉과 동반 강세";
      frame.src="../opening/?embed=1";
      frame.onload=()=>{
        const main=frame.contentDocument?.querySelector("main");
        if(main) new frame.contentWindow.ResizeObserver(()=>{frame.style.height=Math.ceil(main.getBoundingClientRect().height+8)+"px"}).observe(main);
      };
      opening.append(frame);
    };
  }
  root.onclick = e => {
    const btn=e.target.closest("button");
    if(!btn) return;
    if(btn.dataset.us) {
      active=btn.dataset.us;
      detail();
      root.querySelector('.umTabs [aria-pressed="true"]').focus({preventScroll:true});
    } else if(btn.dataset.fund){
      paper.querySelector('[data-index-fund="'+btn.dataset.fund+'"]')?.click();
      paper.scrollIntoView({block:"start"});
    } else if(btn.hasAttribute("data-retry")) load();
  };
  async function read(url){
    const res=await fetch(url,{cache:"no-cache",signal:AbortSignal.timeout?.(8000)});
    if(!res.ok) throw Error();
    const d=await res.json();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.day) || !Object.keys(names).every(k=>d.cards?.[k]?.history))throw Error();
    return d;
  }
  async function load(){
    if(busy||root.hidden) return;
    busy=true;
    if(!model)root.textContent="미국 시장 종가를 확인하고 있습니다.";
    try{
      const results=await Promise.allSettled(["us-market.json","https://raw.githubusercontent.com/serotonin-1207/serotonin-watchlist/search/us-market.json"].map(read));
      const best=results.map(r=>r.value).filter(Boolean).sort((a,b)=>b.day.localeCompare(a.day))[0];
      if(!best)throw Error();
      if(!model || best.day>model.day || (best.day===model.day && JSON.stringify(best.cards)!==JSON.stringify(model.cards))){model=best;render()}
      last=Date.now();
    }catch{
      if(!model)root.innerHTML='미국 종가 자료를 불러올 수 없습니다. <button data-retry>다시 시도</button>';
    }finally{busy=false}
  }
  function sync(){
    root.hidden=paper.classList.contains("hidden");
    document.body.classList.toggle("usInvesting",!root.hidden);
    if(root.hidden){
      const d=root.querySelector(".umOpening");
      if(d)d.open=false;
    }else if(Date.now()-last>900000) load();
  }
  new MutationObserver(sync).observe(paper,{attributes:true,attributeFilter:["class"]});
  paper.addEventListener("usfunds",funds);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
  setInterval(()=>{if(!document.hidden)sync()},900000);
  sync();
})();
