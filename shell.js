(()=>{
  const base=new URL("./",document.currentScript.src);
  const route=location.pathname.slice(base.pathname.length).split("/")[0];
  // Distinct silhouettes stay legible even in a crowded 16px tab strip.
  const tabs={
    "":["감시종목","2463e8","M4 21L12 12L18 18L28 7M18 7H28V17"],
    opening:["미국 개장","e46512","M4 23H28M9 23A7 7 0 0 1 23 23M16 5V9M5 10L8 13M27 10L24 13"],
    find:["종목 검색","07866c","M21 13A8 8 0 1 1 5 13A8 8 0 1 1 21 13M19 19L27 27"],
    lead:["주도주","c6434d","M5 24V18M16 24V6M27 24V12"],
    cycle:["상승 주기","6748cc","M25 12A10 10 0 1 0 25 21M26 5V13H18"],
    app:["모의운용","8745cb","M5 11H27V25H5ZM11 10V6H21V10M5 17H27M16 17V20"],
    guide:["이용 가이드","826133","M5 6H14Q16 6 16 9Q16 6 18 6H27V24H18Q16 24 16 27Q16 24 14 24H5ZM16 9V26"],
    rules:["매매 기준","42617e","M5 15L13 23L27 8"],
    bongsoo:["김봉수 전략","087363","M4 24H28M6 19L13 12L18 15L26 6M19 6H26V13"],
    scalp:["SOXL 초단타","c52464","M19 4L7 18H16L13 28L26 13H16Z"],
    semi:["반도체","0a819e","M8 8H24V24H8ZM16 4V8M16 24V28M4 16H8M24 16H28M16 16h.1"],
    robot:["로봇","ca4d21","M6 11H26V25H6ZM16 5V11M12 17V19M20 17V19"],
    "chip-ip":["반도체 IP","3647ad","M6 7V25M14 25V7H21A6 6 0 0 1 21 19H14"],
    "chip-security":["보안반도체","027c56","M16 4L26 8V15Q26 23 16 28Q6 23 6 15V8Z"]
  };
  const [page,color,symbol]=tabs[route]||tabs[""];
  const favicon=document.createElement("link");
  favicon.rel="icon";favicon.type="image/svg+xml";
  favicon.href="data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#${color}"/><path fill="none" stroke="white" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" d="${symbol}"/></svg>`);
  document.head.append(favicon);
  function tabName(){
    if((!route||route==="index.html")&&document.getElementById("sectorWave"))return;
    const section=route==="app"&&({ftd:"반등 확인",fear:"공포·변동성",btc:"비트코인",fills:"매매 기록",be:"본전 계산"})[location.hash.slice(1)];
    document.title=(section||page)+" · 주도주 레이더";
  }
  tabName();
  window.addEventListener("hashchange",tabName);
  const groups=[
    ["감시종목","", "M3 5h18v14H3z M7 15l3-4 3 2 4-5",[]],
    ["시장 흐름","", "M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z",[["주요 지수와 반등 신호","#market"],["반등 확인일(FTD) 기록","app/#ftd"],["국내 투자자별 수급","#flows"],["공포·변동성","app/#fear"],["비트코인","app/#btc"],["급등 후 회복 기간","cycle/"]]],
    ["섹터·테마","","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",[["섹터 등락 순위","#sector"],["상승 추세 종목 비율","#breadth"],["업종별 주도주","lead/"],["반도체 종목","semi/"],["반도체 IP","chip-ip/"],["보안반도체","chip-security/"],["로봇 관련주","robot/"]]],
    ["모의투자","","M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M11 12v2h2v-2",[["모의계좌 현황","app/#accounts"],["모의 매매 기록","app/#fills"]]],
    ["종목 분석","","M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",[["종목 검색·진단","find/"],["전략별 매매 기준","rules/"],["SOXL 초단타 신호","scalp/"],["본전 계산기","app/#be"]]],
    ["김봉수 전략","bongsoo/","M3 20H21M4 15L10 9L14 12L21 4M15 4H21V10",[]],
    ["이용 가이드","guide/","M3 4h6q3 0 3 3q0-3 3-3h6v15h-6q-3 0-3 2q0-2-3-2H3z M12 7v14",[]],
    ["미국 개장","opening/","M12 3v3 M4 7l2 2 M20 7l-2 2 M2 17h20 M5 21h14 M6 17a6 6 0 0 1 12 0",[]]
  ];
  const icon=path=>`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
  const url=p=>new URL(p,base).href;
  const guideIcon=groups.find(([,path])=>path==="guide/")[2];
  const guideActive=route==="guide"?' aria-current="page"':"";
  const nav=document.createElement("div");nav.id="serobar";
  nav.innerHTML=`<div class="serobarMain"><a class="logo" href="${base.href}">${icon("M3 16l6-7 4 4 8-9 M15 4h6v6 M3 21h18")}주도주 레이더</a><nav aria-label="빠른 이동">${groups.map(([label,path,d,links],i)=>{
    const current=links.length?links.some(([,p])=>p.startsWith(route+"/") && (route!=="app"||p==="app/"+(location.hash||"#accounts"))):route===path.split("/")[0];
    const a=icon(d)+(path==="opening/"?'<span><span class="wideLabel">SOXL · </span>미국 개장</span>':
      path==="bongsoo/"?'<span>김봉수<span class="wideLabel"> 전략</span></span>':label);
    return links.length?`<button type="button" data-menu="${i}" aria-controls="subnav" aria-expanded="false" class="${current?"here":""}">${a}</button>`:`<a href="${url(path)}" class="${current?"here":""}${path==="guide/"?" guideTab":""}"${current?' aria-current="page"':""}>${a}</a>`
  }).join("")}</nav><a href="${url("guide/")}" class="mobileGuide${route==="guide"?" here":""}"${guideActive}>${icon(guideIcon)}이용 가이드</a><button id="scheme" aria-label="화면 테마 변경"></button></div><div id="subnav" role="navigation" hidden></div>`;
  document.body.prepend(nav);document.body.classList.add("serosite");
  const popup=nav.querySelector("#subnav");
  // Keep the sticky tools and sector sidebar below both rows when the menu wraps.
  new ResizeObserver(() => document.body.style.setProperty("--serobar-height", nav.offsetHeight + "px")).observe(nav);
  function close(){popup.hidden=true;nav.querySelectorAll("[data-menu]").forEach(b=>b.setAttribute("aria-expanded","false"))}
  document.addEventListener("click",e=>{
    const b=e.target.closest("#serobar [data-menu]");
    const isOpen=b?.getAttribute("aria-expanded")==="true";close();
    if(!b||isOpen)return;
    b.setAttribute("aria-expanded","true");
    const [label,,,links]=groups[b.dataset.menu];
    popup.setAttribute("aria-label", label);
    popup.innerHTML=links.map(([l,p])=>`<a href="${url(p)}">${l}</a>`).join("");
    popup.hidden=false;
    if(e.detail===0)popup.querySelector("a").focus();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!popup.hidden){nav.querySelector('[aria-expanded=true]')?.focus();close()}});
  popup.addEventListener("click",e=>{
    const a=e.target.closest("a");
    if(a)close();
    if(route==="app" && a?.pathname===location.pathname && a.hash)window.showTabWeb?.(a.hash.slice(1));
    if(route||!a?.hash||a.pathname!==base.pathname)return;
    e.preventDefault();
    const anchor={"#market":"marketDesk","#flows":"flowsDesk"}[a.hash];
    if(anchor){document.getElementById(anchor)?.scrollIntoView({block:"start"});return}
    const id={"#sector":"showSector","#breadth":"showBreadth"}[a.hash];
    if(id==="showSector" && document.getElementById(id)?.getAttribute("aria-expanded")==="true"){
      document.getElementById("sectorPanel")?.scrollIntoView();return;
    }
    if(id){window.scrollTo(0,0);document.getElementById(id)?.click()}
  });
  if(route==="app"){
    const markTab=()=>nav.querySelectorAll("[data-menu]").forEach(button=>{
      const links=groups[button.dataset.menu][3];
      button.classList.toggle("here",links.some(([,p])=>p==="app/"+(location.hash||"#accounts")));
    });
    window.addEventListener("hashchange",markTab);
    document.addEventListener("click",e=>{if(e.target.closest(".tab[data-tab]"))markTab()});
  }
  const scheme=nav.querySelector("#scheme");
  const refresh=document.querySelector(".reload");
  if(route==="semi"&&refresh){refresh.textContent="새로고침";scheme.before(refresh)}
  function theme(key){
    document.documentElement.dataset.sero=key;
    scheme.innerHTML=key==="dark"?icon(groups.find(g=>g[1]==="opening/")[2]):icon("M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11");
  }
  theme(localStorage.getItem("seroMode")||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"));
  scheme.onclick=()=>{const key=document.documentElement.dataset.sero==="dark"?"light":"dark";localStorage.setItem("seroMode",key);theme(key)};
})();
