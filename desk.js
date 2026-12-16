/* The live quote and FTD snapshot deliberately retain separate timestamps. */
window.Desk = (() => {
  const seen = new Set();
  const guideUrl = window.location?.protocol === "file:"
    ? "https://serotonin-1207.github.io/serotonin-watchlist/guide/"
    : "guide/";
  function ftd(x,date,price) {
    const f=x.ftd, level=f?.low?.price;
    if (!level || !price || !(f.state==="uptrend" || f.rally_day>0)) return f;
    const start=f.day1 || f.low.date, id=[x.code,start,level].join(":");
    if ((date>start && price<level) || (x.lows||[]).some(([day,low])=>day>start && low>0 && low<level)) {
      seen.add(id);
      try {sessionStorage.setItem("ftd:"+id,"1")} catch {}
    }
    let broken=seen.has(id);
    try {broken ||= sessionStorage.getItem("ftd:"+id)==="1"} catch {}
    const gap=(price/level-1)*100;
    const distance=gap===0?"저점과 동일":"저점보다 "+Math.abs(gap).toFixed(2)+"% "+(gap>0?"위":"아래");
    return {...f,broken,distance};
  }
  function status(code,date,q,stamp=Date.now()) {
    const kr=/^\d{6}$|^KOS/.test(code), tz=kr?"Asia/Seoul":"America/New_York";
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
    const pivot=r.canslim?.pivot || r.kk?.pivot || r.high20, peak=r.pull?.hi60;
    if(!pivot && !peak)return "";
    const val=x=>x?money({...r,price:r.market==="KR"?Math.round(x):x}):"—";
    return `<div class="levels"><span>${r.high20&&!r.kk?"20일 고가":"돌파 기준가"}<b>${val(pivot)}</b></span><span>눌림 가격대<b>${peak?val(peak*.75)+"~"+val(peak*.85):"—"}</b></span><span>기준가 −8%<b>${val(pivot*.92)}</b></span></div>`;
  }
  // Keep a single dated snapshot. Streaming prices can overwrite the last daily bar.
  const waves={};
  function prepare(data) {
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
      const ranked=[];
      for(const g of sectorList([...unique.values()])) {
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
      waves[m]={date,built:data.built,ranked:[...leads,...rising],top:top.sort((a,b)=>Number(b.leader)-Number(a.leader))};
    }
  }
  // Keep ambiguous themes separate from single-fund signals.
  function interests(m,funds,uses){
    const w=waves[m], marks=new Map(), links=[];
    if(!w)return {marks,html:""};
    const stageLink = (extra = "") => `<a class="stageGuide${extra}" href="${guideUrl}#stages" aria-label="와인스타인 4단계 설명 보기">와</a>`;
    const card = ({mark, target, label, name, two, total, source}) => `
      <div class="interest" data-mark="${mark}" ${target}>
        <button type="button" class="interestOpen"><span>${label}</span><b>${esc(name)}</b></button>
        ${stageLink(" cardStageGuide")}
        <small class="interestStats"><strong>2단계 ${two}/${total}</strong><span class="interestSource">${source}</span></small>
        <i aria-hidden="true">›</i>
      </div>`;
    for(const g of w.ranked){
      const color=!g.leader?"rise":g.day<0?"cool":"lead";
      const fund=uses[g.name]===1 && funds.find(x=>x.sector===g.name);
      if(fund)marks.set(fund.code,{color,label:g.tag,reason:"감시목록 기준"});
      links.push(card({mark:color, target:`data-interest="${esc(g.name)}" data-region="${m}"`,
        label:g.tag, name:g.name, two:g.two, total:g.n, source:"감시종목"}));
    }
    for(const x of funds){
      const p=x.breadth?.[5];
      if(!p || !(p.n>=10 && p.before>=0 && p.after<=p.n && p.after-p.before>=2 &&
          (p.after-p.before)/p.n>=.05) || marks.has(x.code))continue;
      const reason=`5일간 ${p.before}→${p.after}개`;
      marks.set(x.code,{color:"spread",label:"2단계 확산",reason});
      links.push(card({mark:"spread", target:`data-fund-jump="${esc(m+":"+x.code)}"`,
        label:"2단계 확산", name:x.name, two:x.breadth.two, total:x.breadth.valid, source:"ETF 구성종목"}));
    }
    const html=links.length?`<section class="interestList" aria-label="관심 섹터">
      <div><b>관심 섹터</b><small>판정 자료 ${esc(w.built || w.date || "대기")}${w.built?" KST":""}</small></div>
      <p class="interestIntro">최근 강한 섹터와 상승 추세 종목이 늘어나는 섹터를 모았습니다. ${stageLink()}는 와인스타인 주봉 단계이며 2단계는 상승 추세입니다.</p>
      ${links.join("")}</section>`:"";
    return {marks,html};
  }
  function openSectorWatch(name, region) {
    const url = new URL("watch/", document.baseURI);
    url.searchParams.set("market", region);
    url.searchParams.set("sector", name);
    location.assign(url);
  }
  function showWaves(){
    const panel=$("sectorWave"), w=waves[mk];
    if(!panel||!w)return;
    $("waveDate").textContent=(mk==="KR"?"국내":"미국")+" 감시목록 · "+(w.date||"집계 대기");
    $("waveList").innerHTML=w.top.map(x=>
      `<button type="button" data-wave="${esc(x.name)}" class="${x.leader?"established":"rising"}">
        <span class="waveName"><em>${x.tag}</em><b>${esc(x.name)}</b><i>종목 보기 ›</i></span>
        <span class="waveReturns">1개월 <b class="${tone(x.m1)}">${pct(x.m1)}</b> 5일 <b class="${tone(x.week)}">${pct(x.week)}</b> 하루 <b class="${tone(x.day)}">${pct(x.day)}</b></span>
        <span class="waveBreadth">2단계 ${x.two}/${x.n} · 상승 ${x.up}/${x.n} <strong>${esc(x.names)}</strong></span>
      </button>`).join("")||"<small>현재 주도·부상 기준을 충족한 섹터가 없습니다.</small>";
  }
  function sync(){
    showWaves();
    if (!$("moreStrats"))return;
    document.title=(mk==="KR"?"국내":"미국")+" 감시종목 · 주도주 레이더";
    $("strategy-tabs").querySelectorAll("button").forEach(b=>{
      const key=b.dataset.strategy;
      b.hidden=!!key && key!==strat && !["다바스 V4","주도주 눌림","주도주 돌파","VCP"].includes(key) && !$("moreStrats").checked;
    });
    $("extraHead").textContent=grp!=="all"?grp+" · 필터 변경":"필터·정렬";
    $("shortlist").hidden=!$("focus").innerHTML;
  }
  function homeSection(hash) {
    if (!HOME_PAGE) return;
    const targets = {"#market":"marketDesk", "#flows":"flowsDesk", "#sector":"homeSectors"};
    if (hash === "#breadth") $("showBreadth").click();
    else if (targets[hash]) {
      if (hash === "#sector" && !sideOn() && ixTab === "main") {
        ixTab = mk;
        drawIndices();
      }
      $(targets[hash]).scrollIntoView({block:"start"});
    }
  }
  function mountHome(head) {
    document.body.classList.add("market-home");
    const home = document.createElement("main");
    home.id = "homeDesk";
    home.className = "deskHead";
    home.innerHTML = `
      <div class="homeHeading"></div>
      <section id="marketDesk" aria-labelledby="marketHeading"><h2 id="marketHeading">주요 지수</h2></section>
      <section id="homeSectors" aria-labelledby="homeSectorsHeading">
        <div class="homeSectionHead"><h2 id="homeSectorsHeading">섹터</h2>
          <div class="tabs" id="homeRegion" aria-label="섹터 시장">
            <button type="button" data-region="KR">국내</button><button type="button" data-region="US">미국</button>
          </div>
        </div>
        <section id="sectorWave" aria-label="주도·부상 섹터">
          <div class="waveHead"><b>주도·부상 섹터</b><small id="waveDate"></small></div>
          <div id="waveList"></div>
          <a class="waveGuide" href="${guideUrl}#sectors">섹터 판정 기준 보기</a>
        </section>
        <div class="quick"><button id="showSector" aria-controls="sectorPanel">섹터 등락 순위</button><button id="showBreadth">상승 추세 비율</button></div>
        <section id="sectorPanel" aria-label="섹터 등락 순위" hidden><div id="sectorRows" class="ix-strip"></div></section>
      </section>
      <div id="flowsDesk"><div class="flowEmpty"><h2>국내 투자자별 수급</h2><span>수급 자료를 불러오는 중입니다. 지연되면 자동으로 다시 확인합니다.</span></div></div>`;
    $("title").textContent = "홈";
    $("reload").textContent = "새로고침";
    home.querySelector(".homeHeading").append($("title"), $("reload"));
    home.querySelector("#marketDesk").append($("ix"));
    home.querySelector("#sectorPanel").prepend($("ixtabs"));
    home.querySelector("#flowsDesk").prepend($("flows"));
    head.replaceWith(home);
    $("list").hidden = true;
    document.querySelector("footer").hidden = true;

    const regionButtons = [...$("homeRegion").querySelectorAll("button")];
    function markRegion() {
      for (const button of regionButtons) {
        const on = button.dataset.region === mk;
        button.classList.toggle("on", on);
        button.setAttribute("aria-pressed", String(on));
      }
    }
    markRegion();
    for (const button of regionButtons) {
      button.onclick = () => {
        mk = button.dataset.region;
        sessionStorage.setItem("mk", mk);
        sideTab = mk;
        localStorage.setItem("sideTab", mk);
        if (ixTab !== "main") ixTab = mk;
        markRegion();
        showWaves();
        drawIndices();
      };
    }
    $("waveList").onclick = event => {
      const button = event.target.closest("[data-wave]");
      if (button) openSectorWatch(button.dataset.wave, mk);
    };
    document.addEventListener("click", event => {
      const card = event.target.closest(".interestOpen")?.closest(".interest");
      if (!card) return;
      if (card.dataset.interest) {
        openSectorWatch(card.dataset.interest, card.dataset.region);
        return;
      }
      const fund = document.querySelector('[data-sec="' + CSS.escape(card.dataset.fundJump) + '"]');
      fund?.scrollIntoView({block:"center"});
      fund?.querySelector(".ix-row[role=button]")?.focus({preventScroll:true});
    });
    $("showSector").onclick = () => {
      if (sideOn()) {
        const sidebar = $("side");
        sidebar.querySelector('[data-side="' + mk + '"]')?.click();
        sidebar.scrollTop = 0;
        sidebar.querySelector('[data-side="' + mk + '"]')?.focus({preventScroll:true});
        return;
      }
      ixTab = ixTab === "main" ? mk : "main";
      drawIndices();
      if (ixTab !== "main") $("sectorPanel").scrollIntoView({block:"start"});
    };

    document.body.insertAdjacentHTML("beforeend",`<dialog id="compare" aria-labelledby="compareTitle"><button id="dismiss">닫기</button><h2 id="compareTitle">상승 추세 종목 비율</h2><p>섹터 ETF 구성종목 중 상승 추세(와인스타인 2단계)에 있는 종목의 비율입니다. 마감된 주봉으로 계산해 주중에는 값이 같을 수 있습니다.</p><button data-fund="KR">국내</button> <button data-fund="US">미국</button><div id="breadthTable"></div><p>현재 구성종목 중 단계를 확인할 수 있는 종목만 집계합니다. 변화폭(%p)은 두 날짜에 모두 집계된 종목 기준입니다. 섹터를 누르면 비교 날짜와 종목 수가 보입니다.</p></dialog>`);
    $("showBreadth").onclick=()=>{if(D){table(mk);$("compare").showModal()}};
    $("dismiss").onclick=()=>$("compare").close();
    document.querySelectorAll("[data-fund]").forEach(b=>b.onclick=()=>table(b.dataset.fund));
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
    $("theme-search").oninput=()=>{if(D)draw()};
    $("reload").textContent="새로고침";$("reload").title="시세와 차트 다시 불러오기";
    $("sort").setAttribute("aria-label","정렬 방식");
    if (!THEME_PAGE) {
      $("strategy-tabs").insertAdjacentHTML("afterend",'<label class="moreStrats"><input type="checkbox" id="moreStrats"> 전체 전략 보기</label>');
      $("moreStrats").onchange=sync;
    }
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
  return {mount,prepare,sync,breadth,levels,status,ftd,interests,homeSection};
})();
