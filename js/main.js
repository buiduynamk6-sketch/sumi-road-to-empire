import * as THREE from 'three';
import { MENU, CHARACTERS, QUESTS, fmt, fmtFull } from './data.js';
import { defaultState, loadSave, writeSave, clearSave } from './save.js';
import { buildWorld, makeMarker } from './world.js';
import { makeCharacter, makeCustomer } from './characters.js';

const $ = id => document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist2D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const params=new URLSearchParams(location.search);
const AUTOTEST=params.has('autotest');

let state=loadSave()||defaultState();
let started=false, paused=false, dialogueOpen=false, dashboardOpen=false;
let shiftActive=false, shiftSpawned=0, shiftTimer=0, customerSeq=0;
let carrying=null; // {tableId,item}
const customers=[]; // {char,table,stage,timer,party,item,patience}
const kitchenQueue=[]; // {tableId,item,timer,ready}
const npcs={};
let markers=[]; let interactables=[];
let camYaw=0, camPitch=.42, camDist=11.5;
const keys={}; const joy={x:0,y:0,active:false};
let touchRun=false;

/* ---------- Renderer / scene ---------- */
const canvas=$('game');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:params.has('shot')||AUTOTEST});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.3;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x182842);
scene.fog=new THREE.Fog(0x182842,58,125);
const camera=new THREE.PerspectiveCamera(55,1,.1,220);

scene.add(new THREE.HemisphereLight(0xbdd6ff,0x5a4030,1.35));
const moonLight=new THREE.DirectionalLight(0xd6e6ff,1.7);
moonLight.position.set(18,30,12); moonLight.castShadow=true;
moonLight.shadow.mapSize.set(1024,1024);
moonLight.shadow.camera.left=-30; moonLight.shadow.camera.right=30;
moonLight.shadow.camera.top=30; moonLight.shadow.camera.bottom=-30;
moonLight.shadow.bias=-.0004;
scene.add(moonLight);
const warm=new THREE.PointLight(0xffa64d,95,38,1.45); warm.position.set(0,4.6,0); scene.add(warm);
const streetLight=new THREE.PointLight(0xffd28a,48,34,1.5); streetLight.position.set(0,6,11); scene.add(streetLight);
// Stars
{
  const n=700,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){pos[i*3]=(Math.random()-.5)*180;pos[i*3+1]=24+Math.random()*55;pos[i*3+2]=-70+Math.random()*55;}
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  scene.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xdceaff,size:.16,transparent:true,opacity:.85})));
}

const world=buildWorld(scene);
world.setBuildTier(state.buildTier);

/* ---------- Characters ---------- */
const player=makeCharacter('nam');
player.pos.set(state.player?.x??0,0,state.player?.z??13.5);
player.group.rotation.y=Math.PI;
scene.add(player.group);

const NPC_SPOTS={
  son:[3.4,10.5], linh:[-5.2,-4.55], mai:[8.6,7.6], tuan:[5.6,-4.9],
  thao:[13.2,6.4], hung:[-9.2,11.2], lan:[-13.4,12.4], dung:[15.2,12.2]
};
for(const [id,[x,z]] of Object.entries(NPC_SPOTS)){
  const c=makeCharacter(id); c.pos.set(x,0,z); c.group.rotation.y=Math.PI; scene.add(c.group); npcs[id]=c;
}
// Mai AI serving state
const maiAI={stage:'idle',target:null,tableId:null,timer:0};

/* ---------- Audio (synth, only after user gesture) ---------- */
let audioCtx=null;
function beep(freq=660,dur=.09,type='sine',gain=.05){
  if(!state.sound)return;
  try{
    audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(gain,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+dur);
    o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);
  }catch{}
}
const sfx={
  talk:()=>beep(520,.07,'triangle',.035),
  good:()=>{beep(740,.1,'triangle',.05);setTimeout(()=>beep(990,.14,'triangle',.05),90);},
  cash:()=>{beep(1180,.07,'square',.028);setTimeout(()=>beep(1560,.12,'square',.028),70);},
  bad:()=>beep(190,.2,'sawtooth',.04),
  quest:()=>{[523,659,784].forEach((f,i)=>setTimeout(()=>beep(f,.14,'triangle',.05),i*110));}
};

/* ---------- UI helpers ---------- */
let toastTimer=null;
function toast(msg,ms=3200){
  const el=$('toast'); el.textContent=msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),ms);
}
function refreshHUD(){
  $('stat-day').textContent=state.day;
  $('stat-money').textContent=fmt(state.money);
  $('stat-rep').textContent=Math.round(state.reputation);
  $('stat-stock').textContent=`${state.stockKg.toFixed(1)} kg`;
  const q=QUESTS[Math.min(state.quest,QUESTS.length-1)];
  $('quest-chapter').textContent=q.chapter;
  $('quest-title').textContent=q.title;
  $('quest-text').textContent=q.text;
  let prog='';
  if(state.quest===1)prog=`Đã kiểm tra ${state.inspected.length}/3 hạng mục`;
  if(state.quest===3)prog=`Mai ${state.hired.mai?'✓':'…'} · Tuấn ${state.hired.tuan?'✓':'…'}`;
  if(state.quest===5)prog=`Đã phục vụ ${state.shift.served}/6 nhóm · Doanh thu ${fmt(state.shift.revenue)}`;
  $('quest-progress').textContent=prog;
  $('carry').classList.toggle('hidden',!carrying);
  if(carrying)$('carry-text').textContent=`${carrying.item.name} → Bàn ${carrying.tableId}`;
  player.tray.visible=!!carrying;
}
function save(showToast=false){
  state.player={x:player.pos.x,z:player.pos.z};
  const ok=writeSave(state);
  if(showToast)toast(ok?'Đã lưu hành trình SUMI.':'Không lưu được trên trình duyệt này.');
  return ok;
}
function addMoney(n,reason=''){
  state.money+=n;
  if(reason)toast(`${n>=0?'+':'−'}${fmt(Math.abs(n))} · ${reason}`);
  refreshHUD();
}
function rel(id,n){ state.relationships[id]=clamp((state.relationships[id]??50)+n,0,100); }

