import {impactEffects} from "./impact.js?v=23";
import {debris} from "./debris.js?v=23";
import {spacecraft} from "./ship.js?v=23";
import {unit,mul,cross,len,add,dot,clamp,LENS_SCALE} from "./flight.js?v=23";
import {optics} from "./optics.js?v=14";

// Sample the angular size of the two light sources from the hull. A nearby
// limb gradually eclipses the disk or star, including during a low pass.
function illumination(s,id){
  const light=s.b[id],delta=add(light.p,s.p,-1),distance=len(delta),dir=unit(delta);
  let visible=1;
  for(const b of s.b){
    if(b===light)continue;
    const rel=add(b.p,s.p,-1),along=dot(rel,dir);
    if(along<=0||along>=distance)continue;
    const gap=len(cross(dir,rel))-b.r;
    const radius=Math.min(b.r,light.r*along/distance);
    const coverage=clamp(.5-.5*gap/radius,0,1);
    visible*=1-coverage*coverage*(3-2*coverage)*Math.min(1,(b.r*distance/(light.r*along))**2);
  }
  return visible*clamp((id===7?53:75)/distance,.24,2.8);
}

export async function engine(canvas){

  const gl=canvas.getContext("webgl2",{antialias:true,alpha:false,depth:true,powerPreference:"high-performance"});
  if(!gl)throw Error("WebGL 2");
  const sky=new Image();
  sky.src="./milkyway.webp?v=14";
  const [src]=await Promise.all([fetch("./space.frag?v=18").then(r=>r.text()),sky.decode()]);

  const parallel=gl.getExtension("KHR_parallel_shader_compile");
  const program=gl.createProgram();
  function attach(type,code){
    const s=gl.createShader(type);
    gl.shaderSource(s,code);gl.compileShader(s);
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
  // Let the browser paint and respond to the menu during cold shader builds.
  if(parallel){
    while(!gl.isContextLost()&&!gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR))
      await new Promise(resolve=>setTimeout(resolve,16));
  }
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const logs=(gl.getAttachedShaders(program)||[]).map(shader=>gl.getShaderInfoLog(shader));
    throw Error([gl.getProgramInfoLog(program),...logs].join("\n"));
  }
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
  const effects=impactEffects(gl);
  const ice=iceField(gl),ship=spacecraft(gl),particles=debris(gl),lens=optics(gl);
  return (s,focal,scale)=>{
    const r=Math.min(Math.max(devicePixelRatio,1.25),2304/innerWidth,1600/innerHeight)*scale;
    const w=Math.round(innerWidth*r),h=Math.round(innerHeight*r);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    lens.begin(w,h);
    gl.useProgram(program);
    const camera=[...unit(cross(s.f,s.u)),...s.u,...mul(s.f,-1)];
    gl.uniform3fv(u("eye"),s.p);
    gl.uniform4fv(u("bodies[0]"),[...s.b.slice(0,7),...s.b.slice(8)].flatMap(b=>[...b.p,b.r]));
    gl.uniformMatrix3fv(u("camera"),false,camera);
    gl.uniform1f(u("focal"),focal);
    gl.uniform1f(u("pixelAngle"),1/(w*focal));
    gl.uniform1f(u("phase"),s.t/84);
    gl.uniform1f(u("aspect"),h/w);
    gl.uniform1f(u("lensScale"),LENS_SCALE);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);
    gl.drawArrays(gl.TRIANGLES,0,3);
    lens.finish();
    gl.disable(gl.DEPTH_TEST);
    const rel=add(s.p,s.b[0].p,-1);
    if(len(rel)<s.b[0].r*2.14+4.8)ice(rel,s.b[0].r,s.t,camera,focal,w,h);
    const view=v=>[dot(v,cross(s.f,s.u)),dot(v,s.u),-dot(v,s.f)];
    particles(s,camera,focal,w,h,view(unit(s.v)));
    if(s.relay){
      const target={p:s.relay.p,b:s.b};
      ship(s,focal,h/w,view(unit(mul(target.p,-1))),view(unit(add(s.b[3].p,target.p,-1))),camera,
        illumination(target,7),illumination(target,3),s.relay);
    }
    if(s.hull){
      ship(s,focal,h/w,view(unit(mul(s.p,-1))),view(unit(add(s.b[3].p,s.p,-1))),camera,
        illumination(s,7),illumination(s,3));
      if(s.impact)effects(s,focal,w,h,view);
    }
  };
}

// Resolving individual icy fragments near the rings adds local parallax.
function iceField(gl){
  const program=gl.createProgram();
  function attach(type,code){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    uniform vec3 rel;
    uniform mat3 camera;
    uniform vec4 settings;
    uniform float planetRadius;
    out float brightness;
    float random(inout uint n){n=n*1664525u+1013904223u;return float(n)/4294967296.;}
    void main(){
      uint n=uint(gl_VertexID)*725981u;
      float r=1.23+.89*random(n);
      float w=6.283185*(random(n)-settings.x*pow(1.5/r,1.5));
      vec3 axis=normalize(vec3(-.373,.902,.216));
      vec3 a=normalize(cross(vec3(0,0,1),axis));
      vec3 p=planetRadius*r*(a*cos(w)+cross(axis,a)*sin(w))+axis*(random(n)-.5)*.065;
      vec3 d=p-rel;
      vec3 v=d*camera;
      gl_Position=vec4(2.*settings.y*v.xy*vec2(1.,settings.z),-v.z-.04,-v.z);
      float size=random(n);
      gl_PointSize=clamp(settings.w*(.00035+.0013*size)/length(d),1.,18.);
      brightness=(.13+.63*size)*(1.-smoothstep(1.,4.8,length(d)))*smoothstep(.03,.14,length(d));
      brightness*=smoothstep(1.22,1.39,r)*(1.-smoothstep(2.06,2.14,r));
      if((r>1.75&&r<1.82)||(r>1.97&&r<2.))brightness*=.08;
    }`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in float brightness;out vec4 pixel;
    void main(){
      vec2 a=gl_PointCoord-.5;
      float shade=smoothstep(-.4,.36,a.x-a.y);
      pixel=vec4(mix(vec3(.22,.33,.48),vec3(1.,.91,.75),shade),brightness*(1.-smoothstep(.24,.5,length(a))));
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u=name=>gl.getUniformLocation(program,name);
  return (rel,radius,t,camera,focal,w,h)=>{
    gl.useProgram(program);
    gl.uniform3fv(u("rel"),rel);
    gl.uniform1f(u("planetRadius"),radius);
    gl.uniformMatrix3fv(u("camera"),false,camera);
    gl.uniform4f(u("settings"),t/84,focal,w/h,w*focal);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(false);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS,0,46000);gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
}
