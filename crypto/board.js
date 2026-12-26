import {quotes,comparison} from './markets.js?v=2';
import {exchange,valid} from './rates.js?v=1';
import {analyze,refresh,symbols,lastTime,lastClosed,DAY,dateOf} from './ftd.js?v=1';
const $=id=>document.getElementById(id), list=Object.keys(symbols);
const price=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<10?6:2});
let fx=null;
const won=n=>(n*fx.usd*fx.krw).toLocaleString('ko-KR',{maximumFractionDigits:n*fx.usd*fx.krw<100?2:0})+'원';
const dollar=n=>'$'+price(n*fx.usd);
const both=n=>fx?won(n)+' <small class="dollar">'+dollar(n)+'</small>':price(n)+' USDT';
const plain=n=>fx?won(n)+' · '+dollar(n):price(n)+' USDT';
function ratesNote(){
  $('conversion').textContent=fx?'1달러 = '+price(fx.krw)+'원 ('+fx.date+') · 1 USDT = $'+fx.usd.toFixed(5)
    +' ('+new Date(Date.parse(fx.time)+9*3600000).toISOString().slice(0,16).replace('T',' ')+' 한국시간)':
    '환율 자료를 받지 못해 USDT로 표시합니다.';
}
function why(f){
  const {rally:r,bars}=f;
  if(f.active||!r)return '';
  const sample=[];
  for(let i=r.i+1;i<bars.length;i++){
    const bar=bars[i],gain=100*(bar.c/bars[i-1].c-1);
    let j=i-1;
    if(new Date(bar.date).getUTCDay()===1)j-=2;
    const ratio=bars[j]?.v>0?bar.v/bars[j].v:0;
    sample.push({i,day:i-r.i+1,gain,ratio,stamp:bar.date.slice(5)});
  }
  const early=sample.find(d=>d.day<4&&d.gain>=5&&d.ratio>1);
  const ready=sample.filter(d=>d.day>=4);
  const best=ready.reduce((prev,d)=>!prev||d.gain>prev.gain?d:prev,null);
  const recent=sample.at(-1);
  const verdict=d=>d.day<4?'4일째 전':d.gain<5&&d.ratio<=1?'상승률·거래량 미달':d.gain<5?'상승률 미달':'거래량 미달';
  const show=d=>d.stamp+' · '+d.day+'일째　'+pct(d.gain)+' · '+d.ratio.toFixed(3)+'배';
  const notes=[];
  if(early)notes.push(show(early)+'였지만 4일째 전이라 제외됐습니다.');
  if(!best)notes.push('반등 4일째부터 확정할 수 있습니다.');
  else if(best.gain<5)notes.push('4일째 이후 가장 많이 오른 날은 '+best.stamp+'입니다. '+pct(best.gain)+'로 5%에 '+(5-best.gain).toFixed(2)+'%p 부족했습니다. 거래량은 '+best.ratio.toFixed(3)+'배였습니다.');
  else notes.push('4일째 이후 5% 이상 오른 '+ready.filter(d=>d.gain>=5).length+'일은 모두 거래량이 늘지 않았습니다.');
  return `<div class="reasons"><b>FTD 미완성 사유</b><p>${notes.join(' ')}</p>
   ${recent?'<small>최근 마감　'+show(recent)+' · '+verdict(recent)+'</small>':''}
   ${sample.length?'<details><summary>이번 반등 일별 판정</summary>'+sample.slice().reverse().map(d=>'<div><span>'+show(d)+'</span><b>'+verdict(d)+'</b></div>').join('')+'</details>':''}</div>`;
}
const qty=n=>n.toLocaleString('en-US',{maximumFractionDigits:3});
const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%';
const selected=()=>list.includes(location.hash.slice(1).toUpperCase())?location.hash.slice(1).toUpperCase():'BTC';
const flag=f=>f.active?'FTD 완성':f.rally?'반등 '+(f.bars.length-f.rally.i)+'일째':'반등 대기';
const tone=f=>f.active?'ftd':f.rally?'day1':'correction';
let raw,models={},key=selected(),filter='cycles',limit=8,days=180,focus=null,busy=false;
function mark(id,attr,v){
  $(id).querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset[attr]===String(v))));
}
function change(value){
  if(!Number.isFinite(value))return '<small>—</small>';
  const n=Number(value.toFixed(2));
  return '<span class="move '+(n>0?'rise':n<0?'fall':'')+'">'+pct(n)+'</span>';
}
const krPrice=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:Math.abs(n)<100?2:0})+'원';
const usPrice=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<10?6:2});
let latest=null,fetching=false,lastRequest=-Infinity,checked=0;
function localPrice(k,kr){
  const spot=$('spot'+k);
  if(!spot)return;
  spot.innerHTML=kr
    ? '<strong>'+krPrice(kr.price)+'</strong><span class="daily"><small>전일 대비</small>'+change(kr.change)+'</span>'
    : '<small class="pending">국내 현재가 확인 대기</small>';
}
function renderMarkets(){
  if(!latest)return;
  const now=Date.now();
  const time=new Date(checked+9*3600000).toISOString().slice(11,19);
  $('marketTime').textContent='업비트 현재가 · '+time+' KST 조회 · 1분마다 확인';
  for(const k of list){
    const el=$('market'+k);
    if(!el)continue;
    const {kr,us,converted,gap,premium,reason}=comparison(latest[k],fx,now);
    localPrice(k,kr);
    const line=(name,q,fmt)=>'<span class="venue"><small>'+name+'</small><span>'+
      (q?fmt(q.price):'—')+'</span>'+change(q?.change)+'</span>';
    let verdict=reason;
    if(!reason){
      const n=Number(premium.toFixed(2));
      verdict=n===0?'한·미 비슷함':'한국 '+(n>0?'비쌈':'저렴')+' '+pct(n);
      verdict+='<small>차이 '+(gap>0?'+':gap<0?'−':'')+krPrice(Math.abs(gap))+'</small>';
    }
    el.innerHTML=line('미국',us,usPrice)
      +'<small class="equiv">'+(reason?'미국 환산가 —':'미국 환산 '+krPrice(converted))+'</small>'
      +'<span class="premium'+(reason?' pending':'')+'">'+verdict+'</span>';
  }
}
async function refreshMarkets(force=false){
  // Upbit allows one browser-origin request per 10 seconds. Share it across all four assets.
  if(fetching||document.hidden||Date.now()-lastRequest<(force?11000:55000))return;
  fetching=true;lastRequest=Date.now();
  try{
    latest=await quotes((locals,start)=>{
      // Do not pair the new local trades with the previous US quotes.
      if(latest)return;
      latest=Object.fromEntries(list.map(k=>[k,{start,kr:locals[k],us:{}}]));
      checked=Date.now();
      renderMarkets();
    });
    checked=Date.now();
    renderMarkets();
  }finally{fetching=false}
}
function overview(){
  const target=dateOf(lastClosed()),fresh=list.every(k=>models[k].bars.at(-1).date===target);
  $('asof').className='caption'+(fresh?'':' correction');
  $('asof').textContent=fresh?'FTD 기준 · 바이낸스 '+target+' 마감 · 한국시간 다음 날 09시 확정':
    '최신 마감 자료가 없는 자산이 있습니다. 각 자산의 기준일을 확인하세요.';
  ratesNote();
  $('assets').innerHTML=list.map(k=>{
    const f=models[k],b=f.bars.at(-1);
    return `<button data-coin="${k}"><b>${symbols[k]}<small>${k}</small></b>
      <span class="spot" id="spot${k}"><small>국내 현재가 조회 중…</small></span>
      <span class="${tone(f)}">● ${flag(f)}${f.active?' · '+f.bars[f.active.i].date.slice(5):''}</span>
      ${fresh?'':'<small>'+b.date+' 기준</small>'}
      <span class="market" id="market${k}"><small>한·미 시세 확인 중…</small></span></button>`;
  }).join('');
  renderMarkets();
  $('detail').hidden=false;
  render();
}
function render(){
  if(!models[key])return;
  mark('assets','coin',key);
  const f=models[key],{bars,rally:r,active:a,dist}=f,last=bars.at(-1),n=bars.length;
  const stats=[];
  if(r)stats.push(['반등 1일째',bars[r.i].date+(r.pink?' · 핑크 데이':'')],['1일째 저점 · 종가 대비',both(r.low)+' ('+pct((r.low/last.c-1)*100)+')']);
  if(a)stats.push(['FTD 확정일',bars[a.i].date+' · 반등 '+(a.i-r.i+1)+'일째'],
    ['FTD 종가 · 상승률',both(bars[a.i].c)+' · '+pct(a.gain)],
    ['확정일 거래량',qty(bars[a.i].v)+' '+key+' · '+a.ratio.toFixed(2)+'배'],
    ['유효 분산일',dist.length+'회 / 6회']);
  else if(r){
    stats.push(['FTD 판단 가능일',dateOf(Date.parse(bars[r.i].date)+3*DAY)+'부터']);
    if(n-r.i>=3){
      let j=n-1;
      if(new Date(last.date).getUTCDay()===0)j-=2; // Monday compares with Friday.
      const scale=last.c<10?1e6:100;
      stats.push(['다음 일봉 종가 조건',both(Math.ceil(last.c*1.05*scale-1e-7)/scale)+' 이상 (+5%)'],
        ['거래량 조건 · '+bars[j].date.slice(5)+' 대비',bars[j].v.toLocaleString('en-US',{maximumFractionDigits:8})+' '+key+' 초과']);
    }
  }else stats.push(['반등 시작 조건','전일보다 상승 마감 또는 핑크 데이']);
  $('signal').innerHTML=`<div class="heading"><h2>${symbols[key]}　<span class="${tone(f)}">${a?'FTD 완성':'FTD 미완성'}</span></h2>
    <span class="caption">${a?'확정 후 '+(n-a.i-1)+'일 경과':flag(f)} · ${last.date} 기준</span></div>
    <div class="closing"><small>바이낸스 확정 종가 · ${last.date.slice(5)}</small>
      <b>${both(last.c)}</b> <span>전일 대비 ${change(100*(last.c/bars.at(-2).c-1))}</span></div>
    <div class="stats">${stats.map(([label,value])=>`<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>${why(f)}`;
  historyRows();graph();
}
function historyRows(){
  mark('filters','filter',filter);
  const {bars,cycles,events}=models[key],data=filter==='cycles'?cycles:events;
  $('coverage').textContent=bars[0].date+' ~ '+bars.at(-1).date+' · '+data.length+'건 · 날짜를 누르면 해당 구간으로 이동합니다.';
  const types={day1:'반등 시작',ftd:'FTD 완성',fail:'반등 실패',correction:'FTD 무효',dist:'분산일'};
  $('entries').innerHTML=data.slice(-limit).reverse().map(e=>{
    const b=bars[e.i],r=e.rally;
    let note='',extra='';
    if(e.type==='ftd'){
      note='반등 '+(e.i-r.i+1)+'일째 · '+pct(e.gain);
      extra=e.ratio.toFixed(2)+'배<small>'+(e.end===null?'현재 유효':bars[e.end].date+' 무효 · '+e.reason)+'</small>';
    }else if(e.type==='dist'){note=pct(e.gain)+' · '+e.ratio.toFixed(2)+'배';extra='당시 '+e.count+'회'}
    else if(e.type==='day1'){note=r.pink?'핑크 데이':'상승 마감';extra='저점 '+both(b.l)}
    else{note=e.reason||'1일째 저점 이탈';extra='시작 '+bars[r.i].date}
    return `<button data-i="${e.i}" aria-pressed="${e.i===focus}"><b>${b.date}</b><span class="${e.type}">${types[e.type]}<small>종가 ${both(b.c)}</small></span><span>${note}</span><span>${extra}</span></button>`;
  }).join('')||'<p>해당 기록이 없습니다.</p>';
  $('more').hidden=data.length<=limit;
}
function graph(){
  if(!models[key])return;
  mark('ranges','days',days);
  $('latest').hidden=focus===null;
  const {bars,events}=models[key],el=$('graph'),w=el.clientWidth;
  if(!w)return;
  const h=innerWidth<=760?218:272,left=4,right=w-(w<400?85:98),floor=h-72;
  const start=Math.max(0,Math.min(bars.length-days,focus===null?bars.length-days:focus-Math.floor(days*.68)));
  const seg=bars.slice(start,start+days),hi=Math.max(...seg.map(b=>b.c)),lo=Math.min(...seg.map(b=>b.c)),volume=Math.max(1,...seg.map(b=>b.v));
  const x=j=>left+j*(right-left)/(seg.length-1),y=c=>floor-((c-lo)/(hi-lo||1))*(floor-25);
  const text=(u,v,s,align='start')=>`<text x="${u}" y="${v}" fill="var(--sub)" text-anchor="${align}" font-size="11">${s}</text>`;
  let content='';
  for(let j=0;j<4;j++){
    const value=lo+(hi-lo)*j/3,cy=y(value);
    content+=`<path d="M4 ${cy}H${right}" stroke="var(--line)" stroke-dasharray="4 3"/>`+text(w-1,cy+4,fx?won(value):price(value),'end');
  }
  content+=text(2,h-3,seg[0].date)+text(right,h-3,seg.at(-1).date,'end');
  const dots=new Map(events.filter(e=>e.type==='ftd').map(e=>[e.i,e]));
  content+=seg.map((b,j)=>`<path d="M${x(j)} ${h-21}v-${40*b.v/volume}" stroke="${dots.has(j+start)?'var(--s2)':'var(--sub)'}" opacity=".6" stroke-width="${Math.max(.6,(right-left)/days*.74)}"/>`).join('');
  content+=`<polyline points="${seg.map((b,j)=>x(j)+','+y(b.c)).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="1.9" stroke-linejoin="round"/>`;
  for(const e of events){
    const j=e.i-start;
    if(j<0||j>=seg.length||!['day1','ftd','correction'].includes(e.type))continue;
    const shape=e.type==='day1'?'<circle r="3.6" fill="var(--s3)"/>':e.type==='ftd'?'<path d="M0 -13l-6 10h12z" fill="var(--s2)"/>':'<path d="M0 2l5 5 -5 5 -5 -5z" fill="var(--s4)"/>';
    content+=`<g transform="translate(${x(j)} ${y(seg[j].c)})">${shape}</g>`;
  }
  $('chartTitle').textContent=key+' · FTD 차트'+(fx?' (원)':' (USDT)');
  el.innerHTML=`<svg role="img" aria-label="${symbols[key]} 종가와 거래량, 반등 시작과 FTD 이력" viewBox="0 0 ${w} ${h}">${content}<g id="cross"><path d="M0 10V${h-20}" stroke="var(--sub)" stroke-dasharray="2 3"/><circle r="4" fill="var(--accent)"/></g></svg>`;
  function read(j){
    const b=seg[j];$('cross').setAttribute('transform','translate('+x(j)+' 0)');
    $('cross').lastElementChild.setAttribute('cy',y(b.c));
    $('readout').textContent=b.date+' · 종가 '+plain(b.c)+(start+j>0?' · 전일 대비 '+pct(100*(b.c/bars[start+j-1].c-1)):'')+' · 거래량 '+qty(b.v)+' '+key;
  }
  el.onpointerdown=el.onpointermove=e=>read(Math.min(seg.length-1,Math.max(0,Math.round((e.clientX-el.getBoundingClientRect().left-left)/(right-left)*(seg.length-1)))));
  read(focus===null?seg.length-1:focus-start);
}
function switchAsset(){
  key=selected();focus=null;limit=8;render();
}
window.addEventListener('hashchange',switchAsset);
new ResizeObserver(graph).observe($('graph'));
$('coin').addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.coin){location.hash=d.coin;return}
  if(b.id==='reload'){refreshMarkets(true);load(true);return}
  if(!models[key])return;
  if(d.filter){filter=d.filter;limit=8;historyRows()}
  if(d.days){days=Number(d.days);graph()}
  if(b.id==='more'){limit+=15;historyRows()}
  if(d.i!==undefined||b.id==='latest'){
    focus=b.id==='latest'?null:Number(d.i);historyRows();graph();
    $('graph').closest('section').scrollIntoView({block:'start'});
  }
});
async function load(force=false){
  if(busy)return;
  busy=true;$('reload').disabled=true;$('reload').textContent='확인 중…';
  try{
    if(!raw){
      const response=await fetch('data.json',{cache:'no-cache'});
      if(!response.ok)throw Error();
      raw=await response.json();
      if(valid(raw.fx))fx=raw.fx;
      for(const k of list)models[k]=analyze(raw[k]);
      overview();
    }
    const target=lastClosed();
    const refreshFx=force||!fx||Date.now()-Date.parse(fx.time)>3600000||Date.now()-lastFxCheck>=3600000;
    if(refreshFx)lastFxCheck=Date.now();
    const rates=refreshFx
      ? exchange().then(next=>{fx=next;return true}).catch(()=>false) : Promise.resolve(true);
    const done=await Promise.allSettled(list.map(async k=>{
      const next=await refresh(k,raw[k],target,force);
      if(next!==raw[k]){raw[k]=next;models[k]=analyze(next)}
    }));
    const priceUpdated=await rates;
    overview();
    if(!priceUpdated&&fx)$('conversion').textContent+=' · 갱신 실패, 저장 환율 사용';
    const failed=list.filter((_,j)=>done[j].status==='rejected');
    if(failed.length)$('asof').textContent+=' · '+failed.join(', ')+' 조회 실패, 저장 일봉 표시';
  }catch{$('asof').textContent='FTD 자료를 불러오지 못했습니다. 새로고침을 눌러 주세요.'}
  finally{busy=false;$('reload').disabled=false;$('reload').textContent='새로고침'}
}
let lastFxCheck=Date.now();
function check(){
  if(document.hidden)return;
  renderMarkets();refreshMarkets();
  if(!raw||busy)return;
  if(list.some(k=>lastTime(raw[k])<lastClosed())||Date.now()-lastFxCheck>=3600000)load();
}
document.addEventListener('visibilitychange',check);
setInterval(check,60000);
refreshMarkets();
load();