/* ---------- Dialogue engine ---------- */
let dialogueQueue=[], dialogueResolve=null, typeTimer=null;
function showDialogue(lines){
  return new Promise(resolve=>{
    dialogueQueue=[...lines]; dialogueResolve=resolve; dialogueOpen=true;
    $('dialogue').classList.remove('hidden'); nextLine();
  });
}
function endDialogue(){
  dialogueOpen=false; $('dialogue').classList.add('hidden');
  const r=dialogueResolve; dialogueResolve=null; if(r)r();
}
function nextLine(){
  clearInterval(typeTimer);
  const line=dialogueQueue.shift();
  if(!line){ endDialogue(); return; }
  const def=CHARACTERS[line.who]||CHARACTERS.nam;
  $('dialogue-name').textContent=def.name;
  const av=$('dialogue-avatar'); av.textContent=def.initial;
  av.style.background=`linear-gradient(145deg,#${def.color.toString(16).padStart(6,'0')},#14100d)`;
  const textEl=$('dialogue-text'); textEl.textContent='';
  const choicesEl=$('dialogue-choices'); choicesEl.innerHTML='';
  $('dialogue-next').classList.toggle('hidden',!!line.choices);
  sfx.talk();
  if(npcs[line.who])npcs[line.who].faceToward(player.pos,1);
  let i=0; const full=line.text;
  typeTimer=setInterval(()=>{
    i+=2; textEl.textContent=full.slice(0,i);
    if(i>=full.length)clearInterval(typeTimer);
  },14);
  textEl.onclick=()=>{clearInterval(typeTimer);textEl.textContent=full;};
  if(line.choices){
    for(const choice of line.choices){
      const btn=document.createElement('button'); btn.type='button'; btn.textContent=choice.label;
      btn.onclick=async()=>{
        clearInterval(typeTimer);
        if(choice.apply)choice.apply();
        refreshHUD(); save();
        if(choice.reply&&choice.reply.length)dialogueQueue.unshift(...choice.reply);
        nextLine();
      };
      choicesEl.appendChild(btn);
    }
    if(AUTOTEST)setTimeout(()=>choicesEl.querySelector('button')?.click(),60);
  }else if(AUTOTEST){
    setTimeout(()=>{ if(dialogueOpen)nextLine(); },70);
  }
}
$('dialogue-next').onclick=()=>nextLine();

/* ---------- Interactables / markers ---------- */
function clearMarkers(){ markers.forEach(m=>scene.remove(m)); markers=[]; }
function addMarker(x,z,text){
  const m=makeMarker(text); m.position.set(x,0,z); scene.add(m); markers.push(m); return m;
}
function rebuildInteractables(){
  clearMarkers(); interactables=[];
  const add=(x,z,label,action,markerText)=>{
    interactables.push({pos:new THREE.Vector3(x,0,z),label,action});
    if(markerText)addMarker(x,z,markerText);
  };
  const q=state.quest;
  if(q===0)add(npcs.son.pos.x,npcs.son.pos.z,'Nói chuyện với chú Sơn',questLease,'Chú Sơn');
  if(q===1){
    if(!state.inspected.includes('dien'))add(-10.6,-6.8,'Kiểm tra tủ điện',()=>inspect('dien','Hệ điện'), 'Điện');
    if(!state.inspected.includes('hut'))add(5.6,-5.6,'Kiểm tra hệ hút khói',()=>inspect('hut','Hút khói'),'Hút khói');
    if(!state.inspected.includes('kho'))add(10,-5.9,'Kiểm tra kho lạnh',()=>inspect('kho','Kho lạnh'),'Kho lạnh');
  }
  if(q===2)add(npcs.linh.pos.x,npcs.linh.pos.z,'Chọn gói dựng quán với Linh',questBuild,'Linh');
  if(q===3){
    if(!state.hired.mai)add(npcs.mai.pos.x,npcs.mai.pos.z,'Mời Mai vào đội',questHireMai,'Mai');
    if(!state.hired.tuan)add(npcs.tuan.pos.x,npcs.tuan.pos.z,'Mời Tuấn vào bếp',questHireTuan,'Tuấn');
  }
  if(q===4)add(npcs.thao.pos.x,npcs.thao.pos.z,'Nhận thịt từ chị Thảo',questStock,'Chị Thảo');
  if(q===5){
    add(5.6,-5.35,'Lấy món từ bếp',pickupDish,'Bếp');
    for(const t of world.tables){
      if(t.state==='ready')add(t.pos.x,t.pos.z+1.9,`Phục vụ Bàn ${t.id}`,()=>serveTable(t.id));
      if(t.state==='paying')add(t.pos.x,t.pos.z+1.9,`Thu tiền Bàn ${t.id}`,()=>collectPayment(t.id));
    }
  }
  // Ambient talks (no marker)
  add(npcs.lan.pos.x,npcs.lan.pos.z,'Nói chuyện với mẹ',async()=>{
    await showDialogue([
      {who:'lan',text:'Nam à, làm quán thì phải giữ chữ tín. Khách ăn một lần mà nhớ cái tình, họ sẽ quay lại.'},
      {who:'nam',text:'Con nhớ rồi mẹ. SUMI không thắng bằng giá rẻ, SUMI thắng bằng thịt ngon và cách đối đãi.'},
    ]); rel('lan',2); save();
  });
  add(npcs.hung.pos.x,npcs.hung.pos.z,'Nói chuyện với Hùng',async()=>{
    await showDialogue([
      {who:'hung',text:'Tao nói thật, mở quán ở Chiềng Sinh không dễ đâu. Nhưng mày mà làm tới nơi tới chốn, tao là khách đầu tiên.'},
      {who:'nam',text:'Khách đầu tiên thì trả tiền đàng hoàng nhé, đừng xin ăn chùa.'},
      {who:'hung',text:'Yên tâm. Tao còn kéo cả đội bóng tới, miễn là thịt đừng cháy.'},
    ]); rel('hung',2); save();
  });
  add(npcs.dung.pos.x,npcs.dung.pos.z,'Nói chuyện với anh Dũng',async()=>{
    await showDialogue([
      {who:'dung',text:'Quán mới à? Ở đất này khách quen ăn chỗ cũ mười năm rồi. Em định lấy khách của anh bằng gì?'},
      {who:'nam',text:'Em không lấy khách của ai cả. Em làm thịt ngon, giá rõ ràng, khách tự chọn.'},
      {who:'dung',text:'Được. Vậy thì cạnh tranh sòng phẳng. Anh chờ xem quán em trụ được mấy tháng.'},
    ]); rel('dung',1); save();
  });
  refreshHUD();
}
function nearestInteractable(){
  let best=null,bestD=2.6;
  for(const it of interactables){
    const d=dist2D(player.pos,it.pos);
    if(d<bestD){bestD=d;best=it;}
  }
  return best;
}

