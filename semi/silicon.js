// Geometry in teaching units. Vertical gaps, contact counts and thicknesses are exaggerated.
// three-lite.js: ES module subset of three r180 and RoundedBoxGeometry, see three-LICENSE.txt.
import * as T from './three-lite.js';

function map(size,paint){
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');paint(ctx,size);
  const t=new T.CanvasTexture(canvas); t.colorSpace=T.SRGBColorSpace; t.anisotropy=4;
  return t;
}
function studio(){
  const t=map(512,(c,n)=>{
    const g=c.createLinearGradient(0,0,0,n);
    for(const [k,v] of [[0,'#90b0c8'],[.32,'#1d3954'],[.48,'#7ba6c4'],[.52,'#141e30'],[1,'#324c65']])g.addColorStop(k,v);
    c.fillStyle=g;c.fillRect(0,0,n,n);
    for(const [x,y,w,h,tone] of [[10,86,90,32,'white'],[130,70,50,154,'#a5deff'],[221,110,95,120,'#ffefd4'],[348,35,140,63,'#ffffff'],[362,205,8,82,'#fff']]){
      c.fillStyle=tone;c.fillRect(x,y,w,h);
    }
  });
  t.mapping=T.EquirectangularReflectionMapping; return t;
}
function surface(kind){
  let next=1743;
  function rnd(){next=(next*16807)%2147483647;return next/2147483647}
  return map(1024,(c,n)=>{
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    const board=kind==='board',gold=kind==='hbm';
    rect(0,0,n,n,board?'#095645':gold?'#643722':'#162941');
    if(board || kind==='bridge'){
      for(let i=0;i<500;i++){
        c.save();c.translate(512,512);c.rotate(i%4*Math.PI/2);
        const x=8*Math.floor(rnd()*120)-480,y=8*Math.floor(rnd()*56)-480;
        c.strokeStyle=i%7?'#4ab5a499':'#d8a65a';c.lineWidth=1.8;
        c.beginPath();c.moveTo(x,y);c.lineTo(x,y+50);c.lineTo(x+48,y+98);c.lineTo(x+48,y+220);c.stroke();
        rect(x-3,y-3,6,6,'#f4ca81');c.restore();
      }
      for(let i=0;i<4;i++){
        for(let x=38;x<990;x+=24){
          rect(x,20,12,24,'#efc577');rect(x,55,10,9,'#9d9566');
        }
        c.translate(n,0);c.rotate(Math.PI/2);
      }
      return;
    }
    if(kind==='wafer'){
      const step=52;
      for(let x=-8;x<n;x+=step)for(let y=-8;y<n;y+=step){
        const h=190+80*Math.sin((x+y)/233)+32*Math.cos(y/245);
        rect(x,y,50,50,'hsl('+h+',58%,43%)');
        for(let i=0;i<4;i++)for(let j=0;j<4;j++){
          rect(x+2+i*12,y+2+j*12,11,11,'hsla('+(h+55*rnd())+',65%,'+(20+45*rnd())+'%,.9)');
          rect(x+3+i*12,y+3+j*12,8,2,'#d2ecff77');
        }
        rect(x,y,50,1,'#ece0a3');
      }
      c.globalCompositeOperation='screen';
      const light=c.createLinearGradient(0,900,870,0);
      ['#08021b','#193e73','#93694b','#220f4f','#004953','#935a35','#18042e'].forEach((v,i)=>light.addColorStop(i/6,v));
      rect(0,0,n,n,light);return;
    }
    // Mirror repeated memory banks and regularly spaced compute tiles.
    const colors=gold?['#ff9242','#e67a30','#ffd894','#ffad54']:['#4195b7','#29cbd3','#599dcb','#90c5db','#83dfef'];
    for(let a=0;a<4;a++)for(let b=0;b<4;b++){
      const px=20+a*248,py=20+b*248;
      const color=colors[(a+b)%2+(gold?1:0)];
      rect(px,py,238,238,gold?'#341d16':'#071825');
      for(let k=0;k<4;k++)for(let j=0;j<4;j++){
        const x=px+5+k*57,y=py+5+j*57;
        rect(x,y,53,52,color);
        rect(x+3,y+2,39,46,'#09152988');
        for(let p=0;p<9;p++)rect(x+4,y+3+p*5,36,2,color);
        for(let p=0;p<4;p++)rect(x+44,y+2+p*12,7,8,'#1d2545a6');
      }
      rect(px,py,236,2,'#ecdebb');rect(px,py,2,236,'#fff6da');
      if(!gold){
        const start=px+(a<2?178:5);
        rect(start,py+1,55,235,'#0b3258');
        for(let j=0;j<26;j++)rect(start+4,py+6+8.7*j,47,6,j%2?'#195a7d':'#70b6ca');
      }
    }
    if(!gold)for(const y of [7,482,965]){
      rect(18,y,990,52,'#031e3a');
      for(let i=0;i<38;i++){
        rect(21+i*26,y+3,23,46,i%2?'#406e95':'#9eacc2');
        for(let j=0;j<8;j++)rect(22+i*26,y+5+j*5,21,3,'#193854');
      }
    }
    for(let i=0;i<7;i++)rect(490+i*6,0,4,n,i%3?'#eac28a':'#102031');
    const glint=c.createLinearGradient(0,0,n,n);
    ['#fff1','#0f0f2322','#d6ffff70','#8258ff35','#09033544'].forEach((v,i)=>glint.addColorStop(i/4,v));
    rect(0,0,n,n,glint);
  });
}
export function mount(canvas,report,onLoss){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)throw new Error('no WebGL 2');
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-4,4,3,-3,.1,80);
  const env=studio();scene.environment=env;scene.environmentIntensity=1.65;
  const key=new T.DirectionalLight(0xfff5e1,2.65);
  key.position.set(-4,9,5);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.2,far:24});
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0003;key.shadow.normalBias=.008;
  const edge=new T.DirectionalLight(0x9bdcff,3.8);edge.position.set(1,4,-6);
  const fill=new T.DirectionalLight(0xc9eaff,1.4);fill.position.set(4,1,3);
  scene.add(key,edge,fill,new T.HemisphereLight(0xd8e9ff,0x939ebd,.7));
  let body,markers,movers,angle,pitch,zoom,spread,index,raf=0;
  const textures={},mats=new Map(),geos=new Map();
  const material=(color,metal=.65,roughness=.29,kind='')=>{
    const id=[color,metal,roughness,kind].join('/');
    if(!mats.has(id)){
      const args={color,metalness:metal,roughness};
      if(kind){
        args.map=textures[kind]??=surface(kind);
        args.bumpMap=args.map;args.bumpScale=.012;
      }
      mats.set(id,new T.MeshStandardMaterial(args));
    }return mats.get(id);
  };
  const au=material(0xfdb348,.83,.23),cu=material(0xf18e55,.8,.25),ni=material(0xced8de,.93,.25),
    si=material(0x425674,.76,.21),black=material(0x162431,.5,.31),pcb=material(0x136854,.4,.34),
    ceramic=material(0xeee8d8,.09,.4),oxide=material(0x3587a5,.32,.35),resist=material(0x9d54a1,.23,.28);
  function group(parent,part,x,y,z,lift=0){
    const o=new T.Group();parent.add(o);o.userData.part=part;o.position.set(x,y,z);
    if(lift)movers.push([o,y,lift]);return o;
  }
  function shape(id,fn){if(!geos.has(id))geos.set(id,fn());return geos.get(id)}
  function mesh(parent,geometry,mat,x,y,z){
    const m=new T.Mesh(geometry,mat); m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function plate(p,w,h,d,x,y,z,m,r=.025){
    const g=shape([w,h,d,r].join(','),()=>new T.RoundedBoxGeometry(w,h,d,1,r));
    return mesh(p,g,m,x,y,z);
  }
  function skin(p,w,d,y,kind){
    const m=mesh(p,shape('p'+w+'/'+d,()=>new T.PlaneGeometry(w,d)),material(0xffffff,.43,.19,kind),0,y,0);
    m.rotation.x=-Math.PI/2;m.castShadow=false;
  }
  function batch(p,g,mat,coords){
    const inst=new T.InstancedMesh(g,mat,coords.length);
    const mx=new T.Matrix4();
    coords.forEach(([x,y,z],i)=>inst.setMatrixAt(i,mx.makeTranslation(x,y,z)));
    inst.instanceMatrix.needsUpdate=true;inst.receiveShadow=true;p.add(inst);
  }
  function grid(n,m,s,t,y,keep=()=>true){
    const pts=[];
    for(let x=0;x<n;x++)for(let z=0;z<m;z++)if(keep(x,z))pts.push([(x-(n-1)/2)*s,y,(z-(m-1)/2)*t]);
    return pts;
  }
  function balls(p,r,coords,mat=au){batch(p,shape('b'+r,()=>new T.SphereGeometry(r,10,7)),mat,coords)}
  function strips(p,w,h,d,mat,coords){batch(p,shape('s'+[w,h,d].join(','),()=>new T.BoxGeometry(w,h,d)),mat,coords)}
  function pins(p,r,h,m,coords){batch(p,shape('pin'+r+'/'+h,()=>new T.CylinderGeometry(r,r,h,12)),m,coords)}
  function anchor(part,p,x,y,z){markers[part]=[p,new T.Vector3(x,y,z)]}
  function pack(){
    const base=group(body,3,0,-.45,0,-.97);
    plate(base,6.65,.26,5.12,0,0,0,pcb,.06);
    skin(base,6.56,5.03,.132,'board');
    plate(base,6.62,.024,5.1,0,-.035,0,cu,.008);
    balls(base,.088,grid(30,23,.212,.21,-.203),ni);
    for(const side of [-1,1]){
      const pts=grid(26,1,.229,0,.19,(i)=>i%7!==0).map(([x,y])=>[x,y,side*2.305]);
      strips(base,.132,.092,.223,black,pts);
      for(const d of [-1,1])strips(base,.135,.097,.05,ni,pts.map(([x,y,z])=>[x,y,z+d*.087]));
    }
    anchor(3,base,1.8,.15,2.28);
    const link=group(body,2,0,-.125,0,-.13);
    plate(link,5.7,.16,4.11,0,0,0,si);skin(link,5.65,4.06,.082,'bridge');
    balls(link,.06,grid(32,23,.175,.173,-.136));
    anchor(2,link,-1.4,.08,1.95);
    const gpu=group(body,0,0,.216,0,1.0);
    plate(gpu,2.48,.34,3.43,0,0,0,black);
    plate(gpu,2.47,.03,3.42,0,.17,0,ni);skin(gpu,2.41,3.36,.187,'gpu');
    balls(gpu,.046,grid(16,20,.147,.16,-.215),cu);
    anchor(0,gpu,-.72,.19,.27);
    for(const side of [-1,1])for(const row of [-1,0,1]){
      const ram=group(body,1,side*1.993,.09,row*1.23,1);
      plate(ram,1.21,.09,1.1,0,0,0,black);balls(ram,.046,grid(8,7,.142,.143,-.09),cu);
      for(let i=0;i<8;i++){
        plate(ram,1.14,.064,1.05,0,.083+i*.072,0,si,.008);
        plate(ram,1.113,.009,1.025,0,.047+i*.072,0,au,.002);
      }
      skin(ram,1.115,1.025,.621,'hbm');
      if(side===1&&row===0)anchor(1,ram,.06,.635,0);
    }
  }
  function memory(){
    const p=group(body,3,0,-.67,0,-1.48);
    plate(p,4.95,.32,3.86,0,0,0,black);
    skin(p,4.88,3.8,.163,'bridge');
    balls(p,.076,grid(25,19,.19,.19,-.23),au);
    anchor(3,p,.91,.16,1.8);
    const points=grid(22,15,.19,.198,0,(i,j)=>i<2||i>=20||j<2||j>=13||i===10||i===11);
    for(let i=0;i<4;i++){
      const die=group(body,0,0,-.241+i*.398,0,-.97+.8*i);
      plate(die,4.32,.24,3.08,0,0,0,si,.022);
      plate(die,4.33,.026,3.09,0,-.093,0,ni,.005);
      skin(die,4.27,3.04,.123,'hbm');
      const vias=group(die,1,0,0,0);
      pins(vias,.047,.254,cu,points);
      // Exposed copper columns in a section along the front edge.
      pins(vias,.047,.252,cu,grid(18,1,.208,0,0).map(([x,y])=>[x,y,1.532]));
      const bumps=group(die,2,0,-.202,0);
      balls(bumps,.078,points,au);
      if(i===3)anchor(0,die,-.9,.13,-.37);
      if(i===2)anchor(1,vias,1.33,.02,1.53);
      if(i===1)anchor(2,bumps,-1.81,0,1.39);
    }
  }
  function probe(){
    const base=group(body,3,0,-.65,0,-.98);
    const circle=(r,h)=>shape('disk'+r+h,()=>new T.CylinderGeometry(r,r,h,128));
    mesh(base,circle(3.36,.29),ni,0,-.235,0);
    mesh(base,circle(3.36,.056),black,0,-.29,0);
    mesh(base,circle(3.25,.085),si,0,-.046,0);
    const top=mesh(base,shape('wafer',()=>new T.CylinderGeometry(3.24,3.24,.016,160)),material(0xffffff,.46,.22,'wafer'),0,0,0);
    top.castShadow=false;anchor(3,base,.96,.05,2.35);
    const card=group(body,0,-.35,.29,-.24,1.68);
    mesh(card,circle(2.32,.19),pcb,0,0,0);
    mesh(card,shape('card',()=>new T.CylinderGeometry(2.29,2.29,.008,128)),material(0xffffff,.55,.28,'board'),0,.096,0);
    mesh(card,circle(1.26,.11),ni,0,.147,0);
    mesh(card,circle(1.17,.13),black,0,.158,0);
    balls(card,.045,grid(13,13,.124,.124,.23),au);
    for(let j=0;j<2;j++){
      const pad=Array.from({length:88},(_,i)=>{const r=2.15-j*.23;return [r*Math.cos(i*.0714),.122,r*Math.sin(i*.0714)]});
      pins(card,.055,.052,au,pad);
    }
    anchor(0,card,-1,.15,.5);
    const slab=group(body,1,-.35,.052,-.24,.60);
    plate(slab,2.64,.23,2.05,0,0,0,ceramic);skin(slab,2.56,1.98,.117,'bridge');
    balls(slab,.032,grid(20,14,.123,.134,.13));
    anchor(1,slab,1.24,0,.86);
    const needles=group(body,2,-.35,-.158,-.24,.05);
    plate(needles,1.95,.09,1.39,0,0,0,si);
    const pts=grid(15,9,.12,.14,-.26);
    pins(needles,.025,.45,au,pts);
    anchor(2,needles,-.77,-.28,.51);
  }
  function circuit(){
    const base=group(body,3,0,-.68,0,-.76);
    plate(base,5.96,.53,4.02,0,0,0,si,.043);
    plate(base,5.97,.034,4.03,0,-.19,0,ni,.014);
    anchor(3,base,1.95,-.03,2.0);
    const layer=group(body,2,0,-.236,0,-.22);
    plate(layer,5.93,.35,3.99,0,0,0,oxide);
    plate(layer,5.94,.045,4,0,.155,0,ceramic,.008);
    anchor(2,layer,-1.96,0,2);
    const metal=group(body,1,0,.131,0,.34);
    const mask=group(body,0,0,.412,0,.98);
    // A patterned resist over metal lines left after etching.
    for(let i=0;i<8;i++){
      const x=(i-3.5)*.718, offset=i%2?.16:-.16;
      for(const [p,h,m] of [[metal,.378,cu],[mask,.18,resist]]){
        plate(p,.394,h,1.64,x,0,1.12,m);
        plate(p,.394,h,1.64,x+offset,0,-1.12,m);
        const bar=plate(p,.394,h,.74,x+offset/2,0,0,m);
        bar.rotation.y=-Math.atan(offset/.64);
      }
    }
    anchor(0,mask,-1.795,.095,.94);anchor(1,metal,2.53,.02,1.85);
  }
  const specs=[[.53,.49,6.95],[.56,.42,6.78],[.49,.40,7.84],[.53,.47,7.45]];
  function clearBody(){
    if(!body)return;
    body.traverse(m=>{if(m.isInstancedMesh)m.dispose()});
    scene.remove(body);
  }
  function select(i){
    clearBody();body=new T.Group();scene.add(body);index=i;markers=[];movers=[];
    [circuit,probe,memory,pack][i]();
    reset();
  }
  function reset(){
    [angle,pitch]=specs[index];zoom=1;spread=1;draw();
  }
  function draw(){
    if(raf)return;
    raf=requestAnimationFrame(()=>{
      raf=0;
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height)return;
      const ratio=Math.min(2,devicePixelRatio,1600/width);
      if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio))
        renderer.setSize(width*ratio,height*ratio,false);
      for(const [o,y,lift] of movers)o.position.y=y+spread*lift;
      const h=specs[index][2]/zoom,w=h*width/height;
      Object.assign(cam,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
      cam.position.set(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch)).multiplyScalar(14);
      cam.lookAt(0,0,0);cam.updateProjectionMatrix();
      renderer.render(scene,cam);
      report(markers.map(([p,v])=>{
        const q=p.localToWorld(v.clone()).project(cam);
        return [(q.x+1)*50,(1-q.y)*50];
      }));
    });
  }
  function hit(x,y){
    const ray=new T.Raycaster(); ray.setFromCamera({x:2*x-1,y:1-2*y},cam);
    const hits=ray.intersectObject(body,true);
    let o=hits[0]?.object;
    while(o&&o.userData.part===undefined)o=o.parent;
    return o?.userData.part;
  }
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',onLoss,{once:true});
  return {select,reset,hit,split(v){spread=v;draw()},
    turn(dx,dy){angle-=dx;pitch=Math.min(1.38,Math.max(.09,pitch+dy));draw()},
    zoomBy(d){zoom=Math.max(.78,Math.min(1.75,zoom+d));draw();return zoom},
    dispose(){observer.disconnect();cancelAnimationFrame(raf);clearBody();
      canvas.removeEventListener('webglcontextlost',onLoss);
      for(const o of [...mats.values(),...geos.values(),...Object.values(textures),env])o.dispose();
      key.shadow.dispose();renderer.dispose();}
  };
}
