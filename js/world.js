import * as THREE from 'three';

const mat = (color, rough=.82, metal=0) => new THREE.MeshStandardMaterial({ color, roughness:rough, metalness:metal });
const box = (w,h,d,color,x=0,y=0,z=0,rough=.82) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(color,rough));
  m.position.set(x,y,z); m.castShadow = true; m.receiveShadow = true; return m;
};
const cyl = (rt,rb,h,color,x=0,y=0,z=0,seg=18) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg), mat(color,.78));
  m.position.set(x,y,z); m.castShadow = true; m.receiveShadow = true; return m;
};
const sph = (r,color,x=0,y=0,z=0,sx=1,sy=1,sz=1) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r,20,14), mat(color,.9));
  m.position.set(x,y,z); m.scale.set(sx,sy,sz); m.castShadow = true; m.receiveShadow = true; return m;
};

function textSprite(text, { size=64, color='#fff7e8', bg='rgba(20,14,10,.88)', pad=22 } = {}) {
  const c = document.createElement('canvas'); const ctx = c.getContext('2d');
  ctx.font = `900 ${size}px system-ui,sans-serif`;
  c.width = Math.ceil(ctx.measureText(text).width) + pad*2; c.height = size + pad*1.5;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(2,2,c.width-4,c.height-4,24); g.fill();
  g.strokeStyle = 'rgba(255,210,138,.8)'; g.lineWidth = 4; g.stroke();
  g.font = `900 ${size}px system-ui,sans-serif`; g.fillStyle = color; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(text, c.width/2, c.height/2+2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthWrite:false }));
  sp.scale.set(c.width/150, c.height/150, 1);
  return sp;
}

function makeSign() {
  const c = document.createElement('canvas'); c.width=1400; c.height=300;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0,0,0,300); grad.addColorStop(0,'#2a1a12'); grad.addColorStop(1,'#120d0b');
  g.fillStyle=grad; g.fillRect(0,0,1400,300);
  g.strokeStyle='#d8a84e'; g.lineWidth=8; g.strokeRect(18,18,1364,264);
  g.fillStyle='#c6281c'; g.beginPath(); g.roundRect(70,58,184,184,24); g.fill();
  g.strokeStyle='#ffd28a'; g.lineWidth=6; g.stroke();
  g.fillStyle='#ffe9c4'; g.font='900 128px serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('炭',162,156);
  g.textAlign='left'; g.fillStyle='#fff3d6'; g.font='900 118px Georgia,serif'; g.fillText('SUMI YAKINIKU',300,128);
  g.fillStyle='#ffcf87'; g.font='700 44px system-ui,sans-serif'; g.fillText('THAN HỒNG · THỊT NGON · CHIỀNG SINH',306,222);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy=8;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(15,3.2,.35), [
    mat(0x1c130e),mat(0x1c130e),mat(0x1c130e),mat(0x1c130e),
    new THREE.MeshStandardMaterial({ map:tex, roughness:.55, emissive:0x442200, emissiveIntensity:.35 }),
    mat(0x1c130e)
  ]);
  sign.position.set(0,6.1,4.35); sign.castShadow=true;
  return sign;
}