/* ---------- Quest flow ---------- */
async function questLease(){
  await showDialogue([
    {who:'son',text:'Nam đấy à? Căn này mặt đường, điện ba pha, phía sau có kho. Chú cho thuê 12 triệu một tháng, cọc hai tháng.'},
    {who:'nam',text:'Cháu muốn mở quán nướng ở đây lâu dài, không phải thuê vài tháng rồi bỏ. Chú bớt cho cháu chút để dồn tiền sửa quán được không?'},
    {who:'son',text:'Mày định làm thật hay làm chơi? Nói chú nghe kế hoạch của mày.',choices:[
      {label:'Trình bày kế hoạch: 10 bàn, vốn 700 triệu, mở từng bước chắc chắn',apply:()=>{state.rent=10_000_000;rel('son',10);},
       reply:[{who:'son',text:'Được. Chú giảm còn 10 triệu một tháng, ký ba năm. Nhưng tiền thuê phải đúng hẹn, chú ghét nhất là khất.'},
              {who:'nam',text:'Cháu cảm ơn chú. Cháu sẽ sửa quán cho ra dáng, không làm xấu mặt đường của chú đâu.'}]},
      {label:'Chấp nhận 12 triệu để ký nhanh, giữ hòa khí',apply:()=>{state.rent=12_000_000;rel('son',5);},
       reply:[{who:'son',text:'Sòng phẳng vậy là tốt. Ký xong thì mặt bằng là của mày, làm cho đàng hoàng nhé.'}]},
      {label:'Ép giá mạnh: chỉ trả 7 triệu, không thì đi chỗ khác',apply:()=>{state.rent=11_000_000;rel('son',-12);},
       reply:[{who:'son',text:'Mày chưa mở quán đã ép người như vậy à? 11 triệu, không bớt nữa. Lần sau nói chuyện cho có tình một chút.'}]},
    ]},
    {who:'linh',text:'Nam, trước khi ký tiền cọc, mình kiểm tra điện, hút khói với kho lạnh đã. Đừng để sửa quán xong mới phát hiện hỏng.'},
  ]);
  addMoney(-(state.rent*2),'Tiền cọc mặt bằng');
  state.quest=1; sfx.quest(); rebuildInteractables(); save();
  toast('Đã giữ mặt bằng. Kiểm tra 3 hạng mục trước khi dựng quán.');
}
async function inspect(id,name){
  const lines={
    dien:[{who:'nam',text:'Tủ điện còn mới, dây ba pha đủ tải cho bếp than điện phụ trợ và tủ lạnh.'},
          {who:'linh',text:'Tốt. Ghi vào sổ: điện đạt, không phải đi lại dây, tiết kiệm được một khoản.'}],
    hut:[{who:'nam',text:'Ống hút khói cũ bị ám dầu, quạt yếu. Quán nướng mà khói quẩn trong nhà thì khách bỏ chạy.'},
         {who:'linh',text:'Phải thay quạt và vệ sinh ống. Đây là khoản không được cắt, Nam ạ.'}],
    kho:[{who:'nam',text:'Kho lạnh chạy ổn, nhiệt độ âm mười tám. Thịt nhập về có chỗ giữ đúng chuẩn.'},
         {who:'linh',text:'Vậy là chỉ cần bổ sung tủ mát trưng bày nữa thôi.'}],
  }[id];
  await showDialogue(lines);
  if(!state.inspected.includes(id))state.inspected.push(id);
  sfx.good();
  if(state.inspected.length>=3){
    state.quest=2; sfx.quest();
    toast('Kiểm tra xong. Gặp Linh để chọn gói dựng quán.');
  }
  rebuildInteractables(); save();
}
async function questBuild(){
  await showDialogue([
    {who:'linh',text:'Mình có 700 triệu. Hai phương án: gói cơ bản 380 triệu, mở nhanh nhưng quán trông bình thường. Gói đẹp 520 triệu, đèn lồng, bàn ghế xịn, hút khói chuẩn, khách bước vào là nhớ.'},
    {who:'nam',text:'Tiền còn lại phải giữ cho nhập hàng, lương nhân viên và mấy tháng đầu chưa có lãi. Mình không được đốt hết vào trang trí.'},
    {who:'linh',text:'Vậy mày chọn đi. Tao theo mày, nhưng chọn xong là phải chịu trách nhiệm với con số đó.',choices:[
      {label:'Gói đẹp 520 triệu — làm quán có dấu ấn ngay từ đầu',apply:()=>{state.buildTier='premium';state.reputation+=6;addMoney(-520_000_000,'Dựng quán gói đẹp');world.setBuildTier('premium');},
       reply:[{who:'linh',text:'Được. Quán đẹp thì mình phải bán xứng đáng với nó. Không được để khách thất vọng.'}]},
      {label:'Gói cơ bản 380 triệu — giữ tiền mặt an toàn',apply:()=>{state.buildTier='basic';addMoney(-380_000_000,'Dựng quán cơ bản');world.setBuildTier('basic');},
       reply:[{who:'linh',text:'Chắc chắn cũng là một cách thắng. Sau này có lãi mình nâng cấp dần.'}]},
    ]},
    {who:'nam',text:'Giờ cần người. Mai phục vụ nhanh nhẹn, Tuấn bếp có tay nghề. Mình mời cả hai vào đội.'},
  ]);
  state.quest=3; sfx.quest(); rebuildInteractables(); save();
}
async function questHireMai(){
  await showDialogue([
    {who:'mai',text:'Anh Nam, em từng chạy bàn ở quán phở. Em nhanh, nhớ order tốt, nhưng em không làm chỗ nào trả lương chậm đâu.'},
    {who:'nam',text:'SUMI trả lương đúng ngày, có thưởng ca đông khách. Em làm tốt, sau này anh cho em lên trưởng ca.'},
    {who:'mai',text:'Vậy em nhận. Nhưng anh phải dạy em cách giới thiệu thịt nướng, em chưa rành món Hàn Nhật.',choices:[
      {label:'Hứa đào tạo bài bản và thưởng theo doanh thu ca',apply:()=>{state.hired.mai=true;rel('mai',12);},
       reply:[{who:'mai',text:'Chốt nhé anh. Em sẽ là người khách nhớ mặt đầu tiên ở SUMI.'}]},
      {label:'Chỉ nói lương cứng, không hứa thêm gì',apply:()=>{state.hired.mai=true;rel('mai',2);},
       reply:[{who:'mai',text:'Em làm thử một tháng xem sao. Anh đừng để em thất vọng.'}]},
    ]},
  ]);
  npcs.mai.pos.set(-2.5,0,2.8);
  if(state.hired.tuan){state.quest=4;sfx.quest();}
  rebuildInteractables(); save();
}
async function questHireTuan(){
  await showDialogue([
    {who:'tuan',text:'Tôi làm bếp mười năm. Tôi chỉ sợ chủ quán ham rẻ, nhập thịt kém rồi bắt bếp gánh tiếng xấu.'},
    {who:'nam',text:'Ở SUMI, thịt kém là bỏ, không bán. Anh Tuấn giữ chuẩn bếp, em giữ tiền và khách. Mình tôn trọng nhau.'},
    {who:'tuan',text:'Nói được thì làm được. Tôi vào đội. Nhưng bếp là bếp, đừng ai vào phá quy trình của tôi.',choices:[
      {label:'Trao quyền bếp trưởng cho Tuấn, quyết định chuẩn món',apply:()=>{state.hired.tuan=true;rel('tuan',12);state.reputation+=3;},
       reply:[{who:'tuan',text:'Vậy thì tôi yên tâm. Khai trương, tôi sẽ làm cho khách nhớ vị sốt của SUMI.'}]},
      {label:'Giữ mọi quyết định ở Nam, Tuấn chỉ nấu theo lệnh',apply:()=>{state.hired.tuan=true;rel('tuan',-4);},
       reply:[{who:'tuan',text:'Được thôi. Nhưng bếp mà không có tiếng nói, sớm muộn cũng có chuyện.'}]},
    ]},
  ]);
  npcs.tuan.pos.set(5.6,0,-4.9);
  if(state.hired.mai){state.quest=4;sfx.quest();}
  rebuildInteractables(); save();
}
async function questStock(){
  await showDialogue([
    {who:'thao',text:'Nam, lô đầu chị giao 60 kg thịt các loại, cấp đông chuẩn, hóa đơn rõ ràng. Giá tốt vì chị muốn làm ăn lâu dài.'},
    {who:'nam',text:'Em kiểm tra nhiệt độ và tem nhãn rồi mới nhận nhé chị. Quán mới, uy tín phải giữ từ lô hàng đầu tiên.'},
    {who:'thao',text:'Cứ kiểm tra. Chị bán hàng đàng hoàng, không sợ khách kiểm tra.',choices:[
      {label:'Nhận 60 kg, trả 18 triệu, ký nguồn cung lâu dài',apply:()=>{state.stockKg+=60;rel('thao',10);addMoney(-18_000_000,'Nhập thịt khai trương');},
       reply:[{who:'thao',text:'Chốt. Cần hàng gấp cứ gọi chị, nhưng đừng để kho cạn mới gọi nhé.'}]},
      {label:'Chỉ nhận 35 kg cho chắc, trả 10,5 triệu',apply:()=>{state.stockKg+=35;rel('thao',3);addMoney(-10_500_000,'Nhập thịt khai trương');},
       reply:[{who:'thao',text:'Ít vậy khai trương đông khách là thiếu đấy. Thôi, tùy em.'}]},
    ]},
    {who:'linh',text:'Than đã nhóm, bàn đã sẵn. Nam, mở cửa thôi. Ca tối đầu tiên của SUMI bắt đầu.'},
  ]);
  state.quest=5; startShift(); rebuildInteractables(); save();
}

