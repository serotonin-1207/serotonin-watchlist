(()=>{
"use strict";
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,m=new URLSearchParams(location.search).get('market')==='US'?'US':'KR',tab='종합 순위',filter='전체',q='';
const number=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:2});
const price=n=>!n?'—':m==='KR'?number(n)+'원':'$'+number(n);
const pct=(v,u='%')=>!Number.isFinite(v)?'—':'<span class="'+(v>=0?'pos':'neg')+'">'+(v>0?'+':'')+number(v)+u+'</span>';
const tag=t=>'<span class="tag">'+esc(t)+'</span>';
const bar=v=>'<span class="meter"><i style="width:'+Math.max(0,Math.min(100,v))+'%"></i></span>';
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
function buttons(id,list,active,change){
 const root=$(id);
 root.replaceChildren();
 for(const [key,label] of Object.entries(list)){
  const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed',String(key===active));
  b.onclick=()=>change(key);root.append(b);
 }
}
function flows(x){
 const f=x.flow;
 if(!f)return '<span class="sub">수급 자료 미확인</span>';
 if(m==='US')return '기관 보고 '+esc(f.date)+' · 동일 기준 '+f.n+'곳 중 보유 증가 '+f.inc+'곳 · 감소 '+f.dec+'곳';
 return table(['순매수(주)','5일','20일','최근 매수일','20일 거래량 대비'],[['외국인',f.foreign],['기관',f.institution]].map(([name,r])=>[name,pct(r.net5,''),pct(r.net20,''),r.positive+'/5',pct(r.share)]));
}
function label(x){
 if(!x.flow)return '수급 미확인';
 if(m==='US')return '보유 증가 '+x.flow.inc+'/'+x.flow.n+'곳';
 const buyers=[x.flow.foreign.sustained?'외인':'',x.flow.institution.sustained?'기관':''].filter(Boolean);
 return buyers.length?buyers.join('·')+' 순매수 지속':'순매수 지속 미충족';
}
function card(x){
 const v=x.value, f=data[m].model,code=encodeURIComponent(x.code);
 const tags=[x.hit?'매집':'',x.pivot?'V5 준비':'',x.intersection?'가치 교집합':''].filter(Boolean);
 const stats=f.fields.map((t,i)=>t+' '+number(f.used[i]*x.features[i])+'/'+f.used[i]).join(' · ');
 const info=m==='KR'?'https://m.stock.naver.com/domestic/stock/'+code+'/trend':'https://finance.yahoo.com/quote/'+code+'/holders/';
 const multiple=n=>n==='loss'?'적자':n>0?number(n)+'배':'—';
 return '<details class="pick"><summary><span class="num">'+(x.rank?'#'+x.rank:'—')+'</span>'+
 '<span>'+esc(x.name)+' <small>'+esc(x.sector)+' · '+esc(x.code)+'</small></span>'+
 '<span>'+(x.rank?number(x.score)+'점'+bar(x.score):'순위 제외')+'<small>'+x.stage+'단계 · 4주 '+pct(x.rs,'%p')+'</small></span>'+
 '<span><span class="chips">'+(tags.map(tag).join('')||'추세 관찰')+'</span><small class="'+(x.confirmed?'good':'')+'">'+label(x)+'</small></span>'+
 '<span>'+price(x.last)+'<small>'+(x.pivot?'V5 기준 '+price(x.pivot):'직전 60일 고가 '+price(x.resistance))+'</small></span></summary>'+(window.SectorFade?.slot(m,x.code)||'')+
 '<div class="more"><div class="flex"><b>관찰 근거</b><a href="../find/#'+m+':'+code+'">상세 차트 ↗</a></div>'+
 '<p>'+x.bursts+'주 상승 거래량 급증 · 섹터 매집 '+x.hits+'/'+x.members+'개 · 20일선 이격 '+pct(x.gap)+' · 50일선 '+(x.above50?'위':'이하')+'</p>'+
 '<p class="sub">주봉 기준 '+price(x.price)+' · '+stats+'</p>'+
 '<p><b>가치 검토</b>　'+(x.tags.map(tag).join(' ')||'해당 태그 없음')+'</p>'+
 '<p>PER '+multiple(v.per)+' · 예상 PER '+multiple(v.fper)+(m==='US'?' · 이익 증가율 '+pct(v.growth*100)+' · FCF '+(Number.isFinite(v.fcf)?price(v.fcf):'—'):' · PBR '+multiple(v.pbr))+'</p>'+
 '<a href="'+info+'" target="_blank" rel="noopener">수급 원자료 ↗</a>　'+flows(x)+'</div></details>';
}
function report(d){
 const a=d.model;
 const line=(name,e)=>e?[name,e.weeks+'주',pct(e.ret),pct(e.alpha,'%p'),e.win+'%']:[name,'—','—','—','—'];
 const header=['20일 성과','표본','수익률','지수 대비','우위 비율'];
 return '<section class="box"><h2>배점 비교</h2><p>'+a.grid+'개 배점 조합 · '+a.train.start+' ~ '+a.train.end+' 학습 · '+a.test.start+' ~ '+a.test.end+' 검증</p>'+
 table(['항목','학습 1위','균등','적용'],a.fields.map((t,i)=>[t,a.weights[i],20,'<b>'+a.used[i]+'점</b>']))+
 table(header,[line('학습 1위의 검증',a.test),line('균등 검증',a.baseline)])+
 '<p>학습 구간에서 20거래일 초과수익률의 평균과 중앙값에 같은 비중을 줬습니다. 검증 구간에서 두 값이 모두 균등 배점보다 높을 때만 학습 배점을 적용합니다.</p></section>'+
 '<section class="box"><h2>적용 배점의 과거 성과</h2>'+table(['기간',...header.slice(1)],[5,20,60].map(n=>line(n+'일',a.shown[n])))+
 '<p>매주 상위 10개를 동일 비중으로 다음 거래일 시가부터 보유한 평균입니다. 비교 지수는 '+(m==='KR'?'코스닥':'나스닥 종합')+'이며 우위 비율은 지수를 이긴 주차 비율입니다. 종목의 실제 매수 승률과 다릅니다.</p>'+
 '<p class="sub">현존 종목과 현재 업종 분류를 사용해 생존 편향이 있고 주별 기간이 겹칩니다. 거래 비용·시장 진입 제한은 제외했습니다. 검증 결과로 배점을 선택했으므로 별도 실전 검증이 필요합니다. 당시 수급과 재무 이력이 불완전해 두 항목은 현재 교집합 필터에만 사용합니다.</p></section>';
}
function show(){
 const d=data[m],out=$('out'),match=x=>[x.name,x.code,x.sector].join(' ').toLowerCase().includes(q.toLowerCase().trim());
 if(tab==='배점 검증'){out.innerHTML=report(d);return}
 if(tab==='성과 추적'){
 const events=d.history.filter(match);
 out.innerHTML='<div class="box"><h2>첫 탐지 후 수익률</h2><p class="sub">관찰을 시작한 날의 종가 대비 각 거래일 종가입니다. 신호 이탈 후 다시 잡히면 새로 기록합니다. — 표시는 기간 미도래 또는 자료 부족입니다.</p>'+
 table(['종목 · 탐지일','신호','5일','20일','60일'],events.map(e=>[esc(e.name)+'<br><small>'+esc(e.date)+'</small>',esc(e.kind),...[5,20,60].map(n=>pct(e.returns[n]))]))+'</div>';return}
 if(tab==='미국 → 한국'){
 out.innerHTML='<section class="box"><h2>미국 섹터가 먼저 움직였나?</h2><p>최근 5주 가운데 미국에서 동반 매집 또는 상대강도 우위와 2개 이상 매집이 처음 관측된 주를 표시합니다. 같은 주는 선행에서 제외합니다. 유사 업종은 참고용입니다.</p></section><div class="cols">'+
 Object.entries(data.KR.sectors).sort((a,b)=>Number(!!b[1].since)-Number(!!a[1].since)).map(([k,g])=>{
 const stocks=data.KR.rows.filter(x=>x.sector===k);
 const timing=!g.since?'미국 신호 없음':!g.krSince?'국내 신호 대기':g.since===g.krSince?'같은 주':g.since<g.krSince?'미국 먼저':'국내 먼저';
 return '<section class="box"><div class="flex"><h3>'+esc(k)+'</h3>'+tag(timing)+'</div>'+
 '<p>미국 '+esc(g.sector)+(g.proxy?' (유사)':'')+' · 첫 관측 '+(g.since||'—')+'</p><p>최근 매집 '+g.hits+'/'+g.n+' · 4주 평균 '+pct(g.rs,'%p')+'</p>'+
 '<small>국내 첫 관측 '+(g.krSince||'—')+' · 매집 '+stocks[0].hits+'/'+stocks[0].members+' · '+esc(stocks.slice(0,4).map(x=>x.name).join(', '))+'</small>'+
 '<p><button data-group="'+esc(k)+'">국내 후보 보기</button></p></section>';
 }).join('')+'</div>';
 out.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{m='KR';filter='전체';tab='종합 순위';q=b.dataset.group;render()});return;
 }
 const found=d.rows.filter(x=>match(x)&&({'전체':true,'매집':x.hit,'수급':x.confirmed,'교집합':x.intersection,'V5':x.pivot,'동시':x.confirmed&&x.hit&&x.intersection})[filter]);
 out.innerHTML='<div class="sub">'+found.length+'개 · 종목을 누르면 수급과 점수 근거가 열립니다. 순위는 전체 적격 종목 기준입니다.</div>'+found.map(card).join('');
}
function render(){
 const d=data[m],rows=d.rows;
 buttons('markets',{KR:'한국',US:'미국'},m,k=>{m=k;tab='종합 순위';q='';filter='전체';history.replaceState(null,'','?market='+m);render()});
 $('info').textContent='주봉 '+d.week+' · V5 및 수급 조회 기준 '+d.day+' · '+number(d.total)+'개 분석';
 $('stats').innerHTML=[['순위 평가',number(d.eligible)],['주봉 매집',rows.filter(x=>x.hit).length],['가치 교집합',rows.filter(x=>x.intersection).length],['V5 돌파 준비',rows.filter(x=>x.pivot).length]].map(([t,n])=>'<div><small>'+t+'</small><b>'+n+'</b></div>').join('');
 $('status').innerHTML='<strong>'+(d.ready?'시장 조건 충족':'신규 진입 대기')+'</strong>'+esc(d.reason)+'<br><small>상위 30개 및 별도 신호·연구 후보 '+rows.length+'개 중 수급 확인 '+rows.filter(x=>x.flow).length+'개 · '+(m==='US'?'미국 기관 분기 보고 기준':'외국인·기관 일별 수량 기준')+(d.missing.length?' · 주봉 누락 '+d.missing.length+'개':'')+'</small>';
 const names=['종합 순위','미국 → 한국','성과 추적','배점 검증'];
 buttons('tabs',Object.fromEntries(names.map(k=>[k,k])),tab,k=>{tab=k;q='';filter='전체';render()});
 const form=$('filters');form.replaceChildren();
 if(tab==='종합 순위')buttons('filters',{'전체':'전체','매집':'매집','수급':m==='KR'?'순매수 지속':'기관 보유 증가','교집합':'가치 교집합','V5':'돌파 준비','동시':'매집 + 수급 + 가치'},filter,k=>{filter=k;render()});
 if(['종합 순위','성과 추적'].includes(tab)){
 const search=document.createElement('input');search.type='search';search.placeholder='종목명·코드 검색';search.setAttribute('aria-label',search.placeholder);search.value=q;
 search.oninput=()=>{q=search.value;show()};form.append(search)}
 show();
}
fetch('data.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{data=d;render()}).catch(()=>{$('status').textContent='자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'});
})();
