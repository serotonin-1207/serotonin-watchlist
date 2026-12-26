// Build the public snapshot without credentials. Preserve independent fallback dates.
import {readFileSync,writeFileSync} from 'node:fs';
import {exchange} from './rates.js';
import {refresh,symbols,dateOf,lastTime} from './ftd.js';
const seed=JSON.parse(readFileSync(new URL('seed.json',import.meta.url),'utf8'));
const rates=exchange().catch(()=>JSON.parse(readFileSync(new URL('rates.json',import.meta.url),'utf8')));
await Promise.all(Object.keys(symbols).map(async key=>{
  try{seed[key]=await refresh(key,seed[key])}
  catch{console.warn('::warning::Using archived '+key+' close for '+dateOf(lastTime(seed[key])))}
}));
seed.fx=await rates;
writeFileSync(new URL('data.json',import.meta.url),JSON.stringify(seed));