/* ---------- Restaurant shift simulation ---------- */
function menuItem(id){ return MENU.find(m=>m.id===id); }
function priceOf(item){ return state.prices[item.id]??item.price; }
function startShift(){
  shiftActive=true; shiftSpawned=0; shiftTimer=1.2;
  state.shift={revenue:0,cost:0,guests:0,served:0,satisfaction:0,ratings:0,marketingBoost:state.shift.marketingBoost||0};
  world.setOpen(true); sfx.quest();
  toast('SUMI khai trương! Khách đang tới. Bưng món từ bếp ra bàn, thu tiền khi khách gọi.');
  refreshHUD();
}
function spawnCustomer(){
  const free=world.tables.filter(t=>t.state==='empty');
  if(!free.length)return false;
  const table=free[Math.floor(Math.random()*free.length)];
  const party=2+Math.floor(Math.random()*3);
  const char=makeCustomer(customerSeq++);
  char.pos.set((Math.random()-.5)*10,0,19);
  scene.add(char.group);
  const cust={char,table,stage:'enter',timer:0,party,item:null,patience:100,paid:false};
  table.state='seating'; table.customer=cust; customers.push(cust);
  shiftSpawned++; state.shift.guests+=party;
  char.setBubble(party>=4?'Nhóm mình '+party+' người nhé!':'Cho mình bàn nướng nhé!',3);
  return true;
}
function orderFor(cust){
  const weights=[30,24,14,14,12,6];
  let r=Math.random()*100,item=MENU[0];
  for(let i=0;i<MENU.length;i++){ if(r<weights[i]){item=MENU[i];break;} r-=weights[i]; }
  cust.item=item;
  const qty=Math.max(1,Math.round(cust.party/2));
  cust.qty=qty;
  const need=item.meat*qty;
  if(state.stockKg<need){
    cust.char.setBubble('Hết thịt rồi à? Thôi mình đi quán khác…',3.5);
    cust.stage='leave'; cust.table.state='empty'; cust.table.customer=null;
    state.reputation=clamp(state.reputation-3,0,100);
    toast(`Bàn ${cust.table.id} bỏ đi vì kho thiếu thịt. Nhập thêm hàng trong Quản lý.`);
    sfx.bad(); refreshHUD(); return;
  }
  state.stockKg-=need;
  state.shift.cost+=item.cost*qty;
  kitchenQueue.push({tableId:cust.table.id,item,qty,timer:item.cook,ready:false});
  cust.table.state='waiting'; cust.stage='wait';
  cust.char.setBubble(`Cho mình ${qty} ${item.name}!`,3.5);
  refreshHUD();
}
function pickupDish(){
  if(carrying){toast('Mày đang bưng món rồi, mang ra bàn trước đã.');return;}
  const ready=kitchenQueue.find(q=>q.ready);
  if(!ready){toast('Bếp chưa ra món nào. Chờ Tuấn một chút.');return;}
  kitchenQueue.splice(kitchenQueue.indexOf(ready),1);
  carrying={tableId:ready.tableId,item:ready.item,qty:ready.qty};
  const t=world.tables.find(x=>x.id===ready.tableId);
  if(t)t.state='ready';
  sfx.good(); rebuildInteractables(); refreshHUD();
  toast(`Bưng ${ready.item.name} ra Bàn ${ready.tableId}.`);
}
function serveTable(tableId){
  const t=world.tables.find(x=>x.id===tableId);
  if(!t||!t.customer)return;
  if(!carrying||carrying.tableId!==tableId){
    toast(`Phải lấy món của Bàn ${tableId} từ bếp trước.`); return;
  }
  carrying=null; deliverToTable(t);
}
function deliverToTable(t){
  const cust=t.customer; if(!cust)return;
  t.state='eating'; cust.stage='eat'; cust.timer=9+Math.random()*5;
  cust.char.setBubble('Thịt thơm quá, cảm ơn nhé!',3);
  sfx.good(); rebuildInteractables(); refreshHUD();
}
function collectPayment(tableId){
  const t=world.tables.find(x=>x.id===tableId);
  if(!t||!t.customer||t.customer.paid)return;
  finishPayment(t,true);
}
function finishPayment(t,collectedByPlayer){
  const cust=t.customer; if(!cust||cust.paid)return;
  cust.paid=true;
  const total=priceOf(cust.item)*cust.qty;
  state.shift.revenue+=total;
  addMoney(total,`Bàn ${t.id} thanh toán`);
  const sat=clamp(Math.round(cust.patience),5,100);
  state.shift.satisfaction+=sat; state.shift.ratings++;
  state.shift.served++;
  state.reputation=clamp(state.reputation+(sat>=75?1.2:sat>=45?.2:-2),0,100);
  cust.char.setBubble(sat>=75?'Ngon lắm, mình sẽ quay lại!':'Cảm ơn quán nhé.',3);
  cust.stage='leave'; t.state='empty'; t.customer=null;
  sfx.cash();
  if(state.shift.served>=6&&state.quest===5){
    state.quest=6; shiftActive=false;
    setTimeout(()=>showReport(),900);
  }
  rebuildInteractables(); refreshHUD(); save();
}
function updateShift(dt){
  if(shiftActive){
    shiftTimer-=dt;
    const interval=Math.max(4.5,8.5-(state.shift.marketingBoost||0));
    if(shiftTimer<=0&&shiftSpawned<9){
      if(spawnCustomer())shiftTimer=interval*(0.75+Math.random()*.5);
      else shiftTimer=2;
    }
  }
  // Kitchen
  for(const q of kitchenQueue){
    if(!q.ready){
      q.timer-=dt;
      if(q.timer<=0){
        q.ready=true;
        const t=world.tables.find(x=>x.id===q.tableId);
        if(t&&t.state==='waiting')t.state='ready';
        toast(`Bếp ra món: ${q.item.name} cho Bàn ${q.tableId}.`);
        beep(880,.12,'triangle',.05);
        rebuildInteractables();
      }
    }
  }
  // Customers
  for(let i=customers.length-1;i>=0;i--){
    const c=customers[i]; let moving=false;
    if(c.stage==='enter'){
      const seat=c.table.seats[3];
      const target=new THREE.Vector3(seat.x,0,seat.z+.55);
      moving=moveToward(c.char,target,2.5,dt);
      if(!moving){c.stage='order';c.timer=1.6;c.char.group.position.y=-.32;}
    }else if(c.stage==='order'){
      c.timer-=dt; if(c.timer<=0)orderFor(c);
    }else if(c.stage==='wait'){
      c.patience-=dt*1.55;
      if(c.patience<45&&Math.random()<dt*.25)c.char.setBubble('Món của mình lâu quá…',2.5);
      if(c.patience<=0){
        c.char.setBubble('Chờ lâu quá, mình đi đây!',3);
        c.stage='leave'; c.table.state='empty'; c.table.customer=null;
        state.reputation=clamp(state.reputation-4,0,100); sfx.bad();
        rebuildInteractables();
      }
    }else if(c.stage==='eat'){
      c.timer-=dt;
      if(c.timer<=0){
        c.stage='pay'; c.timer=14; c.table.state='paying';
        c.char.setBubble('Cho mình tính tiền nhé!',4);
        rebuildInteractables();
      }
    }else if(c.stage==='pay'){
      c.timer-=dt;
      if(c.timer<=0)finishPayment(c.table,false);
    }else if(c.stage==='leave'){
      c.char.group.position.y=0;
      moving=moveToward(c.char,new THREE.Vector3((c.table.id-3)*2,0,20),3,dt);
      if(!moving){scene.remove(c.char.group);customers.splice(i,1);continue;}
    }
    c.char.update(dt,moving,1);
  }
  updateMaiAI(dt);
}
function moveToward(char,target,speed,dt){
  const dx=target.x-char.pos.x,dz=target.z-char.pos.z;
  const d=Math.hypot(dx,dz);
  if(d<.18)return false;
  char.faceToward(target,dt);
  char.pos.x+=dx/d*speed*dt; char.pos.z+=dz/d*speed*dt;
  return true;
}
function updateMaiAI(dt){
  if(!state.hired.mai||state.quest<5)return;
  const mai=npcs.mai; let moving=false;
  if(maiAI.stage==='idle'){
    const ready=kitchenQueue.find(q=>q.ready&&(!carrying||carrying.tableId!==q.tableId));
    const paying=world.tables.find(t=>t.state==='paying');
    if(ready){maiAI.stage='toKitchen';maiAI.tableId=ready.tableId;}
    else if(paying){maiAI.stage='toPay';maiAI.tableId=paying.id;}
    else{
      const home=new THREE.Vector3(-2.5,0,2.8);
      if(dist2D(mai.pos,home)>.4)moving=moveToward(mai,home,2.6,dt);
    }
  }else if(maiAI.stage==='toKitchen'){
    moving=moveToward(mai,new THREE.Vector3(5.6,0,-4.55),3.4,dt);
    if(!moving){
      const idx=kitchenQueue.findIndex(q=>q.ready&&q.tableId===maiAI.tableId);
      if(idx>=0){kitchenQueue.splice(idx,1);mai.tray.visible=true;maiAI.stage='toTable';}
      else maiAI.stage='idle';
    }
  }else if(maiAI.stage==='toTable'){
    const t=world.tables.find(x=>x.id===maiAI.tableId);
    if(!t||!t.customer){mai.tray.visible=false;maiAI.stage='idle';}
    else{
      moving=moveToward(mai,new THREE.Vector3(t.pos.x,0,t.pos.z+1.85),3.4,dt);
      if(!moving){mai.tray.visible=false;deliverToTable(t);maiAI.stage='idle';}
    }
  }else if(maiAI.stage==='toPay'){
    const t=world.tables.find(x=>x.id===maiAI.tableId);
    if(!t||t.state!=='paying')maiAI.stage='idle';
    else{
      moving=moveToward(mai,new THREE.Vector3(t.pos.x,0,t.pos.z+1.85),3.4,dt);
      if(!moving){finishPayment(t,false);maiAI.stage='idle';}
    }
  }
  mai.update(dt,moving,1.15);
}

