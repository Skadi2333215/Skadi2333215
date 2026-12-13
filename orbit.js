import {add,cross,dot,len,unit,clamp,create,chase,engage,step,metrics,STEP,KM} from "./flight.js?v=5";
import {engine} from "./renderer.js?v=5";

const $=id=>document.getElementById(id),canvas=$("world");
const s=create(), keys=new Set(), touches=new Map();
const locks=[...document.querySelectorAll(".lock")],links=[...document.querySelectorAll("nav a")];
const info=["Android 8.0+ · Calendar & Tasks","Windows · Literature Search","OpenClaw · Hypothesis Generation"];
const coarse=matchMedia("(pointer:coarse)").matches;
const focal=()=>Math.min(.68,.78*innerHeight/innerWidth)*(1-.095*s.jet-.115*Math.max(0,(s.engine-.47)/.53));
let view=chase(s,0,focal(),innerHeight/innerWidth);
let dragYaw=0,dragPitch=0,dragRoll=0;
const fmt=x=>Math.round(x*KM).toLocaleString("en-US");
let boostTouch=false,burstTap=false,brakeTap=false;
let paused=matchMedia("(prefers-reduced-motion: reduce)").matches;
let lock=-1,hover=null,timer,stickX=0,stickZ=0,braking=false,wheel=0,offline=false;
function tip(msg,ms=4200){
  clearTimeout(timer);$("tip").textContent=msg;
  if(ms)timer=setTimeout(()=>$("tip").textContent="",ms);
}
function controls(){
  $("mode").textContent=s.auto?"接管驾驶":"观光巡航";
  $("pause").textContent=paused?"继续":"暂停";
  $("match").textContent=s.match>=0?"结束伴飞":"匹配速度";
  $("aim").hidden=s.auto;
}
function manual(){
  if(s.auto){s.auto=false;dirty=true;s.steer=s.lift=s.bank=0;controls()}
  tip("");
}
function reset(){
  releaseMouse();
  dragYaw=dragPitch=dragRoll=0;keys.clear();touches.clear();braking=boostTouch=burstTap=brakeTap=false;stickX=stickZ=wheel=0;
  $("stick").hidden=true;hover=null;
}
function closePanels(){
  $("nav").hidden=$("guide").hidden=true;
}
function select(i){
  closePanels();s.match=-1;lock=i;hover=null;
  if(i>=0){
    manual();
    $("visit").href=links[i].href;
    $("info").textContent=info[i];tip("");
  }
  controls();instruments();
}
$("menu").onclick=()=>{
  const show=$("nav").hidden;closePanels();$("nav").hidden=!show;
};
$("help").onclick=()=>{
  const show=$("guide").hidden;closePanels();$("guide").hidden=!show;
};
document.querySelectorAll(".close").forEach(a=>a.onclick=closePanels);
locks.forEach((button,i)=>button.onclick=()=>select(i));
$("unlock").onclick=()=>select(-1);
$("match").onclick=()=>{s.parked=s.match>=0;s.match=s.match>=0?-1:lock;controls()};
$("mode").onclick=()=>{
  closePanels();reset();select(-1);
  if(s.auto)manual();else engage(s);
  dirty=true;
  controls();
};
$("pause").onclick=()=>{reset();paused=!paused;controls();tip(paused?"模拟已暂停":"",0)};
$("hide").onclick=()=>{closePanels();$("hud").hidden=!$("hud").hidden};
$("full").onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{tip("浏览器未开放全屏，请使用浏览器的全屏选项。")}
};
document.onfullscreenchange=()=>$("full").textContent=document.fullscreenElement?"退出":"全屏";
canvas.ondblclick=()=>{if(!coarse)$("full").click()};
$("movie").ondblclick=()=>$("full").click();
function fallback(){
  offline=true;
  for(const id of ["world","mode","pause","help","brake","boost","hide","readout","aim","arrow","drift"])$(id).hidden=true;
  $("hud").hidden=false;$("nav").hidden=false;$("guide").hidden=true;
  locks.forEach((b,i)=>b.onclick=()=>links[i].click());
  $("movie").src="https://raw.githubusercontent.com/Skadi2333215/Skadi2333215/main/assets/orbit"+(innerWidth<700?"-mobile":"")+".webp";
  $("movie").hidden=false;
  tip("实时画面不可用，已切换为动画。");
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
  return id<3?id:-1;
}
function marker(el,x,y){
  el.style.left=innerWidth/2+x+"px";el.style.top=innerHeight/2+y+"px";
}
function instruments(){
  if($("hud").hidden)return;
  const bow=project(s.f),drift=project(s.v);
  marker($("aim"),bow.x,bow.y);
  $("drift").hidden=s.auto||drift.z<.001||Math.hypot(drift.x-bow.x,drift.y-bow.y)<9;
  if(!$("drift").hidden)marker($("drift"),drift.x,drift.y);
  const status=paused?"PAUSED":s.slow?"BRAKING":s.parked?"HOLD":s.match>=0?"SYNC":s.auto?"CRUISE":s.burst>0?"SUPER":s.boost?"BOOST":"MANUAL";
  $("status").textContent=status+"  ·  "+fmt(len(s.v))+" km/s";
  let i=lock;
  if(i<0&&hover)i=hit(...hover);
  if(i<0){
    const center=hit(innerWidth/2,innerHeight/2);
    if(center>=0&&metrics(s,s.b[center]).range<9)i=center;
  }
  $("arrow").hidden=true;
  $("readout").hidden=i<0||!$("nav").hidden||!$("guide").hidden;
  if($("readout").hidden)return;
  const b=s.b[i],q=project(add(b.p,s.p,-1)),{range,closing}=metrics(s,b);
  if(lock>=0){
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
  $("details").hidden=lock<0;
  $("name").textContent=locks[i].lastChild.data;
  $("tag").textContent=(lock<0?"TARGET":"LOCKED")+"   /   0"+(i+1);
  const eta=closing>.03&&closing>.97*len(add(b.v,s.v,-1))&&range/closing<3600;
  $("data").textContent="RANGE  "+fmt(range)+" km"+(lock>=0||innerWidth>700?
    "\nCLOSING  "+fmt(closing)+" km/s"+(eta?"   ETA ~"+Math.ceil(range/closing)+"s":""):"");
}
const keyMap=["KeyW","KeyS","KeyB","KeyD","KeyA","KeyR","KeyF","KeyE","KeyQ","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space","ShiftLeft","ShiftRight"];
window.addEventListener("keydown",e=>{
  if(offline||e.ctrlKey||e.metaKey||e.altKey)return;
  if(keyMap.includes(e.code)){
    e.preventDefault();manual();
    if(!e.repeat&&!paused){
      if(e.code==="Space")burstTap=true;
      if(e.code==="KeyB")brakeTap=true;
    }
    keys.add(e.code);return;
  }
  if(e.repeat)return;
  if(e.code==="Escape"){reset();$("hud").hidden=false;closePanels();return}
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
  return {z:wheel>.08?1:0,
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
    acc+=Math.min(.25,elapsed/1000);
    const match=s.match;
    while(acc>=STEP){step(s,c);acc-=STEP}
    if(match!==s.match)controls();
    if(elapsed>0)brakeTap=burstTap=false;
    wheel*=Math.exp(-elapsed/240);
    const ease=Math.exp(-elapsed/100);
    dragYaw*=ease;dragPitch*=ease;dragRoll*=ease;
  }
  if(!paused||dirty){
    view=chase(s,Math.min(.1,elapsed/1000),focal(),innerHeight/innerWidth);
    draw(view,focal(),scale);dirty=false;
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
controls();
engine(canvas).then(fn=>{
  draw=fn;
  tip(paused?"已暂停 · 选择继续开始探索":coarse?"滑动掌舵 · 按住喷气 · 点选星球":"W/S 俯仰　A/D 转向　Shift 加速　空格喷气　B 刹停");
  requestAnimationFrame(scene);
}).catch(err=>{console.error(err);fallback()});
