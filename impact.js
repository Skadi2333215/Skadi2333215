import {add,mul,dot,cross,unit,clamp,HULL_UNIT} from "./flight.js?v=23";

// Short-lived glints and gas jets. Centres and velocities are computed in
// three dimensions; each luminous streak is expanded in screen pixels.
export function impactEffects(gl){
  const program=gl.createProgram();
  function attach(type,src){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    gl.attachShader(program,shader);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec2 xy;
    layout(location=1) in vec2 local;
    layout(location=2) in vec3 tint;
    out vec2 uv;
    out vec3 rgb;
    void main(){gl_Position=vec4(xy,0.,1.);uv=local;rgb=tint;}`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec2 uv;
    in vec3 rgb;
    out vec4 pixel;
    void main(){
      float r=dot(uv,uv);
      pixel=vec4(rgb*(exp(-r*4.)+.7*exp(-r*24.)),0.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const vao=gl.createVertexArray(),buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i===2?3:2,gl.FLOAT,false,28,i*8);
  }
  gl.bindVertexArray(null);
  const vertices=new Float32Array(96*6*7);
  const corners=[[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]];
  return (s,focal,w,h,view)=>{
    const hit=s.impact;
    if(!hit||!s.hull)return;
    const age=s.t-hit.time;
    if(age>4.5)return;
    let cursor=0;
    function streak(p,q,r,tint,power){
      if(p[2]>-.1||q[2]>-.1||power<.001)return;
      const x=-p[0]*focal*w/p[2],y=-p[1]*focal*w/p[2];
      const dx=-q[0]*focal*w/q[2]-x,dy=-q[1]*focal*w/q[2]-y;
      const length=Math.hypot(dx,dy),a=length?dx/length:1,b=length?dy/length:0;
      for(const [u,v] of corners){
        const along=.5*length+u*(.5*length+r);
        vertices[cursor++]=2*(x+a*along-b*v*r)/w;
        vertices[cursor++]=2*(y+b*along+a*v*r)/h;
        vertices[cursor++]=u;
        vertices[cursor++]=v;
        for(const c of tint)vertices[cursor++]=c*power;
      }
    }
    if(age<.85){
      const centre=add(s.hull.offset,view(add(add(hit.origin,hit.drift,age),s.shipPosition,-1)),1/HULL_UNIT);
      const size=clamp(w*focal/Math.max(1,-centre[2]),6,100);
      const glow=size*(.35+.9*hit.force);
      streak(centre,centre,glow,[1,.56,.2],(1+hit.force)*Math.exp(-age*24));
      const n=hit.normal,u=unit(cross(n,Math.abs(n[1])<.9?[0,1,0]:[1,0,0])),v=cross(n,u);
      for(let j=0;j<(hit.hard?46:13);j++){
        const angle=j*2.39996,life=.21+.62*((j*37)%61)/61;
        if(age>=life)continue;
        const dir=add(add(mul(u,Math.cos(angle)),v,Math.sin(angle)),n,.42*Math.sin(13*j));
        const velocity=mul(view(dir),(6+18*hit.force)*(.35+.65*Math.abs(Math.cos(j*51))));
        const p=add(centre,velocity,age),q=add(p,velocity,-Math.min(age,.018));
        streak(p,q,Math.max(1.3,size*.053),j%4?[1,.55,.18]:[.68,.86,1],1.5*(1-age/life));
      }
    }
    // Cold gas pulses first arrest the impulse, then brake the return.
    if(s.relay&&age>.08){
      const {offset,matrix}=s.relay;
      const side=matrix.slice(0,3),up=matrix.slice(3,6),front=matrix.slice(6);
      const exhaust=mul(view(hit.kick),age<1.48?1:-1);
      const jet=unit(exhaust);
      const pulse=.22+.78*Math.max(0,Math.cos(age*18));
      const strength=(.35+.65*hit.force)*pulse*clamp((4.5-age)/2,0,1);
      for(const sign of [-1,1]){
        const p=add(add(add(offset,side,sign*.119),up,-.153),front,Math.sign(dot(jet,front))*.133);
        if(p[2]>offset[2]+.05)continue;
        const r=Math.max(2,w*focal/Math.max(1,-p[2])*.037);
        const q=add(p,jet,.08+.26*strength);
        streak(p,q,r*1.7,[.12,.45,1],strength);
        streak(p,add(p,jet,.088),r,[.65,.9,1],strength*1.6);
      }
    }
    if(!cursor)return;
    gl.useProgram(program);gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,cursor),gl.STREAM_DRAW);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.TRIANGLES,0,cursor/7);
    gl.disable(gl.BLEND);gl.bindVertexArray(null);
  };
}
