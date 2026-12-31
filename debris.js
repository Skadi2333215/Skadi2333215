// Orbital rubble uses indexed, subdivided icospheres. Each chunk has its own spin,
// shape, inclination and radius. Luminous trails use the same depth projection.
import {projects,add,unit} from "./flight.js?v=16";

function rock(detail){
  const t=(1+Math.sqrt(5))/2;
  const p=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],
    [0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(unit);
  let faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let level=0;level<detail;level++){
    const midpoints=new Map();
    function edge(a,b){
      const key=Math.min(a,b)*65536+Math.max(a,b);
      if(!midpoints.has(key))midpoints.set(key,p.push(unit(add(p[a],p[b])))-1);
      return midpoints.get(key);
    }
    faces=faces.flatMap(([a,b,c])=>{
      const d=edge(a,b),e=edge(b,c),f=edge(c,a);
      return [[a,d,f],[b,e,d],[c,f,e],[d,e,f]];
    });
  }
  return {vertices:new Float32Array(p.flat()),indices:new Uint16Array(faces.flat())};
}

const shared=`#version 300 es
  uniform mat3 camera;
  uniform vec3 eye;
  uniform vec2 lens,screen;
  uniform float clockTime;
  float rnd(float x){
    uint a=uint(x)*747796405u+2891336453u;
    a=((a>>((a>>28u)+4u))^a)*277803737u;
    return float((a>>22u)^a)/4294967296.;
  }
  mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  vec4 project(vec3 p){vec3 q=(p-eye)*camera;return vec4(q.xy*lens,-q.z-.04,-q.z);}
`;
const stones=shared+`
  layout(location=0) in vec3 vertex;
  layout(location=1) in vec4 orbit;
  uniform highp sampler3D grain;
  out vec3 world,stonePos,outward;
  out float albedo;
  void main(){
    float i=orbit.w;
    vec3 center=orbit.xyz;
    float dist=length(center-eye);
    float size=.012+.17*pow(rnd(i+4.),5.);
    size*=smoothstep(.12,.65,dist);
    vec3 q=vertex*vec3(1.,.42+.51*rnd(i+5.),.64+.7*rnd(i+6.));
    stonePos=vertex+vec3(rnd(i+2.),rnd(i+3.),rnd(i+4.))*38.;
    vec3 r=stonePos*2.2;
    float h=dot(vec3(textureLod(grain,r/128.,0.).r,textureLod(grain,r*3./128.,0.).r,
                     textureLod(grain,r*9./128.,0.).r)-.5,vec3(.47,.18,.06));
    float pit=length(vertex-normalize(vec3(.7-rnd(i+10.),.36,.63)));
    h+=.048*exp(-abs(pit-.42)*32.)-.14*(1.-smoothstep(.22,.42,pit));
    q*=size*(.94+h);
    q.xy=spin(i+clockTime*(rnd(i+8.)-.5))*q.xy;
    q.xz=spin(i*.33+clockTime*.21)*q.xz;
    world=center+q;
    outward=q/max(size,.00001);
    albedo=.53+.5*rnd(i+9.);
    gl_Position=project(world);
  }`;
const basalt=`#version 300 es
  precision highp float;
  in vec3 world,stonePos,outward;
  uniform highp sampler3D grain;
  float noiseAt(vec3 p){return textureLod(grain,p/128.,0.).r-.5;}
  in float albedo;
  uniform vec3 sun;
  out vec4 pixel;
  void main(){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 r=stonePos*11.;
    float surface=noiseAt(r)+.62*noiseAt(3.2*r)+.34*noiseAt(9.5*r);
    vec3 rough=vec3(noiseAt(r*1.7),noiseAt(r.yzx),noiseAt(r.zxy*2.5));
    float ridges=1.-abs(2.*noiseAt(2.7*r+surface));
    float cavities=smoothstep(-.45,.15,surface+.25*ridges);
    n=normalize(n+.84*normalize(outward)+.7*rough+.38*vec3(noiseAt(r*8.),noiseAt(r.yxz*8.),noiseAt(r.zxy*8.)));
    vec3 light=vec3(.063,.055,.089)+vec3(.64,.48,.35)*max(0.,dot(n,normalize(-world)))
        +vec3(.29,.36,.5)*max(0.,dot(n,normalize(sun-world)));
    vec3 mineral=mix(vec3(.62,.65,.73),vec3(1.,.79,.61),smoothstep(-.24,.32,noiseAt(r*.6)));
    pixel=vec4(albedo*light*mineral*(.5+.63*cavities)*max(.23,1.+surface+.23*ridges),1.);
  }`;

