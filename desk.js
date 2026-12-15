/* The live quote and FTD snapshot deliberately retain separate timestamps. */
window.Desk = (() => {
  const seen = new Set();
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
  function summary(){
    if(!$("pulse")||!D?.indices)return;
    const items=D.indices.filter(x=>x.code.startsWith("^")===(mk==="US"));
    const text=items.map(x=>{
      const c=ixCard(x,ixQuote[x.code]),f=c.ftd;
      const name=({"^SOX":"SOX","^IXIC":"나스닥","^GSPC":"S&P 500"})[x.code]||x.name;
      const warn=f?.broken || (x.ma50 && x.last_close<x.ma50) || f?.dist?.length>=4;
      return `<span><b>${name}</b> <strong class="${tone(c.change)}">${pct(c.change)}</strong><small>${f?.broken?"반등 저점 이탈":warn?"신규 매수 주의":f?.state==="uptrend"?"반등 확인(FTD)":f?.label||"판정 대기"}<i>${c.when}</i></small></span>`
    }).join("");
    if($("pulse").innerHTML!==text)$("pulse").innerHTML=text;
  }
  function sync(){
    if (!$("deskTools"))return;
    $("strategy-tabs").querySelectorAll("button").forEach(b=>{
      const key=b.dataset.strategy;
      b.hidden=!!key && key!==strat && !["다바스 V4","주도주 눌림","주도주 돌파","VCP"].includes(key) && !$("moreStrats").checked;
    });
    $("extraHead").textContent=grp!=="all"?grp+" · 필터 변경":"필터·정렬";
    $("shortlist").hidden=!$("focus").innerHTML;
    $("guide").querySelector("summary").textContent="신호 읽는 법";
    summary();
  }
  function mount(){
    document.body.classList.add("watchdesk");
    const head=$("title").parentNode;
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
    $("guide").querySelector("summary").insertAdjacentHTML("afterend",'<p>FTD는 지수 상승과 거래량 증가로 반등을 확인한 날입니다. 매수 조건 충족은 모의 체결과 별개입니다.</p><p>점선은 이동평균, 금색 선은 돌파 기준, 보라 띠는 60일 고점 대비 −15~25% 관찰 범위입니다. 기준가 −8%는 왼쪽 가격에 매수했다고 가정한 참고값입니다. 실제 손절은 체결가 기준으로 따로 관리합니다. [미너비니·프로그램 기본값]</p>');
    $("guide").removeAttribute("style");
    if(!THEME_PAGE){
      $("when").insertAdjacentHTML("afterend",`<button id="pulse" aria-label="주요 지수와 반등 신호 보기"></button>
        <div class="quick"><button id="showIndex">지수·반등</button><button id="showSector">섹터 순위</button><button id="showBreadth">상승 추세 비율</button><button id="showFlows">국내 수급</button></div>`);
      const market=fold("marketDesk","주요 지수와 섹터",[$("ixtabs"),$("ix")]);
      const flows=fold("flowsDesk","국내 투자자별 수급",[$("flows")]);
      $("flows").insertAdjacentHTML("afterend",'<p class="flowEmpty">수급 자료 대기 중입니다. 요청 한도에 도달하면 잠시 후 자동으로 다시 확인합니다.</p>');
      $("showIndex").parentNode.after(market,flows);
      const reveal=(showSector)=>{
        if(showSector&&sideOn()){
          $("side").querySelector('[data-side="'+mk+'"]')?.click();$("side").scrollTop=0;
          $("side").animate([{opacity:.45},{opacity:1}],{duration:420});return;
        }
        const k=showSector?mk:"main";
        market.open=!market.open||ixTab!==k;ixTab=k;drawIndices();
      };
      $("showIndex").onclick=$("pulse").onclick=()=>reveal(false);
      $("showSector").onclick=()=>reveal(true);
      $("showFlows").onclick=()=>{flows.open=!flows.open};
      document.body.insertAdjacentHTML("beforeend",`<dialog id="compare" aria-labelledby="compareTitle"><button id="dismiss">닫기</button><h2 id="compareTitle">상승 추세 종목 비율</h2><p>섹터 ETF 구성종목 중 상승 추세(와인스타인 2단계)에 있는 종목의 비율입니다. 마감된 주봉으로 계산해 주중에는 값이 같을 수 있습니다.</p><button data-fund="KR">국내</button> <button data-fund="US">미국</button><div id="breadthTable"></div><p>현재 구성종목 중 단계를 확인할 수 있는 종목만 집계합니다. 변화폭(%p)은 두 날짜에 모두 집계된 종목 기준입니다. 섹터를 누르면 비교 날짜와 종목 수가 보입니다.</p></dialog>`);
      $("showBreadth").onclick=()=>{if(D){table(mk);$("compare").showModal()}};
      $("dismiss").onclick=()=>$("compare").close();
      document.querySelectorAll("[data-fund]").forEach(b=>b.onclick=()=>table(b.dataset.fund));
      $("strategy-tabs").insertAdjacentHTML("afterend",'<label class="moreStrats"><input type="checkbox" id="moreStrats"> 전체 전략 보기</label>');
      $("moreStrats").onchange=sync;
      const h=location.hash;
      if(h==="#market"||h==="#sector") {market.open=true;ixTab=h==="#market"?"main":mk}
      if(h==="#flows")flows.open=true;
    }
    const sort=$("sort").parentNode;
    const more=fold("extra","필터·정렬",[$("view"),$("grp"),sort,$("sum"),$("xnote")]);
    const shortlist=fold("shortlist","주도주 요약",[$("focus")]);
    const line=document.createElement("div");line.className="drawers";
    head.append(line);line.append(more,shortlist,$("guide"));
    const top=document.createElement("div"), lower=document.createElement("div");
    top.className=lower.className="deskHead";
    top.append($("title"));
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
  return {mount,sync,summary,breadth,levels,status,ftd};
})();
