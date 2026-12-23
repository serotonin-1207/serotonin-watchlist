// USD millions. Scenarios are research assumptions fixed on 2026-12-23, not guidance.
const FutureModel = (() => {
  const companies = {
    TSLA: {
      name:"테슬라", cik:1318605, dilution:2,
      segments:["자동차·서비스","에너지","자율주행·로보택시","옵티머스"],
      note:"기존 차량 매출과 별도 판매한 자율주행 서비스만 구분해 계산합니다. 기준안의 옵티머스 매출은 연 100만 대 × 3만 달러입니다. 실제 판매량과 유지보수 비용이 핵심입니다.",
      watch:"옵티머스 외부 인도량 · 유료 무인 운행 · 에너지 사업 마진",
      cases:[
        {pe:25, parts:[[120000,5],[30000,10],[8000,15],[3000,0]], cash:[18000,21000,24000,27000], capex:[24000,22000,20000,18000]},
        {pe:35, parts:[[150000,8],[50000,14],[30000,30],[30000,10]], cash:[23000,31000,42000,55000], capex:[25000,26000,27000,29000]},
        {pe:45, parts:[[190000,10],[70000,17],[60000,40],[90000,18]], cash:[29000,47000,73000,105000], capex:[28000,33000,38000,42000]}
      ]
    },
    SPCX: {
      name:"스페이스X", cik:1181412, dilution:3,
      segments:["통신·스타링크","AI·클라우드","우주 발사·개발"],
      note:"통신 구독자와 가입자당 매출, 클라우드 가동률을 가정했습니다. 대규모 투자비와 이자 부담이 길어지면 순이익이 늘어도 현금이 부족할 수 있습니다.",
      watch:"스타링크 가입자당 매출 · AI 설비투자 · 영업현금흐름",
      cases:[
        {pe:25, parts:[[38000,20],[45000,4],[12000,-5]], cash:[21000,27000,31000,36000], capex:[67000,60000,52000,44000]},
        {pe:35, parts:[[55000,27],[85000,13],[20000,5]], cash:[32000,45000,58000,70000], capex:[68000,63000,57000,50000]},
        {pe:45, parts:[[80000,32],[150000,22],[32000,15]], cash:[42000,68000,93000,120000], capex:[72000,74000,70000,66000]}
      ]
    }
  };
  function inputs(symbol,index){
    const c=companies[symbol], s=c.cases[index];
    return {net:s.parts.reduce((sum,[sales,margin])=>sum+sales*margin/100,0),pe:s.pe,rate:12,dilution:c.dilution};
  }
  function price(m,{net,pe,rate,dilution}){
    if(![net,pe,rate,dilution,m.price,m.shares].every(Number.isFinite) ||
       Math.min(net,pe,m.price,m.shares)<=0 || rate<0 || dilution<0) return null;
    const years=(Date.parse("2030-12-31")-Date.parse(m.date))/86400000/365.25;
    if(!(years>0)) return null;
    const shares=m.shares/1e6*(1+dilution/100)**years;
    const eps=net/shares, target=eps*pe, discount=(1+rate/100)**years;
    const fair=target/discount;
    return {eps,shares,years,target,fair,low:fair*.7,high:fair*.8,required:m.price*shares*discount/pe};
  }
  return {companies,inputs,price};
})();
if(typeof module!=="undefined") module.exports=FutureModel;
