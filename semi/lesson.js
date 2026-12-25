(() => {
  "use strict";
  const school = document.getElementById("chipSchool");
  if (!school || !window.ChipCatalog || !window.ChipNotes) return;
  const {stages, sources} = window.ChipCatalog;
  const accounts = window.ChipAccounts?.rows || {};
  const names = Object.keys(window.ChipNotes).sort((a,b)=>a.localeCompare(b,"ko"));
  const index = new Map();
  stages.forEach(([name,,,refs,steps],i) => steps.forEach(([title,why,firms],j) => {
    for (const [company, code, role] of firms) {
      if (!index.has(company)) index.set(company,{code,roles:[]});
      index.get(company).roles.push({name,role,title,why,refs,key:String(i)+j});
    }
  }));
  const links = {...sources,
    basics:["ASML · 칩의 원리","https://www.asml.com/en/technology/all-about-microchips/microchip-basics"],
    sumco:["SUMCO · 웨이퍼","https://www.sumcosi.com/english/products/"],
    transport:["다이후쿠 · 공장 자동화","https://www.daifuku.com/daifuku-square/article/001037/"],
    photo:["도쿄오카공업 · 감광액","https://www.tok.co.jp/eng/products/semiconductor-pre"],
    ald:["ASM · 원자층 증착","https://www.asm.com/our-technology-products/ald/xp4-emerald"],
    blade:["디스코 · 절단과 연삭","https://www-hq.disco.co.jp/eg/introduction/doc/process.pdf"],
    film:["아지노모토 · 기판 절연막","https://www.ajinomoto.com/innovation/our_innovation/buildupfilm"],
    ate:["어드반테스트 · 검사 장비","https://www.advantest.com/en/semiconductor-basics/automated-test-equipment/"],
    flash:["키옥시아 · 3차원 낸드","https://www.kioxia.com/en-jp/rd/technology/topics/topics-3.html"],
    pow:["인피니언 · 전력 소자","https://www.infineon.com/technology-news/2026/infatv202602-046"],
    arm:["Arm · 사용료 수익","https://investors.arm.com/static-files/0b97f8e1-ac58-4b25-84d8-9df66807ab19#page=153"],
    asml:["ASML · 장비와 서비스","https://ourbrand.asml.com/m/419103cb23dfeaa4/original/asml-2025-annual-report-financial-performance-section.pdf-0#page=5"],
    amkor:["앰코 · 가동률과 원가","https://ir.amkor.com/static-files/ab60f0aa-e0e8-433f-9a27-191c6ff48b5b#page=21"],
    tsmc:["TSMC · 생산과 매출","https://investor.tsmc.com/static/annualReports/2025/english/index.html"],
    dram:["SK하이닉스 · HBM 강의","https://news.skhynix.co.kr/future-talents-class-ep1/"]
  };
  const refs = keys=>`<div class="csRefs">관련 자료 ${[...new Set(keys.split(" "))].map(k=>`<a target="_blank" rel="noopener noreferrer" href="${links[k][1]}">${links[k][0]} ↗</a>`).join("")}</div>`;
  const panel = (title,body)=>`<h3>${title}</h3><p>${body}</p>`;
  const pair = (a,b,caption)=>`<button class="csJump" data-pair="${a}|${b}" type="button">${caption||a+" · "+b+" 비교"} ›</button>`;
  const jump = (k,txt)=>`<button class="csJump" data-step="${k}" type="button">${txt} ›</button>`;
  const labels = ["칩의 원리","제조 과정","산업 사이클","기업 비교","수익 실험"];
  const byId = id=>document.getElementById(id);
  const badges = (values,attr,active)=>values.map((label,i)=>`<button type="button" data-${attr}="${i}" aria-pressed="${i===active}">${label}</button>`).join("");
  const questions = [
    ["휴대폰 전원을 껐다 켜도 사진이 남는 이유는?",["D램이 계속 작동한다","낸드에 기록했다"],1,"D램은 전원이 있어야 데이터를 유지합니다. 낸드는 전원이 끊겨도 기록이 남습니다."],
    ["비싼 패키지에 넣기 전에 칩을 검사하는 이유는?",["불량 칩에 조립비를 쓰지 않기 위해","메모리 용량을 늘리기 위해"],0,"조립 전 불량을 골라도 접합 중에 새 결함이 생길 수 있어 마지막 검사도 필요합니다."],
    ["새 공장 착공만 보고 바로 알 수 있는 것은?",["소모품 주문이 이미 늘었다","증설 절차가 시작됐다"],1,"착공 뒤 장비 반입과 고객 검증을 거쳐야 양산 물량을 알 수 있습니다."],
    ["매출은 늘었는데 영업이익률이 낮아졌다. 다음으로 볼 항목은?",["제조원가와 영업비용","주식 발행 수만 확인"],0,"원가와 비용이 매출보다 빠르게 늘었는지, 제품 구성이 바뀌었는지 확인합니다."],
    ["웨이퍼 투입량과 가격은 그대로인데 수율이 떨어지면?",["양품 한 개당 원가가 오른다","양품 수가 늘어난다"],0,"같은 비용을 더 적은 양품으로 나눠야 합니다. 실험에서 수율만 낮춰 보세요."]
  ];
  const glossary = {
    "트랜지스터":"전기 신호로 전류를 조절합니다. 디지털 회로에선 스위치처럼 작동합니다.",
    "웨이퍼 · 다이":"웨이퍼는 회로를 만드는 둥근 원판이고, 다이는 그 위에 찍은 개별 칩 한 조각입니다.",
    "CPU · GPU":"CPU는 다양한 명령과 제어를, GPU는 많은 데이터를 동시에 계산하는 작업을 잘합니다.",
    "D램 · 낸드":"D램은 작업 중인 데이터를 잠시 보관하고 낸드는 전원이 꺼져도 정보를 저장합니다.",
    "HBM · TSV":"HBM은 전송 통로를 넓힌 적층 메모리입니다. TSV는 실리콘을 관통해 층을 잇는 전극입니다.",
    "SSD":"낸드에 제어 칩과 소프트웨어를 더해 파일을 저장하고 읽는 장치입니다.",
    "IP · EDA":"IP는 여러 칩에 재사용할 수 있는 회로 설계입니다. EDA는 설계와 검증을 돕는 도구입니다.",
    "팹리스 · 파운드리":"팹리스는 칩을 설계하고 외부에 생산을 맡깁니다. 파운드리는 그 주문을 받아 칩을 만듭니다.",
    "IDM · OSAT":"IDM은 칩을 설계하고 직접 생산합니다. OSAT는 다른 회사가 맡긴 조립과 검사를 수행합니다.",
    "EUV · DUV":"회로를 그릴 때 쓰는 극자외선과 심자외선입니다. 더 짧은 파장의 EUV는 미세한 무늬를 만드는 데 유리합니다.",
    "식각 · 증착":"식각은 필요한 부분을 남기며 막을 깎는 작업, 증착은 표면에 얇은 재료층을 입히는 작업입니다.",
    "본딩 · 인터포저":"본딩은 칩을 붙여 연결하는 작업입니다. 인터포저는 여러 칩 사이로 신호를 보내는 중간 배선판입니다.",
    "수율 · 가동률":"수율은 만든 것 중 합격품의 비율입니다. 가동률은 생산능력 중 실제로 사용한 비율입니다.",
    "대역폭 · 용량":"대역폭은 한 번에 얼마나 빨리 데이터를 옮길 수 있는지, 용량은 얼마나 담을 수 있는지 나타냅니다.",
    "판매단가 · 출하량":"평균 판매단가는 한 단위가 팔리는 평균 가격입니다. 메모리는 같은 용량 단위로 비교해야 합니다.",
    "영업이익률":"영업이익을 매출로 나눈 비율입니다. 매출 100원에 영업이익 15원이면 15%입니다.",
    "개발 채택 · 양산":"설계에 들어가기로 한 단계와 실제 대량 생산이 시작된 단계입니다. 두 단계 사이에 취소될 수도 있습니다.",
    "수주 · 매출 · 현금":"고객의 주문, 약속한 제품이나 서비스를 제공해 회계상 기록한 금액, 실제 입금액입니다. 시점과 금액이 다를 수 있습니다.",
    "설비투자 · 감가상각":"공장과 장비를 확보하는 데 돈을 씁니다. 회계상으로는 사용 기간에 걸쳐 비용으로 나눠 반영합니다.",
    "잉여현금흐름":"여기서는 영업활동 현금흐름에서 현금 설비투자를 뺀 금액입니다. 기업에 따라 계산 기준이 다릅니다."
  };
  const icons=[
    '<rect x="4" y="6" width="32" height="26" rx="5"/><circle cx="20" cy="19" r="8"/><path d="M12 6l3-3h10l3 3M29 11h2"/>',
    '<path d="M5 10h30v20H5zM9 10V6m7 4V6m8 4V6m7 4V6M9 34v-4m7 4v-4m8 4v-4m7 4v-4M11 16h18v8H11z"/>',
    '<path d="M9 9h22v22H9zM14 14h12v12H14zM3 14h6m-6 6h6m-6 6h6m22-12h6m-6 6h6m-6 6h6M14 3v6m6-6v6m6-6v6M14 31v6m6-6v6m6-6v6"/>',
    '<path d="M20 4L3 13l17 9 17-9ZM3 20l17 9 17-9M3 27l17 9 17-9"/>'
  ];
  function basic(){
    const scenes=[["빛을 읽고","이미지 센서","빛의 세기를 전기 신호로 바꿉니다."],["잠깐 담고","D램","찍은 사진을 처리하는 동안 빠르게 읽고 씁니다."],["계산하고","연산 칩","밝기와 색을 조절하고 사진을 압축합니다."],["저장합니다","낸드","전원이 꺼져도 사진이 남도록 기록합니다."]];
    return panel("휴대폰으로 사진 한 장을 찍으면?","반도체는 조건에 따라 전기가 흐르는 정도를 바꿀 수 있는 재료입니다. 이 성질로 미세한 전자 스위치인 트랜지스터를 만듭니다. 수많은 스위치를 연결한 칩이 계산과 저장을 담당합니다.")+
      `<div class="csScenes">${scenes.map(([verb,title,body],i)=>`<div><svg aria-hidden="true" viewBox="0 0 40 40">${icons[i]}</svg><small>0${i+1} · ${verb}</small><strong>${title}</strong><p>${body}</p></div>`).join("")}</div>
      <small>기능을 이해하기 위한 예입니다. 실제 기기에서는 읽기와 계산이 여러 번 겹칩니다.</small>
      <div class="csBox"><b>AI 서버에서도 같은 일이 일어납니다.</b> GPU는 많은 계산을 동시에 합니다. 계산할 데이터가 늦게 도착하면 GPU는 기다려야 합니다. 그래서 D램을 여러 층으로 쌓아 전송 통로를 넓힌 HBM을 GPU 가까이에 둡니다.
      <div class="csLine">${pair("엔비디아","SK하이닉스","GPU와 HBM 기업 비교")}${jump("61","HBM을 만드는 기업")}</div></div>`+
      `<details><summary>한눈에 보기 · 주문은 누가 하고 돈은 누가 벌까요?</summary>
      <p>휴대폰 회사가 새 연산 칩을 주문했다고 가정해 보세요. 아래는 역할을 보여 주는 예시입니다.</p>
      <dl><dt>설계</dt><dd>팹리스는 칩을 설계하고 판매합니다. 설계 도구와 회로 사용권을 사서 개발 기간을 줄입니다.</dd>
      <dt>생산</dt><dd>파운드리는 설계에 맞춰 웨이퍼를 가공하고 대가를 받습니다. 주문이 줄어도 공장 유지비는 나갑니다.</dd>
      <dt>장비와 재료</dt><dd>공장은 증설할 때 큰 장비를 삽니다. 생산할 때마다 재료를 쓰고 닳은 부품을 바꿉니다.</dd>
      <dt>조립과 검사</dt><dd>전문 업체는 맡겨진 칩을 연결하고 검사해 대가를 받습니다. 한 번에 처리할 수 있는 칩 수가 원가를 좌우합니다.</dd></dl>
      <p>삼성전자처럼 설계와 생산을 함께 하는 종합반도체 기업도 있습니다. 같은 칩이 여러 회사를 거치므로 각 회사의 매출을 더하면 최종 시장 규모보다 커질 수 있습니다.</p>
      <div class="csLine">${pair("엔비디아","TSMC","설계와 위탁생산")}${pair("삼성전자","한미반도체","칩과 조립 장비")}</div></details>`+
      refs("basics mem dram");
  }
  const steps=[
    ["설계","어떤 계산을 시킬까?","칩의 기능을 정하고 기존 회로 블록을 조합합니다. 소프트웨어로 배선 오류와 전력 소모를 검증한 뒤 생산용 도면을 확정합니다.","설계 전문 팹리스가 고객입니다. 설계 도구 사용료와 회로 사용권은 양산 전에도 발생할 수 있습니다.","00","Arm","케이던스","arm eda"],
    ["원판 준비","회로를 어디에 만들까?","순도가 높은 실리콘을 원통형 결정으로 키웁니다. 얇게 자르고 표면을 연마한 둥근 판이 웨이퍼입니다. 한 장에 한꺼번에 많은 칩을 만듭니다.","팹은 칩을 만드는 공장입니다. 미세한 먼지 한 알도 불량을 일으켜 청정 설비와 깨끗한 원판이 필요합니다.","11","SUMCO","신성이엔지","sumco transport"],
    ["막 쌓기","전기가 통하는 층과 막는 층을 어떻게 나눌까?","표면을 산화시키거나 다른 재료를 얇게 입힙니다. 깊은 홈 안에도 원하는 두께로 막이 입혀져야 합니다.","장비를 처음 살 때는 장비 업체가, 반복해서 막을 입힐 때는 막의 원료를 공급하는 소재 업체가 관련됩니다.","30","주성엔지니어링","디엔에프","ald fab"],
    ["무늬 그리기","어디를 깎을지 어떻게 정할까?","빛에 반응하는 감광액을 바르고 회로 원본을 통해 빛을 쏩니다. 현상하면 일부 영역이 드러나 다음 가공 위치가 정해집니다.","광학 정밀도와 감광액의 성능이 모두 중요합니다. 노광기 한 대를 오래 쓰더라도 감광액은 매번 투입합니다.","31","ASML","동진쎄미켐","lens photo"],
    ["깎고 연결","평면 그림이 어떻게 입체 회로가 될까?","식각으로 드러난 막을 깎고 남은 감광액을 제거합니다. 위치에 따라 불순물을 넣고 열처리합니다. 금속 배선으로 연결하고 표면을 평평하게 다듬습니다.","막 쌓기부터 가공·세정·계측까지 층마다 반복합니다. 식각 장비 안에서 닳는 부품은 주기적으로 갈아 줍니다.","42","램리서치","티씨케이","fab parts sic"],
    ["선별","모두 정상으로 작동할까?","만드는 중간에는 결함을 측정합니다. 회로가 완성되면 웨이퍼 위의 각 칩에 신호를 보내 작동 여부를 기록합니다.","칩 하나가 다이입니다. 먼저 불량 다이를 찾으면 비싼 조립비를 아낄 수 있습니다. 검사 장비와 접촉 부품은 교체 시기가 다릅니다.","51","와이씨","티에스이","eds ate"],
    ["조립","칩을 어떻게 연결하고 보호할까?","웨이퍼를 얇게 갈고 자릅니다. 다이를 붙이고 전기적으로 연결한 뒤 보호합니다. HBM은 위아래 층을 잇고, AI 패키지는 GPU와 HBM 사이도 연결합니다.","조립을 직접 하는 제조사도 있고 외부에 맡기는 회사도 있습니다. 장비 판매와 조립 대행은 다른 사업입니다.","61","한미반도체","하나마이크론","blade pkg film"],
    ["최종 검사","출하해도 될까?","조립한 칩을 검사 장비에 연결해 동작과 속도를 확인합니다. 필요하면 열과 전압을 가해 일찍 고장 날 칩도 걸러냅니다.","검사 시간과 동시 처리량이 장비 수요를 좌우합니다. 합격품을 기판에 올려 서버·휴대폰 등에 넣습니다.","70","유니테스트","리노공업","isc test ate"]
  ];
  function process(){
    const [,q,how,why,id,a,b,keys]=steps[step];
    return panel("도면 한 장에서 완제품까지","공정을 누르면 무엇이 바뀌고 누구에게 매출이 생기는지 볼 수 있습니다. 실제 공장에서는 3~5번을 반복하고 단계마다 검사합니다.")+
      `<div class="csSteps">${badges(steps.map(([x],i)=>(i+1)+" "+x),"process",step)}</div>
      <div class="csBox"><h4>${q}</h4><p>${how}</p><p><b>기업과 연결하기</b> ${why}</p>
      <div class="csLine">${pair(a,b)}${jump(id,"관련 기업 보기")}</div></div>`+refs(keys);
  }
  const headlines=[
    ["신규 공장 투자","공장을 짓는다고 올해 칩 판매가 늘어날까요?","투자 발표 → 착공·배관 공사 → 장비 반입과 검수 → 시험 생산 → 양산","공사·장비","시공 물량과 실제 발주가 먼저입니다. 건물을 지어 놓고 장비를 나중에 들일 수도 있습니다.","소재·부품","양산과 함께 웨이퍼 투입이 늘 때 소모품을 다시 주문합니다. 기존 재고도 확인합니다.","한양이엔지","원익IPS","팹 건설과 장비 인도는 시점이 다릅니다. 장비 인도 후에도 고객 검수 조건에 따라 매출 시점이 달라집니다."],
    ["가동률 상승","새 공장을 안 지어도 매출이 늘 수 있을까요?","고객 주문 회복 → 기존 설비 재가동 → 재료 소비 증가 → 소모품 재주문","가동 중인 장비","식각용 링과 세정액은 작업이 반복될수록 소비됩니다. 공급 단가와 수명도 중요합니다.","신규 장비","기존 장비로 주문을 소화할 수 있다면 추가 장비 구매는 늦어집니다.","티씨케이","하나머티리얼즈","두 회사 모두 식각 부품을 다루지만 재질과 적용 장비가 다릅니다. 같은 고객의 같은 주문으로 간주하지 않습니다."],
    ["HBM 확대","HBM을 더 많이 쌓으면 누가 바빠질까요?","서버 주문 → 메모리 고객 인증 → 양품 다이 선별 → 접합·검사 → 출하","메모리 제조사","양품 출하량과 가격을 봅니다. 불량 다이가 섞이면 여러 층에 들인 비용을 한꺼번에 잃을 수 있습니다.","장비·외주사","접합 장비는 필요한 대수와 교체 계획, 외주 업체는 제조사가 실제로 맡긴 공정을 확인합니다.","SK하이닉스","한미반도체","가장 느린 공정이 전체 출하를 막는 병목입니다. 접합이 빨라져도 검사 능력이 부족하면 출하가 늘기 어렵습니다."],
    ["재고 증가","칩이 더 팔려도 이익이 줄 수 있을까요?","최종 수요 둔화 → 재고 누적 → 가격 인하·감산 → 신규 투자 재검토","메모리 제조사","출하량이 10% 늘어도 평균 가격이 15% 하락하면 매출은 1.10 × 0.85 = 0.935로 6.5% 줄어듭니다.","조립·검사 업체","공장이 덜 돌아도 인건비와 장비 비용은 남습니다. 가동률 하락이 마진을 크게 누를 수 있습니다.","마이크론","앰코","신제품 출시를 위한 재고인지, 안 팔려서 쌓이는 재고인지 출하 증가율·판매가·영업현금흐름으로 교차 확인합니다."]
  ];
  function cycle(){
    const [,q,path,x,a,y,b,left,right,watch]=headlines[eventId];
    return panel("뉴스 한 줄이 실적에 닿는 순서","아래는 원리를 설명하는 가상 상황입니다. 실제 영향은 고객 계약과 회사별 사업 비중에 따라 다릅니다.")+
      `<div class="csLine">${badges(headlines.map(r=>r[0]),"event",eventId)}</div>
      <div class="csBox"><h4>${q}</h4><strong>${path}</strong></div><div class="csCols">
      <div><h4>${x}</h4><p>${a}</p></div><div><h4>${y}</h4><p>${b}</p></div></div>
      <p><b>확인할 점</b> ${watch}</p>${pair(left,right)}
      <details><summary>심화 · 공시 숫자를 해석하는 세 가지 예</summary>
      <p><b>Arm</b> 2026년 3월 결산 매출 49.2억 달러 중 라이선스 등은 23.07억 달러, 사용료는 26.13억 달러였습니다. 계약을 새로 따는 힘과 고객이 실제로 칩을 출하하는 힘을 나눠 봅니다.</p>
      <p><b>ASML</b> 2025년 노광 장비 판매는 전년 418대에서 327대로 줄었지만 전체 시스템 매출은 218억 유로에서 245억 유로로 늘었습니다. 장비 가격대와 제품 구성, 집계 범위를 확인해야 합니다.</p>
      <p><b>TSMC</b> 2025년 12인치 환산 웨이퍼 출하는 1,290만 장에서 1,500만 장으로, 7나노 이하 공정의 웨이퍼 매출 비중은 69%에서 74%로 늘었습니다. 물량과 고가 제품 비중이 함께 변했습니다.</p></details>`+refs("arm asml tsmc amkor");
  }
  const nfmt=(n,d=1)=>n.toLocaleString("ko-KR",{maximumFractionDigits:d});
  const signed=n=>(n>0?"+":"")+n.toFixed(1);
  function filing(row){
    const [,rev,op,receipt,basis,cik]=row;
    const href=cik?`https://www.sec.gov/Archives/edgar/data/${cik}/${receipt.replaceAll("-","")}/${receipt}-index.html`:
      `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${receipt}`;
    function amount(x){
      if (x==null)return "—";
      const v=cik?x/100:x;
      if (Math.abs(v)>=10000)return nfmt(v/10000,2)+"조";
      if (Math.abs(v)<1)return nfmt(v*10000,0)+"만";
      return nfmt(v,2)+"억";
    }
    return `<tr><th scope="row"><a target="_blank" rel="noopener noreferrer" href="${href}">${row[0].replace("-",".")} ↗</a></th>
      <td>${amount(rev)}</td><td>${amount(op)}</td><td>${op==null?"—":(100*op/rev).toFixed(1)+"%"}</td></tr>`;
  }
  function financials(code){
    const rows=accounts[code];
    if (!rows) return '<p class="csMissing">이 자료에는 연간 실적이 없습니다. 위의 사업 지표와 위험을 중심으로 비교하세요.</p>';
    const last=rows.at(-1), prev=rows.at(-2);
    const basis={CFS:"연결 · 원",OFS:"별도 · 원",USD:"미국달러",TWD:"대만달러",EUR:"유로"};
    const same=last[4]===prev[4];
    const growth=100*(last[1]/prev[1]-1);
    const diff=last[2]!=null && prev[2]!=null ?100*(last[2]/last[1]-prev[2]/prev[1]):null;
    const summary=!same?"결산 기준 변경으로 전년 비교 생략":`전년 대비 매출 ${signed(growth)}% · ${diff==null?"영업이익률 미집계":"영업이익률 "+signed(diff)+"%p"}`;
    let read="";
    if(same && diff!=null){
      if(last[2]<0)read=(prev[2]>=0?"영업적자로 돌아섰습니다.":last[2]>prev[2]?"영업손실이 줄었지만 아직 적자입니다.":"영업손실이 줄지 않았습니다.")+" 현금이 얼마나 남았고 언제 추가 자금이 필요한지 보세요.";
      else if(prev[2]<0&&last[2]>0)read="영업흑자로 돌아섰습니다. 일회성 비용이 사라진 효과인지, 제품 판매로 이익이 계속 나는지 살펴보세요.";
      else if(Math.abs(diff)<0.05)read="매출 100원당 남는 영업이익은 거의 같습니다. 판매량과 단가 중 어느 쪽이 움직였는지 보세요.";
      else if(growth>0)read=diff>0?"매출도 늘고 매출 100원당 영업이익도 늘었습니다. 가격과 제품 구성, 비용 변화를 확인하세요.":"매출이 늘었지만 매출 100원당 남는 영업이익은 줄었습니다. 원가와 판매비가 어떻게 변했는지 보세요.";
      else read=diff>0?"매출 증가 없이도 영업이익률이 올랐습니다. 비용 절감이나 저수익 제품 축소가 있었는지 보세요.":"매출이 늘지 않았고 영업이익률도 하락했습니다. 가격 하락과 고정비 부담을 살펴보세요.";
    }
    return `<div class="csData"><b>연간 실적</b><small>${basis[last[4]]} · 결산월을 누르면 공시가 열립니다.</small>
      <table><thead><tr><th>결산월</th><th>매출</th><th>영업이익</th><th>이익률</th></tr></thead><tbody>${rows.map(filing).join("")}</tbody></table>
      <strong>${summary}</strong>
      ${read?`<p class="csRead">${read}</p>`:""}
      ${rows.some(r=>r[4]!==last[4])?`<small>${rows.map(r=>r[0]+" "+basis[r[4]].split(" ")[0]).join(" · ")} / 연결 범위가 달라 장기 비교에 주의하세요.</small>`:""}
      ${diff==null?"<small>영업이익을 별도 항목으로 확보하지 못했습니다.</small>":""}</div>`;
  }
  const extra={"00":"arm","10":"transport","11":"sumco","20":"tsmc","22":"pow","30":"ald","31":"photo","32":"sic","42":"parts","51":"ate","60":"blade","61":"dram","63":"film","64":"amkor","70":"ate","72":"flash"};
  function profile(name,i){
    const {code,roles}=index.get(name);
    const [what,key,risk]=window.ChipNotes[name];
    const market=/^\d{6}$/.test(code)?"KR":/^[A-Z]+$/.test(code)?"US":"";
    const options=names.map(n=>`<option ${n===name?"selected":""} value="${n}">${n} · ${index.get(n).code}</option>`).join("");
    const keyset=roles.flatMap(r=>[extra[r.key],...r.refs.split(" ").slice(0,1)]).filter(Boolean);
    return `<section class="csProfile">
      <div class="csLine"><select data-slot="${i}" aria-label="${i?"오른쪽":"왼쪽"} 비교 기업">${options}</select>${market?`<a href="../find/#${market}:${code}">차트 ↗</a>`:""}</div>
      <small>${roles.map(r=>r.role).join(" · ")}</small>
      <p>${what}</p>
      <dl><dt>볼 지표</dt><dd>${key}</dd><dt>위험</dt><dd>${risk}</dd></dl>
      ${financials(code)}
      <div class="csLine">${roles.map(r=>jump(r.key,r.title)).join("")}</div>
      ${refs(keyset.join(" "))}</section>`;
  }
  function compare(){
    return panel("같은 산업, 다른 수익 구조",`${names.length}개 기업 중 둘을 고르세요. 실적은 사업 전체 기준입니다. 통화와 결산월이 다르면 각 기업의 전년 대비 변화부터 살펴보세요.`)+
      `<div class="csLine">${pair("ASML","티씨케이","장비와 소모품")}${pair("삼성전자","SK하이닉스","메모리 두 회사")}${pair("와이씨","테크윙","검사와 이송")}${pair("한미반도체","하나마이크론","장비와 조립 대행")}</div>
      <div class="csProfiles">${chosen.map(profile).join("")}</div>
      <details><summary>실적 기준과 비교할 때 주의할 점</summary>
      <p>${window.ChipAccounts?.asOf||"자료 미확인"}에 정리한 과거 연간 실적입니다. 국내는 전자공시(DART)의 연결 우선·없을 때 별도 재무제표, 미국 상장사는 미국 증권거래위원회(SEC) 연차보고서와 상장신고서를 사용했습니다. 세레브라스는 2개 연도입니다.</p>
      <p>수치는 회사 전체입니다. 통화와 결산월이 다르면 금액의 크기보다 회사별 변화부터 보세요. 영업이익률은 영업이익 ÷ 매출 × 100이며 10%에서 12%로 오르면 2%p 상승입니다. 표는 반올림 전 수치로 계산했습니다. 보고서 정정에 따라 값이 달라질 수 있습니다.</p>
      <p>볼 지표와 위험은 사업 구조를 바탕으로 정리한 연구 질문입니다. 공정이 같아도 거래 관계가 확인되는 것은 아닙니다.</p></details>`;
  }
  function lab(){
    const controls=[["가동률",40,100,85,"%"],["수율",50,100,80,"%"],["양품 판매가",50,150,100,"원"]];
    return panel("수율이 10%p 오르면 이익은 얼마나 바뀔까요?","가상의 공장에서 한 달에 최대 1,000개를 만들 수 있습니다. 가동률은 얼마나 만들지, 수율은 그중 몇 개를 팔 수 있을지 결정합니다.")+
      `<div class="csCols"><div class="csSliders">${controls.map(([label,min,max,val,u],i)=>`<label>${label}<output id="csValue${i}">${val}${u}</output><input aria-label="${label}" type="range" min="${min}" max="${max}" value="${val}" data-unit="${u}"></label>`).join("")}
      <button type="button" data-lab="reset">처음 값</button> <button type="button" data-lab="better">수율 90% 실험</button></div>
      <div id="csResult" aria-live="polite"></div></div>
      <details><summary>심화 · 영업이익과 실제로 남은 현금은 왜 다를까?</summary>
      <p>외상으로 판매하면 매출이 잡혀도 현금은 나중에 들어옵니다. 재고를 미리 쌓아도 돈이 묶입니다. 공장에 투자한 금액은 현금으로 먼저 나가고 회계상 여러 해에 걸쳐 비용이 됩니다.</p>
      <p>예를 들어 영업으로 100억 원을 벌어들여 설비에 130억 원을 지출하면 단순 잉여현금흐름은 −30억 원입니다. 증설 후 양산 물량과 현금 회수가 늘어나는지 확인하세요.</p></details>
      <small>교육용 가정 · 생산한 모든 칩에 개당 40원, 고정비 월 2.5만 원이 들고 양품은 전량 판매합니다. 실제 기업의 원가나 전망과 무관합니다.</small>`+refs("amkor tsmc");
  }
  function compute(){
    const [use,yieldRate,price]=[...school.querySelectorAll("input[type=range]")].map((el,i)=>{
      byId("csValue"+i).textContent=el.value+el.dataset.unit;return Number(el.value);
    });
    const made=10*use, good=Math.round(made*yieldRate/100);
    const revenue=good*price, cost=25000+40*made, profit=revenue-cost;
    byId("csResult").innerHTML=`<div class="csMeter"><i style="width:${good/10}%"></i><i style="width:${(made-good)/10}%"></i></div>
      <small>양품 ${good}개 · 불량 ${made-good}개 · 미가동 ${1000-made}개</small>
      <div>매출 <b>${good}개 × ${price}원 = ${nfmt(revenue)}원</b></div>
      <div>총비용 <b>${made}개 × 40원 + 25,000원 = ${nfmt(cost)}원</b></div>
      <div>영업이익 <strong>${nfmt(profit)}원</strong></div>
      <p>${profit===9000?"처음 이익과 동일":`처음보다 ${nfmt(Math.abs(profit-9000))}원 ${profit>9000?"증가":"감소"}`} · 양품당 원가 ${nfmt(cost/good)}원</p>
      <small>수율을 높이면 같은 투입량에서 양품이 늘어납니다. 1개 미만은 반올림했습니다.</small>`;
  }
  let chapter=0,step=0,eventId=0,chosen=["ASML","티씨케이"];
  school.innerHTML=`<div class="csTabs" role="group" aria-label="학습 순서">${badges(labels,"chapter",0)}</div>
    <div class="csLesson" id="csLesson"></div>
    <div class="csFoot"><details id="csQuiz"><summary>이해도 확인</summary><div id="csQuestion"></div></details>
    <details><summary>용어 사전 · ${Object.keys(glossary).length}</summary><dl>${Object.entries(glossary).map(([term,def])=>`<dt>${term}</dt><dd>${def}</dd>`).join("")}</dl></details>
    <button type="button" id="csNext"></button></div>`;
  document.documentElement.classList.add("chipLessonsReady");
  function show(go=false){
    school.querySelectorAll("[data-chapter]").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.chapter===chapter));
    byId("csLesson").innerHTML=[basic,process,cycle,compare,lab][chapter]();
    if(chapter===4)compute();
    const [q,options]=questions[chapter];
    byId("csQuiz").open=false;
    byId("csQuestion").innerHTML=`<p>${q}</p><div class="csLine">${badges(options,"answer",-1)}</div><p role="status"></p>`;
    byId("csNext").textContent=chapter===4?"공급망 지도 ↓":"다음 · "+labels[chapter+1]+" ›";
    if(go)school.scrollIntoView({block:"start"});
  }
  function pick(name,other){
    if (!index.has(name)) return;
    if(!other || other===name){
      const roles=index.get(name).roles;
      other=names.find(n=>n!==name && index.get(n).roles.some(r=>roles.some(role=>role.key===r.key)));
    }
    chosen=[name,other];chapter=3;show(true);
  }
  byId("siliconLab")?.addEventListener("click",e=>{
    const pair=e.target.closest("[data-study]");
    if(pair)pick(...pair.dataset.study.split("|"));
  });
  byId("chipAtlas").addEventListener("click",e=>{
    const b=e.target.closest("[data-learn]");
    if(b)pick(b.dataset.learn);
  });
  school.addEventListener("input",e=>{if(e.target.type==="range")compute()});
  school.addEventListener("change",e=>{
    const sel=e.target;
    if(!sel.matches("[data-slot]"))return;
    const slot=+sel.dataset.slot;
    if(chosen[1-slot]===sel.value)chosen.reverse();
    else chosen[slot]=sel.value;
    show();
    school.querySelectorAll("select")[slot].focus({preventScroll:true});
  });
  school.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.chapter!=null){chapter=+d.chapter;show();return}
    if(d.pair){pick(...d.pair.split("|"));return}
    if(d.step){
      byId("ccReset").click();
      const [i,j]=d.step;
      byId("ccStages").querySelectorAll("button")[+i].click();
      const article=byId("ccRows").querySelectorAll("article")[+j];
      article.scrollIntoView({block:"start"});return;
    }
    if(d.answer!=null){
      school.querySelectorAll("[data-answer]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
      const [,,correct,explain]=questions[chapter];
      byId("csQuestion").querySelector("[role=status]").textContent=(correct===+d.answer?"맞습니다. ":"다시 생각해 보세요. ")+explain;
      return;
    }
    if(d.lab){
      school.querySelectorAll("input").forEach(el=>el.value=el.defaultValue);
      if(d.lab==="better")school.querySelectorAll("input")[1].value=90;
      compute();return;
    }
    if(b.id==="csNext"){
      if(chapter===4){byId("chipAtlas").scrollIntoView({block:"start"});return}
      chapter++;show(true);return;
    }
    if(d.process!=null || d.event!=null){
      if(d.process!=null)step=+d.process;else eventId=+d.event;
      show();
      school.querySelector(d.process!=null?'[data-process][aria-pressed=true]':'[data-event][aria-pressed=true]').focus({preventScroll:true});
    }
  });
  function openChapter(){
    const n=["basics","process","cycle","compare","lab"].indexOf(location.hash.slice(1));
    if(n>=0)chapter=n;
    show(n>=0);
  }
  window.addEventListener("hashchange",()=>{if(/^#(basics|process|cycle|compare|lab)$/.test(location.hash)) openChapter()});
  openChapter();
})();