const trails=shared+`
  uniform vec4 worlds[4];
  uniform float jet;
  uniform vec3 velocity;
  uniform vec2 focus;
  uniform highp int kind;
  out vec2 local;
  out vec3 tint;
  void main(){
    float i=float(gl_InstanceID)*13.;
    int k=gl_VertexID;
    float x=(k==0||k==3||k==5)?0.:1.;
    float y=(k==0||k==1||k==3)?-1.:1.;
    if(kind==2){
      // Spatially anchored grains. Fade at the edge of the sampling volume
      // before wrapping, and expose the short path swept during the shutter.
      vec3 seed=vec3(rnd(i+6.),rnd(i+7.),rnd(i+8.));
      vec3 d=(fract(seed-eye/7.)-.5)*7.;
      float r=length(d);
      vec4 head=project(eye+d),tail=project(eye+d+velocity*.009);
      if(r>3.48||r<.27||min(head.w,tail.w)<.12){
        gl_Position=vec4(0.,0.,2.,1.);tint=vec3(0);local=vec2(0);return;
      }
      vec2 delta=(head.xy/head.w-tail.xy/tail.w)*screen;
      vec2 dir=normalize(delta+vec2(.00001));
      float width=clamp(screen.y*.0018/r,1.15,2.65);
      vec4 point=mix(tail,head,x);
      point.xy+=(vec2(-dir.y,dir.x)*y+dir*(x*2.-1.))*width*point.w*2./screen;
      gl_Position=point;
      float alpha=smoothstep(.27,.66,r)*(1.-smoothstep(1.15,3.48,r));
      tint=mix(vec3(.45,.69,1.),vec3(1.,.78,.58),rnd(i+4.))*alpha*(.13+.43*rnd(i+9.));
      local=vec2(x,y);
    }else if(kind==1){
      // Projected dust streaming from the direction of travel.
      float a=rnd(i)*6.283185;
      vec2 d=vec2(cos(a),sin(a));
      float speed=1.25+rnd(i+1.)*1.8;
      float phase=fract(rnd(i+2.)+speed*clockTime);
      float radius=.11+.96*phase*phase;
      float extent=(.055+.25*rnd(i+3.))*jet*(.27+phase);
      float width=(.87+1.98*rnd(i+4.))*max(1.,screen.y/1000.);
      vec2 pos=focus+(radius-extent*(1.-x))*d*min(screen.x,screen.y)*1.35;
      pos+=vec2(-d.y,d.x)*width*y;
      gl_Position=vec4(pos*2./screen,0.,1.);
      float visibility=smoothstep(.13,.3,phase)*(1.-smoothstep(.79,1.,phase));
      tint=mix(vec3(.18,.49,1.),vec3(.84,.95,1.),rnd(i+5.))*visibility*jet*(.32+.79*rnd(i+6.));
      local=vec2(x,y);
    }else{
      // A grazing chord through the upper atmosphere. Within each shower the
      // incoming velocities are parallel. Track the body in world space so
      // parallax, horizon crossings and occultation are camera-independent.
      int host=gl_InstanceID%4;
      vec4 planet=worlds[host];
      float cycle=14.+9.*rnd(i+1.);
      float time=clockTime+rnd(i)*cycle;
      float age=mod(time,cycle);
      float seed=i+floor(time/cycle)*1700.;
      float duration=.75+.83*rnd(seed+7.);
      if(age>duration){gl_Position=vec4(0.,0.,2.,1.);tint=vec3(0);local=vec2(0);return;}
      float angle=2.15*float(host)+.008*clockTime;
      vec3 dirIn=normalize(vec3(cos(angle),-.48,sin(angle)));
      vec3 plane=normalize(cross(dirIn,vec3(0,1,0)));
      float azimuth=6.283185*rnd(seed+2.);
      vec3 normal=cos(azimuth)*plane+sin(azimuth)*cross(plane,dirIn);
      float t=age/duration;
      float grazing=1.002+.022*rnd(seed+5.);
      float span=.43+.17*rnd(seed+4.);
      float travelled=span*t-.41;
      vec3 anchor=planet.xyz+normal*planet.w*grazing;
      vec3 headPos=anchor+dirIn*planet.w*travelled;
      vec3 tailPos=anchor+dirIn*planet.w*(travelled-min(span*t,.14));
      vec4 head=project(headPos),tail=project(tailPos);
      if(min(head.w,tail.w)<.05){
        gl_Position=vec4(0.,0.,2.,1.);tint=vec3(0);local=vec2(0);return;
      }
      vec2 delta=(head.xy/head.w-tail.xy/tail.w)*screen;
      vec2 dir=normalize(delta+vec2(.0001));
      float width=clamp(screen.y*planet.w*.013/head.w,1.3,6.);
      vec4 point=mix(tail,head,x);
      point.xy+=(vec2(-dir.y,dir.x)*y+dir*x)*width*point.w*2./screen;
      gl_Position=point;
      local=vec2(x*(1.+2.*width/max(1.,length(delta))),y);
      float density=exp(-max(0.,length(headPos-planet.xyz)/planet.w-1.)*17.);
      float flux=smoothstep(.02,.32,t)*(1.-smoothstep(.64,1.,t))*sqrt(density);
      tint=mix(vec3(.56,.75,1.),vec3(1.,.69,.43),t)*flux*
        smoothstep(.006,.05,planet.w/head.w)*(1.1+.75*rnd(seed+8.));
    }
  }`;