/* ---------- Report / dashboard ---------- */
function shiftProfit(){ return state.shift.revenue-state.shift.cost; }
function showReport(){
  world.setOpen(false);
  const profit=shiftProfit();
  const avgSat=state.shift.ratings?Math.round(state.shift.satisfaction/state.shift.ratings):0;
  $('report-title').textContent=`Ngày ${state.day} khép lại`;
  $('report-lines').innerHTML=[
    ['Doanh thu',fmtFull(state.shift.revenue)],
    ['Giá vốn món ăn',fmtFull(state.shift.cost)],
    ['Lãi gộp ca',fmtFull(profit)],
    ['Lượt khách',state.shift.guests+' người'],
    ['Nhóm đã phục vụ',state.shift.served+' nhóm'],
    ['Hài lòng trung bình',avgSat+'/100'],
    ['Tiền mặt còn lại',fmtFull(state.money)],
  ].map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('');
  const choices=$('report-choices'); choices.innerHTML='';
  const options=[
    {label:'Thưởng đội ngũ 2 triệu — giữ người ở lại với SUMI',apply:()=>{addMoney(-2_000_000,'Thưởng đội ngũ');rel('mai',8);rel('tuan',8);}},
    {label:'Đầu tư quảng cáo 3 triệu — ngày mai đông khách hơn',apply:()=>{addMoney(-3_000_000,'Quảng cáo');state.shift.marketingBoost=2.2;}},
    {label:'Giữ tiền mặt — an toàn là trên hết',apply:()=>{state.reputation=clamp(state.reputation+.5,0,100);}},
  ];
  for(const opt of options){
    const btn=document.createElement('button'); btn.type='button'; btn.textContent=opt.label;
    btn.onclick=async()=>{
      opt.apply();
      $('report').classList.add('hidden');
      state.day++; state.quest=5;
      await showDialogue([
        {who:'linh',text:profit>=0?'Ca đầu tiên có lãi. Không nhiều, nhưng là tiền thật từ khách thật. SUMI sống được rồi, Nam.':'Ca đầu tiên chưa lãi, nhưng khách đã biết tới SUMI. Mình phải sửa tốc độ phục vụ và giữ kho đừng thiếu.'},
        {who:'nam',text:'Đây mới là viên gạch đầu tiên. Ngày mai mình làm tốt hơn hôm nay.'},
      ]);
      startShift(); rebuildInteractables(); save(); refreshHUD();
    };
    choices.appendChild(btn);
  }
  $('report').classList.remove('hidden');
  sfx.quest();
}
function renderDashboard(){
  $('dash-money').textContent=fmt(state.money);
  $('dash-profit').textContent=`Lãi gộp ca: ${fmt(shiftProfit())}`;
  $('dash-revenue').textContent=fmt(state.shift.revenue);
  $('dash-guests').textContent=`${state.shift.guests} lượt khách · ${state.shift.served} nhóm đã phục vụ`;
  $('dash-stock').textContent=`${state.stockKg.toFixed(1)} kg`;
  $('dash-rep').textContent=`${Math.round(state.reputation)}/100`;
  $('dash-satisfaction').textContent=state.shift.ratings?`Hài lòng: ${Math.round(state.shift.satisfaction/state.shift.ratings)}/100`:'Hài lòng: chưa có dữ liệu';
  const menuEl=$('menu-list'); menuEl.innerHTML='';
  for(const item of MENU){
    const row=document.createElement('div'); row.className='menu-row';
    row.innerHTML=`<div><b>${item.name}</b><small>${item.desc} · Giá vốn ${fmt(item.cost)}</small></div>`;
    const controls=document.createElement('div'); controls.className='price-controls';
    const minus=document.createElement('button'); minus.textContent='−';
    const price=document.createElement('b'); price.textContent=fmt(priceOf(item));
    const plus=document.createElement('button'); plus.textContent='+';
    minus.onclick=()=>{state.prices[item.id]=Math.max(10000,priceOf(item)-5000);renderDashboard();save();};
    plus.onclick=()=>{state.prices[item.id]=priceOf(item)+5000;renderDashboard();save();};
    controls.append(minus,price,plus); row.appendChild(controls); menuEl.appendChild(row);
  }
  $('staff-list').innerHTML=[
    ['Mai','Phục vụ',state.hired.mai,state.relationships.mai],
    ['Tuấn','Bếp trưởng',state.hired.tuan,state.relationships.tuan],
    ['Linh','Sổ sách / đồng hành',true,state.relationships.linh],
  ].map(([n,r,hired,relv])=>`<div class="staff-row"><div><b>${n}</b><small>${r}</small></div><span>${hired?'Đang làm việc':'Chưa vào đội'} · Thân thiết ${Math.round(relv)}/100</span></div>`).join('');
}
function toggleDashboard(force){
  dashboardOpen=force??!dashboardOpen;
  $('dashboard').classList.toggle('hidden',!dashboardOpen);
  if(dashboardOpen)renderDashboard();
}
$('dashboard-close').onclick=()=>toggleDashboard(false);
$('btn-dashboard').onclick=()=>toggleDashboard();
$('btn-restock').onclick=()=>{
  if(state.money<6_000_000){toast('Không đủ tiền nhập hàng.');sfx.bad();return;}
  addMoney(-6_000_000,'Nhập 20 kg thịt'); state.stockKg+=20; renderDashboard(); refreshHUD(); save();
};
$('btn-marketing').onclick=()=>{
  if(state.money<3_000_000){toast('Không đủ tiền quảng cáo.');sfx.bad();return;}
  addMoney(-3_000_000,'Quảng cáo địa phương'); state.shift.marketingBoost=2.2; renderDashboard(); save();
  toast('Quảng cáo đang chạy, khách sẽ tới đông hơn.');
};
$('btn-end-day').onclick=()=>{
  if(state.quest<5){toast('Quán chưa mở ca, chưa kết ca được.');return;}
  toggleDashboard(false); shiftActive=false; state.quest=6; showReport();
};

