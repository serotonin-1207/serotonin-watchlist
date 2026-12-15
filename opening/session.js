/* One-minute regular bars [minute since NY open, O,H,L,C,V]. */
const Session = (() => {
  const last = a=>a[a.length-1];
  function clock(stamp){
    const d=new Date(stamp), zone={timeZone:"America/New_York"};
    const day=d.toLocaleDateString("sv-SE",zone);
    const [h,m]=d.toLocaleTimeString("en-GB",zone).split(":").map(Number);
    return {day,minute:h*60+m-570,weekday:new Date(day+"T12:00Z").getUTCDay()%6!==0};
  }
  function combine(base,next){
    const out={...base};
    for(const [key,value] of Object.entries(next)){
      if(key==="rate"){if(value?.at>(base.rate?.at||0))out.rate=value;continue}
      if(key==="events"){out.events=value;continue}
      out[key]={...base[key]};
      for(const [date,list] of Object.entries(value)){
        if(list.length && last(list)[0]>=(last(out[key][date]||[])?.[0]??-1))out[key][date]=list;
      }
    }
    return out;
  }
  function band(rows,n){
    const part=rows.filter(r=>r[0]<n);
    if(part.length!==n || part.some((r,i)=>r[0]!==i))return null;
    return {high:Math.max(...part.map(r=>r[2])),low:Math.min(...part.map(r=>r[3]))};
  }
  function metrics(series,day,end){
    const bars=(series?.[day]||[]).filter(r=>r[0]<=end);
    if(!bars.length || bars[0][0]!==0)return null;
    const tip=last(bars), count=tip[0]+1;
    let volume=0,total=0;
    const trail=bars.map(([,o,h,l,c,v])=>{volume+=v;total+=(h+l+c)/3*v;return volume?total/volume:null});
    const complete=count===bars.length;
    const samples=Object.keys(series).filter(d=>d<day).sort().slice(-4).map(d=>{
      const prev=series[d].filter(r=>r[0]<count);
      return prev.length===count?prev.reduce((a,b)=>a+b[5],0):0;
    }).filter(v=>v>0);
    const pace=complete && samples.length>=2 && volume?volume*samples.length/samples.reduce((a,b)=>a+b):null;
    return {bars,trail,price:tip[4],change:(tip[4]/bars[0][1]-1)*100,minute:tip[0],complete,
      vwap:complete?last(trail):null,pace,samples:samples.length};
  }
  function pattern(m,n) {
    if(!m?.complete)return "incomplete";
    const top=band(m.bars,n)?.high;
    if(!top)return "wait";
    let state="range",peak=0;
    for(const [i,o,h,l,c] of m.bars.slice(n)){
      if(c<top){if(state!=="range")state="fail";continue}
      if(state==="range"||state==="fail"){if(c>top)state="break";continue}
      if(state==="test" && c>peak){state="held";continue}
      if(l<=top*1.003 && state!=="held"){state="test";peak=h}
    }
    return state;
  }
  function judge(all,days,stamp,n,index){
    const now=clock(stamp), dataDay=Object.keys(days.SOXX||{}).sort().pop();
    const today=now.weekday&&now.minute>=0&&now.minute<390;
    const day=today?now.day:dataDay;
    const end=day===now.day?Math.min(389,now.minute-1):389;
    const rows=Object.fromEntries(all.map(k=>[k,metrics(days[k],day,end)]));
    const m=rows.SOXX, state=pattern(m,n), blockers=[];
    const waiting=!today||all.some(k=>!rows[k]?.complete||end-rows[k].minute>2);
    const base=index?.stage, f=index?.ftd;
    if(!base||!f||!index.ma50||!index.last_close)blockers.push("SOX 추세 자료 부족");
    else{
      if(base.stage!==2)blockers.push("SOX "+base.stage+"단계");
      if(index.last_close<base.ma)blockers.push("30주선 아래 종가");
      if(index.last_close<index.ma50)blockers.push("50일선 아래 종가");
      if(base.slope<=0)blockers.push("30주선 상승 미확인");
      if(f.state!=="uptrend"||!f.ftd)blockers.push("FTD 미확인");
      if(f.dist?.length>=4)blockers.push("분산일 4회 이상");
      if(f.low && ((index.lows||[]).some(([d,v])=>d>f.low.date && v<f.low.price) ||
          (day>f.low.date && rows["^SOX"]?.bars.some(b=>b[3]<f.low.price))))blockers.push("FTD 저점 이탈");
      if(f.date && Date.parse(day)-Date.parse(f.date)>4*86400000)blockers.push("FTD 갱신 필요");
    }
    const together=["^SOX","^IXIC","SOXX"].every(k=>rows[k]?.change>0)
      && ["NVDA","MU","AVGO"].filter(k=>rows[k]?.change>0).length>=2;
    const pace=m?.pace>=1.3, above=!!m?.vwap && m.price>m.vwap;
    const reasons=[];
    if(!together)reasons.push("동반 상승 미확인");
    if(!pace)reasons.push(m?.pace?"거래량 1.3배 미만":"거래량 비교 대기");
    if(!above)reasons.push(m?.vwap?"VWAP 이하":"VWAP 대기");
    let tone="wait",label="반등 확인 대기";
    if(!today)label="정규장 밖 · 최근 기록";
    else if(waiting)label="분봉 지연·누락 · 판정 보류";
    else if(state==="fail"){tone="fail";label="돌파 실패 위험"}
    else if(now.minute<30)label="첫 30분 관찰 중";
    else if(blockers.length){tone="stop";label="시장 조건 미충족 · 신규 매수 제한"}
    else if(state==="held"&&!reasons.length){tone="good";label="돌파 후 지지 확인"}
    return {day,rows,m,state,blockers,reasons,tone,label,now,today,waiting};
  }
  return {judge,band,pattern,clock,metrics,combine};
})();
if(typeof module!=="undefined")module.exports=Session;
