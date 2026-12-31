import {HULL_UNIT,RELAY_UNIT} from "./flight.js?v=23";
import {relayMesh} from "./probe.js?v=23";

// A swept twin-engine lifting body. Positive Z points towards the exhaust.
function airframe(){
  const vertices=[];
  const ivory=[.57,.61,.66], carbon=[.068,.09,.14], steel=[.27,.34,.43], dark=[.026,.039,.067];
  const brass=[.94,.39,.075],glass=[.045,.19,.29];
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
    // Separate leading-edge strips, airbrakes, inspection panels and the
    // small amber registration ticks on the outer wing.
    plate([[.2,.052,-.52],[.98,.003,.677],[.906,.009,.62],[.236,.05,-.39]],steel,.01);
    plate([[.63,.03,.225],[.845,.014,.55],[.655,.032,.486]],carbon,.012);
    plate([[.651,.033,.28],[.815,.019,.525],[.669,.036,.472]],steel,.008);
    for(let j=0;j<3;j++){
      const a=.708+j*.047;
      plate([[a,.035,.615+j*.016],[a+.023,.035,.623+j*.016],
             [a+.003,.035,.67+j*.016],[a-.02,.035,.662+j*.016]],brass,.007);
    }
    plate([[.18,.147,.14],[.226,.134,.23],[.202,.117,.73],[.14,.154,.51]],steel);
    plate([[.183,.156,.25],[.205,.147,.28],[.182,.143,.57],[.166,.158,.49]],dark,.008);
    // Recessed radiator behind the avionics spine and inset trailing-edge trim.
    quad(v(.008,.015,.893),v(.088,.015,.893),v(.076,-.057,.894),v(.008,-.057,.894),dark);
    for(let j=0;j<4;j++){
      const y=.008-.016*j;
      quad(v(.012,y,.902),v(.078,y,.902),v(.076,y-.007,.897),v(.012,y-.007,.897),steel);
    }
    quad(v(.021,.022,.894),v(.077,.022,.894),v(.077,.029,.894),v(.021,.029,.894),[1.6,.42,.08]);
    for(let j=0;j<4;j++){
      const x=.56+.09*j,z=.667+.03*j;
      quad(v(x,-.018,z),v(x+.079,-.021,z+.027),v(x+.079,-.054,z+.027),v(x,-.05,z),carbon);
      quad(v(x,-.024,z+.003),v(x+.079,-.027,z+.03),v(x+.079,-.035,z+.03),v(x,-.032,z+.003),steel);
    }
    // Machined annuli at the rear of each nacelle.
    function drum(z0,z1,r0,r1,color){
      const point=(z,r,i)=>v(.345+r*Math.cos(i*Math.PI/32),.006+r*Math.sin(i*Math.PI/32),z);
      for(let i=0;i<64;i++){
        quad(point(z0,r0,i),point(z0,r0,i+1),point(z1,r1,i+1),point(z1,r1,i),color);
      }
    }
    drum(-.45,.21,.048,.168,steel);
    drum(.21,.56,.168,.155,ivory);
    drum(.235,.26,.17,.17,carbon);
    drum(.29,.303,.168,.168,steel);
    drum(.51,.53,.162,.161,carbon);
    drum(.531,.55,.162,.161,steel);
    drum(.56,.62,.155,.157,brass);
    drum(.62,.76,.157,.139,carbon);
    drum(.76,.79,.14,.148,steel);
    drum(.79,.91,.148,.13,dark);
    const petal=(a,r,z)=>v(.345+r*Math.cos(a),.006+r*Math.sin(a),z);
    for(let j=0;j<20;j++){
      const a=j*Math.PI/10,b=a+.265;
      const p=petal(a,.157,.776),q=petal(b,.157,.776);
      const end=petal(a+.035,.137,.91),edge=petal(b-.035,.137,.91);
      quad(p,q,edge,end,j%2?steel:carbon);
      quad(end,edge,petal(b-.035,.132,.922),petal(a+.035,.132,.922),ivory);
      quad(petal(a,.15,.781),p,end,petal(a,.131,.9),dark);
    }
    drum(.91,.915,.13,.119,ivory);
    drum(.915,.923,.119,.101,dark);
    drum(.923,.94,.101,.082,brass);
    drum(.935,.948,.093,.08,steel);
    drum(.948,.952,.08,.072,glass);
    drum(.952,.943,.072,.061,dark);
    drum(.943,.935,.061,0,dark);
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
    layout(location=2) in float material;
    flat out highp int surface;
    uniform mat3 basis;
    uniform vec3 offset;
    uniform vec2 lens;
    uniform highp int pass;
    uniform float throttle,depthUnit;
    out vec3 pos,paint,body;
    flat out vec3 nozzle;
    out vec2 uv;
    void main(){
      surface=int(material);body=vertex;nozzle=vec3(0.);pos=offset+basis*vertex;
      paint=pigment;
      uv=vec2(0);
      if(pass==1||pass==2){
        vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        uv=corner*2.-1.;
        nozzle=offset+basis*vec3(gl_InstanceID==0?-.345:.345,.006,.958);
        if(pass==1){
          pos=nozzle+vec3(uv*.61,.12);
        }else{
          // Conservative projected bounds for the volume, including banked turns.
          vec3 tip=nozzle+basis[2]*(1.24+2.32*throttle);
          vec2 a=nozzle.xy/-nozzle.z,b=tip.xy/-tip.z;
          vec2 margin=vec2(.38/max(1.,-tip.z-.35));
          pos=vec3(mix(min(a,b)-margin,max(a,b)+margin,corner),-1.);
          gl_Position=vec4(pos.xy*lens*2.,0.,1.);
          return;
        }
      }
      gl_Position=vec4(pos.xy*lens*2.,-1.002*pos.z-.20*depthUnit,-pos.z);
    }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    flat in highp int surface;
    in vec3 pos,paint,body;
    flat in vec3 nozzle;
    in vec2 uv;
    uniform highp int pass;
    uniform float seconds,throttle;
    uniform vec3 keyLight,fillLight,planetLight;
    uniform vec2 irradiance;
    uniform mat3 basis,camera;
    uniform highp sampler3D noiseTex;
    uniform sampler2D sky;
    out vec4 pixel;
    const float PI=3.14159265;
    float grain(vec3 v){return textureLod(noiseTex,v/128.,0.).r-.5;}
    float sat(float x){return clamp(x,0.,1.);}
    // GGX specular lobe with Schlick-Smith visibility.
    vec3 lobe(vec3 N,vec3 V,vec3 L,vec3 f0,float rough){
      vec3 H=normalize(V+L);
      float nv=max(.02,dot(N,V)),nl=sat(dot(N,L)),nh=sat(dot(N,H));
      float a=rough*rough,a2=a*a,k=(rough+1.)*(rough+1.)*.125;
      float d=nh*nh*(a2-1.)+1.;
      vec3 F=f0+(1.-f0)*pow(1.-sat(dot(H,V)),5.);
      return F*a2*nl/(4.*PI*d*d*mix(nv,1.,k)*mix(nl,1.,k));
    }
    vec3 metal(){
      vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 V=normalize(-pos);
      if(max(max(paint.r,paint.g),paint.b)>1.)return paint;
      vec3 local=vec3(abs(body.x)-.345,body.y-.006,body.z);
      float barrel=length(local.xy);
      // Round the specular highlight on longitudinal engine panels.
      if(pass==0&&body.z>-.25&&body.z<.92&&barrel<.172&&barrel>.095&&abs(dot(N,basis[2]))<.45){
        vec3 radial=basis*vec3(normalize(local.xy),0.);
        if(dot(radial,N)>.9)N=normalize(mix(N,radial,.89));
      }
      bool glass=pass==3?(surface==1||surface==2):(paint.r<.05&&paint.g>.16);
      float brush=grain(body*vec3(120.,105.,7.));
      float alloy=paint.r>.4?.9:.66;
      float rough=glass?.135:clamp(.28+.09*brush+.14*(1.-paint.r),.19,.56);
      vec3 base=paint*paint;
      vec3 f0=glass?vec3(.046,.068,.082):mix(vec3(.042),base,alloy);
      float nv=sat(dot(N,V));
      vec3 fresnel=f0+(1.-f0)*pow(1.-nv,5.);
      vec3 R=reflect(-V,N),world=camera*R;
      vec2 st=vec2(atan(world.x,-world.z)/(2.*PI),asin(clamp(world.y,-1.,1.))/PI)+.5;
      vec3 env=textureLod(sky,st,rough*5.).rgb;
      float band=dot(world,normalize(vec3(-.162,.985,.027)));
      float disk=exp(-abs(band)*8.)*pow(sat(dot(R,keyLight)),3.);
      vec3 reflected=env*env*2.8+vec3(.047,.063,.112)*(.64+world.y*.52)
        +vec3(2.54,1.08,.35)*disk*irradiance.x+vec3(.32,.59,1.21)*pow(sat(dot(R,fillLight)),5.)*irradiance.y;
      // Grazing bands in the brushed silver skin separate the panel bevels.
      float strip=pow(sat(1.-abs(band-.18)),12.);
      reflected+=vec3(.46,.64,.94)*strip;
      vec3 color=reflected*fresnel+base*(.037+.084*max(0.,N.y));
      color+=vec3(1.,.61,.31)*(base*.4*sat(dot(N,keyLight))+lobe(N,V,keyLight,f0,rough))*irradiance.x;
      color+=vec3(.39,.69,1.22)*(base*.35*sat(dot(N,fillLight))+lobe(N,V,fillLight,f0,rough))*irradiance.y;
      vec3 rim=vec3(1.,.5,.2)*irradiance.x*sat(dot(N,keyLight)+.17)+vec3(.25,.57,1.)*(.23+.65*irradiance.y);
      color+=rim*pow(1.-nv,4.)*.55;
      if(pass==3){
        // Soft light from the nearby gas giant, strongest on exposed edges.
        float bounce=sat(dot(N,planetLight));
        color+=vec3(.52,.68,.96)*base*(.055+.46*bounce);
        color+=vec3(.36,.48,.63)*fresnel*pow(sat(dot(R,planetLight)),6.);
        vec3 axis=normalize(vec3(-.48,.74,.56));
        vec3 rel=body-vec3(0.,.243,0.);
        if(surface==1){
          // A low-contrast anti-reflective cover over fine silver conductors.
          vec2 grid=vec2((abs(body.x)-.413)/.0238,body.y/.018);
          vec2 px=max(fwidth(grid),vec2(.0001));
          vec2 bars=1.-smoothstep(vec2(.0),px*.56,abs(fract(grid+.5)-.5));
          float line=max(bars.x,bars.y)*(1.-smoothstep(.16,.85,max(px.x,px.y)));
          float tile=grain(vec3(floor(grid),7.))*(1.-smoothstep(.35,1.,px.x));
          float sheen=pow(sat(1.-abs(body.y+.07*body.x+.08*R.y)),16.);
          color=color*.34+vec3(.003,.009,.029)*(.8+.42*tile)
            +vec3(.016,.027,.055)*sheen+vec3(.018,.024,.034)*line;
          color*=.56+.44*smoothstep(.28,.45,abs(body.x));
        }else if(surface==2){
          vec2 p=(body.xy-vec2(-.068,.004))/.036;
          float glint=exp(-18.*dot(p-vec2(.36,.42),p-vec2(.36,.42)));
          color=color*.18+vec3(.004,.028,.046)*dot(p,p)+vec3(.13,.25,.32)*glint;
        }else if(surface==3){
          vec3 u=normalize(cross(axis,vec3(0,0,1)));
          vec2 p=vec2(dot(rel,u),dot(rel,cross(axis,u)));
          float spoke=abs(sin(8.*atan(p.y,p.x)));
          float seam=1.-smoothstep(.01,.035+fwidth(spoke),spoke);
          float shade=smoothstep(.012,.26,length(p));
          vec3 dishN=normalize(axis-2.27*(rel-axis*dot(axis,rel)));
          float skyLight=sat(dot(basis*dishN,fillLight));
          float reflectedPlanet=sat(dot(basis*dishN,planetLight));
          float sheen=pow(sat(dot(reflect(-V,basis*dishN),planetLight)),8.);
          color=(.48*color+base*(.052+.21*skyLight+.46*reflectedPlanet+.06*shade)
            +vec3(.22,.29,.4)*sheen)*(1.-.34*seam);
          color*=.5+.5*smoothstep(.027,.087,length(p));
        }else if(surface==4){
          color+=base*(.085+.09*grain(body*95.)+.07*grain(body*210.));
        }else if(surface==5){
          float blade=fract(body.y*112.);
          color*=.24+1.4*smoothstep(.34,.92,blade);
        }else{
          float recess=smoothstep(.08,.205,abs(body.x));
          float deck=1.-smoothstep(.095,.154,abs(body.y));
          color*=1.-.36*recess*deck*(1.-smoothstep(.17,.3,abs(body.x)));
        }
        return pow(1.-exp(-color*2.1),vec3(.48));
      }
      // The hot engine lip casts blue light back onto the aft fuselage.
      vec3 bulb=basis*vec3(-local.xy,1.01-local.z);
      float light=.009*throttle/(.009+dot(bulb,bulb));
      color+=vec3(.027,.34,1.1)*light*(.22+sat(dot(normalize(bulb),N)));
      if(abs(body.x)<.175&&body.z>.4){
        float lid=abs(abs(body.x)-.111+.124*(body.z-.4));
        float cut=min(lid,abs(body.z-.72));
        float aa=max(.001,fwidth(cut));
        color*=1.-.68*(1.-smoothstep(.001,.004+aa,cut));
      }
      if(glass)color+=vec3(.004,.045,.071);
      if(barrel<.14&&local.z>.904){
        float ribs=pow(abs(cos(10.*atan(local.y,local.x))),8.);
        color*=.32+.48*ribs;
        color+=vec3(.10,.42,1.2)*(.22+throttle)*exp(-abs(barrel-.079)*290.);
      }
      return pow(1.-exp(-color*2.1),vec3(.48));
    }
    vec3 exhaust(){
      // Intersect the camera ray with the jet in nozzle space, then integrate
      // emission along the visible length. Both engines have independent eddies.
      vec3 ro=(-nozzle)*basis;
      vec3 rd=normalize(pos)*basis;
      float span=1.24+2.32*throttle;
      vec3 inv=1./(rd+vec3(.000001));
      vec3 a=(vec3(-.295,-.295,0.)-ro)*inv,b=(vec3(.295,.295,span)-ro)*inv;
      vec3 lo=min(a,b),hi=max(a,b);
      float start=max(lo.x,max(lo.y,lo.z)),end=min(hi.x,min(hi.y,hi.z));
      if(end<=start||throttle<.004)discard;
      float stepSize=(end-start)/28.;
      vec3 color=vec3(0.);
      for(int j=0;j<28;j++){
        vec3 p=ro+rd*(start+stepSize*(float(j)+.5));
        float t=sat(p.z/span);
        vec3 flow=vec3(p.xy*29.,p.z*6.-seconds*13.+sign(ro.x)*11.);
        float noise=grain(flow)+.43*grain(flow*2.7);
        float radial=length(p.xy)*mix(1.,1.+.4*noise,t);
        float width=.064*(1.-.68*t)*(.93+.13*cos(p.z*18.-seconds*2.));
        float r=radial/width;
        float core=exp(-r*r*1.72);
        float sheath=exp(-r*r*.44);
        float haze=exp(-radial*radial*62.);
        float flicker=.88+.48*noise;
        vec3 hot=mix(vec3(1.65,1.62,1.92),vec3(.04,.58,1.),smoothstep(0.,.52,t));
        color+=(hot*core*2.6+vec3(.014,.21,.85)*sheath+vec3(.008,.038,.155)*haze)
               *flicker*pow(1.-t,1.27);
      }
      return 1.-exp(-color*stepSize*throttle*6.);
    }
    void main(){
      if(pass==0||pass==3)pixel=vec4(metal(),1.);
      else if(pass==1){
        float r=length(uv);
        float bloom=.57*exp(-r*r*49.)+.21*exp(-r*r*5.8);
        float flare=exp(-abs(uv.y)*97.-abs(uv.x)*3.8);
        pixel=vec4((vec3(.055,.39,1.)*bloom+vec3(.31,.7,1.)*flare)*(.05+throttle),1.);
      }else pixel=vec4(exhaust(),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const u=name=>gl.getUniformLocation(program,name);
  function upload(mesh,stride=6){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,stride*4,12*i);
    }
    if(stride===7){
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2,1,gl.FLOAT,false,28,24);
    }
    gl.bindVertexArray(null);
    return {vao,count:mesh.length/stride};
  }
  const ship=upload(airframe()),probe=upload(relayMesh(),7);
  return (s,focal,aspect,key,fill,camera,diskPower,starPower,relay=null)=>{
    const pose=relay||s.hull,mesh=relay?probe:ship;
    gl.useProgram(program);
    gl.uniform1i(u("noiseTex"),0);
    gl.uniform1i(u("sky"),1);
    gl.uniformMatrix3fv(u("camera"),false,camera);
    gl.uniformMatrix3fv(u("basis"),false,pose.matrix);
    gl.uniform3fv(u("offset"),pose.offset);
    gl.uniform2f(u("lens"),focal,focal/aspect);
    if(relay)gl.uniform3fv(u("planetLight"),relay.planetLight);
    gl.uniform3fv(u("keyLight"),key);
    gl.uniform3fv(u("fillLight"),fill);
    gl.uniform2f(u("irradiance"),diskPower,starPower);
    gl.uniform1f(u("throttle"),s.engine+.5*s.jet);
    gl.uniform1f(u("seconds"),s.t);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(u("depthUnit"),relay?.sharedDepth?HULL_UNIT/RELAY_UNIT:1);
    if(relay||!s.relay?.sharedDepth)gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.depthFunc(gl.LESS);
    gl.uniform1i(u("pass"),relay?3:0);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    gl.bindVertexArray(null);
    if(relay){gl.disable(gl.DEPTH_TEST);return}
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    for(const pass of [1,2]){
      gl.uniform1i(u("pass"),pass);
      gl.drawArraysInstanced(gl.TRIANGLES,0,3,2);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  };
}
