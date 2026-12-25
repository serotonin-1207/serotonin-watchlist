(() => {
  "use strict";
  const root=document.getElementById("chipAtlas");
  if(!window.ChipCatalog) {
    root.textContent="공정 자료를 불러오지 못했습니다. 새로고침하거나 아래 종목 차트를 이용하세요.";
    return;
  }
  const {stages,products,evidence,sources,asOf}=window.ChipCatalog;
  const get=id=>document.getElementById(id);
  const groups=stages.flatMap(([name,about,metric,refs,rows],i)=>
    rows.map(([task,why,firms],j)=>({id:String(i)+j,i,name,about,metric,refs,task,why,firms})));
  const count=rows=>new Set(rows.flatMap(g=>g.firms.map(f=>f[0]))).size;
  const norm=s=>s.toLowerCase().replace(/[\s·-]/g,"");
  const source=key=>`<a class="ccRef" href="${sources[key][1]}" target="_blank" rel="noopener noreferrer">${sources[key][0]} ↗</a>`;
  const listing=code=>/^\d{6}$/.test(code)?"KR":/^[A-Z]+$/.test(code)?"US":"other";
  let stage=0, product=0, specific="";
  // Axonometric stack. Each callout navigates to the operation that makes this layer.
  function diagram(){
    function slab(x,y,w,d,h,top,left,right,pattern){
      return `<g transform="translate(${x} ${y})">
        <path fill="${left}" d="M0 0l${w} ${w*.42}v${h}L0 ${h}Z"/>
        <path fill="${right}" d="M${w} ${w*.42}l${d} ${-d*.42}v${h}l${-d} ${d*.42}Z"/>
        <g transform="matrix(1 .42 1 -.42 0 0)"><rect y="0" width="${w}" height="${d}" fill="${top}" stroke="#b6eeff" stroke-width=".7"/>
        <rect x="2" y="2" width="${w-4}" height="${d-4}" fill="url(#${pattern})"/></g></g>`;
    }
    const stack=(x,y)=>Array.from({length:7},(_,i)=>slab(x,y-i*5,34,36,4,"#e8b758","#95622c","#d69949","ccDie")).join("");
    const pins=Array.from({length:16},(_,i)=>Array.from({length:4},(_,j)=>
      `<circle cx="${90+9.6*i+j*8}" cy="${179+4.03*i-3.36*j}" r="2.7" fill="#eec37e"/>`).join("")).join("");
    const tags=[["연산 칩","01",6,22,180,65],["HBM","61",300,22,277,70],["인터포저","62",6,125,131,143],["패키지 기판","63",273,206,246,211]];
    return `<div class="ccArt"><svg viewBox="0 0 360 263" aria-label="AI 가속기 패키지 분해도. 연산 칩과 고대역폭 메모리를 인터포저 위에 놓고 아래 기판으로 연결합니다." role="img">
      <defs>
        <pattern id="ccDie" width="11" height="12" patternUnits="userSpaceOnUse"><path d="M0 0H10V11H0Z" fill="#061d39" fill-opacity=".24" stroke="#f6ffea" stroke-width=".6"/><path d="M2 2H8M2 5H8M2 8H8" stroke="white" stroke-opacity=".4" stroke-width=".55"/></pattern>
        <pattern id="ccWire" width="18" height="14" patternUnits="userSpaceOnUse"><path d="M0 3H5L11 9H18M0 9H3L8 14M10 0L14 4H18" fill="none" stroke="#acf4e7" stroke-width="1"/><circle cx="4" cy="3" r="1.6" fill="#ffd389"/></pattern>
      </defs>
      ${pins}
      ${slab(62,153,155,88,15,"#15665f","#13534f","#08726f","ccWire")}
      ${slab(73,119,143,80,8,"#3b7095","#274767","#315e83","ccWire")}
      <path d="M85 85V121M219 136V177M285 107V146M162 48V81" fill="none" stroke="#92d9fb" stroke-dasharray="3 3"/>
      ${stack(94,96)}${stack(236,101)}
      ${slab(134,79,68,65,13,"#5eb5f3","#3271b8","#1b4e8d","ccDie")}
      ${stack(196,139)}
      ${tags.map(([,id,x,y,a,b])=>`<path d="M${x+24} ${y+13} H${(x+24+a)/2} L${a} ${b}" stroke="#ccedff" fill="none"/><circle cx="${a}" cy="${b}" r="3" fill="#fff"/>`).join("")}
      </svg>${tags.map(([label,id,x,y])=>`<button type="button" data-part="${id}" style="left:${x/3.6}%;top:${y/2.63}%">${label}</button>`).join("")}
      <small>AI 가속기 구조 · 부품 선택</small></div>`;
  }
  root.innerHTML=`
    <div class="ccHero">${diagram()}
      <div class="ccPaths"><div class="ccRow" id="ccProducts" role="group" aria-label="제품별 공급망">
        ${products.map(([name],i)=>`<button type="button" data-product="${i}">${name}</button>`).join("")}</div>
        <div id="ccRoute"></div>
      </div>
    </div>
    <details class="ccEvidence"><summary>기업별 공급망 · 공개 근거 ${Object.keys(evidence).length}건</summary>
      <div class="ccRow" id="ccCustomers">${["전체","삼성전자","SK하이닉스","엔비디아","TSMC","마이크론","인텔"].map(name=>`<button type="button" data-customer="${name}">${name}</button>`).join("")}</div>
      <p>화살표는 공개된 공급 방향, ↔는 협력 관계입니다. 과거 사례로 현재 계약 규모나 독점 공급을 추정하지 않습니다.</p>
      <div id="ccCases"></div>
      <p>거래소 원문이 늦게 열리면 <a href="https://dart.fss.or.kr/" target="_blank" rel="noopener noreferrer">전자공시시스템 ↗</a>에서 회사명과 표시된 제출일로 조회하세요.</p>
    </details>
    <section id="ccMap" aria-label="공정별 기업 찾기">
      <div class="ccHead"><h2>공정별 기업</h2><small>${stages.length}개 분야 · ${groups.length}개 역할 · ${count(groups)}개사</small>
        <input type="search" id="ccSearch" placeholder="기업·종목코드·공정 검색" aria-label="전체 공정에서 기업명, 종목코드, 역할 검색">
        <select id="ccMarket" aria-label="상장 시장"><option value="">전체 기업</option><option value="KR">국내 상장</option><option value="US">미국 상장</option><option value="other">기타 기업</option></select></div>
      <div id="ccStages" role="group" aria-label="공정 분야">
        ${stages.map(([name],i)=>`<button type="button" data-stage="${i}"><small>0${i+1}</small>${name}</button>`).join("")}
      </div>
      <div class="ccHead"><span id="ccStatus" role="status"></span><button id="ccAll" type="button">전체 보기</button><button type="button" id="ccReset">초기화</button></div>
      <div id="ccRows"></div>
    </section>
    <p class="ccNote">분류 기준일 ${asOf} · 기업은 대표 사업 기준으로 여러 공정에 표시됩니다. 종목코드는 상장 시장 기준이며 코드가 없는 기업에는 지역만 표시합니다. 공정별 기업 목록만으로 특정 고객에 대한 납품을 판단할 수 없습니다.</p>`;
  function cases(name){
    root.querySelectorAll("[data-customer]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.customer===name)));
    get("ccCases").innerHTML=Object.entries(evidence).filter(([,row])=>name==="전체"||row[0].includes(name))
      .map(([key,[pair,type,why]])=>`<div><strong>${pair}</strong> · ${type}<p>${why} ${source(key)}</p></div>`).join("");
  }
  function renderPath(){
    const [name,desc,steps,refs]=products[product];
    root.querySelectorAll("[data-product]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.product===product)));
    get("ccRoute").innerHTML=`<p>${desc}</p><div class="ccFlow" aria-label="${name} 주요 공정">
      ${Array.from(steps.matchAll(/([^|]+)\|(\d{2})/g),([,label,id])=>`<button type="button" data-part="${id}">${label.trim()}</button>`).join("<span aria-hidden='true'>›</span>")}</div>
      <div class="ccCaption">공개된 연결 사례 <small>발표 당시 기준</small></div>
      ${refs.split(" ").map(key=>{
        const [pair,type,why]=evidence[key];
        return `<details><summary><span>${type}</span>${pair}</summary><p>${why} ${source(key)}</p></details>`;
      }).join("")}`;
  }
  function firm([name,code,role]){
    const m=listing(code);
    const tag=m==="other"?code:m+" · "+code;
    const html=`<div><strong>${name}</strong><small>${tag}</small></div><span>${role}</span>`;
    const item=m==="other"?`<div class="ccFirm">${html}</div>`:
      `<a class="ccFirm" data-market="${m}" data-code="${code}" href="../find/#${m}:${code}" aria-label="${name} ${role} 종목 차트 보기">${html}<i>차트 ›</i></a>`;
    return `<div class="ccStudyCard">${item}<button type="button" data-learn="${name}" aria-label="${name} 기업 분석">기업 분석 ›</button></div>`;
  }
  const search=get("ccSearch"),market=get("ccMarket");
  function render(){
    const q=norm(search.value.trim());
    const filtered=groups.filter(g=>q|| (specific?g.id===specific:stage===-1||stage===g.i))
      .map(g=>({...g,firms:g.firms.filter(f=>(!market.value||listing(f[1])===market.value)
        &&norm([g.name,g.task,g.why,...f].join(" ")).includes(q))})).filter(g=>g.firms.length);
    root.querySelectorAll("[data-stage]").forEach(b=>b.setAttribute("aria-pressed",String(!q&&stage===+b.dataset.stage)));
    root.querySelectorAll("[data-part]").forEach(b=>b.setAttribute("aria-pressed",String(!q&&specific===b.dataset.part)));
    get("ccStatus").textContent=(q?"전체 공정 검색":specific?groups.find(g=>g.id===specific).task:stage===-1?"전체 공정":stages[stage][0])+
      " · "+count(filtered)+"개사";
    get("ccRows").innerHTML=filtered.map((g,i)=>{
      const head=filtered[i-1]?.i!==g.i?`<div class="ccIntro"><b>${g.name}</b> ${g.about}
         <div><b>확인 지표</b> ${g.metric}</div></div>`:"";
      const foot=filtered[i+1]?.i!==g.i?`<div class="ccRow ccLinks">참고 자료 ${g.refs.split(" ").map(source).join("")}</div>`:"";
      return `${head}<article><h3>${g.task}</h3><p>${g.why}</p>
        <div class="ccGrid">${g.firms.map(firm).join("")}</div></article>${foot}`;
    }).join("")||'<p class="ccIntro">조건에 맞는 기업이 없습니다. 검색어나 상장 시장을 바꿔보세요.</p>';
  }
  function select(i,id=""){
    stage=i; specific=id; search.value="";
    render();
  }
  root.addEventListener("click",e=>{
    const b=e.target.closest("button,a.ccFirm");
    if(!b)return;
    if(b.dataset.code){
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      if(typeof D!=="undefined" && D?.rows?.some(r=>r.ok&&r.code===b.dataset.code&&r.market===b.dataset.market)){
        e.preventDefault();
        openChart(b.dataset.market,b.dataset.code);
      }
    }else if(b.dataset.customer){
      cases(b.dataset.customer);
    }else if(b.dataset.product){
      product=+b.dataset.product;
      renderPath();
      const first=get("ccRoute").querySelector("[data-part]").dataset.part;
      market.value="";
      select(+first[0],first);
    }else if(b.dataset.part){
      const id=b.dataset.part;
      market.value="";
      select(+id[0],id);
      get("ccMap").scrollIntoView({block:"start"});
    }else if(b.dataset.stage)select(+b.dataset.stage);
    else if(b.id==="ccAll")select(-1);
    else if(b.id==="ccReset"){market.value="";product=0;cases("전체");renderPath();select(0)}
  });
  search.addEventListener("input",render);
  market.addEventListener("change",render);
  cases("전체");
  renderPath();
  render();
})();