/* ---------- Input ---------- */
addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(e.code==='Tab'){e.preventDefault();if(started)toggleDashboard();}
  if(e.code==='KeyE'&&started&&!dialogueOpen&&!dashboardOpen)tryInteract();
  if(e.code==='Space'&&dialogueOpen){e.preventDefault();nextLine();}
  if(e.code==='Escape'){toggleDashboard(false);}
});
addEventListener('keyup',e=>keys[e.code]=false);
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
let dragging=false,lastPX=0,lastPY=0;
canvas.addEventListener('pointerdown',e=>{dragging=true;lastPX=e.clientX;lastPY=e.clientY;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{
  if(!dragging)return;
  camYaw-=(e.clientX-lastPX)*.006;
  camPitch=clamp(camPitch+(e.clientY-lastPY)*.004,.2,.95);
  lastPX=e.clientX;lastPY=e.clientY;
});
canvas.addEventListener('pointerup',()=>dragging=false);
canvas.addEventListener('wheel',e=>{camDist=clamp(camDist+e.deltaY*.02,7.5,20);},{passive:true});

const joyEl=$('joystick'),stick=$('stick');
let joyPointer=null;
joyEl.addEventListener('pointerdown',e=>{joyPointer=e.pointerId;joyEl.setPointerCapture(e.pointerId);updateJoy(e);});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)updateJoy(e);});
const endJoy=e=>{if(e.pointerId===joyPointer){joyPointer=null;joy.x=0;joy.y=0;stick.style.transform='translate(0,0)';}};
joyEl.addEventListener('pointerup',endJoy); joyEl.addEventListener('pointercancel',endJoy);
function updateJoy(e){
  const r=joyEl.getBoundingClientRect();
  let dx=(e.clientX-(r.left+r.width/2))/(r.width/2);
  let dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
  const len=Math.hypot(dx,dy); if(len>1){dx/=len;dy/=len;}
  joy.x=dx;joy.y=dy;
  stick.style.transform=`translate(${dx*36}px,${dy*36}px)`;
}
$('touch-interact').onclick=()=>{if(dialogueOpen)nextLine();else tryInteract();};
$('touch-run').addEventListener('pointerdown',()=>touchRun=true);
$('touch-run').addEventListener('pointerup',()=>touchRun=false);
$('touch-camera').onclick=()=>{camYaw=0;camPitch=.42;camDist=11.5;toast('Camera đã về góc nhìn quán.');};

