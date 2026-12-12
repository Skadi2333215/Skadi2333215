const $=id=>document.getElementById(id);
const canvas=$("world"), links=[...document.querySelectorAll("nav a")], card=$("card");
const info=["Android 8.0+  ·  Calendar & Tasks","Windows  ·  Literature Search","OpenClaw  ·  Hypothesis Generation"];
const {sin,cos,hypot,atan2,min,max}=Math;
const clamp=(v,a,b)=>min(b,max(a,v));
const pointers=new Map();
let path,draw,targets=[],manual=null,hover=-1,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;
let progress=0,previous=0,lastInput=0,blend=0,tipTimer,active=-1,dirty=true,scaled=1;
let pinch=0,down=null,moved=false,showFallback=false;

function tip(s,delay=4500){
  clearTimeout(tipTimer);
  $("tip").textContent=s;
  if(delay)tipTimer=setTimeout(()=>$("tip").textContent="",delay);
}
function controls(){
  const run=playing&&(!manual||lastInput===-Infinity);
  $("play").querySelector("span").textContent=run?"暂停":"巡航";
  $("play").ariaLabel=run?"暂停巡航":"自动巡航";
  $("symbol").setAttribute("d",run?"M8 5V19M16 5V19":"M7 4L19 12L7 20Z");
}
$("play").onclick=()=>{
  playing=manual?true:!playing;
  lastInput=-Infinity; hover=-1;dirty=true;
  controls();
};
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{tip("此浏览器未开放全屏，可用浏览器的全屏选项。")}
}
$("full").onclick=fullscreen;
document.addEventListener("fullscreenchange",()=>{
  const full=!!document.fullscreenElement;
  $("full").querySelector("span").textContent=full?"退出":"全屏";
  $("full").ariaLabel=full?"退出全屏":"进入全屏";
});
canvas.ondblclick=fullscreen;
$("movie").ondblclick=fullscreen;
function fallback(){
  showFallback=true;
  canvas.hidden=card.hidden=$("play").hidden=$("cross").hidden=true;
  $("movie").src="https://raw.githubusercontent.com/Skadi2333215/Skadi2333215/main/assets/orbit"+(innerWidth<700?"-mobile":"")+".webp";
  $("movie").hidden=false;
  tip("实时画面不可用，已切换为动画。下方可打开项目。",6500);
}
async function engine(){
  const gl=canvas.getContext("webgl2",{antialias:false,alpha:false,depth:false,powerPreference:"high-performance"});
  if(!gl)throw Error("WebGL 2");
  const sky=new Image();
  sky.src="./milkyway.webp";
  const [src,route]=await Promise.all([fetch("./space.frag").then(r=>r.text()),fetch("./flight.json").then(r=>r.json()),sky.decode()]);
  path=route;
  const program=gl.createProgram();
  function attach(type,code){
    const s=gl.createShader(type);
    gl.shaderSource(s,code);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(2.*uv-1.,0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER,src);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms={};
  const u=name=>uniforms[name]??=gl.getUniformLocation(program,name);
  const noise=new Uint8Array(128**3);
  let seed=922;
  for(let i=0;i<noise.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;noise[i]=seed>>>24}
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,128,128,128,0,gl.RED,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(u("volume"),0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(u("sky"),1);
  return (p,t)=>{
    const r=min(max(devicePixelRatio,1.8),2400/innerWidth,1800/innerHeight)*scaled;
    const w=Math.round(innerWidth*r),h=Math.round(innerHeight*r);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);
    gl.uniform3fv(u("eye"),p.slice(0,3));
    for(let i=0;i<3;i++)gl.uniform4fv(u("planet"+i),p.slice(7+i*4,11+i*4));
    for(const [i,key] of ["yaw","pitch","roll","focal"].entries())gl.uniform1f(u(key),p[i+3]);
    gl.uniform1f(u("phase"),t/18);
    gl.uniform1f(u("aspect"),h/w);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
function sample(t){
  const i=(t+18)%18*15,j=Math.floor(i);
  return path[j].map((x,k)=>x+(path[(j+1)%path.length][k]-x)*(i-j));
}
function position(p,i){
  const j=7+4*i,[a,b,c,f]=p.slice(3,7);
  let x=p[j]-p[0],y=p[j+1]-p[1],z=p[j+2]-p[2];
  [x,z]=[cos(a)*x+sin(a)*z,-sin(a)*x+cos(a)*z];
  [y,z]=[cos(b)*y+sin(b)*z,-sin(b)*y+cos(b)*z];
  [x,y]=[cos(c)*x+sin(c)*y,-sin(c)*x+cos(c)*y];
  const scale=-innerWidth*f/z;
  return {i,x:innerWidth/2+x*scale,y:innerHeight/2-y*scale,r:p[j+3]*scale,z:-z};
}
function hit(e){
  return targets.filter(q=>q.z>0&&hypot(q.x-e.clientX,q.y-e.clientY)<max(19,q.r*1.08)).sort((a,b)=>a.z-b.z)[0]?.i??-1;
}
function show(i,p){
  const marker=$("cross");
  if(i!==active){
    active=i;
    card.hidden=i<0;
    links.forEach((a,k)=>a.classList.toggle("on",k===i));
    if(i>=0){
      card.href=links[i].href;
      $("name").textContent=links[i].lastChild.data;
      $("info").textContent=info[i];
      $("flag").textContent="TARGET   0"+(i+1);
    }
  }
  marker.hidden=i<0||hover<0;
  if(i<0)return;
  const body=targets[i];
  const r=body.r+7;
  Object.assign(marker.style,{width:2*r+"px",height:2*r+"px",left:body.x-r+"px",top:body.y-r+"px"});
  // Preserve the sightline when the selected world is on the right.
  card.style.left=body.x>innerWidth/2&&innerWidth>720?"6%":"";
  card.style.right=card.style.left?"auto":"";
  const j=i*4+7,rel=(q)=>[0,1,2].map(k=>q[j+k]-q[k]);
  const v=rel(p),s=rel(sample(progress)),n=rel(sample(progress+.02));
  const speed=manual?0:hypot(...n.map((x,k)=>x-s[k]))/.02*3200000/7200;
  $("range").textContent=Math.round(hypot(...v)*3200000).toLocaleString("en-US")+" km";
  $("speed").textContent=Math.round(speed).toLocaleString("en-US")+" km/s";
}
function explore(dx=0,dy=0,zoom=1){
  if(!path||!draw)return;
  if(!manual){
    const [x,y,z]=sample(progress);
    manual={yaw:atan2(x,z),pitch:atan2(y,hypot(x,z)),zoom:1};
  }
  manual.yaw-=dx*.005;
  manual.pitch=clamp(manual.pitch+dy*.004,-1.25,1.25);
  manual.zoom=clamp(manual.zoom*zoom,.52,4);
  hover=-1;lastInput=performance.now();dirty=true;
  controls();tip("拖动旋转 · 缩放观察 · 点击行星打开项目",2400);
}
function scene(now){
  if(showFallback)return;
  requestAnimationFrame(scene);
  const delta=now-previous;
  if(delta<30)return;
  previous=now;
  if(!dirty&&(!playing||hover>=0)&&(!manual||blend>=1))return;
  const dt=min(.08,delta/1000);
  const steering=manual&&(pointers.size||now-lastInput<10000||!playing||hover>=0);
  if(manual){
    blend=clamp(blend+(steering?dt*2.8:-dt*1.3),0,1);
    if(!blend){manual=null;controls()}
  }
  if(playing&&!manual&&hover<0&&!pointers.size)progress=(progress+dt)%18;
  const p=sample(progress);
  if(manual){
    const {yaw:a,pitch:b,zoom}=manual;
    const w=blend*blend*(3-2*blend);
    const target=[32*sin(a)*cos(b),32*sin(b),32*cos(a)*cos(b),-a,-b,0,zoom];
    for(let i=0;i<7;i++)p[i]+=(target[i]-p[i])*w;
  }
  p[6]*=min(1,innerHeight/innerWidth*1.9);
  draw(p,progress);
  targets=links.map((_,i)=>position(p,i));
  const auto=[[2.24,4.86],[7.51,10.17],[12.4,15.15]].findIndex(([a,b])=>progress>a&&progress<b);
  show(hover>=0?hover:manual?-1:auto,p);
  $("cursor").style.width=(progress/18*100)+"%";
  dirty=false;
  if(delta>70&&delta<500&&scaled>.5)scaled*=.92;
  else if(delta<37&&scaled<.99)scaled=min(1,scaled+.002);
}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,e);
  down=e;moved=pointers.size>1;pinch=0;
};
canvas.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev){
    if(e.pointerType!=="mouse")return;
    const i=hit(e);
    if(hover!==i){hover=i;dirty=true;canvas.style.cursor=i<0?"grab":"pointer"}
    return;
  }
  pointers.set(e.pointerId,e);
  if(pointers.size===2){
    const [a,b]=pointers.values(),d=hypot(a.clientX-b.clientX,a.clientY-b.clientY);
    if(pinch>0)explore(0,0,d/pinch);
    pinch=d;return;
  }
  if(hypot(e.clientX-down.clientX,e.clientY-down.clientY)>4)moved=true;
  if(moved)explore(e.clientX-prev.clientX,e.clientY-prev.clientY);
};
canvas.onpointerup=e=>{
  pointers.delete(e.pointerId);
  const i=hit(e);
  if(!moved&&i>=0){e.preventDefault();links[i].click()}
  if(!pointers.size)lastInput=performance.now();
};
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);moved=true};
canvas.onpointerleave=()=>{hover=-1;dirty=true};
canvas.addEventListener("wheel",e=>{e.preventDefault();explore(0,0,Math.exp(-clamp(e.deltaY,-120,120)*.0018))},{passive:false});
window.addEventListener("resize",()=>{dirty=true});
window.addEventListener("keydown",e=>{
  if(!draw)return;
  const ops={ArrowLeft:[70],ArrowRight:[-70],ArrowUp:[0,60],ArrowDown:[0,-60],"+":[0,0,1.2],"=":[0,0,1.2],"-":[0,0,.83]};
  if(e.key in ops&&!e.ctrlKey&&!e.metaKey){e.preventDefault();explore(...ops[e.key])}
  if(e.code==="Space"&&e.target===document.body){e.preventDefault();$("play").click()}
});
canvas.addEventListener("webglcontextlost",fallback);
controls();
engine().then(fn=>{
  draw=fn;
  tip(matchMedia("(pointer: coarse)").matches?"单指旋转 · 双指缩放 · 点行星打开项目":"拖动旋转 · 滚轮缩放 · 点击行星打开项目");
  requestAnimationFrame(scene);
}).catch(err=>{console.error(err);fallback()});
