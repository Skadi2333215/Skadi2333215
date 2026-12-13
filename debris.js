// Orbital rubble uses closed, low-poly meshes. Each chunk has its own spin,
// shape, inclination and radius. Luminous trails use the same depth projection.
import {add,unit} from "./flight.js?v=4";

function rock(){
  const t=(1+Math.sqrt(5))/2;
  const p=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],
    [0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(unit);
  const faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
    [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
    [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  return new Float32Array(faces.flatMap(face=>{
    const [a,b,c]=face.map(i=>p[i]);
    const d=unit(add(a,b)),e=unit(add(b,c)),f=unit(add(c,a));
    return [a,d,f,b,e,d,c,f,e,d,e,f].flat();
  }));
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
  out vec3 world,stonePos,outward;
  out float albedo;
  void main(){
    float i=float(gl_InstanceID)*17.;
    bool outer=rnd(i+7.)>.32;
    float radius=outer?mix(34.,47.,rnd(i)):mix(18.,26.,rnd(i));
    float theta=6.283185*rnd(i+1.)-clockTime*.009*pow(34./radius,1.5);
    vec3 center=vec3(radius*cos(theta),0.,radius*sin(theta));
    center.yz=spin((outer?-.09:.28)+(rnd(i+2.)-.5)*.27)*center.yz;
    center.xy=spin(.2*(rnd(i+3.)-.5))*center.xy;
    float dist=length(center-eye);
    float size=.012+.17*pow(rnd(i+4.),5.);
    size*=smoothstep(.12,.65,dist);
    vec3 q=vertex*vec3(1.,.42+.51*rnd(i+5.),.64+.7*rnd(i+6.));
    q*=size*(.78+.35*fract(sin(dot(vertex,vec3(17,33,78))+i)*718.));
    q.xy=spin(i+clockTime*(rnd(i+8.)-.5))*q.xy;
    q.xz=spin(i*.33+clockTime*.21)*q.xz;
    world=center+q;
    stonePos=vertex+vec3(rnd(i+2.),rnd(i+3.),rnd(i+4.))*38.;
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
    vec3 r=stonePos*13.;
    float surface=noiseAt(r)+.62*noiseAt(3.2*r)+.34*noiseAt(9.5*r);
    vec3 rough=vec3(noiseAt(r*1.7),noiseAt(r.yzx),noiseAt(r.zxy*2.5));
    n=normalize(n+.67*normalize(outward)+.88*rough);
    vec3 light=vec3(.063,.055,.089)+vec3(.64,.48,.35)*max(0.,dot(n,normalize(-world)))
        +vec3(.29,.36,.5)*max(0.,dot(n,normalize(sun-world)));
    pixel=vec4(albedo*light*max(.22,1.+1.26*surface),1.);
  }`;

const trails=shared+`
  uniform float jet;
  uniform vec2 focus;
  uniform highp int kind;
  out vec2 local;
  out vec3 tint;
  void main(){
    float i=float(gl_InstanceID)*13.;
    int k=gl_VertexID;
    float x=(k==0||k==3||k==5)?0.:1.;
    float y=(k==0||k==1||k==3)?-1.:1.;
    if(kind==1){
      // Projected dust streaming from the direction of travel.
      float a=rnd(i)*6.283185;
      vec2 d=vec2(cos(a),sin(a));
      float speed=1.25+rnd(i+1.)*1.8;
      float phase=fract(rnd(i+2.)+speed*clockTime);
      float radius=.11+.96*phase*phase;
      float extent=(.055+.25*rnd(i+3.))*jet*(.27+phase);
      float width=(.94+2.26*rnd(i+4.))*max(1.,screen.y/1000.);
      vec2 pos=focus+(radius-extent*(1.-x))*d*min(screen.x,screen.y)*1.35;
      pos+=vec2(-d.y,d.x)*width*y;
      gl_Position=vec4(pos*2./screen,0.,1.);
      float visibility=smoothstep(.13,.3,phase)*(1.-smoothstep(.79,1.,phase));
      tint=mix(vec3(.18,.49,1.),vec3(.84,.95,1.),rnd(i+5.))*visibility*jet*(.42+.94*rnd(i+6.));
      local=vec2(x,y);
    }else{
      // Independent short-lived meteoroids, moving on straight world-space paths.
      float time=clockTime*(.8+.55*rnd(i+1.))+rnd(i)*17.;
      float age=fract(time/17.)*17.;
      float seed=i+floor(time/17.)*3100.;
      float a=6.283185*rnd(seed+2.);
      vec3 start=vec3(cos(a),rnd(seed+3.)*1.3-.58,sin(a))*(40.+47.*rnd(seed+4.));
      vec3 v=normalize(vec3(sin(a),-.2-rnd(seed+5.)*.6,-cos(a)))*(15.+17.*rnd(seed+6.));
      vec4 head=project(start+v*(age-.55));
      vec4 tail=project(start+v*(age-.55-.32));
      if(age>1.25||min(head.w,tail.w)<.6){
        gl_Position=vec4(0.,0.,2.,1.);tint=vec3(0);local=vec2(0);return;
      }
      vec2 delta=(head.xy/head.w-tail.xy/tail.w)*screen;
      vec2 dir=normalize(delta+vec2(.0001));
      float width=max(3.7,screen.y*.0057);
      vec4 point=mix(tail,head,x);
      point.xy+=(vec2(-dir.y,dir.x)*y+dir*x)*width*point.w*2./screen;
      gl_Position=point;
      local=vec2(x*(1.+2.*width/max(1.,length(delta))),y);
      tint=mix(vec3(.44,.69,1.),vec3(1.,.76,.49),rnd(seed+8.))*
        smoothstep(0.,.18,age)*(1.-smoothstep(.65,1.25,age));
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
  const mesh=rock(),vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);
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
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.length/3,1380);
    gl.bindVertexArray(null);
    setup(light);
    const u=light.u;
    gl.uniform2f(u("screen"),w,h);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    gl.uniform1i(u("kind"),0);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,148);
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