function makeTable(id,x,z) {
  const group = new THREE.Group(); group.position.set(x,0,z);
  const top = box(2.5,.18,1.7,0x6b4226,0,.82,0,.62); group.add(top);
  group.add(box(2.3,.1,1.5,0x8a5a33,0,.94,0,.55));
  [[-1.05,-.65],[1.05,-.65],[-1.05,.65],[1.05,.65]].forEach(([lx,lz])=>group.add(box(.14,.82,.14,0x2c2119,lx,.41,lz)));
  const grill = cyl(.52,.58,.22,0x24262b,0,1.08,0,28); group.add(grill);
  const coals = cyl(.43,.43,.06,0xff5a1f,0,1.21,0,28);
  coals.material = new THREE.MeshStandardMaterial({ color:0xff5a1f, emissive:0xff3800, emissiveIntensity:1.5, roughness:.9 });
  group.add(coals);
  for(let i=-2;i<=2;i++) group.add(box(.92,.025,.035,0xb9c0c7,0,1.27,i*.17,.35));
  const light = { intensity: 0 }; // emissive coals + scene warm light; no per-table point light (mobile perf)
  const seats=[];
  [[-1.75,0,Math.PI/2],[1.75,0,-Math.PI/2],[0,-1.35,0],[0,1.35,Math.PI]].forEach(([sx,sz,ry])=>{
    const chair=new THREE.Group(); chair.position.set(sx,0,sz); chair.rotation.y=ry;
    chair.add(box(.72,.12,.68,0x3a2b20,0,.48,0));
    chair.add(box(.72,.78,.11,0x4a3524,0,.9,-.31));
    [[-.28,-.25],[.28,-.25],[-.28,.25],[.28,.25]].forEach(([lx,lz])=>chair.add(box(.09,.48,.09,0x211812,lx,.24,lz)));
    group.add(chair);
    seats.push(new THREE.Vector3(x+sx,0,z+sz));
  });
  const label=textSprite(`Bàn ${id}`,{size:42,pad:16}); label.position.set(0,2.15,0); label.scale.multiplyScalar(1.05); group.add(label);
  return { id, pos:new THREE.Vector3(x,0,z), seats, group, light, coals, state:'empty', customer:null, order:null, timer:0, patience:100 };
}

function makeTree(x,z,s=1) {
  const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(s);
  g.add(cyl(.18,.3,2.4,0x4a3220,0,1.2,0));
  [[0,3.3,0,1.45],[-.85,2.8,.2,1],[.85,2.9,-.15,1.05],[0,4.15,-.2,1.05]].forEach(([x,y,z,r],i)=>
    g.add(sph(r,[0x1e5638,0x276844,0x17452f,0x2f7a4c][i],x,y,z,1,.86,1)));
  return g;
}

function makeLantern(x,y,z,color=0xd83a26) {
  const g=new THREE.Group(); g.position.set(x,y,z);
  const body=sph(.34,color,0,0,0,.82,1.05,.82);
  body.material=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.75,roughness:.65});
  g.add(body); g.add(cyl(.16,.16,.08,0xd8a84e,0,.38,0)); g.add(cyl(.16,.16,.08,0xd8a84e,0,-.38,0));
  // Emissive only: many point lights would tank mobile GPUs. Scene-level warm lights do the illumination.
  return g;
}

function makeMotorbike(x,z,ry,color) {
  const g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry;
  const wheel=(wx)=>{const w=new THREE.Mesh(new THREE.TorusGeometry(.34,.09,10,24),mat(0x15171c,.9));w.position.set(wx,.36,0);w.castShadow=true;return w;};
  g.add(wheel(-.72),wheel(.72));
  const body=box(1.25,.34,.42,color,0,.72,0,.45); body.rotation.z=.06; g.add(body);
  g.add(box(.72,.16,.46,0x1c1c20,-.22,.98,0));
  const stem=cyl(.045,.045,.85,0x333943,.62,.95,0,10); stem.rotation.z=-.35; g.add(stem);
  g.add(box(.08,.08,.72,0x22262e,.82,1.32,0));
  const lamp=sph(.13,0xffe6a3,.86,.92,0); lamp.material.emissive=new THREE.Color(0xffc45e); lamp.material.emissiveIntensity=1.4; g.add(lamp);
  return g;
}

