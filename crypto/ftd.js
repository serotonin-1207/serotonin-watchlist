// UTC days. A compact seed consists of [first date, consecutive [high, low, close, volume] rows].
export const DAY=86400000;
export const dateOf=ms=>new Date(ms).toISOString().slice(0,10);
export const lastClosed=(now=Date.now())=>Math.floor(now/DAY)*DAY-DAY;
export const lastTime=([start,rows])=>Date.parse(start)+(rows.length-1)*DAY;
export const symbols={BTC:'비트코인', ETH:'이더리움', XRP:'리플', SOL:'솔라나'};

export async function refresh(symbol, seed, until=lastClosed(), force=false){
  if(!Object.hasOwn(symbols,symbol))throw Error('unknown symbol');
  const [start,rows]=seed, end=lastTime(seed);
  if(end>=until&&!force)return seed;
  const out=rows.slice(0,-1);
  for(let from=end;from<=until;){
    let next;
    const limit=Math.min(1000,(until-from)/DAY+1);
    for(const host of ['data-api.binance.vision','api.binance.com']){
      try{
        const r=await fetch('https://'+host+'/api/v3/klines?symbol='+symbol+'USDT&interval=1d&startTime='+from+'&limit='+limit,
          {signal:AbortSignal.timeout(8500),cache:'no-store',credentials:'omit'});
        if(!r.ok)continue;
        const raw=await r.json();
        if(!Array.isArray(raw)||raw.length!==limit)continue;
        const batch=raw.map((k,i)=>{
          const [high,low,close,volume]=k.slice(2,6).map(Number);
          if(k[0]!==from+i*DAY||k[6]!==k[0]+DAY-1||k[6]>=Date.now()||
             ![high,low,close,volume].every(Number.isFinite)||low<=0||low>close||high<close||volume<0)
            throw Error('invalid or incomplete kline');
          return [high,low,close,volume];
        });
        next=batch;break;
      }catch{/* Use the second public endpoint or leave the dated data intact. */}
    }
    if(!next)throw Error('daily refresh unavailable');
    out.push(...next);from+=next.length*DAY;
  }
  return [start,out];
}

// Mirrors trading.ftd.analyze with BTC_RULES. Do not generate non-FTD signals.
export function analyze([start,rows]){
  const first=Date.parse(start), bars=rows.map(([h,l,c,v],j)=>({h,l,c,v,date:dateOf(first+j*DAY)}));
  const weekend=i=>[0,6].includes(new Date(first+i*DAY).getUTCDay());
  const events=[],cycles=[];
  let rally=null,active=null,dist=[];
  function begin(i){
    const bar=bars[i],pink=bar.c<=bars[i-1].c;
    if(pink&&!(bar.h>bar.l&&bar.c>=(bar.h+bar.l)/2))return;
    rally={i,pink,low:bar.l};
    events.push({i,type:'day1',rally});
  }
  for(let i=1;i<bars.length;i++){
    const b=bars[i],gain=(b.c/bars[i-1].c-1)*100;
    let base=i-1;
    if(!weekend(i))while(base>0&&weekend(base))base--;
    const ratio=bars[base].v>0?b.v/bars[base].v:0;
    if(!active){
      if(rally&&b.l<rally.low){
        events.push({i,type:'fail',rally});rally=null;
      }
      if(!rally){begin(i);continue}
      if(i-rally.i>=3&&gain>=5&&ratio>1){
        active={i,type:'ftd',rally,ratio,gain,base,end:null,reason:''};
        cycles.push(active);events.push(active);dist=[];
      }
      continue;
    }
    dist=dist.filter(j=>i-j<25&&b.c<bars[j].c*1.10);
    const broken=b.l<rally.low;
    if(!broken&&gain<=-1&&ratio>1){
      dist.push(i);events.push({i,type:'dist',count:dist.length,gain,ratio});
    }
    if(broken||dist.length>=6){
      active.end=i;active.reason=broken?'1일째 저점 이탈':'분산일 6회';
      events.push({i,type:'correction',rally,reason:active.reason});
      active=null;rally=null;dist=[];begin(i);
    }
  }
  return {bars,rally,active,dist,events,cycles};
}
