import {relayFrame} from "./probe.js?v=23";
import {PROBE,probe,recovering,projects,add,cross,dot,len,unit,clamp,create,chase,focalLength,engage,navigate,pilot,step,metrics,STEP,KM} from "./flight.js?v=23";
import {engine} from "./renderer.js?v=23";

const $=id=>document.getElementById(id),canvas=$("world");
const s=create(), keys=new Set(), touches=new Map();
const locks=[...document.querySelectorAll(".lock")];
const routes=[...document.querySelectorAll(".route")];
let english=!navigator.language.toLowerCase().startsWith("zh");
try{
  const saved=localStorage.getItem("skadi.language");
  if(saved)english=saved==="en";
}catch{}
const tr=(zh,en)=>english?en:zh;
const names=locks.map(b=>b.querySelector("strong"));
const descriptions=locks.map(b=>b.querySelector(".summary"));
const translated=[...document.querySelectorAll("[data-en]")].map(el=>[el,el.textContent]);
function label(el,text,shortcut=""){
  el.setAttribute("aria-label",text);
  el.title=text+shortcut;
}
function language(){
  document.documentElement.lang=tr("zh-CN","en");
  document.title=tr("Skadi · 深空探索","Skadi · Deep Space");
  $("language").textContent=tr("EN","中");
  $("language").lang=tr("en","zh-CN");
  label($("language"),tr("English","切换至中文"));
  for(const [el,zh] of translated)el.textContent=tr(zh,el.dataset.en);
  $("beacon").setAttribute("aria-label",tr("跟随探测器","Follow probe"));
  label($("archive"),tr("已读日志","Saved log"));
  label($("seal"),tr("合上日志","Close log"));
  label($("help"),tr("驾驶说明","Flight manual"),"  /");
  label($("hide"),tr("隐藏仪表","Hide controls"),"  H");
  label($("unlock"),tr("取消锁定","Unlock target"));
  label($("home"),tr("返回 Skadi 的 GitHub 主页","Skadi on GitHub"));
  canvas.setAttribute("aria-label",tr("深空星系。拖动转向，按 / 查看驾驶说明。","Drag to steer. Press / for flight controls."));
  $("movie").alt=tr("深空巡航动画","Deep space animation");
  $("nav").setAttribute("aria-label",tr("项目导航","Projects"));
  document.querySelectorAll(".close").forEach(b=>label(b,tr("关闭","Close")));
  locks.forEach((button,i)=>{
    const name=names[i].textContent;
    label(button,offline?name:tr("锁定","Lock onto ")+name);
    button.setAttribute("aria-describedby",descriptions[i].id);
    routes[i].textContent=tr("自动导航","Fly");
    label(routes[i],tr("自动导航至","Fly to ")+name);
  });
  document.onfullscreenchange();
  controls();
  if(!offline)instruments();
}
$("language").onclick=()=>{
  english=!english;
  try{localStorage.setItem("skadi.language",tr("zh","en"))}catch{}
  language();
  tip(paused?tr("模拟已暂停","Paused"):"",0);
};
const coarse=matchMedia("(pointer:coarse)").matches;
const focal=()=>focalLength(s,innerHeight/innerWidth);
let view=chase(s,0,focal(),innerHeight/innerWidth);
let dragYaw=0,dragPitch=0,dragRoll=0;
const fmt=x=>Math.round(x*KM).toLocaleString("en-US");
let boostTouch=false,burstTap=false,brakeTap=false;
let paused=false,departure=0;
let gentle=matchMedia("(prefers-reduced-motion: reduce)").matches;
let lock=-1,hover=null,timer,stickX=0,stickZ=0,braking=false,wheel=0,offline=false;
function tip(msg,ms=4200){
  clearTimeout(timer);$("tip").textContent=msg;
  if(ms)timer=setTimeout(()=>$("tip").textContent="",ms);
}
function controls(){
  $("mode").querySelector("span").textContent=s.auto?tr("接管驾驶","Pilot"):tr("自动巡航","Cruise");
  const pause=$("pause"),label=paused?tr("继续","Resume"):tr("暂停","Pause");
  pause.classList.toggle("active",paused);
  pause.setAttribute("aria-label",label);pause.title=label+"  P";
  $("match").textContent=s.match>=0?tr("结束伴飞","Unsync"):tr("伴飞","Sync");
  $("aim").hidden=s.auto;
}
function manual(){
  if(recovering(s))return;
  if(s.auto){pilot(s);clearVisit();dirty=true;controls()}
  gentle=false;tip("");
}
function reset(){
  releaseMouse();
  dragYaw=dragPitch=dragRoll=0;keys.clear();touches.clear();braking=boostTouch=burstTap=brakeTap=false;stickX=stickZ=wheel=0;
  $("stick").hidden=true;hover=null;
}
function closePanels(){
  for(const id of ["menu","help"]){
    const opener=$(id),panel=$(opener.getAttribute("aria-controls"));
    const restore=panel.contains(document.activeElement);
    panel.hidden=true;
    opener.setAttribute("aria-expanded","false");
    if(restore)opener.focus({preventScroll:true});
  }
}
function select(i){
  if(s.route>=0)manual();
  closePanels();s.match=-1;lock=i;hover=null;
  if(i>=0){
    manual();
    $("info").textContent=descriptions[i].textContent;tip("");
  }
  controls();instruments();
}
function fly(i){
  if(recovering(s))return;
  reset();select(i);paused=false;
  navigate(s,projects[i]);departure=metrics(s,s.b[projects[i]]).range;
  controls();instruments();
}
routes.forEach((button,i)=>button.onclick=()=>fly(i));
$("fly").onclick=()=>{
  if(s.route<0)return fly(lock);
  manual();
  instruments();
};
for(const id of ["menu","help"]){
  const opener=$(id),panel=$(opener.getAttribute("aria-controls"));
  opener.onclick=()=>{
    const show=panel.hidden;
    tip("");closePanels();
    if(show){
      panel.hidden=false;
      opener.setAttribute("aria-expanded","true");
      panel.scrollTop=0;
      panel.querySelector(".close").focus({preventScroll:true});
    }
    if(!offline)instruments();
  };
}
document.querySelectorAll(".close").forEach(a=>a.onclick=closePanels);
locks.forEach((button,i)=>button.onclick=()=>select(i));
$("unlock").onclick=()=>select(-1);
$("match").onclick=()=>{s.parked=s.match>=0;s.match=s.match>=0?-1:projects[lock];controls()};
$("mode").onclick=()=>{
  if(recovering(s))return;
  $("mode").blur();
  const wasAuto=s.auto;
  closePanels();reset();select(-1);paused=gentle=false;
  if(wasAuto)manual();else engage(s);
  dirty=true;
  controls();
};
$("pause").onclick=()=>{reset();paused=!paused;controls();tip(paused?tr("模拟已暂停","Paused"):"",0)};
$("hide").onclick=()=>{closePanels();$("hud").hidden=!$("hud").hidden};
$("full").onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{tip(tr("浏览器未开放全屏，请使用浏览器的全屏选项。","Use your browser’s fullscreen option."))}
};
document.onfullscreenchange=()=>{
  const label=document.fullscreenElement?tr("退出全屏","Exit fullscreen"):tr("全屏","Fullscreen");
  $("full").title=label;$("full").setAttribute("aria-label",label);
};
canvas.ondblclick=()=>{if(!coarse)$("full").click()};
$("movie").ondblclick=()=>$("full").click();
function fallback(){
  offline=true;clearVisit();
  $("beacon").hidden=$("readLog").hidden=true;
  $("poster")?.remove();
  for(const id of ["world","mode","pause","help","brake","boost","hide","readout","aim","arrow","drift"])$(id).hidden=true;
  $("hud").hidden=false;$("nav").hidden=false;$("guide").hidden=true;
  routes.forEach(b=>b.hidden=true);
  locks.forEach(b=>b.disabled=true);
  $("movie").src="https://raw.githubusercontent.com/Skadi2333215/Skadi2333215/main/assets/orbit"+(innerWidth<700?"-mobile":"")+".webp";
  $("movie").hidden=false;
  $("menu").setAttribute("aria-expanded","true");
  language();
  tip(tr("实时画面不可用，已切换为动画。","Live view unavailable. Showing animation."));
}
function project(v){
  const z=dot(v,view.f),x=dot(v,cross(view.f,view.u)),y=-dot(v,view.u);
  const k=innerWidth*focal()/Math.max(.001,z);
  return {x:x*k,y:y*k,z};
}
function hit(x,y){
  let ray=add(view.f,cross(view.f,view.u),(x/innerWidth-.5)/focal());
  ray=unit(add(ray,view.u,(innerHeight/2-y)/(innerWidth*focal())));
  let best=Infinity,id=-1;
  s.b.forEach((b,i)=>{
    const d=add(b.p,view.p,-1),z=dot(d,ray);
    if(z<=0)return;
    const h=b.r*b.r-dot(d,d)+z*z;
    if(h>0&&z-Math.sqrt(h)<best){best=z-Math.sqrt(h);id=i}
  });
  return projects.indexOf(id);
}
function marker(el,x,y){
  el.style.left=innerWidth/2+x+"px";el.style.top=innerHeight/2+y+"px";
}
const logKey="skadi.log.orbit-01";
try{$("archive").hidden=localStorage.getItem(logKey)!=="read"}catch{}
function followProbe(){
  if(recovering(s))return;
  $("beacon").blur();
  reset();select(-1);paused=gentle=false;
  navigate(s,PROBE);
  controls();instruments();
}
$("beacon").onclick=followProbe;
function updateProbe(){
  const light=$("beacon"),relay=view.relay;
  light.hidden=!relay;
  if(relay){
    const {x,y,size}=relay;
    marker(light,x,y);
    light.style.width=Math.max(56,size)+"px";
    light.style.height=Math.max(56,size*.44)+"px";
    light.style.pointerEvents=s.route===PROBE?"none":"auto";
    // A paired flash distinguishes the beacon from single points of starlight.
    const phase=s.t%2.2;
    const flash=Math.max(0,1-Math.abs(phase-.22)/.22,1-Math.abs(phase-.78)/.22);
    const lamp=light.lastElementChild;
    lamp.style.opacity=(.18+.82*flash)*clamp(size/48,0,1);
    lamp.style.transform=`translate(${relay.lampX}px,${relay.lampY}px) scale(${1+flash*.75})`;
  }
  $("readLog").hidden=recovering(s)||len(add(probe(s).p,s.p,-1))>.52||$("hud").hidden||!$("nav").hidden||!$("guide").hidden||$("letter").open;
}
function readOnSite(){
  if(recovering(s))return;
  if(metrics(s,probe(s)).range>.52)return;
  followProbe();
  s.v=probe(s).v;
  $("archive").hidden=false;
  try{localStorage.setItem(logKey,"read")}catch{}
  openLetter();
}
function openLetter(){
  reset();closePanels();tip("");
  // Shut down both nozzles even when the flight clock is paused.
  s.reading=true;
  s.engine=s.jet=s.burst=0;
  s.boost=false;
  dirty=true;
  $("letter").showModal();
  $("letter").scrollTop=0;
  $("readLog").hidden=true;
}
$("readLog").onclick=readOnSite;
$("archive").onclick=()=>{
  if(recovering(s))return;
  s.readHold=s.match<0&&!s.arrived;
  openLetter();
};
$("letter").onclose=()=>{
  s.readHold=s.reading=false;
  if(!offline)updateProbe();
};
function clearVisit(){
  $("visit").hidden=true;
  $("visit").removeAttribute("href");
  $("readout").classList.remove("arrived");
}
function instruments(){
  if(!offline&&draw)updateProbe();
  if($("hud").hidden)return;
  const bow=project(s.f),drift=project(s.v);
  marker($("aim"),bow.x,bow.y);
  $("drift").hidden=s.auto||drift.z<.001||Math.hypot(drift.x-bow.x,drift.y-bow.y)<9;
  if(!$("drift").hidden)marker($("drift"),drift.x,drift.y);
  const status=paused?"PAUSED":s.reading?"ENGINE OFF":recovering(s)?"TUMBLE":s.impact&&s.t-s.impact.time<.6?"CONTACT":s.readHold?"HOLD":s.route===PROBE&&s.arrived?"SYNC":s.arrived?"IN ORBIT":s.route>=0?"AUTOPILOT":s.slow?"BRAKING":s.parked?"HOLD":s.match>=0?"SYNC":s.auto?"CRUISE":s.burst>0?"SUPER":s.boost?"BOOST":"MANUAL";
  $("status").firstElementChild.textContent=status;
  $("status").lastElementChild.textContent=fmt(s.readHold?0:len(s.v))+" km/s";
  let i=lock;
  if(i<0&&hover)i=hit(...hover);
  if(i<0&&!s.auto)i=projects.findIndex(id=>metrics(s,s.b[id]).range<.48);
  if(i<0&&!s.auto){
    const center=hit(innerWidth/2,innerHeight/2);
    if(center>=0&&metrics(s,s.b[projects[center]]).range<9)i=center;
  }
  $("arrow").hidden=true;
  $("readout").hidden=s.route===PROBE||!$("readLog").hidden||i<0||!$("nav").hidden||!$("guide").hidden;
  if($("readout").hidden){clearVisit();return}
  const b=s.b[projects[i]],q=project(add(b.p,s.p,-1)),{range,closing}=metrics(s,b);
  const guiding=s.route>=0,arrived=s.arrived&&s.route===projects[i];
  if(lock>=0&&!arrived){
    const edge=Math.max(Math.abs(q.x)/(innerWidth*.42),Math.abs(q.y)/(innerHeight*.33));
    const arrow=$("arrow");
    arrow.classList.toggle("sight",edge<=1&&q.z>0);
    if(edge>1||q.z<=0){
      const k=edge||1;
      marker($("arrow"),edge?q.x/k:0,edge?q.y/k:-innerHeight*.33);
      $("arrow").style.transform="translate(-50%,-50%) rotate("+Math.atan2(q.x,-q.y)+"rad)";
      arrow.hidden=false;
    }else{
      const radius=innerWidth*focal()*b.r/q.z;
      if(radius<innerWidth*.18){
        marker(arrow,q.x,q.y);
        arrow.style.transform="translate(-50%,-50%)";
        arrow.style.setProperty("--size",Math.max(25,2*radius+16)+"px");
        arrow.hidden=false;
      }
    }
  }
  if(arrived){
    $("readout").classList.add("arrived");
    $("visit").href="https://github.com/Skadi2333215/"+locks[i].dataset.repo;
    $("visit").hidden=false;
  }else clearVisit();
  $("details").hidden=lock<0&&!arrived;
  $("match").hidden=guiding||arrived;
  $("fly").hidden=arrived;
  $("fly").textContent=guiding?tr("取消导航","Cancel"):tr("自动导航","Fly");
  $("unlock").hidden=guiding||lock<0;
  $("progress").hidden=!guiding||arrived;
  if(!$("progress").hidden){
    const ratio=clamp((departure-range)/Math.max(.001,departure-.18),0,1);
    $("progress").firstElementChild.style.transform="scaleX("+ratio+")";
  }
  $("info").textContent=descriptions[i].textContent;
  $("name").textContent=names[i].textContent;
  const phase=arrived?"ARRIVED":guiding?range<3.5?"APPROACH":"EN ROUTE":lock<0?"TARGET":"LOCKED";
  $("tag").textContent=phase+"   /   0"+(i+1);
  const eta=!guiding&&closing>.03&&closing>.97*len(add(b.v,s.v,-1))&&range/closing<3600;
  $("data").textContent=(arrived?"ALT  ":"RANGE  ")+fmt(range)+" km"+(!arrived&&(lock>=0||innerWidth>700)?
    "\nCLOSING  "+fmt(closing)+" km/s"+(eta?"   ETA ~"+Math.ceil(range/closing)+"s":""):"");
}
const keyMap=["KeyW","KeyS","KeyB","KeyD","KeyA","KeyR","KeyF","KeyE","KeyQ","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space","ShiftLeft","ShiftRight"];
window.addEventListener("keydown",e=>{
  if($("letter").open||offline||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code!=="Escape"&&e.target.closest?.(".panel")&&!["KeyN","Slash"].includes(e.code))return;
  if(e.code==="Space"&&e.target.closest?.("button,a"))return;
  if(keyMap.includes(e.code)){
    if(recovering(s)){e.preventDefault();return}
    e.preventDefault();manual();
    if(!e.repeat&&!paused){
      if(e.code==="Space")burstTap=true;
      if(e.code==="KeyB")brakeTap=true;
    }
    keys.add(e.code);return;
  }
  if(e.repeat)return;
  if(e.code==="Escape"){
    if(!$("hud").hidden&&$("nav").hidden&&$("guide").hidden&&lock>=0)select(-1);
    reset();$("hud").hidden=false;closePanels();return;
  }
  const action={KeyP:"pause",KeyH:"hide",KeyN:"menu",KeyC:"mode",Slash:"help"}[e.code];
  if(action){if(action!=="hide")$("hud").hidden=false;$(action).click()}
});
window.addEventListener("keyup",e=>keys.delete(e.code));
window.addEventListener("blur",reset);
$("boost").onpointerdown=e=>{manual();boostTouch=true;burstTap=!paused;e.target.setPointerCapture(e.pointerId)};
$("boost").onlostpointercapture=()=>boostTouch=false;
$("brake").onpointerdown=e=>{manual();braking=true;brakeTap=!paused;e.target.setPointerCapture(e.pointerId)};
$("brake").onlostpointercapture=()=>braking=false;
// Request lock only on an actual drag. A click still picks the planet under it.
let steeringPointer=null,edgeYaw=0,edgePitch=0;
function releaseMouse(){
  steeringPointer=null;edgeYaw=edgePitch=0;
  if(document.pointerLockElement===canvas)document.exitPointerLock();
}
function lockDrag(e){
  steeringPointer=e.pointerId;
  if(!canvas.requestPointerLock)return;
  try{canvas.requestPointerLock()?.catch(()=>{});}catch{}
}
document.addEventListener("pointerlockchange",()=>{
  edgeYaw=edgePitch=0;
  if(document.pointerLockElement===canvas){
    if(!touches.has(steeringPointer))releaseMouse(); // released during the permission prompt
  }else if(steeringPointer!==null){
    touches.delete(steeringPointer);
    steeringPointer=null;
    dragYaw=dragPitch=0;
  }
});
function steer(dx,dy){
  dragYaw=clamp(dragYaw+dx*.004,-.5,.5);
  dragPitch=clamp(dragPitch-dy*.004,-.5,.5);
}
document.addEventListener("mousemove",e=>{
  if(document.pointerLockElement===canvas&&steeringPointer!==null&&!paused)
    steer(e.movementX,e.movementY);
});
window.addEventListener("mouseup",e=>{
  if(e.button===0&&steeringPointer!==null){
    touches.delete(steeringPointer);releaseMouse();
  }
});
canvas.onpointerdown=e=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  const stick=e.pointerType==="touch"&&e.clientX<innerWidth*.46&&!$("hud").hidden;
  const p={x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,stick,moved:false};
  touches.set(e.pointerId,p);
  if(touches.size>1)touches.forEach(t=>t.moved=true);
  hover=null;
};
canvas.onpointermove=e=>{
  if(document.pointerLockElement===canvas)return;
  const p=touches.get(e.pointerId),x=e.clientX,y=e.clientY;
  if(!p){
    if(e.pointerType==="mouse"){hover=[x,y];canvas.style.cursor=hit(x,y)>=0?"pointer":"grab"}
    return;
  }
  const dx=x-p.ox,dy=y-p.oy,d=Math.hypot(dx,dy);
  if(d>5&&!p.moved){
    p.moved=true;
    if(e.pointerType==="mouse"&&!paused)lockDrag(e);
  }
  if(!p.moved||paused)return;
  // Browsers that deny pointer lock can keep turning by holding at an edge.
  if(e.pointerType==="mouse"){
    edgeYaw=x<3?-1:x>innerWidth-4?1:0;
    edgePitch=y<3?1:y>innerHeight-4?-1:0;
  }
  manual();
  const other=[...touches.values()].find(t=>t!==p);
  if(p.stick){
    stickX=dx/Math.max(50,d);stickZ=-dy/Math.max(50,d);
    $("stick").hidden=false;marker($("stick"),p.ox-innerWidth/2,p.oy-innerHeight/2);
    $("stick").firstChild.style.transform="translate(-50%,-50%) translate("+stickX*44+"px,"+-stickZ*44+"px)";
  }else if(other&&!other.stick){
    const diff=Math.atan2(y-other.y,x-other.x)-Math.atan2(p.y-other.y,p.x-other.x);
    dragRoll+=Math.atan2(Math.sin(diff),Math.cos(diff));
  }else steer(x-p.x,y-p.y);
  p.x=x;p.y=y;
};
function lift(e){
  if(e.pointerId===steeringPointer)releaseMouse();
  const p=touches.get(e.pointerId);touches.delete(e.pointerId);
  if(!p)return;
  if(p.stick){stickX=stickZ=0;$("stick").hidden=true}
  if(p.moved||e.type!=="pointerup")return;
  if($("hud").hidden){$("hud").hidden=false;return}
  closePanels();
  const i=hit(e.clientX,e.clientY);
  if(i>=0)select(i);
}
canvas.onpointerup=canvas.onpointercancel=lift;
canvas.onpointerleave=()=>hover=null;
canvas.onwheel=e=>{e.preventDefault();manual();wheel=clamp(wheel-e.deltaY*.003,-1,1)};
function input(){
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  return {busy:touches.size>0||keys.size>0||!$("nav").hidden||!$("guide").hidden,z:wheel>.08?1:0,
    yaw:axis("ArrowRight","ArrowLeft")+axis("KeyD","KeyA")+stickX+edgeYaw+clamp(dragYaw*10,-1.5,1.5),
    pitch:axis("KeyW","KeyS")+axis("ArrowUp","ArrowDown")+axis("KeyR","KeyF")+stickZ+edgePitch+clamp(dragPitch*10,-1.5,1.5),
    roll:axis("KeyE","KeyQ")+dragRoll*10,
    fast:keys.has("ShiftLeft")||keys.has("ShiftRight"),
    turbo:keys.has("Space")||boostTouch||burstTap,
    brake:brakeTap||keys.has("KeyB")||wheel<-.1||braking};
}
let last=0,acc=0,draw,scale=1,frameTime=20,update=0,adjust=0,dirty=true;
window.addEventListener("resize",()=>dirty=true);
document.onvisibilitychange=()=>{last=0;reset()};
function scene(now){
  if(offline)return;
  requestAnimationFrame(scene);
  const elapsed=last?now-last:0;
  if(last&&elapsed<15.7)return;
  last=now;
  if(document.hidden)return;
  if(!paused){
    const c=input();
    acc+=Math.min(.25,elapsed/1000)*(gentle?.18:1);
    const match=s.match,route=s.route,impact=s.impact,locked=recovering(s);
    while(acc>=STEP){step(s,c);acc-=STEP}
    if(s.impact&&s.impact!==impact){
      reset();lock=-1;controls();
      const part={panel:tr("太阳能板","Solar array"),bus:tr("机身","Hull"),dish:tr("天线","Dish"),boom:tr("探测臂","Boom")};
      tip(part[s.impact.part]+(s.impact.hard?tr("撞击 · 姿态失控"," impact · Tumbling"):tr("轻碰 · 已弹开"," contact · Rebounding")),1350);
    }else if(locked&&!recovering(s)){
      reset();tip(tr("姿态稳定 · 可接管","Stabilized · Controls restored"),1900);
    }
    if(route!==s.route){lock=projects.indexOf(s.route);hover=null;controls()}
    else if(match!==s.match)controls();
    if(elapsed>0)brakeTap=burstTap=false;
    wheel*=Math.exp(-elapsed/240);
    const ease=Math.exp(-elapsed/100);
    dragYaw*=ease;dragPitch*=ease;dragRoll*=ease;
  }
  if(!paused||dirty){
    view=chase(s,Math.min(.1,elapsed/1000),focal(),innerHeight/innerWidth);
    view.relay=relayFrame(view,focal(),innerWidth,innerHeight);
    draw(view,focal(),scale);dirty=false;
    if(now-update<=60)updateProbe();
  }
  if(now-update>60){instruments();update=now}
  if(paused)return;
  if(elapsed>0&&elapsed<500)frameTime=.93*frameTime+.07*elapsed;
  if(now-adjust>1200){
    if(frameTime>37)scale=Math.max(.48,scale*.84);
    if(frameTime<24)scale=Math.min(1,scale+.05);
    adjust=now;
  }
}
canvas.addEventListener("webglcontextlost",fallback);
closePanels();
language();
tip(tr("正在载入星系…","Loading galaxy…"),0);
engine(canvas).then(fn=>{
  // Keep the first-frame poster until the live scene is ready to present.
  draw=(...args)=>{
    fn(...args);
    $("poster")?.remove();
    draw=fn;
  };
  tip(coarse?tr("滑动接管飞船 · 点选星球","Swipe to steer · Tap a planet"):tr("拖动鼠标或按 WASD 接管飞船","Drag or use WASD to pilot · Click a planet"),5200);
  requestAnimationFrame(scene);
}).catch(err=>{console.error(err);fallback()});
