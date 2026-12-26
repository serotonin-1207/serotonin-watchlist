// Display-only conversion. Never substitute converted prices for the USDT signal input.
export function valid(pair){
  return Number.isFinite(pair?.krw)&&pair.krw>0&&Number.isFinite(pair?.usd)&&pair.usd>0
    &&/^\d{4}-\d{2}-\d{2}$/.test(pair.date)&&Number.isFinite(Date.parse(pair.time));
}
export async function exchange(){
  async function json(url){
    const response=await fetch(url,{signal:AbortSignal.timeout(6000),cache:'no-store',credentials:'omit'});
    if(!response.ok)throw Error('FX unavailable');
    return response.json();
  }
  const [won,tether]=await Promise.all([
    json('https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW'),
    json('https://api.exchange.coinbase.com/products/USDT-USD/ticker')
  ]);
  const pair={krw:Number(won.rates.KRW),date:won.date,usd:Number(tether.price),time:tether.time};
  if(won.base!=='USD'||!valid(pair))throw Error('invalid rate');
  return pair;
}
