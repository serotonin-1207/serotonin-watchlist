(()=>{
  const modes={system:"시스템",light:"밝게",dark:"어둡게"};
  const palettes={
    blue:["기본 파랑","#182d4d","#2058c0"],
    green:["에메랄드","#167561","#12a47a"],
    violet:["보라","#6946a5","#9870e5"],
    amber:["앰버","#ad671f","#e69627"],
    slate:["슬레이트","#666b76","#7a8394"]
  };
  const root=document.documentElement;
  const system=matchMedia("(prefers-color-scheme:dark)");
  const read=key=>{try{return localStorage.getItem(key)}catch{return null}};
  const save=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
  const color=(value,fallback)=>typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  const readMode=()=>{
    const mode=read("seroMode");
    return Object.hasOwn(modes,mode)?mode:"system";
  };
  const readPalette=()=>{
    let saved;
    try{saved=JSON.parse(read("seroPalette"))}catch{}
    const [,tone,accent]=palettes.blue;
    const name=saved?.name;
    return {
      name:typeof name==="string"&&(name==="custom"||Object.hasOwn(palettes,name))?name:"blue",
      tone:color(saved?.tone,tone),
      accent:color(saved?.accent,accent),
      card:color(saved?.card,null),
      sidebar:color(saved?.sidebar,null)
    };
  };
  let mode=readMode(),palette=readPalette();
  let syncControls=()=>{};
  function applyTheme(){
    root.dataset.sero=mode==="system"?(system.matches?"dark":"light"):mode;
    if(palette.name==="blue"){
      delete root.dataset.seroPalette;
      root.style.removeProperty("--theme-tone");
      root.style.removeProperty("--theme-accent");
    }else{
      const [,tone,accent]=palette.name==="custom"?["직접 선택",palette.tone,palette.accent]:palettes[palette.name];
      root.dataset.seroPalette=palette.name;
      root.style.setProperty("--theme-tone",tone);
      root.style.setProperty("--theme-accent",accent);
    }
    for(const surface of ["card","sidebar"]){
      const property="--theme-"+surface;
      if(palette.name==="custom"&&palette[surface]){
        root.style.setProperty(property,`color-mix(in srgb,${palette[surface]} var(--surface-tint),var(--surface-base))`);
      }
      else root.style.removeProperty(property);
    }
    syncControls();
  }
  applyTheme();
  system.addEventListener("change",()=>{if(mode==="system")applyTheme()});
  window.addEventListener("storage",e=>{
    if(e.key==="seroMode"||e.key===null)mode=readMode();
    if(e.key==="seroPalette"||e.key===null)palette=readPalette();
    if(e.key==="seroMode"||e.key==="seroPalette"||e.key===null)applyTheme();
  });
  if(document.body.dataset.page==="sector-panel")return;
  const base=new URL("./",document.currentScript.src);
  const path=location.pathname.slice(base.pathname.length).split("/")[0];
  const route=path==="robot-us"?"robot":document.body.dataset.page === "watch" ? "watch" : path === "index.html" ? "" : path;
  // Preserve bookmarks to the former market-flow item.
  if(route==="app"){
    const oldBtc=()=>{if(location.hash==="#btc")location.replace(new URL("crypto/#BTC",base).href)};
    if(location.hash==="#btc"){oldBtc();return}
    window.addEventListener("hashchange",oldBtc);
  }
  const titles={
    crypto:"가상자산 FTD",
    "":"지수·수급",
    watch:"감시종목",
    discover:"차기 주도주 발굴",
    macro:"매크로",
    find:"종목 검색",
    lead:"주도주",
    cycle:"상승 주기",
    app:"모의운용",
    guide:"이용 가이드",
    rules:"매매 기준",
    bongsoo:"김봉수 전략",
    keunyong:"송근용 전략",
    seongjin:"박성진 전략",
    jeong:"정이수 전략",
    future2030:"테슬라·스페이스X",
    scalp:"SOXL 초단타",
    semi:"반도체",
    "semi-etfs":"반도체 ETF",
    robot:"로봇",
    holdings:"지주사",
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
    const section=route==="app"&&({usindex:"미국 지수 투자",ftd:"반등 확인",fear:"공포·변동성",btc:"비트코인",fills:"매매 기록",be:"본전 계산"})[location.hash.slice(1)];
    document.title=(section||page)+" · 주도주 레이더";
  }
  tabName();
  window.addEventListener("hashchange",tabName);
  const groups=[
    ["지수·수급","", "M2 12h5l3-7 4 14 3-7h5",[]],
    ["감시종목","watch/", "M3 5h18v14H3z M7 15l3-4 3 2 4-5",[]],
    ["차기 주도주 발굴","discover/", "M4 20L19 5 M9 5h10v10 M4 5v4 M2 7h4",[]],
    ["매크로","macro/", "M2 12h20 M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M12 2q-9 10 0 20q9-10 0-20",[]],
    ["시장 흐름","", "M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z",[["반등 확인일(FTD) 기록","app/#ftd"],["공포·변동성","app/#fear"],["급등 후 회복 기간","cycle/"]]],
    ["섹터·테마","","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",[["섹터 등락 순위","#sector"],["상승 추세 종목 비율","#breadth"],["업종별 주도주","lead/"],["지주사","holdings/"],["반도체 종목","semi/#title"],["반도체 ETF","semi-etfs/"],["반도체 IP","chip-ip/"],["보안반도체","chip-security/"],["화장품 세부 업종","keunyong/#beauty"]]],
    ["로봇","robot/", "M12 3v4M5 7h14v13H5zM2 11v5M22 11v5M9 12v1M15 12v1M9 17h6",[]],
    ["반도체","semi/","M5 5H19V19H5ZM9 9H15V15H9ZM9 2V5M15 2V5M9 19V22M15 19V22M2 9H5M2 15H5M19 9H22M19 15H22",[]],
    ["지주사","holdings/", "M3 21h18M5 21V4h10v17M15 10h4v11M9 8h2M9 12h2M9 16h2",[]],
    ["모의투자","","M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M11 12v2h2v-2",[["모의계좌 현황","app/#accounts"],["모의 매매 기록","app/#fills"]]],
    ["미국 지수 투자","app/#usindex","M3 20h18 M4 15l5-5 4 3 6-8 M15 5h4v4",[]],
    ["가상자산","crypto/","M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M8 7h6a2.5 2.5 0 0 1 0 5H9h5a2.5 2.5 0 0 1 0 5H8M10 5v14M13 5v2M13 17v2",[]],
    ["종목 분석","","M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",[["종목 검색·진단","find/"],["전략별 매매 기준","rules/"],["SOXL 초단타 신호","scalp/"],["본전 계산기","app/#be"]]],
    ["가치투자 전략","","M3 20H21M4 15L10 9L14 12L21 4M15 4H21V10",[["김봉수 전략","bongsoo/"],["송근용 전략","keunyong/"],["박성진 전략","seongjin/"],["정이수 전략","jeong/"],["테슬라·스페이스X","future2030/"]]],
    ["이용 가이드","guide/","M3 4h6q3 0 3 3q0-3 3-3h6v15h-6q-3 0-3 2q0-2-3-2H3z M12 7v14",[]],
  ];
  const url=p=>new URL(p,base).href;
  const appPath=()=>"app/"+(location.hash||"#accounts");
  const guideIcon=groups.find(([,path])=>path==="guide/")[2];
  const guideActive=route==="guide"?' aria-current="page"':"";
  const nav=document.createElement("div");nav.id="serobar";
  nav.innerHTML=`<div class="serobarMain"><a class="logo" href="${base.href}">${brandIcon}주도주 레이더</a><nav aria-label="빠른 이동">${groups.map(([label,path,d,links],i)=>{
    const current=links.length?!["holdings","semi"].includes(route)&&links.some(([,p])=>p===(route==="app"?appPath():route+"/")):
      path.includes("#")?route==="app"&&path===appPath():route===path.split("/")[0];
    const a=icon(d)+(path==="discover/"?'<span>차기 주도주<span class="wideLabel"> 발굴</span></span>':
      path==="app/#usindex"?'<span>미국 지수<span class="wideLabel"> 투자</span></span>':
      label==="가치투자 전략"?'<span>가치투자<span class="wideLabel"> 전략</span></span>':label);
    return links.length?`<button type="button" data-menu="${i}" aria-controls="subnav" aria-expanded="false" class="${current?"here":""}">${a}</button>`:`<a href="${url(path)}"${path.includes("#")?` data-app-route="${path}" aria-label="${label}"`:""} class="${current?"here":""}${path==="guide/"?" guideTab":""}"${current?' aria-current="page"':""}>${a}</a>`
  }).join("")}</nav><a href="${url("robot/")}" class="mobileRobot${route==="robot"?" here":""}"${route==="robot"?' aria-current="page"':""}>로봇</a><a href="${url("semi/")}" class="mobileSemi${route==="semi"?" here":""}"${route==="semi"?' aria-current="page"':""}>반도체</a><a href="${url("holdings/")}" class="mobileHoldings${route==="holdings"?" here":""}"${route==="holdings"?' aria-current="page"':""}>지주사</a><a href="${url("macro/")}" class="mobileMacro${route==="macro"?" here":""}"${route==="macro"?' aria-current="page"':""}>매크로</a><a href="${url("crypto/")}" class="mobileCrypto${route==="crypto"?" here":""}"${route==="crypto"?' aria-current="page"':""}>가상자산</a><a href="${url("guide/")}" class="mobileGuide${route==="guide"?" here":""}"${guideActive}>${icon(guideIcon)}이용 가이드</a><button id="scheme" type="button" aria-label="화면 색상" aria-haspopup="dialog" aria-controls="schemeDialog" title="화면 색상">${icon("M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6H17a4 4 0 0 0 4-4 9 9 0 0 0-9-8.8z M7.5 11h.01 M10 7.5h.01 M14.5 7.5h.01 M17.5 11h.01", "currentColor", 2)}<span>색상</span></button></div><div id="subnav" role="navigation" hidden></div>`;
  nav.querySelector("#subnav").insertAdjacentHTML("beforebegin",
    '<div class="siteCredit"><span>사이트 제작 이은호</span><a href="mailto:serotonin.1207@gmail.com">serotonin.1207@gmail.com</a></div>');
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
    const markTab=()=>{
      tabName();
      nav.querySelectorAll("[data-menu]").forEach(button=>{
        button.classList.toggle("here",groups[button.dataset.menu][3].some(([,p])=>p===appPath()));
      });
      nav.querySelectorAll("[data-app-route]").forEach(link=>{
        const active=link.dataset.appRoute===appPath();
        link.classList.toggle("here",active);
        if(active)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");
      });
    };
    window.addEventListener("hashchange",markTab);
    document.addEventListener("click",e=>{if(e.target.closest(".tab[data-tab]"))markTab()});
  }
  const scheme=nav.querySelector("#scheme");
  const refresh=document.querySelector(".reload");
  if(route==="semi"&&refresh){refresh.textContent="새로고침";document.querySelector("#semiTools")?.append(refresh)}
  const dialog=document.createElement("dialog");
  dialog.id="schemeDialog";
  dialog.setAttribute("aria-labelledby","schemeTitle");
  const option=(key,[label,tone,accent])=>`<button type="button" data-palette="${key}" aria-pressed="false"><span aria-hidden="true" class="schemeSample" style="--sample-tone:${tone};--sample-accent:${accent}"></span>${label}</button>`;
  dialog.innerHTML=`
    <div class="schemeHead"><h2 id="schemeTitle">화면 색상</h2><button type="button" data-close aria-label="화면 색상 닫기">${icon("M6 6l12 12M18 6L6 18")}</button></div>
    <fieldset><legend>화면 밝기</legend><div class="schemeModes">${Object.entries(modes).map(([key,label])=>`<button type="button" data-mode="${key}" aria-pressed="false">${label}</button>`).join("")}</div></fieldset>
    <fieldset><legend>색상 테마</legend><div class="schemePalettes">${Object.entries(palettes).map(([key,value])=>option(key,value)).join("")}${option("custom",["직접 선택",palette.tone,palette.accent])}</div></fieldset>
    <fieldset id="schemeCustom" hidden><legend>직접 선택한 색상</legend><div class="schemeColors">
      <label>배경 계열 <input type="color" data-color="tone"></label>
      <label>강조색 <input type="color" data-color="accent"></label>
      <label>카드 색상 <input type="color" data-color="card"></label>
      <label>사이드바 색상 <input type="color" data-color="sidebar"></label>
    </div></fieldset>
    <div class="schemeActions"><button type="button" data-reset>기본으로</button></div>`;
  document.body.append(dialog);
  const custom=dialog.querySelector("#schemeCustom");
  const sample=dialog.querySelector('[data-palette="custom"] .schemeSample');
  syncControls=()=>{
    dialog.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));
    dialog.querySelectorAll("[data-palette]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.palette===palette.name)));
    custom.hidden=palette.name!=="custom";
    custom.querySelectorAll("input").forEach(input=>{const value=palette[input.dataset.color]??palette.tone;if(input.value!==value)input.value=value});
    sample.style.setProperty("--sample-tone",palette.tone);
    sample.style.setProperty("--sample-accent",palette.accent);
  };
  function setPalette(next){
    palette=next;
    save("seroPalette",JSON.stringify(palette));
    applyTheme();
  }
  syncControls();
  scheme.onclick=()=>dialog.showModal();
  dialog.addEventListener("click",e=>{
    const button=e.target.closest("button");
    if(button?.hasAttribute("data-close"))dialog.close();
    else if(button?.hasAttribute("data-reset")){
      mode="system";
      save("seroMode",mode);
      const [,tone,accent]=palettes.blue;
      setPalette({name:"blue",tone,accent,card:null,sidebar:null});
    }else if(button?.dataset.mode){
      mode=button.dataset.mode;
      save("seroMode",mode);
      applyTheme();
    }else if(button?.dataset.palette)setPalette({...palette,name:button.dataset.palette});
  });
  dialog.addEventListener("input",e=>{
    const key=e.target.dataset.color;
    if(key)setPalette({...palette,name:"custom",[key]:color(e.target.value,palette[key]??palette.tone)});
  });
})();
