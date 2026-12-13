// A swept twin-engine lifting body. Positive Z points towards the exhaust.
function airframe(){
  const vertices=[];
  const ivory=[.79,.86,.92], carbon=[.068,.09,.14], steel=[.27,.34,.43], dark=[.026,.039,.067];
  const brass=[.94,.39,.075],glass=[.045,.19,.29],ice=[.21,.84,1.6];
  function tri(a,b,c,color){
    for(const v of [a,b,c])vertices.push(...v,...color);
  }
  function quad(a,b,c,d,color){tri(a,b,c,color);tri(c,d,a,color)}
  // Profile stations form panels with a raised spine and bevelled chines.
  function shell(stations,color,side=steel){
    let prev;
    for(const [z,w,y,h] of stations){
      const row=[[-1,0],[-.66,.76],[-.34,1],[.34,1],[.66,.76],[1,0],[.55,-.72],[-.55,-.72]]
        .map(([x,v])=>[x*w,y+v*h,z]);
      for(let j=0;j<8;j++){
        const k=(j+1)%8;
        if(prev)quad(prev[j],prev[k],row[k],row[j],j===0||j>=4?side:color);
        tri([0,y,z],row[j],row[k],carbon);
      }
      prev=row;
    }
  }
  shell([[-1.17,.015,.032,.024],[-.35,.24,.024,.133],[.23,.35,0,.176],[.77,.25,-.01,.135],[.89,.14,-.03,.065]],ivory);
  shell([[-.82,.012,.094,.01],[-.27,.118,.151,.09],[.015,.135,.174,.085],[.24,.084,.173,.015]],glass,dark);
  shell([[.11,.104,.163,.064],[.45,.124,.151,.053],[.82,.073,.087,.014]],carbon,dark);
  for(const sign of [-1,1]){
    const v=(x,y,z)=>[x*sign,y,z];
    function plate(points,color,thickness=.022){
      const top=points.map(p=>v(...p)),bottom=top.map(([x,y,z])=>[x,y-thickness,z]);
      for(let i=1;i<top.length-1;i++){
        tri(top[0],top[i],top[i+1],color);
        tri(bottom[0],bottom[i],bottom[i+1],carbon);
      }
      top.forEach((p,j)=>{
        const k=(j+1)%top.length;
        quad(p,top[k],bottom[k],bottom[j],steel);
      });
    }
    plate([[.12,.034,-.64],[1.03,-.019,.72],[.95,-.015,.79],[.41,.012,.61],[.16,.03,.7]],carbon,.055);
    plate([[.16,.044,-.56],[.99,-.008,.692],[.58,.017,.55],[.24,.042,.25]],ivory);
    plate([[.56,.026,.06],[.616,.022,.134],[.62,.028,.565],[.55,.034,.54]],brass,.008);
    plate([[.69,.02,.605],[.96,.004,.71],[.91,.01,.762],[.67,.024,.68]],steel);
    plate([[.965,0,.66],[1.035,.015,.717],[1.036,.015,.774],[.965,0,.73]],sign>0?[.06,1.3,.92]:[1.6,.07,.03]);
    // Canted tail fins, split control surfaces, and intake louvers.
    plate([[.46,.064,.23],[.63,.39,.69],[.632,.391,.81],[.46,.065,.69]],ivory,.036);
    plate([[.592,.313,.582],[.634,.4,.691],[.633,.4,.79],[.594,.32,.74]],brass);
    plate([[.473,.107,.4],[.558,.26,.64],[.558,.26,.706],[.473,.108,.63]],carbon);
    for(let j=0;j<5;j++){
      const z=.31+j*.069;
      plate([[.04,.213-j*.009,z],[.132,.185-j*.008,z],[.13,.18-j*.008,z+.031],[.04,.207-j*.009,z+.031]],steel,.012);
    }
    // Machined annuli at the rear of each nacelle.
    function drum(z0,z1,r0,r1,color){
      const point=(z,r,i)=>v(.345+r*Math.cos(i*Math.PI/12),.006+r*Math.sin(i*Math.PI/12),z);
      for(let i=0;i<24;i++){
        quad(point(z0,r0,i),point(z0,r0,i+1),point(z1,r1,i+1),point(z1,r1,i),color);
      }
    }
    drum(-.45,.21,.048,.168,steel);
    drum(.21,.56,.168,.155,ivory);
    drum(.56,.62,.155,.157,brass);
    drum(.62,.76,.157,.139,carbon);
    drum(.76,.79,.14,.148,steel);
    drum(.79,.91,.148,.13,dark);
    drum(.91,.915,.13,.104,ivory);
    drum(.915,.94,.104,.082,glass);
    drum(.94,.945,.082,.061,ice);
    drum(.945,.944,.061,0,dark);
    for(let i=0;i<5;i++){
      const z=.605+i*.048;
      drum(z,z+.018,.158-i*.003,.161-i*.003,steel);
    }
  }
  return new Float32Array(vertices);
}

