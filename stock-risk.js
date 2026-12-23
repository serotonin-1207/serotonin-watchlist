/* Common display for individual stock risk signals. */
(() => {
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => (
    {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function html(risk, market, {price, at, stage} = {}) {
    if (!risk?.date) return stage === 3
      ? '<div class="stock-risk"><strong>경계 · 와인스타인 3단계</strong><span>가격 기준 자료 없음</span></div>'
      : '<div class="stock-risk"><span>위험 신호 계산 자료 없음</span></div>';
    const usd = market === "US" || market === "USD";
    const value = (n) => usd ? "$" + Number(n).toLocaleString("en-US", {minimumFractionDigits:2,maximumFractionDigits:2})
      : Number(n).toLocaleString("ko-KR", {maximumFractionDigits:0}) + "원";
    const flags = [...(risk.flags || [])];
    if (price > 0 && at > 0 && Date.now() - at < 180000 && at <= Date.now() + 5000 && risk.low20 > 0) {
      const fmt = new Intl.DateTimeFormat("sv-SE", {timeZone:usd ? "America/New_York":"Asia/Seoul",
        year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
      const [day, hm] = fmt.format(at).split(" ");
      const weekday = new Date(day + "T00:00:00Z").getUTCDay();
      const ma50 = (risk.prior49 + price) / 50;
      if (weekday > 0 && weekday < 6 && day > risk.date && hm >= (usd ? "09:30" : "09:00")
          && hm < (usd ? "16:00" : "15:30") && price < Math.min(ma50, risk.low20)
          && !flags.some(s => s.kind === "pending" && s.date === day)) {
        flags.push({kind:"pending",date:day,price,ma50,low20:risk.low20});
      }
    }
    const labels = {
      exit: ["정리 신호", s => "주봉 " + value(s.price) + " < 30주선 " + value(s.ma30)],
      reduce: ["비중 축소 검토", s => "종가 " + value(s.price) + " · 50일선 " + value(s.ma50) + " · 20일 저점 " + value(s.low20) + " 이탈"],
      pending: ["장중 예비 경고", s => "50일선 " + value(s.ma50) + " · 20일 저점 " + value(s.low20) + " 이탈 · 마감 대기"],
      watch: ["경계", s => "와인스타인 3단계 · 30주선 " + value(s.ma30)],
      recovered: ["마감 회복", s => s.ma_recovered && s.low_recovered ? "50일선·20일 저점 모두 회복"
        : s.ma_recovered ? "50일선 회복 · 20일 저점 아래" : "20일 저점 회복 · 50일선 아래"]
    };
    const active = Object.keys(labels).flatMap(kind => flags.filter(s => s.kind === kind));
    const lines = active.map(s => {
      const [name, reason] = labels[s.kind];
      return '<div class="stock-risk-row risk-' + s.kind + '"><strong>' + name + '</strong><span>' +
        esc(reason(s)) + '</span><small>' + esc(s.date.slice(5)) + '</small></div>';
    });
    if (!lines.length) lines.push('<div class="stock-risk-row"><span>이탈 신호 없음</span><small>' +
      esc(risk.date.slice(5)) + ' 종가</small></div>');
    return '<div class="stock-risk" aria-label="종목 위험 신호">' + lines.join("") + "</div>";
  }

  window.StockRisk = {html};
})();

// Sector alerts share a feed with the breadth panel, independent of stock exits.
window.SectorFade = (() => {
  const maps={KR:new Map(),US:new Map()}, latest={};
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const source=typeof document==="undefined" ? null : document.currentScript?.src;
  let research={};
  function leaderDetail(row,date){
    return date+" 종가 · "+row.sector+" "+row.rank+"위 · "+row.periods.join("/")+
      "일 수익률 상위 20% · "+row.breakoutDate+" 돌파선 "+row.pivot.toLocaleString("ko-KR")+
      " 유지 · 돌파일 거래량 "+row.multiple+"배";
  }
  function badges(m,code){
    const feed=research[m], a=feed?.accumulation?.[code], r=feed?.rising?.[code];
    const leader=feed?.leaders?.[code];
    if(!a&&!r&&!leader)return "";
    let html='<span class="davBadges">';
    if(leader)html+='<span class="davBadge davLeader" title="'+esc(leaderDetail(leader,feed.date))+'">차기 대장 후보<small>'+esc(leader.sector)+' '+esc(leader.rank)+'위</small></span>';
    if(a)html+='<span class="davBadge davAccum" title="완료 주봉의 가격·거래량 기준 추정">다바스 매집 · '+esc(a.replace(/^매집 /,""))+'<small>'+esc(feed.week.slice(5))+' 주봉</small></span>';
    if(r)html+='<span class="davBadge davRising" title="'+esc(r.sector+' · '+r.periods.join('/')+'일 상대강도 상위 20% · '+r.checks.join(' · '))+'">신흥 주도주<small>'+esc(feed.date.slice(5))+' 종가</small></span>';
    return html+'</span>';
  }
  function content(key){
    const [m,code]=key.split(":");
    const row=maps[m]?.get(code), labels=badges(m,code);
    if(!row)return labels;
    const {g,stamp}=row, w=g.watch, danger=g.fade.level===2;
    const status=danger?"쇠퇴 동반":"내부 약화";
    const detail="대장 "+w.label+" "+w.move+"% · 20일선 위 "+g.above+"/"+g.n+" · 돌파선 이탈 "+w.failed+"/"+w.tested;
    return labels+'<span class="davFade '+(danger?'fadeDanger':'fadeWatch')+'" title="'+esc(detail)+'">'+
      '<strong>다바스 주도섹터 쇠퇴 경보 · '+status+'</strong>'+
      '<span>'+esc(g.name)+' · 후발 하락 '+esc(w.down)+'/'+esc(w.peers)+' · 시장 대비 '+esc(w.relative)+'%p</span>'+
      '<small>'+esc(stamp)+' · '+(w.code===code?'대장주':'대장 '+esc(w.label))+' · 섹터 기준</small></span>';
  }
  function slot(m,k){
    const key=m+":"+k;
    return '<div class="davFadeSlot" data-dav-fade="'+esc(key)+'">'+content(key)+'</div>';
  }
  function sectorLeaderContent(m,sector){
    const feed=research[m];
    if(!feed?.leaders)return "";
    const rows=Object.entries(feed.leaders).filter(([,row])=>row.sector===sector)
      .sort(([,a],[,b])=>a.rank-b.rank);
    if(!rows.length)return "";
    return '<span>차기 대장 후보</span>'+rows.map(([code,row])=>{
      const target=new URL("watch/",source);
      target.searchParams.set("market",m);target.searchParams.set("q",code);
      return '<a class="davBadge davLeader" target="_top" href="'+esc(target.href)+'" title="'+
        esc(leaderDetail(row,feed.date))+'">'+esc(row.rank)+'위 '+esc(row.name)+'</a>';
    }).join("");
  }
  function sectorLeaders(m,sector){
    return '<div class="sectorLeaderSlot" data-leader-market="'+esc(m)+'" data-leader-sector="'+esc(sector)+
      '">'+sectorLeaderContent(m,sector)+'</div>';
  }
  function update(data){
    for(const m of ["KR","US"]){
      const v=data[m], prev=latest[m];
      if(!v?.date || !Array.isArray(v.groups) || !v.total)continue;
      if(prev && (prev.date>v.date || (prev.date===v.date && (!prev.at || (v.at && Date.parse(prev.at)>=Date.parse(v.at))))))continue;
      const t=Date.parse(v.at);
      if(v.at && !Number.isFinite(t))continue;
      latest[m]=v;maps[m].clear();
      const stamp=v.at ? new Date(t+32400000).toISOString().slice(5,16).replace("T"," ")+" KST "+
        (Date.now()-t>600000?"장중 기록":"잠정")+(v.source?.includes("지연")?" · 지연":"") : v.date.slice(5)+" 종가";
      for(const g of v.groups)if(g.fade?.level && g.watch && Array.isArray(g.fade.members)){
        for(const code of g.fade.members)maps[m].set(code,{g,stamp});
      }
    }
    repaint();
  }
  function repaint(){
    document.querySelectorAll("[data-dav-fade]").forEach(el=>{
      const html=content(el.dataset.davFade);
      if(el.innerHTML!==html)el.innerHTML=html;
    });
    document.querySelectorAll("[data-leader-sector]").forEach(el=>{
      const html=sectorLeaderContent(el.dataset.leaderMarket,el.dataset.leaderSector);
      if(el.innerHTML!==html)el.innerHTML=html;
    });
  }
  if(source)document.addEventListener("DOMContentLoaded",()=>{
    if(location.protocol==="file:")return;
    async function loadBadges(){
      if(document.hidden)return;
      try{
        const res=await fetch(new URL("card-signals.json",source),{cache:"no-cache",signal:AbortSignal.timeout(12000)});
        if(res.ok){research=await res.json();repaint();}
      }catch{} // Preserve the last available close if the network is down.
    }
    loadBadges();setInterval(loadBadges,900000);
    if(window.Desk)return;
    const raw="https://raw.githubusercontent.com/serotonin-1207/serotonin-watchlist/";
    let busy=false,i=0;
    async function refresh(){
      if(document.hidden||busy)return;
      busy=true;
      const urls=[raw+"refs/heads/sector-pulse/sector-life.json"];
      if(i%10===0)urls.push(raw+"search/sector-life.json");
      if(!i++)urls.push(new URL("sector-life.json",source).href);
      try{await Promise.all(urls.map(async url=>{
        try{const r=await fetch(url+"?t="+Math.floor(Date.now()/60000),{signal:AbortSignal.timeout(10000)});
          if(r.ok)update(await r.json());}catch{}
      }));}finally{busy=false;}
    }
    refresh();setInterval(refresh,60000);document.addEventListener("visibilitychange",refresh);
  });
  return {slot,sectorLeaders,update};
})();
