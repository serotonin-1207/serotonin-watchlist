(() => {
  "use strict";
  const lab=document.getElementById('siliconLab');
  if(!lab || !window.ChipCatalog)return;
  const source=window.ChipCatalog.sources;
  // Each part has a role key from the existing supply map, and a business comparison.
  const lessons=[
    ["회로 형성","회로 모양은 어떻게 남길까요?",source.fab,[
      ["감광막","빛으로 새긴 보호막","빛에 반응하는 액체를 바르고 노광과 현상을 거치면 남길 부분만 덮입니다. 모형은 금속을 깎은 뒤 보라색 막을 벗기기 직전입니다.","선의 폭이 조금만 틀어져도 다음 층과 어긋납니다.","31","ASML","동진쎄미켐"],
      ["금속선","전류가 지나는 길","보호막이 덮지 않은 금속을 식각으로 제거해 선을 남긴 예입니다. 회로를 잇는 금속선을 여러 층 만듭니다.","너무 깎으면 선이 끊기고, 덜 깎으면 옆과 붙습니다. 구리 배선은 홈을 먼저 파고 채우기도 합니다.","32","램리서치","하나머티리얼즈"],
      ["절연막","전류가 새지 않게 막는 층","금속선과 그 아래 회로 사이에 전기가 통하지 않는 얇은 막을 만듭니다. 연결이 필요한 곳만 구멍을 냅니다.","표면 전체를 균일하게 덮어야 합니다. 막을 만드는 장비와 원료가 모두 필요합니다.","30","원익IPS","주성엔지니어링"],
      ["실리콘","회로의 바탕","둥근 실리콘 웨이퍼 일부를 확대해 위에 배선을 만드는 예입니다. 바탕에 형성된 작은 트랜지스터와 나머지 층은 생략했습니다.","먼지나 표면 흠집 하나가 여러 공정을 거친 뒤 불량으로 드러날 수 있습니다.","11","SK실트론","SUMCO"]
    ]],
    ["웨이퍼 검사","자르기 전에 불량을 어떻게 찾을까요?",source.eds,[
      ["프로브카드","검사 신호를 칩으로","위쪽 검사 장비가 보낸 신호를 기판과 접촉 핀을 거쳐 칩에 전달하고, 돌아오는 신호를 확인합니다.","동시에 검사하는 칩 수와 검사 시간이 생산량을 좌우합니다.","51","티에스이","와이씨"],
      ["세라믹 기판","넓은 배선을 촘촘한 핀으로","검사용 기판의 배선 간격을 칩의 미세한 접점 간격에 맞춰 좁혀 줍니다. 세라믹 STF를 쓰는 구조를 예로 들었습니다.","핀 위치가 온도 변화에도 정확해야 합니다. 설계가 바뀌면 고객별 검증이 필요합니다.","51","티에스이","폼팩터"],
      ["접촉 핀","칩에 직접 닿는 바늘","금을 입힌 핀을 예로 들었습니다. 조립 쪽으로 움직여 작은 바늘들이 웨이퍼에 닿는 모습을 보세요.","핀에 먼지가 끼거나 일부만 닿으면 정상 칩도 불량으로 판정할 수 있습니다.","51","티에스이","두산테스나"],
      ["웨이퍼","작은 사각형 하나가 칩 한 개","한 장에서 여러 칩의 전기적 동작을 검사해 정상인 위치를 기록합니다. 이후 조각으로 잘라 선별된 칩을 조립합니다.","이 단계에서 불량을 찾으면 비싼 적층·조립 비용을 아낄 수 있습니다.","60","이오테크닉스","디스코"]
    ]],
    ["HBM 적층","메모리를 왜 위로 쌓을까요?",["SK하이닉스 · HBM 기술","https://news.skhynix.co.kr/future-talents-class-ep1/"],[
      ["D램","여러 장으로 늘린 저장 공간","얇게 깎은 D램 칩을 위로 쌓아 좁은 면적에 데이터를 더 많이 담습니다. 구조를 보여주기 위해 네 장만 그렸습니다.","한 장의 불량이 전체 묶음에 영향을 줄 수 있어 적층 전 검사가 중요합니다.","21","SK하이닉스","마이크론"],
      ["관통 전극","칩을 수직으로 통과하는 길","실리콘을 뚫고 구리 등으로 채운 작은 전극을 TSV라고 부릅니다. 앞 가장자리에 잘라 보인 구리색 기둥입니다.","작고 깊은 구멍을 정확히 뚫고 빈틈없이 채워야 신호가 안정적으로 흐릅니다.","61","SK하이닉스","삼성전자"],
      ["미세 범프","칩과 칩 사이의 접점","칩 안에는 관통 전극이 있고, 이 예에서는 칩 사이에 금빛으로 표시한 작은 금속 돌기가 있습니다. 열과 압력 등으로 접합합니다.","수많은 접점을 정확히 맞춰야 합니다. 휘거나 어긋나면 연결에 실패합니다.","61","한미반도체","피에스케이홀딩스"],
      ["베이스 다이","아래에서 통신을 맡는 칩","쌓인 D램 아래에서 외부 연산 칩과 신호를 주고받습니다. 여러 통로가 함께 작동해 많은 데이터를 옮길 수 있습니다.","메모리와 연산 칩의 데이터 전송 규격을 맞추고 열을 관리해야 합니다.","20","TSMC","삼성전자"]
    ]],
    ["AI 패키지","GPU와 HBM은 어떻게 연결될까요?",["TSMC · CoWoS","https://3dfabric.tsmc.com/english/dedicatedFoundry/technology/cowos.htm"],[
      ["GPU","계산을 맡는 연산 칩","가운데 파란 칩이 많은 계산을 동시에 처리합니다. 양옆의 HBM은 계산에 필요한 데이터를 가까이 보관합니다.","데이터가 제때 오지 않으면 연산 장치가 기다립니다. 아래 인터포저를 눌러 데이터가 오가는 길을 보세요.","01","엔비디아","AMD"],
      ["HBM","GPU 옆에 쌓은 고속 메모리","양쪽에 보이는 여섯 묶음이 HBM입니다. 각각 여러 장의 D램을 쌓고 많은 통로를 통해 한꺼번에 데이터를 보냅니다.","메모리를 높이 쌓을수록 열과 접합 불량을 관리하기 어려워집니다.","61","SK하이닉스","한미반도체"],
      ["인터포저","GPU와 HBM을 잇는 배선판","얇은 중간판 위에 연산 칩과 메모리를 나란히 올립니다. 여기서는 실리콘 인터포저의 미세 배선을 따라 신호가 오갑니다.","넓은 판에 촘촘한 연결을 만들면서 휘거나 끊기지 않게 해야 합니다.","62","TSMC","삼성전자"],
      ["패키지 기판","메인보드로 연결되는 바닥판","초록색 기판은 칩을 받치고 전원과 신호를 전달합니다. 아래에 붙은 작은 납땜 볼을 통해 메인보드에 연결됩니다.","기판이 커지고 배선이 많아질수록 평평하게 만들고 검사하는 기술이 중요합니다.","63","삼성전기","대덕전자"]
    ]]
  ];
  const fixed=[
    [[[28,43],[63,68],[21,58],[57,77]],[[28,30],[63,63],[21,61],[57,87]]],
    [[[36,41],[55,55],[38,54],[45,73]],[[36,18],[55,47],[38,53],[45,86]]],
    [[[44,34],[54,53],[28,52],[50,66]],[[44,17],[54,46],[28,54],[50,83]]],
    [[[42,44],[68,48],[28,56],[54,71]],[[42,32],[68,36],[28,58],[54,83]]]
  ];
  const $=id=>lab.querySelector('#'+id);
  let scene=3,part=0,split=1,engine=null,drag=null,points=null;
  const on=(b,v)=>b.setAttribute('aria-pressed',String(v));
  lab.innerHTML=`<div class="slTabs" role="group" aria-label="반도체 3D 장면">
    ${lessons.map(([label],i)=>`<button type="button" data-view="${i}"><span>0${i+1}</span>${label}</button>`).join('')}
    </div><div class="slBody">
    <div class="slFigure">
      <div id="slViewport">
        <img id="slPoster" alt="">
        <canvas id="slCanvas" tabindex="0" aria-label="반도체 3D 모형. 방향키로 회전하고 더하기와 빼기로 크기를 조절합니다."></canvas>
        <svg id="slLines" viewBox="0 0 400 300" aria-hidden="true">
          ${[0,1,2,3].map(()=>'<g><path/><circle r="3.3"/></g>').join('')}
        </svg>
        ${[0,1,2,3].map(i=>`<button type="button" data-label="${i}"></button>`).join('')}
      </div>
      <div id="slTools">
        <button type="button" id="slJoin">조립</button>
        <input type="range" min="0" max="100" value="100" id="slRange" aria-label="부품 사이 간격">
        <button type="button" id="slOpen">분해</button>
        <button type="button" id="slLess" aria-label="축소">−</button>
        <button type="button" id="slMore" aria-label="확대">＋</button>
        <button type="button" id="slReset">초기화</button>
      </div>
      <div class="slHint"><span id="slHelp">모형을 불러오는 중</span><button type="button" id="slLarge" aria-pressed="false">크게 보기</button></div>
    </div>
    <div class="slNotes">
      <div class="slKicker">3D 반도체 교실</div>
      <h2 id="slQuestion"></h2>
      <div id="slRead" aria-live="polite"></div>
      <div class="slActions"><button type="button" id="slPrev">이전</button><button type="button" id="slNext">다음</button></div>
      <small>원리를 설명하는 3D 모형입니다. 색·두께·개수는 이해를 위해 단순화했습니다.</small>
    </div></div>`;
  const labels=[...lab.querySelectorAll('[data-label]')];
  const lines=[...$('slLines').children];
  const viewport=$('slViewport'),canvas=$('slCanvas'),poster=$('slPoster');
  function draw(pointsNow){
    points=pointsNow;
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    points.forEach(([x,y],i)=>{
      const px=x*4,py=y*3;
      const g=lines[i],b=labels[i];
      const bx=400*(b.offsetLeft+b.offsetWidth/2)/w,by=300*(b.offsetTop+b.offsetHeight/2)/h;
      g.firstElementChild.setAttribute('d',`M${bx} ${by} L${px} ${py}`);
      g.lastElementChild.setAttribute('cx',px);
      g.lastElementChild.setAttribute('cy',py);
      g.style.opacity=x<0||x>100||y<0||y>100?0:(i===part?1:.69);
    });
  }
  function focusPart(i){
    part=i;
    const [title,question,[ref,url],parts]=lessons[scene];
    const [name,what,how,risk,key,a,b]=parts[part];
    $('slQuestion').textContent=question;
    labels.forEach((tag,j)=>{
      tag.textContent=parts[j][0];on(tag,j===part);lines[j].classList.toggle('on',j===part);
    });
    $('slRead').innerHTML=`<h3>${name} <span>· ${what}</span></h3>
      <p>${how}</p><div class="slRisk"><b>왜 중요할까요?</b> ${risk}</div>
      <div class="slLinks"><button type="button" data-related="${key}">관련 기업 보기</button>
      <button type="button" data-study="${a}|${b}">${a} · ${b} 비교</button></div>
      <small>공정별 기업 예시 · <a href="${url}" target="_blank" rel="noopener noreferrer">${ref} ↗</a></small>`;
    if(scene===3&&i===1)$('slNext').textContent='HBM 안쪽 보기 ›';
    else $('slNext').textContent=scene===3?'회로 형성부터 보기 ›':lessons[scene+1][0]+' ›';
    $('slPrev').textContent='‹ '+lessons[(scene+3)%4][0];
    if(points)draw(points);
  }
  function still(){
    const state=split>=.5?1:0;
    poster.src=`chip-${scene}-${state}.webp`;
    poster.alt=lessons[scene][0]+(state?' 분해도':' 조립도');
    draw(fixed[scene][state]);
  }
  function spacing(v){
    split=engine?v:Math.round(v);
    on($('slJoin'),split===0);on($('slOpen'),split===1);
    $('slRange').value=split*100;
    if(engine)engine.split(split);else still();
  }
  function pick(i){
    scene=i;
    lab.querySelectorAll('[data-view]').forEach((b,j)=>on(b,j===i));
    points=null;focusPart(0);
    if(engine)engine.select(i);
    spacing(1);
    $('slMore').disabled=$('slLess').disabled=false;
  }
  function fallback(){
    if(engine)engine.dispose();engine=null;
    lab.classList.remove('slLive');
    $('slHelp').textContent='조립과 분해 그림에서 부품 이름을 눌러 보세요.';
    spacing(split);
  }
  function zoom(d){
    const amount=engine.zoomBy(d);
    $('slMore').disabled=amount>=1.75;$('slLess').disabled=amount<=.78;
  }
  function selectRole(key){
    const button=document.querySelector('#ccStages [data-stage="'+key[0]+'"]');
    document.getElementById('ccReset').click();button.click();
    document.querySelectorAll('#ccRows article')[+key[1]].scrollIntoView({block:'start'});
  }
  lab.addEventListener('click',e=>{
    const b=e.target.closest('button'); if(!b)return;
    const d=b.dataset;
    if(d.view!==undefined)pick(+d.view);
    else if(d.label!==undefined)focusPart(+d.label);
    else if(d.related)selectRole(d.related);
    else if(b.id==='slOpen')spacing(1);
    else if(b.id==='slJoin')spacing(0);
    else if(b.id==='slReset')pick(scene);
    else if(b.id==='slLess'||b.id==='slMore')zoom(b.id==='slMore'?.15:-.15);
    else if(b.id==='slLarge'){
      const big=lab.classList.toggle('slBig');
      b.textContent=big?'원래 크기':'크게 보기';on(b,big);
      lab.scrollIntoView({block:'start'});
    }else if(b.id==='slNext'||b.id==='slPrev'){
      pick((scene+(b.id==='slPrev'||scene===3&&part===1?3:1))%4);
      lab.scrollIntoView({block:'start'});
    }
  });
  $('slRange').oninput=e=>spacing(+e.target.value/100);
  canvas.addEventListener('pointerdown',e=>{
    if(!engine||!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||!e.isPrimary||!engine)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag={x:e.clientX,y:e.clientY,moved:true};
    engine.turn(dx*4/viewport.clientWidth,dy*2/viewport.clientHeight);
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag||!engine||!e.isPrimary)return;
    if(!drag.moved){
      const rect=canvas.getBoundingClientRect();
      const id=engine.hit((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
      if(id!=null)focusPart(id);
    }
    drag=null;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
  canvas.addEventListener('keydown',e=>{
    if(!engine)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft')engine.turn(e.key==='ArrowRight'?.17:-.17,0);
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')engine.turn(0,e.key==='ArrowUp'?.1:-.1);
    else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?-.15:.15);
    else if(e.key==='Home')pick(scene);
    else return;
    e.preventDefault();
  });
  new ResizeObserver(()=>{if(points)draw(points)}).observe(viewport);
  const hashes=['#layers','#probe','#hbm','#package'];
  const requested=hashes.indexOf(location.hash);
  pick(requested<0?3:requested);
  function gotoScene(){
    const next=hashes.indexOf(location.hash);
    if(next<0)return;
    pick(next);lab.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',gotoScene);
  if(requested>=0)lab.scrollIntoView({block:'start'});
  import('./silicon.js?v=1').then(({mount})=>{
    engine=mount(canvas,coords=>{
      if(!lab.classList.contains('slLive')){
        lab.classList.add('slLive');
        $('slHelp').textContent='좌우로 돌리거나 부품을 눌러 보세요.';
      }
      draw(coords);
    },fallback);
    engine.select(scene);engine.split(split);
  }).catch(fallback);
})();
