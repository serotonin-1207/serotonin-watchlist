(()=>{
  const readTheme=()=>localStorage.getItem("seroMode")||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light");
  if(document.body.dataset.page==="sector-panel"){
    const applyTheme=()=>{document.documentElement.dataset.sero=readTheme()};
    applyTheme();
    window.addEventListener("storage",e=>{if(e.key==="seroMode")applyTheme()});
    return;
  }
  const base=new URL("./",document.currentScript.src);
  const path=location.pathname.slice(base.pathname.length).split("/")[0];
  const route=document.body.dataset.page === "watch" ? "watch" : path === "index.html" ? "" : path;
  const titles={
    "":"지수·수급",
    watch:"감시종목",
    opening:"미국 개장",
    find:"종목 검색",
    lead:"주도주",
    cycle:"상승 주기",
    app:"모의운용",
    guide:"이용 가이드",
    rules:"매매 기준",
    bongsoo:"김봉수 전략",
    scalp:"SOXL 초단타",
    semi:"반도체",
    robot:"로봇",
    "chip-ip":"반도체 IP",
    "chip-security":"보안반도체"
  };
  const page=titles[route]||titles[""];
  const icon = (path, stroke = "currentColor", weight = 1.8) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="${stroke}" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
  const brandIcon=icon("M3 16l6-7 4 4 8-9 M15 4h6v6 M3 21h18","#f04444",2.5);
  const favicon=document.createElement("link");
  favicon.rel="icon";favicon.type="image/svg+xml";
  favicon.href="data:image/svg+xml,"+encodeURIComponent(brandIcon);
  document.head.append(favicon);
  function tabName(){
    if(route==="watch" && document.getElementById("deskTools") && document.title.endsWith("주도주 레이더"))return;
    const section=route==="app"&&({ftd:"반등 확인",fear:"공포·변동성",btc:"비트코인",fills:"매매 기록",be:"본전 계산"})[location.hash.slice(1)];
    document.title=(section||page)+" · 주도주 레이더";
  }
  tabName();
  window.addEventListener("hashchange",tabName);
  const groups=[
    ["지수·수급","", "M2 12h5l3-7 4 14 3-7h5",[]],
    ["감시종목","watch/", "M3 5h18v14H3z M7 15l3-4 3 2 4-5",[]],
    ["시장 흐름","", "M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z",[["반등 확인일(FTD) 기록","app/#ftd"],["국내 투자자별 수급","#flows"],["공포·변동성","app/#fear"],["비트코인","app/#btc"],["급등 후 회복 기간","cycle/"]]],
    ["섹터·테마","","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",[["섹터 등락 순위","#sector"],["상승 추세 종목 비율","#breadth"],["업종별 주도주","lead/"],["반도체 종목","semi/"],["반도체 IP","chip-ip/"],["보안반도체","chip-security/"],["로봇 관련주","robot/"]]],
    ["모의투자","","M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M11 12v2h2v-2",[["모의계좌 현황","app/#accounts"],["모의 매매 기록","app/#fills"]]],
    ["종목 분석","","M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",[["종목 검색·진단","find/"],["전략별 매매 기준","rules/"],["SOXL 초단타 신호","scalp/"],["본전 계산기","app/#be"]]],
    ["김봉수 전략","bongsoo/","M3 20H21M4 15L10 9L14 12L21 4M15 4H21V10",[]],
    ["이용 가이드","guide/","M3 4h6q3 0 3 3q0-3 3-3h6v15h-6q-3 0-3 2q0-2-3-2H3z M12 7v14",[]],
    ["미국 개장","opening/","M12 3v3 M4 7l2 2 M20 7l-2 2 M2 17h20 M5 21h14 M6 17a6 6 0 0 1 12 0",[]]
  ];
  const url=p=>new URL(p,base).href;
  const guideIcon=groups.find(([,path])=>path==="guide/")[2];
  const guideActive=route==="guide"?' aria-current="page"':"";
  const nav=document.createElement("div");nav.id="serobar";
  nav.innerHTML=`<div class="serobarMain"><a class="logo" href="${base.href}">${brandIcon}주도주 레이더</a><nav aria-label="빠른 이동">${groups.map(([label,path,d,links],i)=>{
    const current=links.length?links.some(([,p])=>p.startsWith(route+"/") && (route!=="app"||p==="app/"+(location.hash||"#accounts"))):route===path.split("/")[0];
    const a=icon(d)+(path==="opening/"?'<span><span class="wideLabel">SOXL · </span>미국 개장</span>':
      path==="bongsoo/"?'<span>김봉수<span class="wideLabel"> 전략</span></span>':label);
    return links.length?`<button type="button" data-menu="${i}" aria-controls="subnav" aria-expanded="false" class="${current?"here":""}">${a}</button>`:`<a href="${url(path)}" class="${current?"here":""}${path==="guide/"?" guideTab":""}"${current?' aria-current="page"':""}>${a}</a>`
  }).join("")}</nav><a href="${url("guide/")}" class="mobileGuide${route==="guide"?" here":""}"${guideActive}>${icon(guideIcon)}이용 가이드</a><button id="scheme" aria-label="화면 테마 변경"></button></div><div id="subnav" role="navigation" hidden></div>`;
  document.body.prepend(nav);document.body.classList.add("serosite");
  if(route && location.protocol!=="file:"){
    const wide=matchMedia("(min-width:1200px)");
    let frame;
    const updateSidebar=()=>{
      document.body.classList.toggle("with-sector-sidebar",wide.matches);
      if(wide.matches && !frame){
        frame=document.createElement("iframe");
        frame.id="sectorSidebarFrame";
        frame.title="섹터 등락 순위";
        frame.src=url("?panel=sector");
        nav.after(frame);
      }else if(!wide.matches && frame){
        frame.remove();
        frame=null;
      }
    };
    wide.addEventListener("change",updateSidebar);
    updateSidebar();
  }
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
    if(route||!a?.hash||a.pathname!==base.pathname || !window.Desk?.homeSection)return;
    e.preventDefault();
    history.replaceState(null, "", a.href);
    window.Desk.homeSection(a.hash);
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
  theme(readTheme());
  scheme.onclick=()=>{const key=document.documentElement.dataset.sero==="dark"?"light":"dark";localStorage.setItem("seroMode",key);theme(key)};
})();
