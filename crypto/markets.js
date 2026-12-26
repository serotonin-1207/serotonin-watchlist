import {DAY,dateOf,lastClosed,symbols} from './ftd.js?v=1';

const keys=Object.keys(symbols);
const exchange='https://api.exchange.coinbase.com/products/';
const upbit='https://api.upbit.com/v1/ticker?markets='+keys.map(k=>'KRW-'+k).join(',');
const previous=new Map();
const positive=n=>Number.isFinite(n)&&n>0;
const recent=(t,now)=>Number.isFinite(t)&&now-t<=300000&&t-now<=30000;

async function json(url){
  const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(11000)});
  if(!response.ok)throw Error('Market data unavailable');
  return response.json();
}

// Use yesterday's 00:00 UTC candle, not the rolling 24-hour change.
async function previousClose(k,start){
  const id=k+dateOf(start);
  if(previous.has(id))return previous.get(id);
  const data=await json(exchange+k+'-USD/candles?granularity=86400&start='+dateOf(start)+'T00:00:00Z&end='+dateOf(start+DAY)+'T00:00:00Z');
  const value=Number(data.find(row=>row[0]===start/1000)?.[4]);
  if(positive(value))previous.set(id,value);
  return value;
}

export async function quotes(onLocal){
  const start=lastClosed();
  const korean=json(upbit).catch(()=>null).then(rows=>{
    const locals=Object.fromEntries(keys.map(k=>{
      const r=Array.isArray(rows)&&rows.find(q=>q.market==='KRW-'+k);
      return [k,{price:r?.trade_price,time:r?.trade_timestamp,prev:r?.prev_closing_price}];
    }));
    onLocal?.(locals,start);
    return locals;
  });
  const american=await Promise.all(keys.map(async k=>{
    const r=await json(exchange+k+'-USD/ticker').catch(()=>null);
    return {price:Number(r?.price),time:Date.parse(r?.time)};
  }));
  const locals=await korean;
  const closes=await Promise.all(keys.map(k=>previousClose(k,start).catch(()=>null)));
  return Object.fromEntries(keys.map((k,i)=>{
    return [k,{start,kr:locals[k],us:{...american[i],prev:closes[i]}}];
  }));
}

export function comparison({kr,us,start},fx,now=Date.now()){
  function side(q){
    if(!positive(q.price)||!recent(q.time,now))return null;
    const sameDay=start===lastClosed(now)&&q.time>=start+DAY&&q.time<start+2*DAY;
    return {price:q.price,change:sameDay&&positive(q.prev)?100*(q.price/q.prev-1):null};
  }
  const result={kr:side(kr),us:side(us)};
  if(!result.kr||!result.us)return {...result,reason:'시세 확인 대기'};
  if(Math.abs(kr.time-us.time)>120000||dateOf(kr.time)!==dateOf(us.time))
    return {...result,reason:'체결 시차로 비교 보류'};
  const age=now-Date.parse(fx?.date);
  if(!positive(fx?.krw)||!(age>=0&&age<7*DAY))return {...result,reason:'환율 확인 대기'};
  const converted=us.price*fx.krw, gap=kr.price-converted;
  return {...result,converted,gap,premium:100*gap/converted};
}