async function tryInteract(){
  const it=nearestInteractable();
  if(!it)return;
  await it.action();
  rebuildInteractables(); refreshHUD();
}

/* ---------- Movement / camera ---------- */
const colliders=[
  ...world.tables.map(t=>({x:t.pos.x,z:t.pos.z,r:1.55})),
  {x:-5.2,z:-6.4,r:2.6},{x:5.6,z:-6.55,r:2.9},{x:10,z:-6.9,r:1.5},
];
function updatePlayer(dt){
  if(dialogueOpen||dashboardOpen||paused||!started){player.update(dt,false);return;}
  let ix=0,iz=0;
  if(keys.KeyW||keys.ArrowUp)iz-=1;
  if(keys.KeyS||keys.ArrowDown)iz+=1;
  if(keys.KeyA||keys.ArrowLeft)ix-=1;
  if(keys.KeyD||keys.ArrowRight)ix+=1;
  ix+=joy.x; iz+=joy.y;
  const len=Math.hypot(ix,iz);
  const moving=len>.12;
  if(moving){
    ix/=Math.max(1,len); iz/=Math.max(1,len);
    const run=keys.ShiftLeft||keys.ShiftRight||touchRun;
    const speed=run?7.2:4.4;
    // Camera-relative movement: forward is away from camera
    const sin=Math.sin(camYaw),cos=Math.cos(camYaw);
    const wx=ix*cos+iz*sin, wz=-ix*sin+iz*cos;
    // The mapping above is tuned so W walks into the restaurant from spawn.
    player.pos.x+=wx*speed*dt;
    player.pos.z+=wz*speed*dt;
    player.faceToward(new THREE.Vector3(player.pos.x+wx,0,player.pos.z+wz),dt);
    player.update(dt,true,run?1.35:1);
  }else player.update(dt,false);
  player.pos.x=clamp(player.pos.x,-16,16);
  player.pos.z=clamp(player.pos.z,-7.2,21);
  for(const c of colliders){
    const dx=player.pos.x-c.x,dz=player.pos.z-c.z,d=Math.hypot(dx,dz);
    if(d>0&&d<c.r){player.pos.x=c.x+dx/d*c.r;player.pos.z=c.z+dz/d*c.r;}
  }
  const it=nearestInteractable();
  $('interact-prompt').classList.toggle('hidden',!it||dialogueOpen);
  if(it)$('interact-text').textContent=it.label;
}
function updateCamera(dt){
  const target=new THREE.Vector3(player.pos.x,1.7,player.pos.z);
  const cx=target.x+Math.sin(camYaw)*Math.cos(camPitch)*camDist;
  const cz=target.z+Math.cos(camYaw)*Math.cos(camPitch)*camDist;
  const cy=target.y+Math.sin(camPitch)*camDist;
  camera.position.lerp(new THREE.Vector3(cx,cy,cz),Math.min(1,dt*5));
  camera.lookAt(target.x,target.y,target.z-1.2);
}

