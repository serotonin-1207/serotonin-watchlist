(() => {
  "use strict";
  const lab=document.getElementById('siliconLab');
  if(!lab || !window.ChipCatalog)return;
  const source=window.ChipCatalog.sources;
  const samsung=(title,slug)=>["삼성 반도체 · "+title,"https://semiconductor.samsung.com/kr/support/tools-resources/fabrication-process/eight-essential-semiconductor-fabrication-processes-part-"+slug+"/"];
  // Each part has a role key from the existing supply map, and a business comparison.
  const lessons=[
    ["식각","무늬 사이의 금속은 어디로 갔을까요?",samsung("식각","5-etching-a-circuit-pattern"),[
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
    ]],
    ["웨이퍼 제조","둥근 원판은 어디서 나올까요?",["SUMCO · 실리콘 웨이퍼","https://www.sumcosi.com/english/products/lineup.html"],[
      ["잉곳","통째로 키운 실리콘 결정","고순도 실리콘을 녹이고 작은 씨앗 결정을 천천히 끌어올려 굵은 원기둥을 만듭니다. 이것이 잉곳입니다.","결정에 생긴 결함은 이후 여러 칩에 영향을 줄 수 있습니다.","11","SK실트론","SUMCO"],
      ["절단선","얇은 원판으로 자르기","팽팽하게 당긴 가는 와이어로 잉곳을 여러 장으로 자릅니다. 그림에서 금색 선 사이를 보세요.","너무 두껍게 자르면 재료가 낭비되고 두께가 들쭉날쭉하면 고르게 다듬기 어렵습니다.","11","신에츠반도체","SUMCO"],
      ["절단면","거친 표면 다듬기","갓 자른 실리콘에는 미세한 자국이 남습니다. 가장자리를 둥글게 깎고 양면을 고르게 만듭니다.","모서리가 깨지면 미세한 가루가 다른 칩까지 오염시킬 수 있습니다.","11","SK실트론","글로벌웨이퍼스"],
      ["웨이퍼","거울처럼 연마한 원판","판을 연마하고 세정한 뒤 결함을 검사합니다. 반짝이는 면 위에 수많은 칩을 한꺼번에 만듭니다.","원판은 보통 웨이퍼 업체가 만들고, 이후 칩 제조 공장으로 보냅니다.","11","SK실트론","신에츠반도체"]
    ]],
    ["산화","실리콘 표면을 어떻게 보호할까요?",samsung("산화","2-oxidation-to-protect-the-wafer"),[
      ["산소","표면과 반응하는 기체","뜨거운 실리콘 표면에 산소를 공급하면 실리콘 일부가 산소와 결합합니다. 수증기를 이용하는 방법도 있습니다.","가스의 순도와 반응 조건에 따라 막의 성질이 달라집니다.","41","린데","원익머트리얼즈"],
      ["가열부","반응을 돕는 열","산화로 안에서 웨이퍼를 고르게 가열합니다. 모형의 주황색은 열을 주는 역할을 표시합니다.","온도가 고르지 않으면 같은 원판에서도 위치에 따라 막의 두께가 달라집니다.","30","원익IPS","유진테크"],
      ["산화막","얇은 전기 절연층","실리콘과 산소가 만나 생긴 이산화규소입니다. 전기가 흐르지 않아야 하는 곳을 분리하거나 표면을 보호합니다.","열산화는 실리콘 표면 자체를 바꿉니다. 5번 증착에서는 외부에서 재료를 공급해 막을 쌓습니다.","30","원익IPS","주성엔지니어링"],
      ["실리콘","반응이 일어나는 바탕","파란 산화막 아래의 실리콘이 실제 소자를 만들 재료입니다. 화면에서는 경계를 보이려고 층을 벌렸습니다.","산화막은 원판과 붙어서 자라므로 실제로는 이렇게 분리되지 않습니다.","11","SK실트론","SUMCO"]
    ]],
    ["포토","회로 도면을 어떻게 옮길까요?",samsung("포토","4-photolithography-laying-the-blueprint"),[
      ["마스크","회로의 원본","회로 모양에 따라 빛을 가리거나 통과시키는 판입니다. 여기서는 빛이 통과하는 방식의 노광을 예로 들었습니다.","원본에 결함이 있으면 같은 위치의 불량이 반복될 수 있습니다.","40","에스앤에스텍","에프에스티"],
      ["빛","무늬를 전달하는 빛","실제 노광 장비는 광학계로 무늬를 줄여 감광막에 맞춥니다. 하늘색 선은 빛이 닿았던 위치입니다.","기존 회로 위에 새 무늬를 정확히 맞춰야 합니다.","31","ASML","자이스"],
      ["감광막","현상 뒤 남은 보호막","빛을 받으면 현상액에 녹는 감광막을 예로 들었습니다. 빛을 받지 않은 보라색 무늬만 남습니다.","아래 금속은 아직 한 장입니다. 다음 식각에서 보라색 사이의 금속이 사라집니다.","40","동진쎄미켐","도쿄오카공업"],
      ["금속막","가공할 재료","원판의 일부를 확대했습니다. 배선 무늬를 보여 주려고 산화막 위에 금속을 미리 입힌 예를 사용했습니다.","포토는 가공할 위치를 정합니다. 아직 아래 재료를 깎지 않았습니다.","31","도쿄일렉트론","ASML"]
    ]],
    ["증착","깊은 홈까지 얇게 덮으려면?",samsung("증착과 이온 주입","6-deposition-and-ion-implantation-for-the-electrical-properties"),[
      ["원료 기체","막을 만드는 재료","막이 될 물질을 기체로 공급합니다. 표면에서 화학 반응을 일으켜 얇은 고체 막을 남깁니다.","이런 원료를 전구체라고 합니다. 막을 만들 때마다 사용합니다.","41","디엔에프","원익머트리얼즈"],
      ["박막","새로 입힌 층","파란 막은 표면을 따라 쌓인 새 재료입니다. 절연막이나 전기가 통하는 막 등 목적에 따라 재료가 달라집니다.","원자층 증착은 반응물 공급과 제거를 반복해 두께를 정밀하게 조절합니다.","30","주성엔지니어링","원익IPS"],
      ["홈","막이 닿기 어려운 곳","파란 막을 밀착해 보세요. 홈의 위쪽과 옆면, 바닥을 따라 같은 두께로 덮는 예입니다.","입구부터 막혀 버리면 안쪽에 빈 공간이 생길 수 있습니다.","30","ASM 인터내셔널","주성엔지니어링"],
      ["바탕층","이미 가공한 표면","홈을 파 둔 단면을 확대했습니다. 실제로는 이런 가공과 막 쌓기를 되풀이합니다.","층이 늘면 같은 웨이퍼도 여러 차례 장비를 통과합니다.","30","테스","유진테크"]
    ]],
    ["이온 주입","전류가 흐르는 성질을 어떻게 바꿀까요?",samsung("증착과 이온 주입","6-deposition-and-ion-implantation-for-the-electrical-properties"),[
      ["이온","전기를 띤 입자","붕소나 인 같은 원소를 이온으로 만들어 가속한 뒤 실리콘 안으로 보냅니다.","입자의 에너지로 주로 깊이를, 넣는 양으로 농도를 조절합니다.","33","액셀리스","어플라이드머티어리얼즈"],
      ["차단막","골라서 주입하기","보라색 막으로 가린 곳은 이온이 들어가는 것을 막습니다. 열린 곳 아래만 전기적 성질이 달라집니다.","주입 깊이에 맞는 차단막과 정밀한 정렬이 필요합니다.","40","동진쎄미켐","도쿄오카공업"],
      ["주입 영역","실리콘 속 달라진 부분","단면의 초록색은 이온을 넣은 곳입니다. 이후 열처리로 결정 손상을 줄이고 주입한 원소가 제 역할을 하도록 합니다.","주입량과 열처리 조건이 달라지면 전류가 흐르는 특성도 달라집니다.","33","액셀리스","어플라이드머티어리얼즈"],
      ["실리콘","스위치를 만드는 재료","기존 실리콘 속에 원소를 소량 넣습니다. 앞의 증착에서 표면에 막을 쌓았던 것과 비교해 보세요.","전기적 성질이 다른 영역을 배치해 트랜지스터 같은 소자를 만듭니다.","11","SK실트론","SUMCO"]
    ]],
    ["금속 배선","작은 스위치들을 어떻게 연결할까요?",samsung("금속 배선","7-metal-interconnects-electrical-highways"),[
      ["윗배선","가로로 가는 전기 길","위아래 층을 서로 다른 방향으로 깔면 좁은 면적에 회로를 많이 연결할 수 있습니다.","배선이 가늘면 저항이 커집니다. 재료와 선의 폭이 속도와 전력 사용량에 영향을 줍니다.","34","어플라이드머티어리얼즈","케이씨텍"],
      ["비아","층 사이를 잇는 통로","금색 기둥이 있는 곳만 위아래 배선이 통합니다. 실제로는 절연막에 구멍을 뚫고 금속으로 채웁니다.","아무 곳이나 연결되면 합선이 됩니다. 내부를 보이려고 층 사이 절연막은 생략했습니다.","34","케이씨텍","에바라"],
      ["아랫배선","아래층에서 이어지는 신호","같은 층의 배선끼리는 절연하고 필요한 곳만 비아로 연결합니다. 배선 한 층을 만들 때도 여러 공정을 거칩니다.","다음 층을 쌓기 전에 표면을 평평하게 연마하는 CMP 공정이 중요합니다.","34","케이씨텍","에바라"],
      ["소자층","신호를 처리하는 곳","배선 아래에는 작은 전기 스위치들이 있습니다. 배선이 이들을 하나의 회로로 묶어 줍니다.","배선을 다 연결한 뒤 시험 신호를 넣어 회로가 제대로 동작하는지 확인합니다.","20","TSMC","삼성전자"]
    ]],
    ["패키징","칩 한 조각을 어떻게 제품으로 만들까요?",samsung("패키징","9-packaging-to-protect-the-chips-from-external-elements"),[
      ["덮개","칩 보호와 방열","검사를 마친 웨이퍼를 자르고 정상 칩을 기판에 연결합니다. 여기서는 금속 덮개로 칩을 보호하고 열을 퍼뜨리는 제품을 예로 듭니다.","제품에 따라 수지로 감싸기도 합니다. 조립 뒤에는 작동과 성능을 다시 검사한 다음 출하합니다.","64","앰코","하나마이크론"],
      ["다이","잘라낸 칩 한 조각","웨이퍼의 작은 사각형 하나입니다. 이 예에서는 접점이 있는 면을 아래로 뒤집어 기판에 붙였습니다.","자르는 중에 모서리가 깨지거나 접점이 어긋나면 정상 칩도 불량이 됩니다.","60","이오테크닉스","디스코"],
      ["기판","접점 사이를 넓혀 주는 판","작은 칩의 촘촘한 단자에서 나온 신호를 더 넓은 간격으로 재배치합니다.","층수가 늘고 배선이 가늘어질수록 기판의 휨과 접속 불량을 관리하기 어렵습니다.","63","삼성전기","대덕전자"],
      ["납땜 볼","보드에 붙는 접점","아래쪽에 둥글게 줄지은 금속 볼을 녹여 전자제품의 회로 기판에 연결합니다.","출하 전에는 검사 소켓으로 접점을 연결해 신호가 잘 오가는지 확인합니다.","71","리노공업","ISC"]
    ]]
  ];
  // Each group is one of the eight common classroom processes. A group can have alternate views.
  const route=[
    ['웨이퍼 제조',[4],'실리콘 결정 → 얇고 평평한 원판'],
    ['산화',[5],'실리콘 표면 → 보호용 산화막'],
    ['포토',[6],'회로 도면 → 감광막에 남은 무늬'],
    ['식각',[0],'금속막 → 무늬대로 깎은 금속선'],
    ['증착·이온 주입',[7,8],'표면에 막 쌓기 · 내부의 전기 특성 바꾸기'],
    ['금속 배선',[9],'개별 소자 → 서로 연결된 회로'],
    ['EDS 검사',[1],'회로가 완성된 웨이퍼 → 정상 칩 위치 기록'],
    ['패키징',[10,2,3],'절단 → 조립과 보호 → 최종 검사 후 출하']
  ];
  const order=route.flatMap(s=>s[1]);
  const hashes=['#layers','#probe','#hbm','#package','#wafer','#oxidation','#photo','#deposition','#implant','#wiring','#packaging'];
  const fixed=[
    [[[28,43],[63,68],[21,58],[57,77]],[[28,30],[63,63],[21,61],[57,87]]],
    [[[36,41],[55,55],[38,54],[45,73]],[[36,18],[55,47],[38,53],[45,86]]],
    [[[44,34],[54,53],[28,52],[50,66]],[[44,17],[54,46],[28,54],[50,83]]],
    [[[42,44],[68,48],[28,56],[54,71]],[[42,32],[68,36],[28,58],[54,83]]],
    [[[35,33],[41,31],[42,72],[48,59]],[[34,33],[42,31],[52,74],[74,65]]],
    [[[30,47],[82,67],[26,56],[59,71]],[[30,29],[82,80],[26,59],[59,84]]],
    [[[29,36],[66,49],[25,53],[61,68]],[[29,23],[66,46],[25,59],[61,79]]],
    [[[29,39],[69,55],[28,57],[56,76]],[[29,25],[69,54],[28,68],[56,86]]],
    [[[31,43],[71,56],[26,60],[58,79]],[[31,27],[71,56],[26,71],[58,90]]],
    [[[27,41],[61,60],[25,59],[58,77]],[[27,29],[61,58],[25,66],[58,89]]],
    [[[38,46],[61,52],[27,59],[55,74]],[[38,26],[61,46],[27,66],[55,89]]]
  ];
  const $=id=>lab.querySelector('#'+id);
  let scene=4,part=0,split=1,engine=null,drag=null,points=null;
  const on=(b,v)=>b.setAttribute('aria-pressed',String(v));
  // Three checkpoints and a separate, illustrative failure at the last checkpoint.
  const runs={
    4:[["절단 준비","한 덩어리의 실리콘 앞에 가는 절단선을 놓습니다."],["절단","여러 가닥의 와이어로 원판을 얇게 잘라 냅니다."],["연마","절단면을 다듬어 반사되는 면을 만듭니다. 오른쪽 원판을 보세요."],
      "가장자리 손상","가장자리가 깨지면 이동 중에 파편이 생겨 다른 칩까지 오염될 수 있습니다.","회로를 만들기 전 무엇을 확인할까요?","정상 칩 위치 기록","원판 가장자리와 표면 검사",1,"균열과 표면 결함을 먼저 확인합니다. 전기 검사는 회로를 만든 뒤에 합니다.",3],
    5:[["가열","실리콘 표면에 산소를 공급합니다. 주황색은 열을 나타냅니다."],["반응","표면의 실리콘 일부가 산소와 결합합니다."],["산화막","새로 자란 파란 산화막이 표면을 덮습니다."],
      "국소 결함","빨간 부분은 절연막 결함을 가정한 위치입니다. 이곳에서 누설 전류가 생길 수 있습니다.","공정 상태를 비교할 때 먼저 볼 것은?","위치별 막 두께와 누설 전류","패키지 납땜 볼의 개수",0,"같은 웨이퍼 안에서도 막이 얼마나 균일한지 확인해야 합니다.",2],
    6:[["감광막","금속막 위에 빛에 반응하는 보라색 막을 바른 상태입니다."],["노광","마스크가 빛을 가려 아래 감광막에 무늬를 옮깁니다."],["현상","빛을 받은 곳이 녹아 금속이 드러납니다. 금속은 아직 한 장입니다."],
      "무늬 어긋남","감광막 무늬가 오른쪽으로 밀렸습니다. 이대로 깎으면 아래층과 맞지 않을 수 있습니다.","식각 전에 무엇을 확인할까요?","칩의 최종 동작 속도","기존 층과의 정렬 오차",1,"무늬 위치를 먼저 확인합니다. 위치가 틀어지면 다음 식각에도 그 오차가 전달됩니다.",1],
    0:[["보호막","포토 공정에서 남긴 보라색 막 사이로 금속이 보입니다."],["식각","노출된 금속이 깎이면서 보호막 아래의 선이 드러납니다."],["박리","보호막까지 벗겨 내면 서로 분리된 금속선이 남습니다."],
      "금속 잔류","빨간 조각이 두 금속선을 연결해 의도하지 않은 길이 생겼습니다.","이 상태에서는 어떤 불량이 생길까요?","옆 배선과 합선","배선이 끊기는 단선",0,"금속이 남아 두 선이 이어지면 합선입니다. 반대로 너무 깎여 길이 끊기면 단선입니다.",1],
    7:[["홈 준비","홈의 위쪽, 옆면, 바닥에 모두 막을 입힙니다."],["표면 반응","원료 기체가 표면에서 반응해 얇은 막을 만듭니다."],["균일한 막","파란 막이 홈의 모양을 따라 바닥까지 이어집니다."],
      "바닥 막이 얇음","홈 입구와 바닥의 두께가 다릅니다. 절연막이면 바닥에서 누설 위험이 커집니다.","입구에서 측정한 두께만으로 충분할까요?","입구 두께만 확인","단면에서 바닥과 옆면도 확인",1,"깊고 좁은 홈일수록 여러 위치의 두께를 비교해야 합니다.",1],
    8:[["차단막","보라색 막 사이로 열린 부분만 이온이 들어갈 수 있습니다."],["주입","전기를 띤 입자가 실리콘 안으로 들어갑니다."],["주입 영역","초록색 부분이 달라진 영역입니다. 이후 열처리로 주입한 원소를 활성화합니다."],
      "주입 깊이 부족","표면에 가까운 얕은 영역에만 이온이 들어갔다고 가정했습니다.","주입 깊이와 직접 관련이 큰 조건은?","이온의 에너지","웨이퍼 지름",0,"같은 재료와 이온 종류에서 입자의 에너지는 주입 깊이에 영향을 줍니다.",0],
    9:[["아랫배선","세로 방향 배선을 먼저 봅니다. 주변 절연막은 생략했습니다."],["비아 형성","절연막을 관통하는 구멍을 금속으로 채워 위아래를 잇습니다."],["윗배선","가로 배선이 완성됩니다. 금색 기둥이 있는 교차점에서만 전기가 통합니다."],
      "비아가 끊김","빨간 부분의 금속이 위층까지 이어지지 않아 신호가 끊깁니다. 옆으로 돌려 보세요.","선이 서로 교차하면 항상 연결될까요?","교차하면 항상 연결","층 사이 통로가 있어야 연결",1,"서로 다른 층은 절연막으로 분리됩니다. 원하는 위치에 비아를 만들어야 합니다.",1],
    1:[["정렬","프로브카드의 접촉 핀을 칩의 접점에 맞춥니다."],["접촉 검사","핀이 닿으면 시험 신호를 보내고 돌아오는 반응을 측정합니다."],["판정 지도","검사부가 물러나면 예시 결과를 덧그립니다. 민트색은 통과 위치입니다."],
      "전기 검사 미통과","빨간 칸은 검사를 통과하지 못한 위치입니다. 실제 웨이퍼 색이 변하는 것은 아닙니다.","비싼 조립 전에 검사하는 이유는?","불량 칩에 드는 조립 비용 절약","이미 발생한 모든 결함 복구",0,"미통과 칩은 재검사나 수리 가능성을 확인합니다. 모두 복구할 수 있는 것은 아닙니다.",2],
    10:[["부품 정렬","웨이퍼를 잘라 골라낸 칩을 기판의 접점 위에 맞춥니다."],["접합","칩 아래 작은 금속 돌기가 기판 접점과 연결됩니다."],["덮개 부착","열을 퍼뜨리는 덮개를 얹은 예입니다. 출하 전에는 다시 검사합니다."],
      "칩 기울어짐","덮개를 걷어 낸 모습입니다. 칩이 기울면 한쪽 접점이 기판에서 뜰 수 있습니다.","웨이퍼 검사에 합격했다면 바로 출하해도 될까요?","바로 출하 가능","조립 후 다시 검사",1,"칩은 정상이었더라도 조립 과정에서 접속 불량이 생길 수 있습니다.",1],
    2:[["층 정렬","얇은 D램 네 장과 베이스 다이의 접점을 맞춥니다."],["순차 적층","아래층부터 접점을 맞추며 쌓습니다. 가열과 접합 재료는 생략했습니다."],["수직 연결","각 층의 관통 전극과 층 사이 범프가 연결돼 신호를 주고받습니다."],
      "맨 위 칩의 위치 오차","맨 위 D램이 오른쪽으로 밀려 접점이 어긋났습니다.","적층 전에 정상 칩을 고르는 이유는?","한 층의 결함이 전체에 영향을 줄 수 있음","층마다 메모리 용량을 줄이기 위해",0,"쌓을수록 한 층의 결함으로 잃을 수 있는 부품비와 조립비가 커집니다.",2],
    3:[["배치","가운데 GPU와 양쪽 HBM을 중간 배선판 위에 맞춥니다."],["칩 연결","GPU와 HBM을 인터포저에 붙입니다. 두 칩 사이에 짧고 넓은 데이터 통로가 생깁니다."],["기판 연결","연결된 칩 묶음을 기판에 올립니다. 아래쪽 납땜 볼은 외부 보드와 연결됩니다."],
      "HBM 접합 불량","오른쪽 앞의 HBM 아래에 간격이 생겼습니다. 실제보다 크게 벌려 보여 줍니다.","GPU와 HBM 사이의 신호는 어디를 지나갈까요?","금속 덮개","인터포저 배선",1,"이 패키지에서는 미세한 배선이 있는 인터포저가 두 칩을 잇습니다.",2]
  };
  lab.innerHTML=`
    <div class="slHead"><strong>반도체 8대 공정</strong><span id="slStage"></span>
      <button type="button" id="slMode" aria-pressed="false">▶ 공정 재생</button>
    </div>
    <div class="slTabs" role="group" aria-label="반도체 8대 공정">
    ${route.map(([label],i)=>`<button type="button" data-fab="${i}"><span>0${i+1}</span>${label}</button>`).join('')}
    </div><div id="slChoices" role="group" aria-label="세부 공정과 제품 예시"></div>
    <div class="slBody">
    <div class="slFigure">
      <div id="slViewport">
        <img id="slPoster" alt="">
        <div id="slFilm" role="img"></div>
        <canvas id="slCanvas" tabindex="0" aria-label="반도체 3D 모형. 방향키로 회전하고 더하기와 빼기로 크기를 조절합니다."></canvas>
        <svg id="slLines" viewBox="0 0 400 300" aria-hidden="true">
          ${[0,1,2,3].map(()=>'<g><path/><circle r="3.3"/></g>').join('')}
        </svg>
        ${[0,1,2,3].map(i=>`<button type="button" data-label="${i}"></button>`).join('')}
      </div>
      <div id="slMovie">
        <div class="slScrub">
          <button type="button" id="slPlay">▶ 재생</button>
          <input type="range" min="0" max="1000" value="0" id="slTime" aria-label="가공 진행 위치">
          <button type="button" id="slSpeed">1배속</button>
        </div>
        <div id="slStops" role="group" aria-label="공정 전후와 불량 비교">
          <button type="button" data-frame="0">가공 전</button>
          <button type="button" data-frame="1">진행 중</button>
          <button type="button" data-frame="2">완료</button>
          <button type="button" data-frame="3">불량 예시</button>
        </div>
        <div id="slCaption" aria-live="polite"></div>
        <div class="slTour"><label><input type="checkbox" id="slAuto"> 다음 공정도 재생</label>
          <button type="button" id="slRewind">장면 처음</button>
          <button type="button" id="slExit">구조 보기</button>
        </div>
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
      <div class="slKicker" id="slFlow"></div>
      <h2 id="slQuestion"></h2>
      <div id="slRead" aria-live="polite"></div>
      <div id="slStudy"></div>
      <div class="slActions"><button type="button" id="slPrev">이전</button><button type="button" id="slNext">다음</button></div>
      <small>실제 공장에서는 회로 층마다 포토·식각·증착 등을 반복하고 중간에 세정과 검사를 합니다. 모형의 색·두께·개수는 단순화했습니다.</small>
    </div></div>`;
  const labels=[...lab.querySelectorAll('[data-label]')];
  const lines=[...$('slLines').children];
  const viewport=$('slViewport'),canvas=$('slCanvas'),poster=$('slPoster');
  const runsUI=$('slMovie'),time=$('slTime'),play=$('slPlay'),auto=$('slAuto');
  let inRun=false,progress=0,failure=false,raf=0,previous=null,speed=1,cue=-1,hold=0;
  function controls(){
    play.textContent=raf?'Ⅱ 멈춤':progress===1||failure?'↻ 다시':'▶ 재생';
    play.setAttribute('aria-label',raf?'일시정지':progress===1||failure?'다시 재생':'재생');
  }
  function pause(){
    cancelAnimationFrame(raf);raf=0;previous=null;hold=0;controls();
  }
  function showFrame(t,bad=false){
    progress=t;failure=bad;
    const k=bad?3:t<.26?0:t<.8?1:2;
    if(engine)engine.progress(t,bad);
    time.value=t*1000;
    if(cue!==k){
      cue=k;
      const run=runs[scene];
      const [title,detail]=bad?[run[3],run[4]]:run[k];
      $('slCaption').innerHTML=`<strong>${title}</strong> ${detail}`;
      $('slFilm').style.backgroundPosition=(k%2?'100%':'0%')+' '+(k>1?'100%':'0%');
      $('slFilm').setAttribute('aria-label',title+' · '+detail);
      runsUI.classList.toggle('slFault',bad);
      runsUI.querySelectorAll('[data-frame]').forEach((b,j)=>on(b,j===k));
    }
    if(!raf)controls();
  }
  function tick(stamp){
    const dt=previous===null?0:Math.min(160,stamp-previous);
    previous=stamp;
    if(progress<1)showFrame(Math.min(1,progress+dt*speed/9000));
    else if(!auto.checked||scene===order.at(-1))return pause();
    else if((hold+=dt)>=1450){
      pick(order[order.indexOf(scene)+1],true);
      return start();
    }
    raf=requestAnimationFrame(tick);
  }
  function start(){
    if(!inRun||raf)return;
    if(progress>=1||failure)showFrame(0);
    previous=null;hold=0;raf=requestAnimationFrame(tick);controls();
  }
  function lessonRun(){
    const r=runs[scene];
    const [,,,,key,a,b]=lessons[scene][3][r[10]];
    const [sourceName,url]=lessons[scene][2];
    $('slStudy').innerHTML=`<div class="slTask"><strong>불량을 찾아보세요</strong>
      <p>‘완료’와 ‘불량 예시’를 번갈아 누르세요. 빨간색은 살펴볼 위치입니다. 재생 시간과 색상은 설명을 위한 예시입니다.</p></div>
      <fieldset><legend>${r[5]}</legend><div class="slAnswers">
       ${[0,1].map(j=>`<button type="button" data-reply="${j}">${r[6+j]}</button>`).join('')}
      </div><div id="slWhy" role="status"></div></fieldset>
      <div class="slLinks"><button type="button" data-related="${key}">관련 기업 보기</button>
      <button type="button" data-study="${a}|${b}">${a} · ${b} 비교</button></div>
      <small>원리 설명용 예시 · <a href="${url}" target="_blank" rel="noopener noreferrer">${sourceName} ↗</a></small>`;
    if(!engine)$('slFilm').style.backgroundImage='url("fab-'+scene+'.webp")';
    cue=-1;showFrame(0);
  }
  function reply(j){
    const r=runs[scene],right=j===r[8];
    $('slStudy').querySelectorAll('[data-reply]').forEach((b,i)=>{
      on(b,i===j);b.classList.toggle('correct',i===j&&right);
    });
    $('slWhy').textContent=(right?'맞습니다. ':'다시 살펴보세요. ')+r[9];
  }
  function toggleRun(active){
    pause();inRun=active;
    lab.classList.toggle('slRunning',active);
    $('slMode').textContent=active?'구조 보기':'▶ 공정 재생';
    on($('slMode'),active);
    updateHelp();
    pick(scene);
    if(active&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)start();
    lab.scrollIntoView({block:'start'});
  }
  function updateHelp(){
    $('slHelp').textContent=inRun?'좌우로 돌려 보세요. 부품은 구조 보기에서 선택합니다.':
      engine?'좌우로 돌리거나 부품을 눌러 보세요.':'두 가지 그림에서 부품 이름을 눌러 보세요.';
    canvas.setAttribute('aria-label',inRun?'공정 재생 모형. 방향키로 돌리거나 더하기와 빼기로 확대·축소합니다.':'반도체 3D 모형. 방향키로 회전하고 더하기와 빼기로 크기를 조절합니다.');
  }
  time.addEventListener('input',()=>{pause();showFrame(+time.value/1000)});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  if('IntersectionObserver' in window)new IntersectionObserver(([v])=>{
    if(!v.isIntersecting)pause();
  }).observe(viewport);
  function draw(pointsNow){
    if(inRun)return;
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
    const ix=order.indexOf(scene);
    $('slNext').textContent=scene===3?(i===1&&!inRun?'HBM 안쪽 보기 ›':'처음부터 보기 ↺'):
      (scene===10?'심화 · ':'다음 · ')+lessons[order[ix+1]][0]+' ›';
    $('slPrev').hidden=ix===0;
    if(ix)$('slPrev').textContent='‹ '+lessons[order[ix-1]][0];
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
  function pick(i,update=false){
    pause();
    scene=i;
    const step=route.findIndex(r=>r[1].includes(i));
    const [title,views,flow]=route[step];
    $('slStage').textContent=(step+1)+' / 8　'+title;
    $('slFlow').textContent=i===2?'심화 · D램 여러 장 → 고대역폭 메모리':i===3?'심화 · GPU와 HBM → AI 패키지':flow;
    lab.querySelectorAll('[data-fab]').forEach((b,j)=>on(b,j===step));
    if($('slChoices').dataset.step!==String(step)){
      $('slChoices').dataset.step=step;
      $('slChoices').innerHTML=views.length===1?'':views.map(v=>
        `<button type="button" data-view="${v}">${v===10?'기본 구조':lessons[v][0]}</button>`).join('');
    }
    lab.querySelectorAll('[data-view]').forEach(b=>on(b,+b.dataset.view===i));
    const action=i===4?['좁게','넓게']:[1,2,3,10].includes(i)?['조립','분해']:['밀착','분리'];
    $('slJoin').textContent=action[0];$('slOpen').textContent=action[1];
    if(update&&location.hash!==hashes[i])history.replaceState(history.state,'',hashes[i]);
    points=null;focusPart(0);
    if(engine)engine.select(i,inRun);
    if(inRun)lessonRun();
    else {spacing(1);$('slStudy').replaceChildren()}
    $('slMore').disabled=$('slLess').disabled=false;
  }
  function fallback(){
    if(engine)engine.dispose();engine=null;
    lab.classList.remove('slLive');
    pause();updateHelp();
    if(inRun){
      $('slFilm').style.backgroundImage='url("fab-'+scene+'.webp")';
      showFrame(progress,failure);
    }else spacing(split);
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
    if(b.id==='slMode'||b.id==='slExit')toggleRun(!inRun);
    else if(b.id==='slPlay'){if(raf)pause();else start()}
    else if(b.id==='slSpeed'){
      speed=speed===1?2:speed===2?.5:1;
      b.textContent=speed+'배속';
    }
    else if(b.id==='slRewind'){pause();showFrame(0)}
    else if(d.frame!==undefined){pause();showFrame(Math.min(1,+d.frame/2),d.frame==='3')}
    else if(d.reply!==undefined){pause();reply(+d.reply)}
    else if(d.fab!==undefined)pick(route[+d.fab][1][0],true);
    else if(d.view!==undefined)pick(+d.view,true);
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
      const delta=b.id==='slPrev'||!inRun&&scene===3&&part===1?-1:1;
      pick(order[(order.indexOf(scene)+delta+order.length)%order.length],true);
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
    if(!drag.moved&&!inRun){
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
  const requested=hashes.indexOf(location.hash);
  pick(requested<0?4:requested);
  function gotoScene(){
    const next=hashes.indexOf(location.hash);
    if(next<0)return;
    pick(next);lab.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',gotoScene);
  if(requested>=0)lab.scrollIntoView({block:'start'});
  import('./silicon.js?v=3').then(({mount})=>{
    engine=mount(canvas,coords=>{
      if(!lab.classList.contains('slLive')){
        lab.classList.add('slLive');
        updateHelp();
      }
      draw(coords);
    },fallback);
    engine.select(scene,inRun);
    if(inRun)showFrame(progress,failure);else engine.split(split);
  }).catch(fallback);
})();
