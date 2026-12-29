import * as THREE from 'three';
import { CHARACTERS } from './data.js';

const mat=(c,r=.82)=>new THREE.MeshStandardMaterial({color:c,roughness:r});
function part(geo,color,x=0,y=0,z=0){
  const m=new THREE.Mesh(geo,mat(color)); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; return m;
}
function nameSprite(text,color='#fff7e8'){
  const c=document.createElement('canvas'); c.width=480; c.height=120;
  const g=c.getContext('2d');
  g.fillStyle='rgba(10,8,8,.92)'; g.beginPath(); g.roundRect(8,12,464,94,46); g.fill();
  g.strokeStyle='rgba(255,210,138,.95)'; g.lineWidth=5; g.stroke();
  g.font='900 66px system-ui,sans-serif'; g.fillStyle=color; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(text,240,62);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  sp.scale.set(2.75,.69,1); sp.position.y=2.58;
  return sp;
}
function bubbleSprite(text){
  const c=document.createElement('canvas'); c.width=520; c.height=150;
  const g=c.getContext('2d');
  g.fillStyle='rgba(255,250,238,.97)'; g.beginPath(); g.roundRect(8,8,504,112,30); g.fill();
  g.beginPath(); g.moveTo(235,118); g.lineTo(262,146); g.lineTo(288,118); g.closePath(); g.fill();
  g.font='800 39px system-ui,sans-serif'; g.fillStyle='#2a1a12'; g.textAlign='center'; g.textBaseline='middle';
  const words=text.split(' '); let line='',lines=[];
  for(const w of words){ if((line+' '+w).trim().length>24){lines.push(line.trim());line=w;} else line+=' '+w; }
  if(line.trim())lines.push(line.trim());
  lines.slice(0,2).forEach((l,i)=>g.fillText(l,260,lines.length>1?42+i*42:64));
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  sp.scale.set(3.3,.95,1); sp.position.y=3.15;
  return sp;
}