/* ---------- Menu / boot ---------- */
function resize(){
  const w=innerWidth,h=innerHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix();
  $('touch').classList.toggle('hidden',!(started&&matchMedia('(pointer:coarse)').matches));
}
addEventListener('resize',resize); resize();

async function beginGame(fresh){
  if(fresh){clearSave();state=defaultState();world.setBuildTier(null);}
  started=true; paused=false;
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('quest').classList.remove('hidden');
  resize(); rebuildInteractables(); refreshHUD();
  if(state.hired.mai)npcs.mai.pos.set(-2.5,0,2.8);
  if(state.quest>=5&&state.quest<6)startShift();
  if(fresh&&!AUTOTEST){
    await showDialogue([
      {who:'nam',text:'Chiềng Sinh, buổi tối đầu tiên của giấc mơ. Mình là Nam, hai mươi ba tuổi, và mình sẽ xây SUMI từ con số nhỏ nhất.'},
      {who:'linh',text:'Đừng mơ một mình nữa. Tao ở đây. Trước mắt là mặt bằng của chú Sơn, qua nói chuyện với chú ấy đi.'},
    ]);
  }
  save();
}
$('btn-new').onclick=()=>beginGame(true);
$('btn-continue').onclick=()=>beginGame(false);
$('btn-how').onclick=()=>$('how').classList.toggle('hidden');
if(!loadSave())$('btn-continue').textContent='Chơi ngay từ đầu';
$('btn-save').onclick=()=>save(true);
$('btn-sound').onclick=()=>{state.sound=!state.sound;toast(state.sound?'Đã bật tiếng.':'Đã tắt tiếng.');save();};
$('btn-pause').onclick=()=>{paused=!paused;toast(paused?'Đã tạm dừng. Bấm Ⅱ để chơi tiếp.':'Chơi tiếp nào.');};

camera.position.set(player.pos.x,7.2,player.pos.z+10.5);
camera.lookAt(player.pos.x,1.7,player.pos.z-1.2);
let last=performance.now(), autosaveT=0;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.05,(now-last)/1000); last=now;
  if(!paused){
    updatePlayer(dt);
    if(started&&!dialogueOpen)updateShift(dt);
    for(const [id,c] of Object.entries(npcs)){
      if(id!=='mai'||state.quest<5)c.update(dt,false);
    }
    world.update(dt);
    markers.forEach((m,i)=>{
      m.position.y=Math.sin(now*.003+i)*.08;
      if(m.userData.ring)m.userData.ring.scale.setScalar(1+Math.sin(now*.005+i)*.12);
    });
    autosaveT+=dt;
    if(started&&autosaveT>12){autosaveT=0;save();}
  }
  updateCamera(dt);
  renderer.render(scene,camera);
}
requestAnimationFrame(loop);
setTimeout(()=>$('loading').classList.add('hidden'),450);

/* ---------- Automated smoke test (only with ?autotest) ---------- */
if(AUTOTEST){
  (async()=>{
    const log=[];
    try{
      await beginGame(true);
      const go=async(x,z)=>{player.pos.set(x,0,z);await new Promise(r=>setTimeout(r,80));};
      await go(npcs.son.pos.x,npcs.son.pos.z+1.4); await tryInteract(); log.push('lease:'+state.quest+':rent'+state.rent);
      for(const [x,z] of [[-10.6,-5.6],[5.6,-4.6],[10,-4.9]]){await go(x,z);await tryInteract();}
      log.push('inspect:'+state.quest);
      await go(npcs.linh.pos.x,npcs.linh.pos.z+1.4); await tryInteract(); log.push('build:'+state.quest+':'+state.buildTier+':money'+state.money);
      await go(npcs.mai.pos.x,npcs.mai.pos.z+1.4); await tryInteract();
      await go(npcs.tuan.pos.x,npcs.tuan.pos.z+1.4); await tryInteract(); log.push('hire:'+state.quest);
      await go(npcs.thao.pos.x,npcs.thao.pos.z+1.4); await tryInteract(); log.push('stock:'+state.quest+':'+state.stockKg+'kg');
      // Fast-forward shift: spawn, cook, serve, pay through real systems
      for(let i=0;i<6;i++){
        spawnCustomer();
        const c=customers[customers.length-1];
        c.char.pos.copy(c.table.seats[3]); c.stage='order'; c.timer=0;
        updateShift(.1);
        const q=kitchenQueue.find(x=>x.tableId===c.table.id);
        if(q){q.timer=0;updateShift(.1);}
        await go(5.6,-4.4); pickupDish();
        await go(c.table.pos.x,c.table.pos.z+1.9); serveTable(c.table.id);
        c.timer=0; updateShift(.1);
        collectPayment(c.table.id);
      }
      log.push('shift:served'+state.shift.served+':revenue'+state.shift.revenue+':quest'+state.quest);
      toggleDashboard(true); renderDashboard();
      log.push('dashboard:ok');
      save();
      const reloaded=loadSave();
      log.push('save:'+(reloaded&&reloaded.quest===state.quest?'ok':'fail'));
      window.__SUMI_TEST__={ok:true,log,state:{quest:state.quest,money:state.money,served:state.shift.served}};
      document.title='AUTOTEST OK '+log.join(' | ');
      toast('AUTOTEST OK: '+log.join(' · '),12000);
    }catch(err){
      window.__SUMI_TEST__={ok:false,log,error:String(err&&err.stack||err)};
      document.title='AUTOTEST FAIL '+err.message;
      const f=$('fatal'); f.classList.remove('hidden'); f.textContent='AUTOTEST FAIL: '+err.message+'\n'+log.join('\n');
    }
  })();
}
window.addEventListener('error',e=>{
  if(AUTOTEST)return;
  console.error(e.error||e.message);
});
