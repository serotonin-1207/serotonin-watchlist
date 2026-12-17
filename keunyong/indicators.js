/* 수출·공시 실적·원문 관찰의 기준일과 단위를 각각 유지한다. */
function renderIndicators(market,h,manual){
 const fmt=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:2});
 const signed=(n,suffix)=>Number.isFinite(n)?'<span class="'+(n>0?'rise':n<0?'fall':'')+'">'+(n>0?'+':'')+fmt(n)+suffix+'</span>':'—';
 const yoy=(a,b)=>Number.isFinite(a)&&b>0?(a/b-1)*100:null;
 const cards=xs=>'<div class="track-grid">'+xs.join('')+'</div>';
 const hint=t=>'<p class="rules">'+t+'</p>';
 const table=(heads,body)=>'<table><thead><tr>'+heads.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+
   body.map(cols=>'<tr>'+cols.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 function chart(name,series,unit,note,approx=false){
  const keys=Object.keys(series||{}).filter(k=>Number.isFinite(series[k])).sort();
  const vs=keys.map(k=>series[k]), last=keys.at(-1), lo=Math.min(...vs,0), hi=Math.max(...vs,0);
  let body='';
  if(keys.length){
   const y=n=>88-80*(n-lo)/(hi-lo||1), x=i=>6+i*308/Math.max(1,keys.length-1);
   const coords=vs.map((v,i)=>x(i)+','+y(v)).join(' ');
   body='<div class="lineup"><strong>'+(approx?'약 ':'')+fmt(vs.at(-1))+' '+esc(unit)+'</strong><span>'+esc(last)+'</span></div>'+
    '<svg viewBox="0 0 320 96" preserveAspectRatio="none" role="img" aria-label="'+esc(name)+' 추이">'+
    '<path d="M0 '+y(0)+'H320" stroke="var(--line)"/><polyline points="'+coords+'" stroke="var(--accent)" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/>'+
    vs.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="var(--accent)"><title>'+esc(keys[i])+' · '+fmt(v)+' '+esc(unit)+'</title></circle>').join('')+
    '</svg><div class="lineup"><span>'+esc(keys[0])+'</span><span>'+esc(last)+'</span></div>'+
    '<details><summary>'+(approx?'그래프 근삿값':'기간별 수치')+' 보기</summary>'+table(['기간',unit],keys.map(k=>[esc(k),fmt(series[k])]).reverse())+'</details>';
  }else body='<b>수치 확인 대기</b>';
  return '<article class="box metric"><h3>'+esc(name)+'</h3>'+body+hint(note)+'</article>';
 }
 const eligible=market.rows.filter(r=>!r.reference);
 const firms=h.firms||{}, trade=h.trade||{}, world=h.annual||{};
 const months=Object.keys(trade).sort(), current=months.at(-1), t=trade[current];
 const prev=current&&trade[(Number(current.slice(0,4))-1)+current.slice(4)];
 const weight=yoy(t?.tons,prev?.tons);
 const odm=['192820','161890','241710'];
 const prior=q=>(Number(q.slice(0,4))-1)+q.slice(4);
 const qs=Object.keys(firms[odm[0]]||{}).sort().filter(q=>odm.every(c=>firms[c]?.[q]&&firms[c]?.[prior(q)]));
 const common=qs.at(-1);
 const gain=common?odm.filter(c=>firms[c][common].sales>firms[c][prior(common)].sales&&firms[c][common].margin>firms[c][prior(common)].margin):[];
 const failed=new Set(h.failed||[]);
 const missing=eligible.filter(r=>failed.has(r.code)||!Object.keys(firms[r.code]||{}).length);
 const aligned=eligible.filter(r=>r.ok&&r.stage);
 const direction=!t||weight===null?'전년 동월 비교 대기':t.yoy>0&&weight>0?'수출액과 중량 동반 증가':t.yoy<0&&weight<0?'수출액과 중량 동반 감소':'수출액과 중량의 방향이 다릅니다';
 const phrase=t?esc(current)+' 한국 HS 3304 수출액 '+signed(t.yoy,'%')+' · 중량 '+signed(weight,'%')+' (전년 동월 대비)':'수출 자료 대기';
 const earnings=common?common.slice(0,4)+'년 '+common.slice(-1)+'분기 국내 ODM 3사 중 매출과 영업이익률이 함께 오른 기업은 '+gain.length+'곳'+(gain.length?'('+esc(gain.map(c=>eligible.find(r=>r.code===c)?.name).join('·'))+')':'')+'입니다. ':'ODM 3사 공통 분기 대기. ';
 $('tracked').textContent='자동 점검 '+h.attempt+' KST';
 $('reading').innerHTML='<b>'+direction+'</b><br>'+phrase+'<br>'+earnings+'<br>[와인스타인] 2단계 '+aligned.filter(r=>r.stage.stage===2).length+'/'+aligned.length+'종목. <small>수출과 실적은 기준 기간이 다릅니다.</small>'+
   (failed.size?'<br><small>갱신 보류 '+esc([...missing.map(r=>r.name),...[...failed].filter(k=>!eligible.some(r=>r.code===k)).map(k=>k==='trade'?'월간 수출':k+'년 수출')].join(', '))+' · 직전 자료가 있으면 유지합니다.</small>':'');
 function exportsView(){
  const monthly=(k,div=1)=>Object.fromEntries(months.map(m=>[m,trade[m][k]/div]));
  const annual=(c)=>Object.fromEntries(Object.entries(world).filter(([,v])=>v[c]).map(([k,v])=>[k,v[c]/1e8]));
  const year=Object.keys(world).sort().filter(k=>world[k]['251']&&world[k]['410']).at(-1);
  const gap=year?(world[year]['410']-world[year]['251'])/1e8:null;
  return hint(link('https://www.alt2.co.kr/trade/3304','관세청 자료 · 알투')+' · 한국 월별 HS 3304 기초·색조 등 · 최종 확인 '+esc(h.checked.trade||'대기')+' · 금액은 반올림된 값이며 증가율은 원자료 표기 기준입니다.')+
    cards([chart('한국 월별 수출액',monthly('usd100m'),'억 달러','선적 금액입니다. 해외 소매 판매액과 다릅니다.'),
           chart('한국 월별 수출 중량',monthly('tons'),'톤','중량은 제품 구성에 따라 달라집니다. 판매 개수와 구분합니다.')])+
    '<details class="rules"><summary>월별 금액과 전년 동월 대비 증감률</summary>'+table(['월','억 달러','증감률','톤'],months.map(m=>[m,fmt(trade[m].usd100m),signed(trade[m].yoy,'%'),fmt(trade[m].tons)]).reverse())+'</details>'+
    '<h3>국가별 연간 수출 · HS 3304</h3>'+hint(link('https://comtradeplus.un.org/','UN Comtrade')+' · 연간 보고 수치만 비교합니다. '+(year?year+'년 한국 수출액은 프랑스보다 '+fmt(Math.abs(gap))+'억 달러 '+(gap<0?'적습니다.':gap>0?'많습니다.':'차이입니다.'):'공통 연도 대기')+' 원문의 상반기 두 배 환산치는 제외했습니다.')+
    cards([['한국','410'],['프랑스','251'],['미국','842'],['중국','156']].map(([name,c])=>chart(name,annual(c),'억 달러','국가별 공표 시차와 통계 수정이 있습니다.')));
 }
 function results(){
  const rows=eligible.map(r=>{
   const f=firms[r.code]||{},q=Object.keys(f).sort().at(-1);
   if(!q)return [esc(r.name),'미확인','—','—','—','—','—'];
   const a=f[q],b=f[prior(q)];
   return [link('https://m.stock.naver.com/domestic/stock/'+r.code+'/finance',r.name),esc(q),KrwAmount.eok(a.sales),signed(yoy(a.sales,b?.sales),'%'),KrwAmount.eok(a.op),fmt(a.margin)+'%',signed(a.margin-b?.margin,'%p')];
  });
  return hint('네이버 증권 분기 실적 · 전년 동기 대비 · 예상치 제외 · 각 회사의 최신 분기 기준입니다. 기업명을 누르면 원자료가 열립니다. 단위는 원이며 휴대폰에서는 표를 좌우로 밀어 보세요.')+
   '<div tabindex="0" class="box scroll">'+table(['기업','분기','매출','매출 증감','영업이익','이익률','이익률 변화'],rows)+'</div>'+
   hint('요약은 코스맥스·한국콜마·코스메카코리아 모두 전년 동기와 비교할 수 있는 최근 공통 분기를 사용합니다. 자회사와 모회사 실적은 합산하지 않습니다.')+
   cards([...odm,'251970'].map(c=>chart(eligible.find(r=>r.code===c)?.name+' 영업이익률',Object.fromEntries(Object.entries(firms[c]||{}).map(([q,v])=>[q,v.margin])),'%','최근 수집 성공일 '+esc(h.checked[c]||'미확인'))));
 }
 function sourceView(){
  return hint('원문을 검토할 때 추가하는 기록입니다. 약국·의료 결제액과 단가는 그래프에서 읽은 근삿값입니다. 관측 기간을 확인하세요.')+
   cards(manual.map(r=>chart(r.name,r.values,r.unit,esc(r.note)+' <a href="#'+esc(r.source)+'">연구 노트</a>',r.approx)))+
   '<h3>글에 인용된 글로벌 ODM 매출</h3>'+hint('2025년 중심, 일부 2023~2024년 포함 · 인터코스 자료를 인용한 11월 21일 글 기준 · 백만 유로')+
   table(['순위','기업','매출'],['코스맥스','인터코스','한국콜마','Anjac','코스메카코리아','Schwan','Oxygen','RNB','Ancorotti','Tokiwa'].map((n,i)=>[i+1,n,fmt([1415,1047,850,622,378,369,289,250,220,192][i])]));
 }
 const views={'수출·물량':exportsView,'기업 실적':results,'원문 지표':sourceView};
 function show(label){
  for(const b of $('views').children)b.setAttribute('aria-pressed',String(b.textContent===label));
  $('metrics').innerHTML=views[label]();
 }
 for(const name of Object.keys(views)){
  const b=document.createElement('button');b.type='button';b.textContent=name;
  b.onclick=()=>show(name);$('views').append(b);
 }
 show('수출·물량');
}