const glow=`#version 300 es
  precision highp float;
  uniform highp int kind;
  in vec2 local;
  in vec3 tint;
  out vec4 pixel;
  void main(){
    float x=local.x,y=local.y;
    float strand=exp(-y*y*14.)+.22*exp(-y*y*3.);
    float value=x*x*strand;
    if(kind==2)value=strand*smoothstep(0.,.67,x)*(1.-smoothstep(.79,1.,x));
    if(kind==0){
      float head=exp(-pow(abs(x-1.)*45.,2.)-y*y*8.);
      value=value*(1.-smoothstep(1.,1.012,x))+head*1.6;
    }
    pixel=vec4(tint*value,1.);
  }`;

export function debris(gl){
  function link(vert,frag){
    const p=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    const names={};
    return {p,u:key=>names[key]??=gl.getUniformLocation(p,key)};
  }
  // Keep the same body and rotation across distance tiers. Only near
  // silhouettes need thousands of faces. The seed matches rnd() above.
  const rnd=x=>{
    const a=(Math.imul(x,747796405)+2891336453)>>>0;
    const b=Math.imul((a>>>((a>>>28)+4))^a,277803737);
    return (((b>>>22)^b)>>>0)/4294967296;
  };
  const population=Array.from({length:1380},(_,j)=>{
    const id=j*17,outer=rnd(id+7)>.32;
    const radius=outer?67+4*rnd(id):33+14*rnd(id);
    const tilt=(outer?-.09:.28)+(rnd(id+2)-.5)*.27;
    const bank=.2*(rnd(id+3)-.5);
    return {id,radius,angle:Math.PI*2*rnd(id+1)+.18,rate:.009*(61/radius)**1.5,
      size:.012+.17*rnd(id+4)**5,ct:Math.cos(tilt),st:Math.sin(tilt),cb:Math.cos(bank),sb:Math.sin(bank)};
  });
  const tiers=[1,2,3,4].map(level=>{
    const mesh=rock(level),vao=gl.createVertexArray(),instances=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,0,0);
    gl.vertexAttribDivisor(1,1);
    gl.bindVertexArray(null);
    return {vao,instances,count:mesh.indices.length,rows:new Float32Array(population.length*4),used:0};
  });
  const field=link(stones,basalt),light=link(trails,glow);
  return (s,camera,focal,w,h,velocity)=>{
    function setup({p,u}){
      gl.useProgram(p);
      gl.uniformMatrix3fv(u("camera"),false,camera);
      gl.uniform3fv(u("eye"),s.p);
      gl.uniform2f(u("lens"),2*focal,2*focal*w/h);
      gl.uniform1f(u("clockTime"),s.t);
    }
    setup(field);
    gl.uniform1i(field.u("grain"),0);
    gl.uniform3fv(field.u("sun"),s.b[3].p);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
    for(const tier of tiers)tier.used=0;
    for(const b of population){
      const theta=b.angle-s.t*b.rate,x=b.radius*Math.cos(theta),z=b.radius*Math.sin(theta);
      const px=x*b.cb+z*b.st*b.sb,py=x*b.sb-z*b.st*b.cb,pz=z*b.ct;
      const dx=px-s.p[0],dy=py-s.p[1],dz=pz-s.p[2];
      const depth=dx*s.f[0]+dy*s.f[1]+dz*s.f[2];
      if(depth< -2*b.size)continue;
      const pixels=w*focal*b.size/Math.hypot(dx,dy,dz);
      const tier=tiers[pixels>36?3:pixels>10?2:pixels>3?1:0];
      const k=tier.used;
      tier.rows[k]=px;tier.rows[k+1]=py;tier.rows[k+2]=pz;tier.rows[k+3]=b.id;
      tier.used+=4;
    }
    for(const {vao,instances,count,rows,used} of tiers){
      if(!used)continue;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,instances);
      gl.bufferData(gl.ARRAY_BUFFER,rows,gl.DYNAMIC_DRAW,0,used);
      gl.drawElementsInstanced(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0,used/4);
    }
    gl.bindVertexArray(null);
    setup(light);
    const u=light.u;
    gl.uniform2f(u("screen"),w,h);
    gl.uniform4fv(u("worlds[0]"),projects.map(id=>s.b[id]).flatMap(b=>[...b.p,b.r]));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    gl.uniform1i(u("kind"),0);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,90);
    gl.uniform3fv(u("velocity"),s.v);
    gl.uniform1i(u("kind"),2);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,740);
    gl.disable(gl.DEPTH_TEST);
    if(s.jet>.005&&s.hull){
      const k=w*focal/Math.max(.55,-velocity[2]);
      gl.uniform2f(u("focus"),velocity[0]*k,velocity[1]*k);
      gl.uniform1f(u("jet"),s.jet);
      gl.uniform1i(u("kind"),1);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,198);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);
  };
}
