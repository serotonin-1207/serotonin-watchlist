(()=>{
  const base=new URL("./",document.currentScript.src);
  const route=location.pathname.slice(base.pathname.length).split("/")[0];
  const groups=[
    ["감시종목","", "M3 5h18v14H3z M7 15l3-4 3 2 4-5",[]],
    ["장 초반","opening/","M12 3v3 M4 7l2 2 M20 7l-2 2 M2 17h20 M5 21h14 M6 17a6 6 0 0 1 12 0",[]],
    ["시장","", "M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z",[["지수·FTD","#market"],["FTD 기록","app/#ftd"],["공포·변동성","app/#fear"],["비트코인","app/#btc"],["상승 주기","cycle/"]]],
    ["섹터","","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",[["섹터 온도계","#sector"],["2단계 비율","#breadth"],["주도주","lead/"],["반도체","semi/"],["반도체 IP","chip-ip/"],["보안반도체","chip-security/"],["로봇","robot/"]]],
    ["운용","","M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M11 12v2h2v-2",[["모의운용","app/#accounts"],["내 수급","#flows"],["스캘핑","scalp/"]]],
    ["분석","","M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",[["종목 판단","find/"],["매매 기준","rules/"]]]
  ];
  const icon=path=>`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
  const url=p=>new URL(p,base).href;
  const nav=document.createElement("div");nav.id="serobar";
  nav.innerHTML=`<a class="logo" href="${base.href}">${icon("M3 16l6-7 4 4 8-9 M15 4h6v6 M3 21h18")}Serotonin</a><nav aria-label="빠른 이동">${groups.map(([label,path,d,links],i)=>{
    const current=links.length?links.some(([,p])=>p.startsWith(route+"/") && (route!=="app"||p==="app/"+(location.hash||"#accounts"))):route===path.split("/")[0];
    const a=icon(d)+label;
    return links.length?`<button data-menu="${i}" aria-expanded="false" class="${current?"here":""}">${a}</button>`:`<a href="${url(path)}" class="${current?"here":""}">${a}</a>`
  }).join("")}</nav><button id="scheme" aria-label="화면 테마 변경"></button><div id="subnav" hidden></div>`;
  document.body.prepend(nav);document.body.classList.add("serosite");
  const popup=nav.querySelector("#subnav");
  function close(){popup.hidden=true;nav.querySelectorAll("[data-menu]").forEach(b=>b.setAttribute("aria-expanded","false"))}
  document.addEventListener("click",e=>{
    const b=e.target.closest("#serobar [data-menu]");
    const isOpen=b?.getAttribute("aria-expanded")==="true";close();
    if(!b||isOpen)return;
    b.setAttribute("aria-expanded","true");
    popup.innerHTML=groups[b.dataset.menu][3].map(([l,p])=>`<a href="${url(p)}">${l}</a>`).join("");
    popup.hidden=false;
    if(e.detail===0)popup.querySelector("a").focus();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!popup.hidden){nav.querySelector('[aria-expanded=true]')?.focus();close()}});
  popup.addEventListener("click",e=>{
    const a=e.target.closest("a");
    if(route==="app" && a?.pathname===location.pathname && a.hash)window.showTabWeb?.(a.hash.slice(1));
    if(route||!a?.hash)return;
    e.preventDefault();
    const id={"#sector":"showSector","#breadth":"showBreadth","#market":"showIndex","#flows":"showFlows"}[a.hash];
    if(id){window.scrollTo(0,0);document.getElementById(id)?.click()}
  });
  const scheme=nav.querySelector("#scheme");
  const refresh=document.querySelector(".reload");
  if(route==="semi"&&refresh){refresh.textContent="새로고침";scheme.before(refresh)}
  function theme(key){
    document.documentElement.dataset.sero=key;
    scheme.innerHTML=key==="dark"?icon(groups[1][2]):icon("M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11");
  }
  theme(localStorage.getItem("seroMode")||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"));
  scheme.onclick=()=>{const key=document.documentElement.dataset.sero==="dark"?"light":"dark";localStorage.setItem("seroMode",key);theme(key)};
})();