export function makeCharacter(id, { label=true } = {}) {
  const def = CHARACTERS[id] || CHARACTERS.nam;
  const g=new THREE.Group(); g.scale.setScalar(1.16);
  const bulky=def.bulky?1.18:1;
  // Legs (pivot at hip)
  const legGeo=new THREE.CapsuleGeometry(.14*bulky,.52,5,10);
  const legL=new THREE.Group(); legL.position.set(-.19,.86,0);
  const legR=new THREE.Group(); legR.position.set(.19,.86,0);
  const ll=part(legGeo,0x2b3442,0,-.38,0), lr=part(legGeo,0x2b3442,0,-.38,0);
  const shoeL=part(new THREE.BoxGeometry(.24,.13,.42),0xf2ead8,0,-.79,.08);
  const shoeR=part(new THREE.BoxGeometry(.24,.13,.42),0xf2ead8,0,-.79,.08);
  legL.add(ll,shoeL); legR.add(lr,shoeR); g.add(legL,legR);
  // Torso: jacket + shirt + accent scarf/apron stripe
  const torso=part(new THREE.CapsuleGeometry(.42*bulky,.58,7,16),def.color,0,1.28,0);
  torso.scale.set(1,1,.78); g.add(torso);
  const shirt=part(new THREE.BoxGeometry(.44,.72,.08),0xfff3d6,0,1.3,.34); g.add(shirt);
  const stripe=part(new THREE.BoxGeometry(.72*bulky,.13,.06),def.accent,0,1.02,.36); g.add(stripe);
  if(id==='nam'){
    const scarf=part(new THREE.TorusGeometry(.27,.09,10,22),0xd83a26,0,1.78,.02);
    scarf.rotation.x=Math.PI/2.25; g.add(scarf);
  }
  if(id==='mai'||id==='tuan'){
    const apron=part(new THREE.BoxGeometry(.58,.78,.05),id==='mai'?0xfff1d6:0xb32318,0,1.12,.39); g.add(apron);
  }
  // Arms (pivot at shoulder)
  const armGeo=new THREE.CapsuleGeometry(.115*bulky,.5,5,10);
  const armL=new THREE.Group(); armL.position.set(-.5*bulky,1.62,0);
  const armR=new THREE.Group(); armR.position.set(.5*bulky,1.62,0);
  armL.add(part(armGeo,def.color,0,-.34,0));
  armR.add(part(armGeo,def.color,0,-.34,0));
  const handL=part(new THREE.SphereGeometry(.13,14,10),def.skin,0,-.72,0);
  const handR=part(new THREE.SphereGeometry(.13,14,10),def.skin,0,-.72,0);
  armL.add(handL); armR.add(handR);
  armL.rotation.z=.14; armR.rotation.z=-.14;
  g.add(armL,armR);
  // Tray for serving (hidden until carrying)
  const tray=new THREE.Group(); tray.position.set(.18,-.78,.34);
  tray.add(part(new THREE.CylinderGeometry(.42,.36,.05,24),0x8a5a33,0,0,0));
  const plate=part(new THREE.CylinderGeometry(.3,.24,.06,24),0xfff7e8,0,.06,0); tray.add(plate);
  for(let i=0;i<5;i++){
    const meat=part(new THREE.BoxGeometry(.3,.055,.11),i%2?0xb84a3a:0xd86a52,(Math.random()-.5)*.12,.12,-.14+i*.07);
    meat.rotation.y=(Math.random()-.5)*.5; tray.add(meat);
  }
  tray.visible=false; armR.add(tray);
  // Head + face
  const headG=new THREE.Group(); headG.position.y=2.02; g.add(headG);
  const head=part(new THREE.SphereGeometry(.4,26,20),def.skin,0,0,0); head.scale.set(.94,1.04,.96); headG.add(head);
  const eyeGeo=new THREE.SphereGeometry(.045,10,8);
  const eyeL=part(eyeGeo,id==='nam'?0x2a6fd8:0x1c1410,-.14,.05,.365);
  const eyeR=part(eyeGeo,id==='nam'?0xd83a26:0x1c1410,.14,.05,.365);
  headG.add(eyeL,eyeR);
  const nose=part(new THREE.SphereGeometry(.045,10,8),def.skin,0,-.05,.4); headG.add(nose);
  const mouth=part(new THREE.TorusGeometry(.09,.018,8,18,Math.PI),0x8a4a3a,0,-.16,.365);
  mouth.rotation.z=Math.PI; headG.add(mouth);
  const blushL=part(new THREE.SphereGeometry(.07,10,8),0xf0a08e,-.24,-.1,.33); blushL.scale.set(1,.55,.35);
  const blushR=blushL.clone(); blushR.position.x=.24; headG.add(blushL,blushR);
  // Hair
  const hair=part(new THREE.SphereGeometry(.425,26,18,0,Math.PI*2,0,Math.PI*.58),def.hair,0,.07,-.015);
  hair.scale.set(.98,1,.98); headG.add(hair);
  const fringe=part(new THREE.BoxGeometry(.62,.18,.12),def.hair,0,.3,.31); fringe.rotation.x=-.18; headG.add(fringe);
  if(def.longHair){
    const back=part(new THREE.CapsuleGeometry(.34,.78,6,14),def.hair,0,-.42,-.27);
    back.scale.set(1,1,.55); headG.add(back);
  }
  if(def.hat){
    const hat=part(new THREE.CylinderGeometry(.34,.38,.34,22),0xfff7e8,0,.48,0); headG.add(hat);
    const hatTop=part(new THREE.SphereGeometry(.36,20,12),0xfff7e8,0,.68,0); hatTop.scale.y=.62; headG.add(hatTop);
    const band=part(new THREE.CylinderGeometry(.39,.39,.1,22),0xb32318,0,.34,0); headG.add(band);
  }
  if(id==='son'){
    const beard=part(new THREE.ConeGeometry(.24,.5,16),0xb8b8ae,0,-.38,.24); beard.rotation.x=.18; headG.add(beard);
  }
  if(label) g.add(nameSprite(def.name));
  const bubbleHolder=new THREE.Group(); g.add(bubbleHolder);
  // Soft contact shadow blob (in addition to real shadows)
  const blob=new THREE.Mesh(new THREE.CircleGeometry(.52,24),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.28,depthWrite:false}));
  blob.rotation.x=-Math.PI/2; blob.position.y=.025; g.add(blob);

  let walkPhase=Math.random()*10, bubbleTimer=0;
  return {
    id, def, group:g, tray,
    pos:g.position,
    setBubble(text,seconds=3){
      bubbleHolder.clear();
      if(!text)return;
      bubbleHolder.add(bubbleSprite(text));
      bubbleTimer=seconds;
    },
    update(dt,moving,speed=1){
      if(bubbleTimer>0){ bubbleTimer-=dt; if(bubbleTimer<=0)bubbleHolder.clear(); }
      if(moving){
        walkPhase+=dt*9*speed;
        const s=Math.sin(walkPhase);
        legL.rotation.x=s*.72; legR.rotation.x=-s*.72;
        armL.rotation.x=-s*.62; armR.rotation.x=tray.visible?-.95:s*.62;
        g.position.y=Math.abs(Math.cos(walkPhase))*.07;
        headG.rotation.z=Math.sin(walkPhase)*.035;
      }else{
        legL.rotation.x*=.82; legR.rotation.x*=.82;
        armL.rotation.x=Math.sin(performance.now()*.0016+walkPhase)*.06;
        armR.rotation.x=tray.visible?-.95:Math.cos(performance.now()*.0016+walkPhase)*.06;
        g.position.y*=.8;
        headG.rotation.z*=.9;
      }
    },
    faceToward(target,dt=1){
      const dx=target.x-g.position.x, dz=target.z-g.position.z;
      if(Math.abs(dx)+Math.abs(dz)<.001)return;
      const want=Math.atan2(dx,dz);
      let diff=want-g.rotation.y;
      while(diff>Math.PI)diff-=Math.PI*2;
      while(diff<-Math.PI)diff+=Math.PI*2;
      g.rotation.y+=diff*Math.min(1,dt*10);
    }
  };
}

const CUSTOMER_LOOKS=[
  {color:0x315a7d,accent:0xffd28a,skin:0xf2c49b,hair:0x17120f},
  {color:0xb84a62,accent:0xfff1d6,skin:0xf6cfae,hair:0x2a1712,longHair:true},
  {color:0x2e6b62,accent:0xffcf87,skin:0xe8b98d,hair:0x111111},
  {color:0xe07b2a,accent:0x274b73,skin:0xf2c49b,hair:0x241612,longHair:true},
  {color:0x6b4a7d,accent:0xffd28a,skin:0xf6cfae,hair:0x17120f},
  {color:0x8a3324,accent:0xfff3d6,skin:0xe8b98d,hair:0x2a1712,bulky:true},
];
export function makeCustomer(index){
  const look=CUSTOMER_LOOKS[index%CUSTOMER_LOOKS.length];
  const id='customer'+index;
  // Temporarily register look so makeCharacter can build it, without a name label.
  const prev=CHARACTERS[id];
  CHARACTERS[id]={name:'Khách',initial:'K',...look};
  const c=makeCharacter(id,{label:false});
  if(prev)CHARACTERS[id]=prev; else delete CHARACTERS[id];
  return c;
}
