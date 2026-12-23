(() => {
  const {companies, inputs, price} = FutureModel;
  const $ = id => document.getElementById(id);
  const names = ["보수적","기준","낙관적"];
  const num = (n,k=1) => n.toLocaleString("ko-KR",{minimumFractionDigits:k, maximumFractionDigits:k});
  const money = n => "$"+num(n,2);
  const amount = n => num(n/100,2);
  const escape = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const link = (u,s)=>'<a target="_blank" rel="noopener noreferrer" href="'+u+'">'+s+' ↗</a>';
  const cls = value=> value<0?"neg":"pos";
  const table = (heads,rows)=>'<table><thead><tr>'+heads.map(x=>'<th scope="col">'+x+'</th>').join("")+
    '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  const stage = m=>m.stage ? '와인스타인 '+m.stage+'단계 · '+m.week.slice(5)+' 주봉' : '완성 주봉 부족 · 단계 미판정';
  const stale = m=>m.cached || Date.now()-Date.parse(m.date)>5*86400000 ? " · 이전 자료" : "";
  const quote = k=>link("https://m.stock.naver.com/worldstock/stock/"+k+".O/total","시세");
  const acc = (k,r)=>link("https://www.sec.gov/Archives/edgar/data/"+companies[k].cik+"/"+r.source+"/",r.period);
  let data, selected=location.hash==="#SPCX"?"SPCX":"TSLA", scenario=1;

  function card(k) {
    const c=companies[k], m=data[k].market, args=inputs(k,scenario), v=price(m,args);
    const last=data[k].quarters.at(-1), active=selected===k;
    return `<button class="stock" data-stock="${k}" aria-pressed="${active}">
      <span class="row"><strong>${c.name} <span class="ticker">${k}</span></strong><b>${money(m.price)}</b></span>
      <small class="row"><span>${stage(m)}</span><span>${m.date} 종가${stale(m)}</span></small>
      ${v?`<span class="metrics"><span><small>현재 적정가</small><b>${money(v.fair)}</b></span>
       <span><small>매수 검토 구간</small><b class="accent">${money(v.low)} ~ ${money(v.high)}</b></span></span>
       <span class="row"><small>2030 순이익 ${num(args.net/100,1)}억</small><small>2030 연말 ${money(v.target)}</small></span>`:"<br>2030년 평가 기간 종료"}
      <span class="row"><small>${last.period} 잉여현금 ${amount(last.cash-last.capex)}억</small>
      <strong class="accent">${active?"상세 보는 중":"상세 보기 →"}</strong></span></button>`;
  }
  function graph(rows) {
    const max=Math.max(1,...rows.map(r=>Math.abs(r[1])));
    return '<div class="graph">'+rows.map(([name,v])=>
      `<span>${name}</span><span class="track" aria-hidden="true"><i class="${cls(v)}" style="${v<0?"right":"left"}:50%;width:${50*Math.abs(v)/max}%"></i></span><b>${amount(v)}</b>`).join("")+'</div>';
  }

  function detail(k) {
    const c=companies[k], s=c.cases[scenario], a=inputs(k,scenario), m=data[k].market;
    const q=data[k].quarters, last=q.at(-1), recent=q.slice(-4);
    const forecasts=s.cash.map((cash,i)=>[String(2027+i),cash,s.capex[i],cash-s.capex[i]]);
    const flowRows=q.slice().reverse().map(r=>[acc(k,r),amount(r.cash),amount(r.capex),amount(r.cash-r.capex)]);
    const finRows=q.slice().reverse().map(r=>[acc(k,r),amount(r.sales),amount(r.operating),amount(r.net)]);
    const fields=[["net","순이익 (억 달러)",a.net/100,0.01,100000],["pe","2030 PER (배)",a.pe,1,200],
      ["rate","요구수익률 (%)",a.rate,0,50],["dilution","연 주식 수 증가율 (%)",a.dilution,0,50]];
    const caseRows=names.map((n,i)=>{
      const x=inputs(k,i),v=price(m,x);
      return [n,num(x.net/100),x.pe,v?money(v.fair):"—",v?money(v.high):"—"];
    });
    const latestYear=last.period.slice(0,4);
    const sum=q.filter(r=>r.period.startsWith(latestYear));
    const ytd=sum.length===Number(last.period.at(-1))?sum.reduce((v,r)=>v+r.cash-r.capex,0):null;
    const checked=data[k].checked;
    $("detail").innerHTML=`
      <div class="row"><h2>${c.name} 실적과 현금흐름</h2><small>${quote(k)} · ${m.shares.toLocaleString("ko-KR")}주</small></div>
      <p>${c.watch}</p>
      <div class="pair">
        <article class="panel"><div class="row"><h3>분기 잉여현금흐름</h3><small>실적 · 억 달러</small></div>
          ${graph(recent.map(r=>[r.period,r.cash-r.capex]))}
          <p>${ytd===null?"분기 누락으로 누적 계산 보류":latestYear+"년 "+last.period.at(-1)+"분기까지 누적 "+amount(ytd)+"억 달러"}</p>
          <small>SEC 공시 확인 ${checked}${data[k].cached?" · 재조회 지연":""}</small>
        </article>
        <article class="panel"><div class="row"><h3>연간 잉여현금흐름</h3><small>${names[scenario]} 추정 · 억 달러</small></div>
          ${graph(forecasts.map(r=>[r[0]+"년",r[3]]))}
          <p>분기 실적과 연간 추정의 눈금은 다릅니다.</p><small>잉여현금흐름 = 영업현금흐름 − 설비투자</small>
        </article>
      </div>
      <article class="panel">
        ${latestYear>=2027&&latestYear<=2030&&ytd!==null?`<p class="note">${latestYear}년 ${last.period.at(-1)}분기 누적 잉여현금 ${amount(ytd)}억 · 연간 가정 ${amount(forecasts[latestYear-2027][3])}억 달러. 계절성과 투자 집행 시점에 따라 차이가 납니다.</p>`:""}
        <div class="row"><h3>분기 실적</h3><small>분기 선택 시 SEC 원문 · 억 달러</small></div>
        <div class="history">${table(["분기","매출","영업이익","순이익"],finRows)}</div>
        <details><summary>분기별 현금흐름과 연간 추정 근거</summary>
          <div class="history">${table(["실적","영업현금","설비투자","잉여현금"],flowRows)}</div>
          ${table(["연간 추정","영업현금","설비투자","잉여현금"],forecasts.map(([y,...v])=>[y,...v.map(amount)]))}
          <p>실적은 GAAP 지배순이익 기준입니다. 현금흐름은 연초 누적 공시에서 직전 분기 누적을 차감합니다. 4분기는 연간에서 9개월 누적을 뺍니다.</p>
          <p>${k==="SPCX"?"상장 전 2026년 1분기는 투자설명서와 2분기 실적 자료로 보완했습니다. AI 인프라 투자비가 정점을 지나 감소한다는 가정에 민감합니다.":"차량·에너지 판매 확대와 초기 로봇 공장 투자 이후의 현금 회수를 가정했습니다."} 연간 영업현금과 설비투자는 별도로 가정한 금액이며 적정가에 합산하지 않습니다.</p>
        </details>
      </article>
      <article class="panel"><div class="row"><h3>2030년 이익 가정</h3><small>${names[scenario]} 시나리오 · 억 달러</small></div>
        ${table(["사업","매출","순이익률","순이익"],s.parts.map(([r,margin],i)=>[c.segments[i],num(r/100,0),margin+"%",num(r*margin/10000)]).concat([["합계",num(s.parts.reduce((sum,r)=>sum+r[0],0)/100,0),"—",num(a.net/100)]]))}
        <p>${c.note}</p>
        <p>사업별 순이익률은 세금·이자·공통비를 포함한 연구 가정입니다. 회사 지침이나 시장 컨센서스와 다를 수 있습니다.</p>
        ${table(["가정","순이익","PER","적정가","매수 상단"],caseRows)}
      </article>
      <article class="panel"><div class="row"><h3>내 가정으로 계산</h3><button id="reset">가정 초기화</button></div>
        <p>아래 계산에만 적용됩니다. 상단 비교와 현금흐름 전망은 선택한 시나리오를 유지합니다.</p>
        <div class="grid">${fields.map(([key,label,value,min,max])=>`<label>${label}<input required type="number" inputmode="decimal" name="${key}" min="${min}" max="${max}" step="any" value="${value}"></label>`).join("")}</div>
        <div class="result" id="result" aria-live="polite"></div>
        <details><summary>적정가와 매수 검토 구간 계산법</summary>
          <p>2030년 예상 주식 수 = 최근 상장 주식 수 × (1 + 연간 증가율) ^ 잔여연수</p>
          <p>2030년 말 주가 = 2030년 순이익 ÷ 예상 주식 수 × PER</p>
          <p>현재 적정가 = 2030년 말 주가 ÷ (1 + 연 요구수익률) ^ 잔여연수</p>
          <p>잔여연수는 종가 기준일부터 2030년 12월 31일까지 일수 ÷ 365.25입니다. 검토 구간은 적정가의 70~80%입니다. 배당·세금·환율은 제외합니다.</p>
          <p>연 12%는 위험을 감수하는 데 요구하는 예시 수익률입니다. 기준 PER 35배는 이익 성장이 2030년 이후에도 이어질 경우의 가정입니다. 희석은 주식보상·자금조달 가능성을 반영한 추정입니다.</p>
        </details>
      </article>`;
    const controls=[...$("detail").querySelectorAll("input")];
    function calc(){
      const x=Object.fromEntries(controls.map(el=>[el.name,el.valueAsNumber]));
      x.net*=100;
      const v=price(m,x);
      $("result").innerHTML=(!v||controls.some(el=>!el.validity.valid))?"유효한 양의 이익과 PER, 0~50% 범위의 수익률과 희석률을 입력하세요.":
        `<strong>적정가 ${money(v.fair)} · 매수 검토 ${money(v.low)} ~ ${money(v.high)}</strong>
        <p>2030년 주당순이익 ${money(v.eps)} · 연말 주가 ${money(v.target)} · 할인 기간 ${num(v.years,2)}년</p>
        <p>종가 ${money(m.price)}에서 연 ${num(x.rate)}%를 얻으려면 2030년 순이익이 ${num(v.required/100)}억 달러 필요합니다.</p>`;
    }
    controls.forEach(el=>el.addEventListener("input",calc));
    $("reset").onclick=()=>{controls.forEach(el=>{el.value=el.defaultValue});calc()};
    calc();
  }

  function fund(k){
    const m=data[k].market;
    return `<article class="panel"><div class="row"><h3>${k==="0048K0"?"KODEX":"TIGER"} 차이나휴머노이드로봇</h3>
      ${link("https://m.stock.naver.com/domestic/stock/"+k+"/etf",k)}</div>
    <div class="row"><b>${num(m.price,0)}원</b><small>${m.date} 종가${stale(m)}</small></div>
      <p>${k==="0048K0"?"Solactive China Humanoid Robotics":"Mirae Asset China Humanoid Robot"} 지수</p>
      ${m.stage===4?'<b class="neg">4단계 하락 · 신규 매수 보류 [와인스타인]</b>':""}
      <p>${stage(m)} · 50일선 ${m.ma50?num(m.ma50,0)+"원":"미확인"}</p>
      <p>연 총보수 ${num(m.fee,2)}% · 거래량 ${num(m.volume,0)}주</p>
      <details><summary>편입 종목 예시 보기</summary><ul>${m.names.map(n=>"<li>"+escape(n)+"</li>").join("")}</ul>
      <small>네이버 금융 제공 목록 일부입니다. 순서는 비중 순위와 다를 수 있습니다.</small></details></article>`;
  }
  function render(){
    $("cases").innerHTML=names.map((n,i)=>`<button aria-pressed="${scenario===i}" data-case="${i}">${n}</button>`).join("");
    $("summary").innerHTML=Object.keys(companies).map(card).join("");
    detail(selected);
  }
  $("research").addEventListener("click",e=>{
    const btn=e.target.closest("[data-stock],[data-case]");
    if(!btn)return;
    if(btn.dataset.stock){
      selected=btn.dataset.stock;
      history.replaceState(null,"","#"+selected);
    }else scenario=Number(btn.dataset.case);
    render();
    document.querySelector(btn.dataset.stock?'[data-stock="'+selected+'"]':'[data-case="'+scenario+'"]').focus({preventScroll:true});
  });
  async function start(){
    for(const file of ["data.json","snapshot.json"]){
      try{
        const res=await fetch(file,{cache:"no-cache"});
        if(!res.ok)continue;
        data=await res.json();
        if(file==="snapshot.json") Object.values(data).forEach(d=>d.market.cached=true);
        render();
        $("funds").innerHTML=["0048K0","0053L0"].map(fund).join("");
        $("loading").hidden=true;
        $("research").hidden=false;
        if(location.hash==="#china")$("china").scrollIntoView();
        return;
      }catch(e){console.warn("분기 자료를 읽지 못했습니다.",e)}
    }
    $("loading").innerHTML='분기 자료를 불러올 수 없습니다. <a href="">다시 시도</a>';
  }
  start();
})();
