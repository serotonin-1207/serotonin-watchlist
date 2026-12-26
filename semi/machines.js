// Cutaway teaching rigs. Coordinates are relative to the work surface.
// All movement is a pure function of timeline position, including reverse seeks.
export function machine(i,{body,group,plate,disk,anchor,material,skin,ni,black,cu,au,si,ceramic,pcb}){
  const pi=Math.PI,tau=pi*2;
  const blue=material(0x297eb2,.42),dark=material(0x243c57,.62),white=material(0xe0edf1,.32),
    teal=material(0x00ceb1,.25),hot=material(0xff6823,.26),light=material(0x75deff,.08),
    violet=material(0xaf74fc,.2),glass=material(0x65afc5,.64,.14);
  const ramp=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
  const lift=(t,a,b)=>{let v=ramp(t,a,b);return v*v*(3-2*v)};
  const node=(part,x=0,y=0,z=0,p=body)=>group(p,part,x,y,z);
  const [a,b,c,d]=[0,1,2,3].map(j=>node(j));
  const rod=(p,x,y,z,r,h,m,axis='y')=>{
    const v=disk(p,r,h,x,y,z,m);
    if(axis==='x')v.rotation.z=pi/2;
    if(axis==='z')v.rotation.x=pi/2;
    return v;
  };
  const bolts=(p,r,y,n=12)=>{for(let j=0;j<n;j++){
    const x=r*Math.sin(tau*j/n),z=r*Math.cos(tau*j/n);
    disk(p,.064,.045,x,y,z,black);disk(p,.036,.049,x,y,z,ni);
  }};
  const base=(p,w=6,h=-1.95,depth=3.6)=>{
    plate(p,w,.32,depth,0,h,0,dark,.09);
    plate(p,w-.06,.09,depth-.06,0,h+.205,0,ni);
    for(const x of [-1,1])for(const z of [-1,1]){
      disk(p,.2,.21,x*(w/2-.4),h-.26,z*(depth/2-.45),black);
      disk(p,.065,.04,x*(w/2-.3),h+.26,z*(depth/2-.3),black);
    }
    for(let j=0;j<5;j++)plate(p,.23,.06,.03,-w/2+.4+j*.32,h,depth/2,j===0?teal:ni);
  };
  function chuck(p,r,y){
    for(const [offset,h,radius,m] of [[-.58,.26,r*.82,dark],[-.35,.2,r,ni],[-.15,.2,r*.96,ceramic],[-.025,.05,r*.9,si]])
      disk(p,radius,h,0,y+offset,0,m);
    plate(p,.12,.1,.035,0,y-.34,r,teal);
  }
  const rail=(p,z,y,w)=>{plate(p,w,.21,.27,0,y,z,ni);plate(p,w,.05,.28,0,y,z,black)};
  const dots=(p,m,n=9)=>Array.from({length:n},()=>disk(p,.044,.095,0,0,0,m));
  // Multiwire saw, crystal axis parallel to the rollers. A kerf between each pair of slices.
  if(i===4){
    base(c,6.7,-1.74,4.6);
    for(const x of [-2.44,2.44]){
      plate(c,.65,.94,.42,x,-1.02,-1.81,blue);
      rod(c,x,-.48,-1.77,.35,.68,ni,'z');
    }
    const wheels=[-2.44,2.44].map(x=>{
      const w=node(2,x,-.48,0);
      rod(w,0,0,0,.48,3.1,dark,'z');rod(w,0,0,1.59,.4,.1,ni,'z');
      rod(w,0,0,1.68,.18,.12,black,'z');plate(w,.1,.22,.04,0,.28,1.65,teal);
      return w;
    });
    plate(c,.63,4.47,.26,0,.74,-2.12,ni);
    plate(a,1,.65,.33,0,1.83,-1.86,white);
    plate(a,1,.22,3.65,0,1.88,-.36,blue);
    disk(a,.27,.7,0,1.42,0,ni);
    plate(a,.96,.24,2.91,0,1,0,dark);
    for(let j=-6;j<=6;j++)rod(b,0,0,j*.22,.76,.185,j===6?glass:si,'z');
    const wires=[];
    for(let j=-6;j<6;j++){
      const z=(j+.5)*.22;
      plate(d,4.88,.019,.019,0,.012,z,au,.005);
      wires.push(plate(d,.17,.032,.026,0,.012,z,light));
    }
    anchor(0,a,0,1.8,0);anchor(1,b,.42,.32,1.4);anchor(2,wheels[0],0,0,1.66);anchor(3,d,1.66,0,1);
    return t=>{
      const f=lift(t,.08,.94);
      a.position.y=.87-1.765*f;b.position.y=a.position.y+.12;
      wheels.forEach(w=>w.rotation.z=-20*t);wires.forEach(o=>o.position.x=-2.3+4.6*((t*2)%1));
    };
  }
  // Vertical furnace, open front shows the quartz boat moving up inside the hot zone.
  if(i===5){
    base(c,4.4,-2.68,4);
    for(const x of [-1.68,1.68]){
      disk(a,.13,4.96,x,.04,-.67,ni);
      plate(a,.45,2.94,.72,x,1.04,-.67,white);
    }
    disk(a,1.84,.21,0,2.58,0,ni);bolts(a,1.5,2.71);
    const coils=[];
    for(let j=0;j<11;j++)for(let k=0;k<=12;k++){
      const ang=pi*k/12;
      const v=plate(a,.416,.13,.16,1.49*Math.cos(ang),-.26+j*.25,-1.49*Math.sin(ang),cu);
      v.rotation.y=ang-pi/2;coils.push(v);
    }
    for(const x of [-1,1])rod(b,x*1.23,1,.49,.065,2.94,glass);
    rod(b,1.31,2.23,-.15,.085,1.7,ni);
    const gas=dots(b,light);
    disk(c,1.15,.15,0,0,0,ceramic);
    for(const z of [-.65,.65])for(const x of [-.81,.81])disk(c,.052,2.17,x,1.09,z,glass);
    const wafers=Array.from({length:10},(_,j)=>disk(c,.99,.07,0,.21+j*.2,0,si));
    disk(d,.55,.1,0,-2.38,0,black);
    const piston=disk(d,.29,1,0,0,0,ni);
    anchor(0,a,-1.43,1.49,-.25);anchor(1,b,1.3,2.01,-.15);anchor(2,c,-.81,.82,.65);anchor(3,d,0,-2.25,0);
    return t=>{
      c.position.y=-2.07+2*lift(t,.02,.35)-2*lift(t,.76,1);
      piston.scale.y=2.27+c.position.y;piston.position.y=c.position.y-.075-piston.scale.y/2;
      coils.forEach(o=>o.material=t>.22&&t<.79?hot:cu);
      wafers.forEach((o,j)=>o.material=t>.44+j*.02?glass:si);
      gas.forEach((o,j)=>{o.visible=t>.34&&t<.77;o.position.set(1.12,2.28-2.4*((j/9+t*2)%1),.14)});
    };
  }
  if(i===6){
    base(c,6,-2.29,4.25);
    plate(a,1.5,4.42,.38,0,.17,-1.99,white);
    plate(a,1.71,.48,2.88,0,2.23,-.66,dark);
    const mask=node(0);
    plate(mask,2.3,.12,1.53,0,1.69,0,glass);
    for(let k=-5;k<=5;k++)plate(mask,.097,.04,1.25,k*.18,1.77,0,au);
    for(let j=0;j<5;j++){
      disk(b,.85-Math.abs(j-2)*.09,.31,0,1.23-.4*j,0,j%2?dark:ni);
      disk(b,.58,.1,0,1.03-.4*j,0,glass);
    }
    disk(b,.44,.23,0,-.65,0,black);
    for(const z of [-1.15,1.15])rail(c,z,-1.94,5.6);
    plate(a,.43,.25,.89,0,.7,-1.32,dark);
    const stage=node(2);
    plate(stage,3.62,.22,3.1,0,-1.72,0,blue);
    chuck(stage,1.58,-.9);
    plate(a,2.84,.11,.23,0,1.68,-.85,ni);
    for(const x of [-.59,.59])plate(a,.13,.3,.14,x,1.86,-.88,ni);
    const beam=plate(d,.04,.135,.66,0,-.832,0,violet);
    const tracks=Array.from({length:17},(_,k)=>plate(stage,.021,.012,.65,(k-8)*.03,-.893,0,au,.004));
    anchor(0,mask,-.7,1.75,0);anchor(1,b,.8,.7,0);anchor(2,stage,-.9,-1.56,.9);anchor(3,d,0,-.83,.29);
    return t=>{
      const v=lift(t,.1,.89);
      mask.position.x=1.92*v-.96;stage.position.x=.24-.48*v;
      beam.visible=t>.08&&t<.91;tracks.forEach((o,k)=>o.visible=v>=(k+.28)/17);
    };
  }
  if(i===0||i===7){
    const ald=i===7;
    disk(c,2.34,.38,0,-1.64,0,dark);disk(c,2.3,.16,0,-1.37,0,ni);bolts(c,2.1,-1.26,18);
    for(let k=0;k<17;k++){
      const ang=k*pi/16;
      plate(c,.42,2.49,.22,2.13*Math.cos(ang),-.045,-2.13*Math.sin(ang),k%4?ni:blue).rotation.y=ang-pi/2;
    }
    disk(b,2.31,.2,0,1.27,0,white);bolts(b,2.07,1.4);
    disk(b,1.84,.18,0,1.09,0,dark);
    for(const x of [-.94,.94]){
      disk(a,.1,.71,x,1.72,0,ni);plate(a,.6,.55,.51,x,2.04,0,ald&&x>0?cu:blue);
      disk(a,.16,.28,x,2.43,0,black);
    }
    chuck(c,1.8,-.57);
    disk(d,1.52,.07,0,-.536,0,ald?cu:ceramic);
    const film=ald?disk(d,1.5,.125,0,-.44,0,au):null;
    const strips=[];
    if(!ald)for(let j=-7;j<=7;j++){
      const h=Math.sqrt(1.32**2-(j*.17)**2)*2;
      strips.push(plate(d,.122,.12,h,j*.17,-.44,0,j%2?au:si,.009));
    }
    const gas=dots(b,light,36);
    const plasma=disk(a,1.51,.047,0,.62,0,violet);
    anchor(0,a,-.94,2.03,0);anchor(1,b,1.45,1.06,0);anchor(2,c,-1.49,-.75,.73);anchor(3,d,.68,-.48,.79);
    return t=>{
      const v=ramp(t,.08,.92),pulse=Math.floor(v*4);
      plasma.visible=!ald&&v>0&&v<1;
      gas.forEach((o,j)=>{
        const theta=j*2.4,r=.22+(j%8)*.16;
        o.material=ald&&pulse===2?hot:light;
        o.position.set(r*Math.cos(theta),.94-1.28*((v*4+j*.22)%1),r*Math.sin(theta));
        o.visible=v>0&&v<1&&(!ald||pulse%2===0);
      });
      if(film){film.scale.y=.01+.99*(lift(v,0,.25)+lift(v,.5,.75))/2;film.position.y=-.5+.0625*film.scale.y;film.material=v>=.65?teal:au}
      strips.forEach((o,k)=>{
        o.scale.y=k%2?1:1-.999*v;
        o.position.y=-.50+.06*o.scale.y;
        o.material=k%2?au:si;
      });
    };
  }
  if(i===8){
    base(c,7.5,-1.89,3.8);
    plate(a,1.26,1.81,1.48,-2.91,-.74,0,blue);
    rod(a,-2.9,.34,0,.65,1.4,dark,'x');
    for(let j=0;j<5;j++)rod(a,-3.4+j*.22,.34,0,.67,.072,cu,'x');
    rod(a,-2.13,.34,0,.38,.19,ni,'x');
    // Bend in the horizontal plane, with a resolving slit downstream.
    for(const y of [-.15,.84]){
      disk(b,1.02,.5,-.76,y,.15,ni);
      disk(b,.97,.29,-.76,y,.15,cu);
    }
    disk(b,.56,1.27,-.76,-1.02,.15,dark);
    for(const z of [-.18,.97])plate(c,.22,2.12,.85,.68,-.58,z,white);
    plate(c,.38,1.44,.39,1.23,-.9,.385,ni);
    rod(c,1.23,.34,.385,.56,.51,dark,'x');
    rod(c,1.51,.34,.385,.44,.07,au,'x');
    plate(d,.47,3.7,.42,3.22,.21,.38,white);
    const target=node(3);
    rod(target,2.81,0,.38,1.31,.31,ni,'x');rod(target,2.61,0,.38,1.19,.082,glass,'x');
    const beam=dots(c,teal,26);
    anchor(0,a,-2.8,.54,.58);anchor(1,b,-.65,1.1,.29);anchor(2,c,.69,-.26,.9);anchor(3,target,2.53,0,.69);
    return t=>{
      target.position.y=.34+.67*Math.sin(t*tau);
      beam.forEach((o,j)=>{
        const u=(t*2+j/26)%1;
        o.rotation.z=pi/2;o.visible=t>u*.33&&t<.85+.15*u;
        o.position.set(-2.04+4.55*u,.34,.38*lift(u,.08,.51));
      });
    };
  }
  if(i===9){
    base(c,6,-1.74,4.88);
    const platen=node(2);
    disk(platen,1.88,.78,0,-1.08,0,dark);disk(platen,2.23,.3,0,-.54,0,ni);
    disk(platen,2.21,.1,0,-.34,0,blue);
    for(let j=0;j<16;j++){
      const ang=j*tau/16;
      plate(platen,.024,.008,2,1.11*Math.sin(ang),-.288,1.11*Math.cos(ang),light,.002).rotation.y=ang;
    }
    plate(a,.45,3.8,.39,-1.17,.41,-2.20,white);
    plate(a,1.42,.39,2.65,-.86,2.13,-.92,dark);
    const head=node(0,-.74,0,.07);
    const spindle=disk(head,.33,1,0,1.1,0,ni);
    disk(head,1.1,.52,0,.07,0,white);bolts(head,.84,.35);
    disk(head,1.03,.1,0,-.24,0,cu);
    disk(b,.13,2.99,2.17,0,-1.58,ni);
    rod(b,1.51,1.46,-1.58,.13,1.55,ni,'x');
    rod(b,.82,1.46,-.91,.13,1.33,ni,'z');disk(b,.14,.41,.82,1.31,-.26,blue);
    const drops=dots(b,light);
    disk(d,.16,1.46,2.52,-.78,.68,ni);plate(d,1.34,.15,.31,1.92,.02,.68,dark);
    const dresser=disk(d,.45,.24,1.35,-.17,.68,au);
    const tick=plate(d,.07,.02,.16,1.35,-.04,.98,black);
    anchor(0,head,-.6,.3,.5);anchor(1,b,.82,1.24,-.26);anchor(2,c,-1.46,-.42,1.56);anchor(3,d,1.34,-.1,.95);
    return t=>{
      head.position.y=.51*(1-lift(t,.03,.24)+lift(t,.8,.98));
      spindle.scale.y=1.61-head.position.y;spindle.position.y=.33+spindle.scale.y/2;
      const v=lift(t,0,1);
      platen.rotation.y=14*v;head.rotation.y=22*v;dresser.rotation.y=-22*v;
      tick.position.set(1.35+.31*Math.sin(-22*v),-.04,.68+.31*Math.cos(-22*v));
      drops.forEach((o,j)=>{o.visible=t>.07&&t<.86;o.position.set(.82,1.05-1.27*((t*4+j/9)%1),-.26)});
    };
  }
  const probe=i===1,cut=i===10;
  base(c,6.45,-2,4.4);
  for(const x of [-2.72,2.72]){
    plate(a,.49,3.86,.76,x,.15,-1.35,white);
    plate(a,.18,3.81,.06,x,.15,-.95,ni);
  }
  plate(a,6.05,.78,.86,0,1.92,-1.32,white);
  for(const y of [1.72,2.11])rail(a,-.83,y,5.65);
  for(const z of [-1.1,1.1])rail(c,z,-1.65,4.82);
  if(probe){
    plate(a,2.28,.58,1.84,0,1.8,.17,dark);
    for(let j=-4;j<=4;j++)plate(a,.11,.35,.044,j*.22,1.8,1.14,black);
    disk(a,.8,.69,0,1.17,.19,ni);
    disk(b,1.47,.132,0,.762,.19,pcb);
    for(let j=0;j<18;j++){
      const ang=j*tau/18;
      plate(b,.045,.018,.81,.99*Math.sin(ang),.834,.19+.99*Math.cos(ang),au,.006).rotation.y=ang;
    }
    plate(b,.81,.28,.87,0,.56,.19,ceramic);
    for(let k=-2;k<=2;k++)for(let z of [-.18,.18])disk(b,.023,.42,k*.12,.21,z+.19,au);
    const stage=node(2,0,0,.19);
    chuck(stage,1.84,0);
    const tiles=[];
    for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)if(Math.hypot(j,k)<2.8)
      tiles.push(plate(stage,.563,.032,.56,j*.59,.016,k*.59,blue,.004));
    const post=disk(d,.68,1,0,-1,.19,ni);
    plate(d,3.65,.2,2.95,0,-1.44,.19,dark);
    anchor(0,a,-.87,1.73,.99);anchor(1,b,.93,.76,.91);anchor(2,stage,-.97,0,.89);anchor(3,d,.68,-1,.76);
    return t=>{
      stage.position.x=.59*(1-lift(t,.26,.4)-lift(t,.6,.74));
      const touch=[.01,.35,.69].map(s=>lift(t,s,s+.13)-lift(t,s+.18,s+.25));
      stage.position.y=-.032-.53*(1-Math.max(...touch));
      post.scale.y=.63+stage.position.y;post.position.y=-1.34+post.scale.y/2;
      tiles.forEach(o=>o.material=o.position.z===0&&t>.14+(o.position.x/.59+1)*.34?teal:blue);
    };
  }
  if(cut){
    const head=node(0);
    plate(head,.95,.98,.49,0,1.75,-.49,blue);
    plate(head,.56,1.38,.32,0,1.28,-.59,ni);
    const tool=node(1,0,0,0,head);plate(tool,.34,1.12,.21,0,.52,-.49,ni);
    plate(tool,2.28,.15,.18,0,.04,-.36,ni);
    rod(tool,0,0,-.34,.33,.6,dark,'z');
    const blade=rod(tool,0,0,0,.86,.044,ni,'z');
    rod(tool,0,0,.052,.46,.081,cu,'z');rod(tool,0,0,.14,.18,.12,black,'z');
    const pin=rod(tool,0,.33,.114,.045,.06,au,'z');
    for(const x of [-1.09,1.09]){
      rod(tool,x,.04,-.35,.07,.72,ni,'z');rod(tool,x,-.25,0,.07,.66,blue);
    }
    const water=dots(tool,light,10);
    plate(c,4,.22,2.98,0,-1.44,0,blue);chuck(c,2,-.62);
    for(let j=-3;j<=3;j++)for(let k=-3;k<=2;k++){
      if(Math.hypot(j,k+.5)>3.13)continue;
      plate(d,.446,.12,.442,j*.51,-.56,(k+.5)*.51,glass,.008);
    }
    const uncut=plate(d,3.51,.12,.07,0,-.56,0,glass,.003);
    anchor(0,head,-.32,1.71,-.31);anchor(1,tool,.6,.38,0);anchor(2,c,-1.41,-.93,.98);anchor(3,d,1.05,-.5,1.01);
    return t=>{
      const f=lift(t,.14,.86);
      head.position.x=-2.08+4.16*f;
      tool.position.y=.254+.8*(1-lift(t,.03,.14)+lift(t,.86,.99));
      blade.rotation.z=t*110;pin.position.set(.33*Math.cos(110*t),.33*Math.sin(110*t),.114);
      water.forEach((o,j)=>{o.visible=t>.09&&t<.89;const u=(j/5+t*9)%1;o.position.set((j<5?1:-1)*(1.09-u*.55),-.55-.18*u,.03)});
      const edge=Math.min(1.755,Math.max(-1.755,head.position.x+.32));
      uncut.scale.x=Math.max(.0001,(1.755-edge)/3.51);uncut.position.x=(edge+1.755)/2;
    };
  }
  // Starting with a die already held by vacuum. Release only after contact.
  const stack=i===2;
  plate(a,1.46,.95,.66,0,1.9,-.34,blue);
  plate(a,1.25,.68,1.14,0,1.84,.55,dark);
  const piston=disk(a,.28,1,0,1,.55,ni);
  plate(b,1.15,.3,1.12,0,.15,.55,ceramic);
  plate(b,1.02,.08,.99,0,-.04,.55,cu);
  plate(c,4.35,.24,3.25,0,-1.425,.23,blue);
  plate(c,4,.29,2.88,0,-1.16,.27,ni);
  plate(c,3.82,.12,2.68,0,-.953,.31,pcb);
  skin(c,3.8,2.64,-.891,'board');
  const levels=stack?4:0;
  for(let j=0;j<levels;j++){
    plate(c,1.47,.165,1.34,0,-.808+.205*j,.55,si);
    plate(c,1.4,.04,1.27,0,-.7055+.205*j,.55,au);
  }
  if(!stack)for(const x of [-1.28,1.28]){
    plate(c,.78,.38,1.24,x,-.7,.55,si);
    plate(c,.67,.03,1.16,x,-.493,.55,au);
  }
  plate(d,1.46,.166,1.34,0,-.163,.55,stack?si:glass);
  for(let k=-3;k<=3;k++)for(let j=-3;j<=3;j++)disk(d,.043,.045,k*.19,-.268,.55+j*.18,au);
  anchor(0,a,-.42,1.95,.85);anchor(1,b,.45,.1,.98);anchor(2,c,-1.32,-.95,1.51);anchor(3,d,.64,-.21,1.13);
  return t=>{
    const offset= -1.02*(1-lift(t,.02,.26)), height=-.89+levels*.205+.29;
    a.position.x=b.position.x=d.position.x=offset;
    d.position.y=.94+(height-.94)*lift(t,.27,.63);
    b.position.y=d.position.y+(.94-height)*lift(t,.78,.99);
    b.children[1].material=t>.55&&t<.79?hot:cu;
    piston.scale.y=1.2-b.position.y;piston.position.y=1.5-piston.scale.y/2;
  };
}