export function spacecraft(gl){
  const program=gl.createProgram();
  function shader(type,src){
    const obj=gl.createShader(type);
    gl.shaderSource(obj,src);gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
    gl.attachShader(program,obj);
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 vertex;
    layout(location=1) in vec3 pigment;
    uniform mat3 basis;
    uniform vec3 offset;
    uniform vec2 lens;
    uniform highp int pass;
    uniform float throttle;
    out vec3 pos,paint;
    out vec2 uv;
    void main(){
      pos=offset+basis*vertex;
      paint=pigment;
      uv=vec2(0);
      if(pass>0){
        vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        uv=corner*2.-1.;
        vec3 nozzle=offset+basis*vec3(gl_InstanceID==0?-.345:.345,.006,.95);
        if(pass==1){
          pos=nozzle+vec3(uv*.36,.11);
        }else{
          uv.y=corner.y;
          float z=uv.y*(.95+1.87*throttle);
          pos=nozzle+basis*vec3(.24*uv.x,.0,z);
        }
      }
      gl_Position=vec4(pos.xy*lens*2.,-1.002*pos.z-.20,-pos.z);
    }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec3 pos,paint;
    in vec2 uv;
    uniform highp int pass;
    uniform float seconds,throttle;
    uniform vec3 keyLight,fillLight;
    out vec4 pixel;
    void main(){
      if(pass==0){
        vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 V=normalize(-pos);
        float warm=max(0.,dot(keyLight,N)),blue=max(0.,dot(fillLight,N));
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        vec3 lighting=vec3(.24,.31,.43)+.44*max(0.,N.y)+warm*vec3(.87,.56,.29)+blue*vec3(.34,.52,.71);
        vec3 spec=vec3(1.,.84,.61)*pow(max(0.,dot(N,normalize(keyLight+V))),48.);
        vec3 lit=paint*lighting+spec*.64+vec3(.22,.29,.37)*rim;
        if(max(max(paint.r,paint.g),paint.b)>1.)lit=paint;
        pixel=vec4(lit,1.);
      }else if(pass==1){
        float r=length(uv);
        float glow=exp(-r*r*12.)+.66*exp(-r*r*3.);
        pixel=vec4((vec3(.15,.51,1.)*glow+vec3(1.)*(1.-smoothstep(.05,.215,r)))*(.13+throttle),1.);
      }else{
        if(uv.y>1.||abs(uv.x)>1.)discard;
        float t=uv.y,x=uv.x+.024*sin(seconds*26.+t*24.)*t;
        float pulse=.93+.07*sin(t*37.-seconds*19.);
        float width=(.41-.28*t)*pulse;
        float core=exp(-x*x/(width*width));
        float soft=exp(-x*x*3.);
        vec3 color=vec3(.07,.37,1.)*soft+vec3(.43,.91,1.2)*core;
        color+=vec3(.9)*core*core*(1.-t);
        pixel=vec4(color*pow(1.-t,1.6)*throttle*2.1,1.);
      }
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u=name=>gl.getUniformLocation(program,name);
  const vao=gl.createVertexArray(),mesh=airframe();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
  for(let i=0;i<2;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i);
  }
  gl.bindVertexArray(null);
  return (s,focal,aspect,key,fill)=>{
    gl.useProgram(program);
    gl.uniformMatrix3fv(u("basis"),false,s.hull.matrix);
    gl.uniform3fv(u("offset"),s.hull.offset);
    gl.uniform2f(u("lens"),focal,focal/aspect);
    gl.uniform3fv(u("keyLight"),key);
    gl.uniform3fv(u("fillLight"),fill);
    gl.uniform1f(u("throttle"),s.engine+.5*s.jet);
    gl.uniform1f(u("seconds"),s.t);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u("pass"),0);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES,0,mesh.length/6);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    for(const pass of [1,2]){
      gl.uniform1i(u("pass"),pass);
      gl.drawArraysInstanced(gl.TRIANGLES,0,3,2);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  };
}
