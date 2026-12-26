import {analyze,refresh,symbols,lastTime,lastClosed,DAY,dateOf} from './ftd.js?v=1';
const $=id=>document.getElementById(id), list=Object.keys(symbols);
const price=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<10?6:2});
const qty=n=>n.toLocaleString('en-US',{maximumFractionDigits:3});
const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%';
const selected=()=>list.includes(location.hash.slice(1).toUpperCase())?location.hash.slice(1).toUpperCase():'BTC';
const flag=f=>f.active?'FTD 완성':f.rally?'반등 '+(f.bars.length-f.rally.i)+'일째':'반등 대기';
const tone=f=>f.active?'ftd':f.rally?'day1':'correction';
let raw,models={},key=selected(),filter='cycles',limit=8,days=180,focus=null,busy=false;
function mark(id,attr,v){
  $(id).querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset[attr]===String(v))));
}
function overview(){
  const target=dateOf(lastClosed()),fresh=list.every(k=>models[k].bars.at(-1).date===target);
  $('asof').className='caption'+(fresh?'':' correction');
  $('asof').textContent=fresh?target+' 마감 · 한국시간 다음 날 09시 확정 · USDT':
    '최신 마감 자료가 없는 자산이 있습니다. 각 자산의 기준일을 확인하세요.';
  $('assets').innerHTML=list.map(k=>{
    const f=models[k],b=f.bars.at(-1);
    return `<button data-coin="${k}"><b>${symbols[k]}<small>${k}</small></b><strong>${price(b.c)}</strong>
      <span class="${tone(f)}">● ${flag(f)}${f.active?' · '+f.bars[f.active.i].date.slice(5):''}</span>
      ${fresh?'':'<small>'+b.date+' 기준</small>'}</button>`;
  }).join('');
  $('detail').hidden=false;
  render();
}
function render(){
  if(!models[key])return;
  mark('assets','coin',key);
  const f=models[key],{bars,rally:r,active:a,dist}=f,last=bars.at(-1),n=bars.length;
  const stats=[];
  if(r)stats.push(['반등 1일째',bars[r.i].date+(r.pink?' · 핑크 데이':'')],['1일째 저점 · 종가 대비',price(r.low)+' ('+pct((r.low/last.c-1)*100)+')']);
  if(a)stats.push(['FTD 확정일',bars[a.i].date+' · 반등 '+(a.i-r.i+1)+'일째'],
    ['FTD 종가 · 상승률',price(bars[a.i].c)+' · '+pct(a.gain)],
    ['확정일 거래량',qty(bars[a.i].v)+' '+key+' · '+a.ratio.toFixed(2)+'배'],
    ['유효 분산일',dist.length+'회 / 6회']);
  else if(r){
    stats.push(['FTD 판단 가능일',dateOf(Date.parse(bars[r.i].date)+3*DAY)+'부터']);
    if(n-r.i>=3){
      let j=n-1;
      if(new Date(last.date).getUTCDay()===0)j-=2; // Monday compares with Friday.
      const scale=last.c<10?1e6:100;
      stats.push(['다음 일봉 종가 조건',price(Math.ceil(last.c*1.05*scale-1e-7)/scale)+' 이상 (+5%)'],
        ['거래량 조건 · '+bars[j].date.slice(5)+' 대비',bars[j].v.toLocaleString('en-US',{maximumFractionDigits:8})+' '+key+' 초과']);
    }
  }else stats.push(['반등 시작 조건','전일보다 상승 마감 또는 핑크 데이']);
  $('signal').innerHTML=`<div class="heading"><h2>${symbols[key]}　<span class="${tone(f)}">${a?'FTD 완성':'FTD 미완성'}</span></h2>
    <span class="caption">${a?'확정 후 '+(n-a.i-1)+'일 경과':flag(f)} · ${last.date} 기준</span></div>
    <div class="stats">${stats.map(([label,value])=>`<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>`;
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
    else if(e.type==='day1'){note=r.pink?'핑크 데이':'상승 마감';extra='저점 '+price(b.l)}
    else{note=e.reason||'1일째 저점 이탈';extra='시작 '+bars[r.i].date}
    return `<button data-i="${e.i}" aria-pressed="${e.i===focus}"><b>${b.date}</b><span class="${e.type}">${types[e.type]}<small>종가 ${price(b.c)}</small></span><span>${note}</span><span>${extra}</span></button>`;
  }).join('')||'<p>해당 기록이 없습니다.</p>';
  $('more').hidden=data.length<=limit;
}
function graph(){
  if(!models[key])return;
  mark('ranges','days',days);
  $('latest').hidden=focus===null;
  const {bars,events}=models[key],el=$('graph'),w=el.clientWidth;
  if(!w)return;
  const h=innerWidth<=760?218:272,left=4,right=w-(w<400?68:82),floor=h-72;
  const start=Math.max(0,Math.min(bars.length-days,focus===null?bars.length-days:focus-Math.floor(days*.68)));
  const seg=bars.slice(start,start+days),hi=Math.max(...seg.map(b=>b.c)),lo=Math.min(...seg.map(b=>b.c)),volume=Math.max(1,...seg.map(b=>b.v));
  const x=j=>left+j*(right-left)/(seg.length-1),y=c=>floor-((c-lo)/(hi-lo||1))*(floor-25);
  const text=(u,v,s,align='start')=>`<text x="${u}" y="${v}" fill="var(--sub)" text-anchor="${align}" font-size="11">${s}</text>`;
  let content='';
  for(let j=0;j<4;j++){
    const value=lo+(hi-lo)*j/3,cy=y(value);
    content+=`<path d="M4 ${cy}H${right}" stroke="var(--line)" stroke-dasharray="4 3"/>`+text(w-1,cy+4,price(value),'end');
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
  $('chartTitle').textContent=key+' · FTD 차트';
  el.innerHTML=`<svg role="img" aria-label="${symbols[key]} 종가와 거래량, 반등 시작과 FTD 이력" viewBox="0 0 ${w} ${h}">${content}<g id="cross"><path d="M0 10V${h-20}" stroke="var(--sub)" stroke-dasharray="2 3"/><circle r="4" fill="var(--accent)"/></g></svg>`;
  function read(j){
    const b=seg[j];$('cross').setAttribute('transform','translate('+x(j)+' 0)');
    $('cross').lastElementChild.setAttribute('cy',y(b.c));
    $('readout').textContent=b.date+' · 종가 '+price(b.c)+' · 거래량 '+qty(b.v)+' '+key;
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
  if(b.id==='reload'){load(true);return}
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
      for(const k of list)models[k]=analyze(raw[k]);
      overview();
    }
    const target=lastClosed();
    const done=await Promise.allSettled(list.map(async k=>{
      const next=await refresh(k,raw[k],target,force);
      if(next!==raw[k]){raw[k]=next;models[k]=analyze(next)}
    }));
    overview();
    const failed=list.filter((_,j)=>done[j].status==='rejected');
    if(failed.length)$('asof').textContent+=' · '+failed.join(', ')+' 조회 실패, 저장 일봉 표시';
  }catch{$('asof').textContent='FTD 자료를 불러오지 못했습니다. 새로고침을 눌러 주세요.'}
  finally{busy=false;$('reload').disabled=false;$('reload').textContent='새로고침'}
}
function check(){if(!document.hidden&&raw&&list.some(k=>lastTime(raw[k])<lastClosed()))load()}
document.addEventListener('visibilitychange',check);
setInterval(check,300000);
load();
