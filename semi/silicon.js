import {machine} from './machines.js?v=1';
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
    if(kind==='polished'){
      const glint=c.createLinearGradient(70,90,920,920);
      ['#243452','#4d6788','#b7cde6','#edfbff','#7b97b1','#364d70','#223552','#4e718f','#b1d0e6']
        .forEach((v,i)=>glint.addColorStop(i/8,v));
      rect(0,0,n,n,glint);return;
    }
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
    tracks(metal,.378,cu);tracks(mask,.18,resist);
    anchor(0,mask,-1.795,.095,.94);anchor(1,metal,2.53,.02,1.85);
  }
  // The glints on the blank wafers are reflected studio light, not patterned dies.
  function disk(p,r,h,x,y,z,m){
    return mesh(p,shape('disc/'+r+'/'+h,()=>new T.CylinderGeometry(r,r,h,112)),m,x,y,z);
  }
  function blank(){
    const crystal=group(body,0,-1.47,0,0,-.15);
    const raw=material(0x788da2,.83,.42);
    function slice(parent,x,r,h,m){disk(parent,r,h,x,0,0,m).rotation.z=-Math.PI/2}
    slice(crystal,0,1.91,3.28,si);
    const cone=shape('tail',()=>new T.CylinderGeometry(1.91,.67,.66,112));
    mesh(crystal,cone,ni,-1.97,0,0).rotation.z=-Math.PI/2;
    slice(crystal,-2.38,.67,.18,black);
    for(let j=0;j<16;j++)slice(crystal,j*.201-1.60,1.913,.009,raw);
    anchor(0,crystal,-.87,1.41,1.23);
    const saw=group(body,1,.21,0,0,.15);
    for(let i=0;i<5;i++){
      slice(saw,i*.089,1.909,.076,raw);
      const wire=disk(saw,.016,4.58,i*.089+.045,0,1.84,au);
      wire.rotation.x=.12;
    }
    anchor(1,saw,.31,1.97,2.08);
    const cut=group(body,2,.693,0,0,1.12);
    slice(cut,0,1.91,.09,raw);anchor(2,cut,0,-1.27,1.35);
    const shiny=group(body,3,.85,0,0,2.92);
    slice(shiny,0,1.91,.083,ni);slice(shiny,.044,1.894,.009,material(0xe5f5ff,.3,.17,'polished'));
    plate(shiny,.1,.06,.17,0,-1.89,0,black,.01);
    anchor(3,shiny,.052,-.52,.4);
    // Separate slices along the crystal axis rather than vertically.
    for(const m of movers)m[3]='x';
  }
  function oxidation(){
    const base=group(body,3,0,-.34,0,-.95);
    disk(base,3.03,.39,0,0,0,si);disk(base,3.035,.028,0,-.127,0,ni);
    anchor(3,base,2.1,0,2.08);
    const film=group(body,2,0,-.055,0,-.28);
    disk(film,3.03,.18,0,0,0,oxide);disk(film,3.031,.016,0,.07,0,ceramic);
    anchor(2,film,-1.45,.09,2);
    const gas=group(body,0,0,.43,0,1.4);
    const atoms=[];
    for(const [x,z] of grid(4,3,1.03,1.13,0).map(([x,_,z])=>[x,z])){
      const y=.21*Math.sin(x+z);
      atoms.push([x-.105,y,z],[x+.098,y+.11,z]);
    }
    balls(gas,.147,atoms,material(0xe55b40,.23,.32));anchor(0,gas,-1.55,-.1,1.13);
    const heater=group(body,1,0,-.67,0,-1.07);
    disk(heater,3.29,.21,0,0,0,black);
    for(let j=0;j<3;j++)disk(heater,3.30,.045,0,-.08+j*.082,0,material(0xff7220,.25,.29));
    anchor(1,heater,3.28,0,-.29);
  }
  function photo(){
    const base=group(body,3,0,-.73,0,-.82);
    plate(base,5.96,.5,4.02,0,0,0,si);
    plate(base,5.93,.22,3.99,0,.36,0,oxide);
    plate(base,5.92,.21,3.98,0,.575,0,cu);
    anchor(3,base,2.23,.53,2);
    const patterned=group(body,2,0,.04,0,-.53);
    const mask=group(body,0,0,1.02,0,1.05);
    const light=group(body,1,0,.548,0,.24);
    const blue=material(0x57cfff,.15,.25);
    for(const m of [mask,patterned])tracks(m,m===mask?.09:.18,m===mask?black:resist);
    for(const s of [-1,1]){
      plate(mask,6.14,.16,.13,0,0,2*s,ni);
      plate(mask,.13,.16,4.03,3*s,0,0,ni);
    }
    // DUV positive resist. Thin rays mark exposed strips removed by development.
    for(let j=-3;j<=3;j++)for(const z of [-1.56,-.88,.72,1.6]){
      const x=j*.718;
      const line=plate(light,.027,.78,.027,x,0,z,blue,.006);
      movers.push([line,1,1.98,'scaleY']);
    }
    anchor(0,mask,-1.795,.06,.94);anchor(1,light,2.15,.22,.72);
    anchor(2,patterned,-1.8,.1,1.82);
  }
  function tracks(parent,h,m){
    for(let i=0;i<8;i++){
      const x=(i-3.5)*.718, offset=i%2?.16:-.16;
      plate(parent,.394,h,1.64,x,0,1.12,m);
      plate(parent,.394,h,1.64,x+offset,0,-1.12,m);
      const bar=plate(parent,.394,h,.74,x+offset/2,0,0,m);
      bar.rotation.y=-Math.atan(offset/.64);
    }
  }
  function coating(){
    const base=group(body,3,0,-.667,0,-.77);
    plate(base,5.6,.55,3.93,0,0,0,si);
    const ridge=group(body,2,0,-.031,0,-.77);
    const film=group(body,1,0,0,0,.1);
    for(let j=-2;j<=2;j++){
      const x=j*1.2;
      plate(ridge,.8,.73,3.93,x,0,0,si);
      plate(film,.98,.09,3.93,x,.38,0,oxide);
      for(const sign of [-1,1])plate(film,.09,.73,3.93,x+sign*.445,-.03,0,oxide);
      if(j!==2)plate(film,.24,.09,3.93,x+.6,-.35,0,oxide);
    }
    const gas=group(body,0,0,.77,0,1.04);
    const coords=grid(9,6,.57,.55,0).map(([x,y,z])=>[x,y+.23*Math.cos(x*5+z*4),z]);
    balls(gas,.089,coords,au);
    balls(gas,.071,coords.map(([x,y,z])=>[x+.086,y+.08,z]),ceramic);
    anchor(0,gas,-1.71,0,.82);anchor(1,film,2.28,.39,.61);
    anchor(2,ridge,-1.19,.02,1.96);anchor(3,base,1.72,-.03,1.96);
  }
  function implant(){
    const base=group(body,3,0,-.44,0,-.84);
    plate(base,5.73,.94,3.84,0,0,0,si);
    const mask=group(body,1,0,.207,0,-.02);
    const beam=group(body,0,0,.52,0,1.17);
    const regions=group(body,2,0,-.26,0,-.84);
    const doping=material(0x179e93,.18,.27);
    for(const x of [-2.38,0,2.38])plate(mask,.974,.35,3.84,x,0,0,resist);
    for(const x of [-1.19,1.19]){
      plate(regions,1.39,.39,.04,x,.095,1.918,doping);
      plate(regions,1.39,.025,3.84,x,.288,0,doping);
      const ions=grid(4,6,.31,.596,0).map(([a,y,z])=>[x+a,.23*Math.cos(8*z+5*a),z]);
      balls(beam,.068,ions,au);
      pins(beam,.016,.54,au,ions.map(([a,y,z])=>[a,y+.32,z]));
      balls(regions,.043,grid(7,1,.193,0,0).flatMap(([a])=>[[x+a,.17,1.94],[x+a+.03,.02,1.94]]));
    }
    anchor(0,beam,-1.35,.04,.89);anchor(1,mask,2.35,.17,.6);
    anchor(2,regions,-1.31,.1,1.94);anchor(3,base,1.76,-.37,1.926);
  }
  function wiring(){
    const base=group(body,3,0,-.705,0,-.9);
    plate(base,5.82,.41,3.87,0,0,0,si);
    skin(base,5.73,3.82,.206,'gpu');
    const lower=group(body,2,0,-.396,0,-.54);
    const vias=group(body,1,0,.009,0,.13);
    const upper=group(body,0,0,.41,0,.98);
    for(let j=-3;j<=3;j++)plate(lower,.4,.2,3.82,.8*j,0,0,cu);
    for(let j=-2;j<=2;j++)plate(upper,5.68,.207,.37,0,0,.74*j,cu);
    const pts=grid(7,5,.8,.74,0,(i,j)=>(i+j)%3===0||i===5&&j===3);
    pins(vias,.135,.607,au,pts);
    for(const [x,y,z] of pts)disk(upper,.123,.012,x,.105,z,au);
    anchor(0,upper,-1.96,.1,.74);anchor(1,vias,1.6,0,.74);
    anchor(2,lower,-1.61,.11,1.81);anchor(3,base,1.97,0,1.94);
  }
  function single(){
    const base=group(body,2,0,-.42,0,-.59);
    plate(base,5.96,.237,4.67,0,0,0,pcb,.055);skin(base,5.9,4.61,.12,'board');
    const solder=group(body,3,0,-.668,0,-1.25);
    balls(solder,.135,grid(17,13,.335,.35,0),ni);
    const die=group(body,1,0,-.038,0,.51);
    balls(die,.07,grid(15,11,.21,.21,-.188),au);
    plate(die,3.32,.25,2.52,0,0,0,black);skin(die,3.27,2.48,.126,'gpu');
    const cap=group(body,0,0,.213,0,1.66);
    plate(cap,4.62,.229,3.56,0,0,0,ni,.085);
    for(const s of [-1,1]){
      plate(cap,4.62,.41,.23,0,-.305,s*1.665,ni);
      plate(cap,.23,.41,3.12,s*2.195,-.305,0,ni);
    }
    anchor(0,cap,-1.08,.12,.57);anchor(1,die,1.17,.12,-.11);
    anchor(2,base,-1.52,.125,1.95);anchor(3,solder,1.69,0,2.1);
  }

  const specs=[[.53,.49,6.95],[.56,.42,6.78],[.49,.40,7.84],[.53,.47,7.45],
    [.57,.29,7.06],[.51,.43,7.03],[.48,.42,7.2],[.50,.45,6.8],[.49,.46,6.46],
    [.51,.48,6.84],[.51,.45,7.45]];
  function clearBody(){
    if(!body)return;
    body.traverse(m=>{if(m.isInstancedMesh)m.dispose()});
    scene.remove(body);
  }
  // Process playback uses the same model as the exploded view. Recompute every
  // transform from normalized time so scrubbing in either direction is reversible.
  let motion=null;
  function prepareMotion(i){
    const parts=id=>body.children.filter(o=>o.userData.part===id);
    const [a,b,c,d]=[0,1,2,3].map(id=>parts(id)[0]);
    const red=material(0xff374f,.1,.37);
    const mint=material(0x29f1ba,.2,.33);
    const interval=(t,l,r)=>Math.min(1,Math.max(0,(t-l)/(r-l)));
    const ease=(t,l,r)=>{const v=interval(t,l,r);return v*v*(3-2*v)};
    const grow=(obj,s)=>{obj.visible=s>0;obj.scale.y=Math.max(.0001,s)};
    const mark=(o,bad,ok)=>{o.material=bad?red:ok};
    if(i===4){
      // Wires move across the cylinder. The end slice separates before polishing.
      const wires=b.children.filter((_,k)=>k%2);
      const face=d.children[1],polish=face.material;
      const chip=plate(d,.028,.36,.36,.052,.25,1.61,red,.008);
      chip.rotation.x=.35;
      return (t,bad)=>{
        const cut=ease(t,.06,.43),move=ease(t,.43,.82);
        for(const wire of wires){
          wire.rotation.x=0;wire.position.z=2.08-4.16*cut;
          wire.visible=t<.51;
        }
        c.position.x=.693+move*.88;
        d.position.x=.85+move*2.77;
        face.material=t<.8?c.children[0].material:polish;
        chip.visible=bad;
      };
    }
    if(i===5){
      const patch=disk(c,.48,.02,-.78,.106,1,red);
      return (t,bad)=>{
        const s=ease(t,.19,.9);
        a.position.y=1.9-1.48*ease(t,.02,.75);
        a.scale.y=1-.93*ease(t,.59,.83);a.visible=t<.84;
        grow(c,s);c.position.y=-.145+.09*s;
        patch.visible=bad;
      };
    }
    if(i===6){
      const coating=plate(body,5.92,.182,3.98,0,.04,0,resist,.008);
      return (t,bad)=>{
        const developed=ease(t,.58,.89);
        grow(coating,1-developed);coating.position.y=-.051+.091*(1-developed);
        a.position.y=2.04;
        a.visible=t<.61;
        b.visible=t>.22&&t<.58;b.position.y=1.055;
        for(const ray of b.children)ray.scale.y=2.34;
        c.position.x=bad?.26:0;
        for(const bar of c.children)mark(bar,bad,resist);
      };
    }
    if(i===0){
      const copper=plate(body,5.92,.378,3.98,0,.131,0,cu,.008);
      const bridge=plate(body,.35,.34,.65,0,.111,1.59,red,.01);
      return (t,bad)=>{
        const left=1-ease(t,.1,.69);
        grow(copper,left);copper.position.y=-.058+.189*left;
        const mask=1-ease(t,.71,.94);
        grow(a,mask);a.position.y=.32+.09*mask;
        bridge.visible=bad;
      };
    }
    if(i===7){
      // Coat the top, sidewalls and bottom relative to their own contact planes.
      const surfaces=b.children.map(o=>[o,o.position.clone()]);
      return (t,bad)=>{
        const f=ease(t,.12,.94);
        a.position.y=1.83-1.29*ease(t,0,.8);a.visible=t<.85;
        a.scale.y=1-.99*ease(t,.58,.86);
        surfaces.forEach(([o,v])=>{
          const wall=v.y<0&&v.y>-.1;
          const axis=wall?'x':'y';
          const sign=wall?Math.sign(v.x-1.2*Math.round(v.x/1.2)):1;
          const defect=bad&&v.y<-.1;
          const ratio=defect?.15:f;
          o.scale[axis]=Math.max(.001,ratio);o.visible=ratio>0;
          o.position[axis]=v[axis]-.045*sign*(1-ratio);
          mark(o,defect,oxide);
        });
      };
    }
    if(i===8){
      return (t,bad)=>{
        const f=ease(t,.25,.87);
        a.position.y=1.97-1.96*ease(t,.06,.68);a.visible=t<.69;
        b.visible=t<.97;grow(b,1-ease(t,.79,.97));
        b.position.y=.032+.175*b.scale.y;
        const s=f*(bad?.24:1);
        grow(c,s);c.position.y=.028-.288*s;
        for(const o of c.children)if(!o.isInstancedMesh)mark(o,bad,material(0x179e93,.18,.27));
      };
    }
    if(i===9){
      // Show the exposed metal path with its surrounding dielectric omitted.
      const gap=disk(body,.185,.21,1.6,-.191,.74,red);
      const via=b.children[0];
      const missing=grid(7,5,.8,.74,0,(x,z)=>(x+z)%3===0||x===5&&z===3)
        .findIndex(([x,,z])=>x===1.6&&z===.74);
      const pose=new T.Matrix4();via.getMatrixAt(missing,pose);
      return (t,bad)=>{
        const h=ease(t,.24,.63);
        grow(b,h);b.position.y=-.296+.304*h;
        const width=ease(t,.62,.94);
        a.visible=width>0;a.scale.x=Math.max(.0001,width);a.position.x=-2.84*(1-width);
        gap.visible=bad;
        via.setMatrixAt(missing,bad?new T.Matrix4().makeScale(0,0,0):pose);
        via.instanceMatrix.needsUpdate=true;
      };
    }
    if(i===1){
      const results=group(body,3,0,-.63,0);
      const checks=grid(10,10,.44,.44,0,(x,z)=>(x-4.5)**2+(z-4.5)**2<23);
      for(const [x,,z] of checks)plate(results,.35,.02,.35,x,0,z,mint,.005);
      return (t,bad)=>{
        const lift=1-ease(t,.08,.42)+ease(t,.62,.92);
        a.position.y=.29+1.58*lift;b.position.y=.052+1.58*lift;
        c.position.y=-.158+1.58*lift;
        const n=checks.length*interval(t,.44,.78);
        results.children.forEach((o,j)=>{
          o.visible=j<n;
          mark(o,bad&&[17,34,41,47,56].includes(j),mint);
        });
      };
    }
    if(i===2){
      const layers=parts(0);
      return (t,bad)=>{
        for(const [j,o] of layers.entries()){
          const drop=ease(t,.04+.21*j,.33+.21*j);
          o.position.y=-.227+j*.407+(1-drop)*(.47+.43*j);
          o.position.x=bad&&j===3?.42:0;
          mark(o.children[0],bad&&j===3,si);
        }
      };
    }
    if(i===3){
      const stacks=parts(1);
      return (t,bad)=>{
        const link=.96*(1-ease(t,.53,.92));
        d.position.y=-.45;
        c.position.y=-.124+link;
        a.position.y=.217+link+.81*(1-ease(t,.04,.49));
        for(const [j,stack] of stacks.entries()){
          stack.position.y=.091+link+.81*(1-ease(t,.04,.49))+(bad&&j===5?.36:0);
          mark(stack.children[0],bad&&j===5,black);
        }
      };
    }
    // Single flip-chip package. Model the die attach before fitting the lid.
    const fault=plate(c,.32,.065,3.1,1.59,.155,0,red);
    return (t,bad)=>{
      const attach=ease(t,.09,.48),seal=ease(t,.55,.94);
      a.position.y=.214+1.83*(1-seal);
      b.position.y=-.043+1.05*(1-attach);
      b.rotation.z=bad?.13:0;
      if(bad)b.position.y+=.21;
      a.visible=!bad&&t>=.52;
      fault.visible=bad;
    };
  }
  let rig=false;
  function select(i,playback=false,equipment=false){
    clearBody();body=new T.Group();scene.add(body);index=i;markers=[];movers=[];
    rig=equipment;
    if(rig)motion=machine(i,{body,group,plate,disk,anchor,material,skin,ni,black,cu,au,si,ceramic,pcb});
    else {
    [circuit,probe,memory,pack,blank,oxidation,photo,coating,implant,wiring,single][i]();
    motion=playback?prepareMotion(i):null;
    }
    reset();
    if(motion)motion(0,false);
  }
  function reset(){
    [angle,pitch]=rig?[.39,index===9?.62:.37]:specs[index];zoom=1;spread=1;draw();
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
      if(!motion)for(const [o,start,lift,axis='y'] of movers){
        if(axis==='scaleY')o.scale.y=start+spread*lift;
        else o.position[axis]=start+spread*lift;
      }
      const h=(rig?7.45:specs[index][2])/zoom,w=h*width/height;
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
    let o=hits.find(h=>{for(let p=h.object;p;p=p.parent)if(!p.visible)return false;return true})?.object;
    while(o&&o.userData.part===undefined)o=o.parent;
    return o?.userData.part;
  }
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',onLoss,{once:true});
  return {select,reset,hit,split(v){spread=v;draw()},
    progress(v,bad=false){if(motion){motion(v,bad);draw()}},
    turn(dx,dy){angle-=dx;pitch=Math.min(1.38,Math.max(.09,pitch+dy));draw()},
    zoomBy(d){zoom=Math.max(.78,Math.min(1.75,zoom+d));draw();return zoom},
    dispose(){observer.disconnect();cancelAnimationFrame(raf);clearBody();
      canvas.removeEventListener('webglcontextlost',onLoss);
      for(const o of [...mats.values(),...geos.values(),...Object.values(textures),env])o.dispose();
      key.shadow.dispose();renderer.dispose();}
  };
}