export function buildWorld(scene) {
  const world=new THREE.Group(); scene.add(world);
  // Ground: street, pavement, restaurant floor
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(90,70),mat(0x27351f,1));
  ground.rotation.x=-Math.PI/2; ground.position.set(0,-.03,4); ground.receiveShadow=true; world.add(ground);
  const road=box(64,.06,9,0x2b2f36,0,.01,15.5,1); world.add(road);
  for(let x=-28;x<=28;x+=4) world.add(box(2,.025,.22,0xd8d2b8,x,.06,15.5,1));
  world.add(box(34,.12,7,0x8a7a68,0,.05,8.2,1)); // pavement
  const floor=box(23,.16,13,0x7a5230,0,.08,-1.6,.72); world.add(floor);
  for(let x=-10.5;x<=10.5;x+=1.5) world.add(box(.045,.018,12.6,0x5d3d24,x,.17,-1.6,1));
  // Back + side walls, open front (dollhouse view)
  world.add(box(23,5.4,.45,0xe8dcc4,0,2.7,-8.1,.9));
  world.add(box(.45,5.4,13,0xdcc9a8,-11.4,2.7,-1.6,.9));
  world.add(box(.45,5.4,13,0xdcc9a8,11.4,2.7,-1.6,.9));
  for(let x=-9;x<=9;x+=4.5){
    world.add(box(2.6,2.5,.12,0x3b2b20,x,3.15,-7.82));
    const win=box(2.25,2.15,.06,0xffc978,x,3.15,-7.74,.35);
    win.material=new THREE.MeshStandardMaterial({color:0xffc978,emissive:0xff9a3d,emissiveIntensity:.55,roughness:.35});
    world.add(win);
    world.add(box(.09,2.15,.08,0x3b2b20,x,3.15,-7.68));
    world.add(box(2.25,.09,.08,0x3b2b20,x,3.15,-7.68));
  }
  // Roof + front pillars + sign
  const roof=box(25,.35,15,0x4a2b1e,0,5.75,-1.6,.85); roof.rotation.x=.035; world.add(roof);
  for(let x=-11;x<=11;x+=2.2) world.add(box(.18,.18,14.6,0x2c1c12,x,5.48,-1.6));
  [-11,-5.5,0,5.5,11].forEach(x=>world.add(box(.42,5.5,.42,0x3a2718,x,2.75,4.15)));
  world.add(makeSign());
  // Counter + kitchen
  const counter=new THREE.Group(); counter.position.set(-5.2,0,-6.4);
  counter.add(box(7.4,1.15,1.15,0x4a3120,0,.58,0,.65));
  counter.add(box(7.7,.16,1.35,0x9a6a3c,0,1.22,0,.5));
  for(let i=0;i<5;i++){ const stool=cyl(.34,.38,.72,0x8a3324,-2.8+i*1.4,.36,1.15,18); counter.add(stool); }
  world.add(counter);
  const kitchen=new THREE.Group(); kitchen.position.set(5.6,0,-6.55);
  kitchen.add(box(8.6,1.05,1.25,0xb9c0c7,0,.53,0,.38));
  kitchen.add(box(8.9,.14,1.45,0x6f7882,0,1.12,0,.3));
  for(let i=0;i<4;i++){ kitchen.add(cyl(.42,.42,.1,0x24262b,-3+i*2,1.24,0,24)); }
  const hood=box(7.6,.5,1.7,0x59636e,0,3.35,0,.4); kitchen.add(hood);
  kitchen.add(cyl(.42,.42,1.8,0x59636e,0,4.35,0,18));
  world.add(kitchen);
  const kitchenLabel=textSprite('BẾP SUMI',{size:58}); kitchenLabel.position.set(5.6,2.45,-6.2); world.add(kitchenLabel);
  const counterLabel=textSprite('QUẦY THU NGÂN',{size:54}); counterLabel.position.set(-5.2,2.25,-6.1); world.add(counterLabel);
  // Cold storage / inspection points
  const fridge=box(2.2,3.2,1.2,0xc7d2d8,10,1.6,-6.9,.35); world.add(fridge);
  world.add(box(.08,2.5,.08,0x59636e,10,1.6,-6.25));
  const fridgeLabel=textSprite('KHO LẠNH',{size:40}); fridgeLabel.position.set(10,3.65,-6.7); world.add(fridgeLabel);
  // Tables
  const tables=[];
  [[-7.2,-2.6],[0,-2.6],[7.2,-2.6],[-7.2,1.6],[0,1.6],[7.2,1.6]].forEach(([x,z],i)=>{
    const t=makeTable(i+1,x,z); tables.push(t); world.add(t.group);
  });
  // Lanterns + string lights
  [-9,-4.5,0,4.5,9].forEach((x,i)=>world.add(makeLantern(x,4.35,4.7,i%2?0xe07b2a:0xd83a26)));
  const bulbGeo=new THREE.SphereGeometry(.09,10,8);
  const bulbMat=new THREE.MeshStandardMaterial({color:0xffd28a,emissive:0xffb84d,emissiveIntensity:2});
  for(let i=0;i<=28;i++){
    const x=-13+i*(26/28), y=4.9-Math.sin(i/28*Math.PI)*.55;
    const b=new THREE.Mesh(bulbGeo,bulbMat); b.position.set(x,y,7.4); world.add(b);
  }
  // Street dressing: neighbouring houses, trees, bikes, mountains
  const house=(x,z,w,h,color,roofColor)=>{
    const g=new THREE.Group(); g.position.set(x,0,z);
    g.add(box(w,h,7,color,0,h/2,0,.95));
    const r=box(w+1,.35,8,roofColor,0,h+.35,0,.9); r.rotation.z=.02; g.add(r);
    for(let i=-1;i<=1;i++){ const win=box(1.25,1.45,.1,0xffc978,i*w/3.4,h*.58,3.56,.4); win.material=new THREE.MeshStandardMaterial({color:0xffc978,emissive:0xff9a3d,emissiveIntensity:.5}); g.add(win); }
    return g;
  };
  world.add(house(-19,2,10,6.5,0xcbb59a,0x5d3a28));
  world.add(house(19,1,11,7.5,0xb8c4c9,0x37424e));
  world.add(house(-18,-7,9,5.5,0xd8c49a,0x6b4226));
  world.add(house(18,-8,9,6,0xc9a98e,0x4a2b1e));
  [[-14,9,1.15],[14,9,1.25],[-15,-2,1],[15,-3,1.1],[-9,20,.9],[10,20,1]].forEach(([x,z,s])=>world.add(makeTree(x,z,s)));
  world.add(makeMotorbike(-8.5,10.6,.25,0xb32318));
  world.add(makeMotorbike(9.2,10.4,-.2,0x274b73));
  world.add(makeMotorbike(12.5,18.8,Math.PI+.15,0x2e6b62));
  // Mountains + moon backdrop
  const mountain=(x,z,w,h,color)=>{
    const cone=new THREE.Mesh(new THREE.ConeGeometry(w,h,5),mat(color,1));
    cone.position.set(x,h/2-1,z); cone.rotation.y=Math.PI/5; world.add(cone);
  };
  mountain(-28,-34,24,24,0x1d3448); mountain(2,-40,32,30,0x243f57); mountain(30,-34,25,22,0x1a3044);
  const moon=sph(3.2,0xfff0c8,24,24,-38); moon.material=new THREE.MeshBasicMaterial({color:0xfff0c8}); world.add(moon);
  const moonGlow=sph(4.6,0xffdf9e,24,24,-38.4); moonGlow.material=new THREE.MeshBasicMaterial({color:0xffdf9e,transparent:true,opacity:.16}); world.add(moonGlow);
  // Menu board + plants
  const board=new THREE.Group(); board.position.set(-10.6,0,7.2); board.rotation.y=.35;
  board.add(box(1.7,2.3,.14,0x241812,0,1.25,0));
  const boardLabel=textSprite('MENU\nSUMI',{size:52}); boardLabel.position.set(0,1.35,.15); board.add(boardLabel);
  world.add(board);
  [[-11,5.6],[11,5.6],[-11,-5],[11,-5]].forEach(([x,z])=>{
    world.add(cyl(.42,.52,.7,0x8a4a2e,x,.35,z,16));
    world.add(sph(.62,0x2f7a4c,x,1.05,z,1,.8,1));
  });
  // Premium decor toggled by build tier
  const premium=new THREE.Group();
  [-7,0,7].forEach(x=>{
    premium.add(makeLantern(x,3.7,-.5,0xffb84d));
    const banner=box(2.6,1.5,.06,0xb32318,x,3.5,-7.72,.8); premium.add(banner);
  });
  premium.visible=false; world.add(premium);
  // Smoke particles above grills
  const smokeCount=240, smokePos=new Float32Array(smokeCount*3), smokeSeed=[];
  for(let i=0;i<smokeCount;i++){
    const t=tables[i%tables.length];
    smokePos[i*3]=t.pos.x+(Math.random()-.5)*.5;
    smokePos[i*3+1]=1.4+Math.random()*2.6;
    smokePos[i*3+2]=t.pos.z+(Math.random()-.5)*.5;
    smokeSeed.push(Math.random()*Math.PI*2);
  }
  const smokeGeo=new THREE.BufferGeometry();
  smokeGeo.setAttribute('position',new THREE.BufferAttribute(smokePos,3));
  const smoke=new THREE.Points(smokeGeo,new THREE.PointsMaterial({color:0xd8dde2,size:.16,transparent:true,opacity:.34,depthWrite:false}));
  smoke.visible=false; world.add(smoke);
  // Fireflies / dust
  const flyCount=140, flyPos=new Float32Array(flyCount*3);
  for(let i=0;i<flyCount;i++){ flyPos[i*3]=(Math.random()-.5)*42; flyPos[i*3+1]=.6+Math.random()*4.5; flyPos[i*3+2]=-8+Math.random()*28; }
  const flyGeo=new THREE.BufferGeometry(); flyGeo.setAttribute('position',new THREE.BufferAttribute(flyPos,3));
  const flies=new THREE.Points(flyGeo,new THREE.PointsMaterial({color:0xffd28a,size:.09,transparent:true,opacity:.8,depthWrite:false}));
  world.add(flies);

  let elapsed=0;
  return {
    group:world, tables,
    setBuildTier(tier){ premium.visible = tier==='premium'; },
    setOpen(open){
      smoke.visible=open;
      tables.forEach(t=>{ t.light.intensity=open?1.15:0; });
    },
    update(dt){
      elapsed+=dt;
      flies.rotation.y=Math.sin(elapsed*.08)*.03;
      flies.position.y=Math.sin(elapsed*.7)*.12;
      if(smoke.visible){
        const p=smokeGeo.attributes.position.array;
        for(let i=0;i<smokeCount;i++){
          p[i*3+1]+=dt*(.45+((i%7)/18));
          p[i*3]+=Math.sin(elapsed*1.4+smokeSeed[i])*dt*.18;
          if(p[i*3+1]>4.4){
            const t=tables[i%tables.length];
            p[i*3]=t.pos.x+(Math.random()-.5)*.45; p[i*3+1]=1.4; p[i*3+2]=t.pos.z+(Math.random()-.5)*.45;
          }
        }
        smokeGeo.attributes.position.needsUpdate=true;
      }
      tables.forEach((t,i)=>{ if(t.light.intensity>0) t.light.intensity=1.05+Math.sin(elapsed*7+i)*.18; });
    }
  };
}

export function makeMarker(text,color='#ffd28a'){
  const g=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.72,.055,10,36),new THREE.MeshBasicMaterial({color:0xffb84d,transparent:true,opacity:.95}));
  ring.rotation.x=Math.PI/2; ring.position.y=.08; g.add(ring);
  const label=textSprite(text,{size:58,color}); label.position.y=2.85; g.add(label);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.09,.28,2.2,14,1,true),new THREE.MeshBasicMaterial({color:0xffcf87,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide}));
  beam.position.y=1.25; g.add(beam);
  g.userData.ring=ring;
  return g;
}
