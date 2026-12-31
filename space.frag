#version 300 es
precision highp float;
precision highp sampler3D;
precision highp sampler2D;
// Camera and all scene geometry are in 3D. The origin is the central mass.
in vec2 uv;
out vec4 pixel;
uniform sampler3D volume;
uniform sampler2D sky;
uniform vec3 eye;
uniform float phase,aspect,focal,pixelAngle;
uniform mat3 camera;
uniform vec4 bodies[9];
uniform float lensScale;
#define planet0 bodies[0]
#define star bodies[3]
const float PI=3.14159265, TAU=6.28318531;
const vec3 diskN=vec3(-.162,.985,.027);
float sat(float a){return clamp(a,0.,1.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float n(vec3 p){return textureLod(volume,p/128.,0.).r;}
float fbm(vec3 p,int count){
    float v=0.,a=.5;
    for(int i=0;i<count;i++){
        v+=a*(n(p)-.5);
        a*=.57;
        p=p.yzx*2.06+vec3(19.57,7.8,31.61);
    }
    return v;
}
// Magnitudes and positions stay fixed when the camera banks or the render
// scale changes. Convolve the smallest points with a one-pixel footprint.
float hash(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
}
vec3 pinpoints(vec3 dir,float scale,float density){
    vec3 v=dir*scale, cell=floor(v);
    float seed=hash(cell);
    if(seed>density)return vec3(0.);
    vec3 center=.22+.56*vec3(hash(cell+7.),hash(cell-5.),hash(cell+14.));
    vec3 delta=fract(v)-center;
    float d=dot(delta,delta);
    float f=seed/density;
    vec3 hue=mix(vec3(.38,.62,1.),vec3(1.,.78,.57),hash(cell+23.));
    float w=1.+22.*pow(scale*pixelAngle,2.);
    return hue*(exp(-d*172./w)*(.27+2.6*pow(f,7.))/w+.09*exp(-d*28.)*pow(f,9.));
}
vec3 beacons(vec3 dir){
    vec3 cell=floor(dir*23.);
    float m=hash(cell+55.);
    if(m<.89)return vec3(0);
    vec3 center=cell+.32+.36*vec3(hash(cell),hash(cell-6.),hash(cell+4.));
    if(abs(length(center)-23.)>.23)return vec3(0.);
    vec3 v=dir-normalize(center);
    float radius=.00058+.56*pixelAngle;
    float d=length(v)/radius;
    float power=pow((m-.89)/.11,4.);
    vec3 hue=mix(vec3(.31,.6,1.),vec3(1.,.61,.33),smoothstep(.54,.86,hash(cell+3.)));
    vec2 q=abs((v*camera).xy)/radius;
    float spike=exp(-min(q.x,q.y)*7.-d*.55)*.38*power;
    float glare=.07*exp(-d*.87)+.006*exp(-d*.27)+spike;
    return hue*(.27+power*3.7)*(1.55*exp(-d*d*1.9)+glare)*(1.-smoothstep(.005,.010,length(v)));
}
vec3 galaxy(vec3 dir,float blur){
    vec2 st=vec2(atan(dir.x,-dir.z)/TAU,asin(clamp(dir.y,-1.,1.))/PI)+.5;
    vec3 c=textureLod(sky,st,max(0.,log2(550.*pixelAngle))+blur).rgb;
    vec3 points=pinpoints(dir,105.,.14)+pinpoints(dir,232.,.16)*.49+beacons(dir);
    return c*c*1.28+points*exp(-blur);
}
// A differentially rotating disk. Two overlapping time windows keep the
// filaments moving without winding up into aliasing after a long flight.
float stream(vec2 axis,float r,float t,float rate){
    vec2 v=rot(-fract(t)*rate+.45*r)*axis;
    return fbm(vec3(v*5.,r*2.2),4)+.37*fbm(vec3(v*17.,r*5.),3);
}
vec4 disk(vec3 p,float order,float footprint){
    float r=length(p);
    if(r<2.1||r>16.)return vec4(0);
    vec2 a=normalize(p.xz);
    float rate=TAU*.84*pow(3./max(r,2.5),1.5);
    float t=phase*3.2;
    float ripple=mix(stream(a,r,t,rate),stream(a,r,t+.5,rate),.5+.5*cos(t*TAU));
    vec2 w=rot(-phase*TAU*1.8)*a;
    float radius=r+.34*ripple+.039*sin(6.*r+dot(w,vec2(1,2)));
    float resolved=1./(1.+footprint*6.);
    float filaments=fbm(vec3(radius*9.5,w*4.2),5);
    float fine=n(vec3(radius*52.,w*12.))-.5;
    float gas=fbm(vec3(w*18.,r*6.),4);
    float fil=exp(filaments*(3.5+4.8*resolved)+fine*(.38+.8*resolved)+1.53*gas+2.33*ripple);
    float inner=smoothstep(2.22,2.83,r+.25*ripple);
    float outer=1.-smoothstep(5.4,13.5,r);
    float fall=pow(3.05/max(2.81,r),2.74);
    float beam=dot(a,normalize(vec2(eye.z,-eye.x)+.0001))*sqrt(3./r);
    float boost=clamp(1.+.55*beam,.22,1.7);
    float face=smoothstep(-.72,.24,dot(normalize(p),normalize(eye)));
    float power=order<.5?5.3:(order<1.5?3.4:1.1);
    power*=mix(.43*exp(-.55*(r-3.)),1.,face);
    // A longer path through the plasma brightens a nearly edge-on disk.
    power*=1.+.95*exp(-7.*abs(dot(normalize(eye),diskN)));
    float flux=inner*outer*fall*boost*boost*power*fil;
    float temp=sat(.75*fall+.13*beam+.24*ripple+.11*filaments);
    vec3 hot=mix(vec3(1.,.22,.052),vec3(1.,.66,.33),temp);
    hot+=vec3(.03,.11,.23)*smoothstep(.75,1.,temp);
    return vec4(hot*flux,inner*outer*sat(.36+fil*.49));
}
// Integrate the Schwarzschild null-geodesic equation in inverse radius u=1/r.
// Each ray stays in the plane spanned by the observer and its initial tangent.
vec3 rings(vec3 color,vec3 ray,float depth);
vec3 blackHole(vec3 ray,vec3 bg,float depth){
    vec3 radial=normalize(eye);
    float u=lensScale/length(eye);
    float z=dot(ray,radial);
    vec3 side=ray-z*radial;
    float si=length(side);
    if(si<.00001)return z>0.?bg:vec3(0);
    vec3 tangent=side/si;
    float du=-z*u/si*sqrt(1.-u);
    float impact=si/(u*sqrt(1.-u));
    // Corrugated photosphere, with a small azimuthal variation to break up caustics.
    float warp=.0008*fbm(vec3(8.*tangent+2.*sin(phase*TAU)),4);
    float footprint=pixelAngle/u;
    float planeDot=dot(diskN,radial)+warp;
    float next=mod(atan(-planeDot,dot(diskN,tangent)+warp),PI);
    float angle=0.,alpha=1.,order=0.,transmission=1.;
    vec3 acc=vec3(0);
    float h=.052;
    // Centered velocity Verlet integration, resolving disk-plane crossings.
    for(int j=0;j<185;j++){
        float k=u*(1.5*u-1.);
        float un=u+h*(du+.5*h*k);
        if(angle+h>=next){
            float v=mix(u,un,(next-angle)/h);
            if(v>.0625){
                vec3 pt=(cos(next)*radial+sin(next)*tangent)/v;
                if(length(pt*lensScale-eye)>depth)return acc+alpha*bg;
                vec4 d=disk(pt,order,footprint/max(.09,abs(dot(ray,diskN))));
                acc+=alpha*d.rgb;
                alpha*=1.-d.a;
                if(order<.5)transmission=alpha;
            }
            order++;
            next+=PI;
        }
        if(un<=0.&&depth<dot(-eye,ray))return acc+alpha*bg;
        if(un<=0.){
            angle+=h*u/(u-un);
            vec3 dir=normalize(cos(angle)*radial+sin(angle)*tangent);
            // Bend only the celestial sphere. Blending directions rather than
            // two images avoids ghost stars at the edge of the lens.
            float bend=(1.-smoothstep(3.,12.,impact))*(1.-smoothstep(-.5,.1,z));
            if(depth>1e7&&bend>.001){
                float blur=clamp(log2(1.+.54/max(.001,impact-2.59)),0.,4.);
                bg=galaxy(normalize(mix(ray,dir,bend)),blur);
                // Only the starfield was replaced. Restore the distant ring behind the disk.
                if(dot(planet0.xyz,ray)>0.)bg=rings(bg,ray,depth);
            }
            acc+=alpha*bg;
            break;
        }
        if(un>=1.||alpha<.005)break;
        du+=.5*h*(k+un*(1.5*un-1.));
        u=un;
        angle+=h;
    }
    if(depth<dot(-eye,ray))return acc+alpha*bg;
    float lens=1.-smoothstep(0.,.3,z);
    vec3 diskColor=acc;
    float rim=abs(impact-2.59808);
    float width=.007+.52*footprint;
    float approaching=dot(tangent,normalize(cross(diskN,radial)+.0001));
    float ring=exp(-rim/width)*.062/width+.065*exp(-rim*12.);
    acc+=vec3(1.,.54,.22)*ring*(1.+.41*approaching)*(.011+.989*transmission*transmission);
    float sun=pow(max(0.,approaching),12.)*exp(-abs(impact-3.15)*2.8);
    acc+=sun*vec3(1.,.46,.12)*.54*smoothstep(2.59,2.81,impact);
    float sampleY=abs(dot(tangent,diskN));
    float halo=exp(-abs(impact-3.05)*1.42)*exp(-sampleY*12.);
    acc+=halo*vec3(1.,.46,.18)*(1.3+approaching)*smoothstep(2.5,2.85,impact);
    return mix(diskColor,acc,lens);
}
vec2 hitSphere(vec3 ro,vec3 rd,vec4 sphere){
    vec3 d=sphere.xyz-ro;
    float b=dot(rd,d);
    vec3 v=d-rd*b;
    return vec2(b,sphere.w*sphere.w-dot(v,v));
}
const vec3 ringAxis=vec3(-.373,.902,.216);
float ringDensity(float r){
    if(r<1.17||r>2.14)return 0.;
    float a=smoothstep(1.17,1.38,r)*(1.-smoothstep(2.06,2.14,r));
    a*=.33+.67*smoothstep(1.35,1.39,r);
    a*=1.-.93*smoothstep(1.752,1.765,r)*(1.-smoothstep(1.81,1.82,r));
    a*=1.-.76*smoothstep(1.97,1.98,r)*(1.-smoothstep(1.99,2.,r));
    float structure=.52+.66*fbm(vec3(r*63.,1.,4.),4)+.19*n(vec3(r*453.,5.,0.));
    float subring=smoothstep(1.825,1.87,r)*(1.-smoothstep(1.9,1.96,r));
    return sat(a*(structure+.14*subring)*(1.-.43*smoothstep(1.53,1.61,r)*(1.-smoothstep(1.65,1.69,r))));
}
// Deform the cloud coordinates in a local tangent plane, preserving the
// curvature of the world and avoiding longitude seams at the poles.
vec3 vortex(vec3 p,vec3 pole,float radius,float turns){
    pole=normalize(pole);
    if(dot(p,pole)<.84)return p;
    vec3 east=normalize(cross(vec3(0,1,0),pole)),north=cross(pole,east);
    vec2 st=vec2(dot(p,east),dot(p,north)*1.56);
    vec2 drift=rot(turns*exp(-dot(st,st)/(radius*radius)))*st-st;
    return normalize(p+east*drift.x+north*(drift.y/1.56));
}
// Carve the same basin into the silhouette and the shading normal.
float elevation(vec3 v,int id){
    v.xz=rot(phase*TAU)*v.xz;
    float terrain=fbm(v*6.,5);
    if(id==5)return .19*terrain+.055*sin(5.*v.y+3.*v.x);
    float d=length(v-normalize(vec3(-.74,.19,.65)));
    return (.035*terrain+.007*exp(-abs(d-.29)*110.)-.016*(1.-smoothstep(.22,.295,d)))/3.;
}
float terrainHit(vec3 ro,vec3 rd,float t,int id){
    // At the horizon a ray may spend a long time just above a ridge.
    // Cover the grazing interval with a minimum stride and refine the first crossing.
    float previous=t;
    for(int j=0;j<154;j++){
        vec3 p=ro+rd*t;
        float h=length(p)-1.-elevation(normalize(p),id);
        if(h<=0.){
            for(int k=0;k<5;k++){
                float mid=.5*(previous+t);
                vec3 q=ro+rd*mid;
                if(length(q)>1.+elevation(normalize(q),id))previous=mid;
                else t=mid;
            }
            return t;
        }
        if(dot(p,rd)>0.&&length(p)>(id==5?1.2:1.032))break;
        previous=t;
        t+=id==5?max(.008,h*.43):max(.0036,h*.78);
    }
    return -1.;
}
vec3 terrainNormal(vec3 p,int id,float footprint){
    float e=clamp(footprint,.001,.024),h=elevation(p,id);
    vec3 g=vec3(elevation(normalize(p+vec3(e,0,0)),id),elevation(normalize(p+vec3(0,e,0)),id),elevation(normalize(p+vec3(0,0,e)),id))-h;
    return normalize(p-(g-p*dot(g,p))/e);
}
// The cloud tops rotate above the sea. Intersect their shell separately for
// the view ray and the sun ray so low-angle shadows slip across the surface.
vec3 cloudCoords(vec3 N,vec3 dir,float spin){
    float mu=max(0.,dot(N,dir));
    vec3 p=normalize(N+dir*(sqrt(mu*mu+.007)-mu));
    p.xz=rot(spin+.42*phase+.085*sin(8.*p.y+.62*phase))*p.xz;
    p=vortex(p,vec3(.38,.44,.79),.245,4.55);
    p=vortex(p,vec3(-.71,-.51,.37),.29,-4.1);
    return vortex(p,vec3(-.09,.39,-.93),.215,4.15);
}
float weather(vec3 q,int layers){
    float front=fbm(q*6.5+vec3(3.,7.,.21*phase),4);
    float vapor=fbm(q*14.+1.85*front,layers);
    return smoothstep(-.018,.35,vapor+.66*front);
}
vec3 shadePlanet(vec3 N,vec3 view,vec4 sphere,int id){
    vec3 l=normalize(-sphere.xyz-N*sphere.w);
    vec3 pos=sphere.xyz+N*sphere.w;
    vec3 blue=normalize(star.xyz-pos);
    float eclipse=1.;
    if(id==1||id==4){
        vec4 other=id==1?bodies[4]:bodies[1];
        vec2 occ=hitSphere(pos,blue,other);
        if(occ.x>0.)eclipse=1.-smoothstep(-.06,.08,occ.y);
    }
    float mu=dot(N,l), nv=sat(dot(N,view)), limb=1.-nv;
    float edge=pow(limb,4.6);
    float day=smoothstep(-.09,.18,mu);
    vec3 warm=vec3(1.,.77,.57);
    float cold=max(0.,dot(N,blue))*eclipse;
    day=max(day,smoothstep(0.,.38,cold)*.48);
    vec3 P=N;
    float spin=TAU*phase*(id==2?.73:id==4?.36:id==6?.54:1.);
    P.xz=rot(spin)*P.xz;
    vec3 base,lit=vec3(0),glint=vec3(0);
    float diffuse=sat(mu);
    float footprint=pixelAngle*distance(eye,pos)/sphere.w;
    vec3 skyLight=vec3(.22,.49,1.)*.46;
    if(id==8){
        vec3 q=N;
        q.xy=rot(.24)*q.xy;
        q.xz=rot(spin+.08*sin(14.*q.y+.43*spin))*q.xz;
        q=vortex(q,vec3(.84,.28,.58),.29,4.5);
        q=vortex(q,vec3(-.74,-.23,.6),.18,-3.9);
        float curls=fbm(q*9.+fbm(q*7.,4),6);
        float y=q.y+.064*curls+.009*fbm(q*34.,5);
        float belts=fbm(vec3(q.xz*3.,y*69.),6);
        float storms=fbm(q*28.+curls*2.+belts,5);
        float vapor=sat(.38+.31*sin(24.*y+1.37*sin(y*32.))+.82*belts+.81*curls+.37*storms);
        base=mix(vec3(.058,.022,.23),vec3(.53,.21,.84),vapor);
        base=mix(base,vec3(.92,.65,1.),smoothstep(.54,1.,vapor+.31*storms));
        base*=.93+.42*storms;
        base=mix(base,vec3(.39,.15,.63),.78*smoothstep(.009,.11,footprint));
        lit=vec3(.54,.21,1.18)*edge*(.017+.9*day);
    }else if(id==0){
        vec3 q=N;
        q.xy=rot(-.392)*q.xy;
        q.yz=rot(-.218)*q.yz;
        q.xz=rot(spin+.072*sin(18.*q.y+spin*.5))*q.xz;
        q=vortex(q,vec3(.89,.19,.41),.204,-4.2);
        q=vortex(q,vec3(-.57,-.35,-.74),.31,4.6);
        float wind=fbm(q*7.+fbm(q*5.,4),6);
        float band=q.y+.046*wind;
        float a=fbm(vec3(q.xz*4.,band*52.),7);
        float cirrus=fbm(q*47.+2.1*a+2.2*wind,6);
        float strata=.46+1.45*a+.44*cirrus+.28*wind+.16*sin(55.*band+2.*wind);
        base=mix(vec3(.044,.076,.153),vec3(.58,.67,.71),sat(strata));
        base=mix(base,vec3(.72,.47,.25),.72*smoothstep(.06,.33,wind-.47*a));
        base+=vec3(.22,.22,.23)*smoothstep(.19,.47,wind+cirrus+.32*a);
        float shadow=-dot(ringAxis,N)/dot(ringAxis,l);
        if(shadow>0.)diffuse*=1.-.94*ringDensity(length(N+shadow*l));
        float frost=-dot(ringAxis,N)/dot(ringAxis,blue);
        if(frost>0.)cold*=1.-.93*ringDensity(length(N+frost*blue));
        float billows=fbm(q*155.+4.*cirrus+wind,5);
        base*=1.+.47*cirrus+.37*billows;
        base=mix(base,vec3(.28,.33,.43),.71*smoothstep(.012,.1,footprint));
        // Sunlight travelling through a long, low slant path at the limb.
        float dusk=smoothstep(-.08,.36,mu);
        float scatter=exp(-nv*6.)+.57*exp(-nv*32.);
        lit=(vec3(1.85,1.33,.83)*dusk+vec3(.069,.32,.93)*(.027+.85*cold))*scatter;
        skyLight=vec3(.04,.14,.31)*(.27+.73*cold);
    }else if(id==1||id>=4){
        // Angular rocky terrain and multi-scale crater rims in planet space.
        vec3 q=P;
        float h=fbm(P*5.,7),m=fbm(P*34.+2.6*h,5);
        float occlusion=1.;
        vec3 bN=(id==1||id==5)?terrainNormal(N,id,footprint):N;
        float relief=0.;
        for(int j=0;j<4;j++){
            float size=5.*pow(2.4,float(j));
            vec3 cell=q*size;
            vec3 nearest=floor(cell);
            vec3 center=nearest+.5+vec3(hash(nearest+1.),hash(nearest+2.),hash(nearest+3.))*.36-.18;
            vec3 delta=cell-center;
            float scale=.072+.24*hash(nearest+4.);
            float visible=smoothstep(.83,4.2,scale/max(.00001,footprint*size));
            float r=length(delta)/scale+.13*m+.04*h;
            float pit=visible*(1.-smoothstep(.56,.96,r));
            float rim=visible*exp(-abs(r-1.)*10.);
            occlusion*=1.-.46*pit;
            relief+=.35*rim+.06*pit*exp(-r*r*18.);
            delta.xz=rot(-spin)*delta.xz;
            vec3 slope=(delta-dot(delta,N)*N)/scale;
            bN+=slope*(.49*rim-1.17*pit);
        }
        vec3 detail=vec3(m,fbm(P*47.,5),fbm(55.*P,5));
        detail.xz=rot(-spin)*detail.xz;
        bN=normalize(bN+detail*(.43/(1.+115.*footprint)));
        cold=max(0.,dot(bN,blue))*smoothstep(-.06,.1,dot(N,blue))*occlusion*eclipse;
        diffuse=max(dot(bN,l),0.)*smoothstep(-.06,.11,mu)*occlusion;
        float strata=sin(100.*(h*.34+P.y)+1.4*m);
        base=mix(vec3(.081,.035,.031),vec3(.84,.51,.27),sat(.41+1.47*h+.53*m+relief+.061*strata));
        base=mix(base,vec3(.61,.51,.44),smoothstep(.13,.42,m-.68*h));
        base*=1.+(.74*fbm(P*340.,5)+.47*fbm(P*1330.,4))/(1.+390.*footprint);
        if(id==1){
            // Sample the raised terrain along grazing rays for ridge shadows.
            vec3 start=N*(1.001+elevation(N,id));
            for(int j=1;j<=7;j++){
                float dist=.004*float(j*j);
                vec3 a=start+l*dist,b=start+blue*dist;
                if(mu<.42&&length(a)<1.+elevation(normalize(a),id))diffuse*=.59;
                if(dot(N,blue)<.42&&length(b)<1.+elevation(normalize(b),id))cold*=.59;
            }
        }
        if(id==4||id==7){
            float fractures=exp(-abs(fbm(P*9.+.85*h,5))*43.);
            base=mix(vec3(.19,.27,.43),vec3(.69,.82,.94),sat(.66+1.6*h+.56*m+.55*relief));
            base*=1.-fractures*.32/(1.+115.*footprint);
        }
        if(id==5)base*=vec3(.23,.26,.3);
        if(id==6)base=mix(vec3(.12,.14,.19),vec3(.67,.63,.53),sat(.45+2.*h+.39*m));
        if(id==1)lit=vec3(1.,.42,.17)*edge*(.008+day*.19);
    }else{
        float h=fbm(P*5.,8),m=fbm(P*34.+2.6*h,6);
        float ridges=fbm(132.*P+3.4*m,5);
        float coast=h+.18*m+.045*ridges;
        float land=smoothstep(.082,.094,coast);
        float reef=smoothstep(.037,.084,coast)*(.69+.72*m);
        vec3 sea=mix(vec3(.003,.017,.066),vec3(.012,.144,.219),reef);
        vec3 soil=mix(vec3(.016,.073,.046),vec3(.28,.19,.106),sat(1.68*h+.84*m+.39*ridges));
        soil*=.64+.68*smoothstep(-.25,.21,ridges+.43*m);
        base=mix(sea,soil,land);
        base=mix(base,vec3(.78,.92,1.),smoothstep(.81,.94,abs(P.y)+.16*m+.056*ridges));
        vec3 cloudPos=cloudCoords(N,view,spin);
        float clouds=weather(cloudPos,8);
        float high=smoothstep(.075,.39,fbm(cloudPos*27.+.4*phase,6));
        float cover=max(clouds,.66*high);
        float shadow=weather(cloudCoords(N,mu>cold?l:blue,spin),5);
        float distant=smoothstep(.01,.08,footprint);
        cover=mix(cover,.20,distant*.83);
        shadow=mix(shadow,.20,distant);
        base=mix(base,vec3(.013,.06,.16),distant*.61);
        base*=1.-.56*shadow;
        float thickness=.75+(.29*clouds+.42*fbm(cloudPos*124.,5))*(1.-distant);
        base=mix(base,vec3(.86,.91,.97)*thickness,cover);
        float clearWater=(1.-land)*(1.-cover)*(1.-.76*shadow);
        float waves=.72+.94*fbm(P*340.+phase,4);
        float hot=sat(dot(reflect(-l,N),view));
        float cool=sat(dot(reflect(-blue,N),view));
        glint=(vec3(.17,.39,.76)*pow(cool,118.)*sat(cold*7.)+
               vec3(1.23,.86,.54)*(pow(hot,145.)+.18*pow(hot,28.))*sat(mu*7.))*clearWater*waves;
        lit=vec3(.038,.24,.76)*(.03+1.85*day)*(edge+.24*pow(limb,1.83));
        float lat=abs(P.y+.135*P.x+.054*P.z)-.76+.124*fbm(P*7.+.31*phase,5);
        float curtain=.24+.76*n(vec3(P.xz*106.,4.*phase));
        float aurora=exp(-abs(lat)*52.)+.52*exp(-abs(lat+.032)*92.);
        lit+=mix(vec3(.01,.57,.37),vec3(.21,.08,.71),smoothstep(-.01,.023,lat))
            *curtain*aurora*(1.-day)*(.58+.42*sin(8.*P.x+TAU*phase));
    }
    vec3 ambient=vec3(.002,.004,.011);
    return base*(ambient+warm*diffuse*1.68+skyLight*cold)+lit+glint;
}
vec3 rings(vec3 color,vec3 ray,float depth){
    vec3 rel=(eye-planet0.xyz)/planet0.w;
    float t=-dot(rel,ringAxis)/dot(ray,ringAxis);
    if(t<0.||t*planet0.w>depth)return color;
    vec3 q=rel+ray*t;
    float r=length(q);
    if(r>2.14||r<1.17)return color;
    float a=ringDensity(r);
    vec3 sun=normalize(-planet0.xyz-q*planet0.w);
    float z=dot(-q,sun);
    float shadow=z>0.?smoothstep(.89,1.12,length(q+sun*z)):1.;
    vec3 blue=normalize(star.xyz-planet0.xyz-q*planet0.w);
    float k=dot(-q,blue);
    float cold=k>0.?smoothstep(.91,1.06,length(q+blue*k)):1.;
    float w=TAU*phase*pow(1.5/r,1.5);
    q=q*cos(w)+cross(ringAxis,q)*sin(w);
    float ice=(n(q*453.)-.5)*.21+(n(q*72.)-.5)*.13;
    float glint=pow(sat(dot(ray,sun)),6.);
    float rad=(.085+.84*a*a+ice*a)*(.013+shadow*(.62+glint));
    float mass=1.-exp(-a*.62/max(.22,abs(dot(ray,ringAxis))));
    vec3 gold=mix(vec3(.72,.76,.93),vec3(1.,.77,.46),sat(.88-r*.19+.68*a));
    return mix(color,gold*rad+cold*vec3(.032,.066,.13)*a,mass);
}
vec3 photosphere(vec3 N,vec3 rd){
    float limb=pow(sat(dot(N,-rd)),.55);
    N.xz=rot(1.8*phase)*N.xz;
    float field=fbm(N*6.+phase*.32,5);
    float cells=fbm(N*22.+field*3.+phase*1.4,6);
    float convection=fbm(N*94.+cells*3.-phase*2.6,5);
    float spots=smoothstep(.27,.48,field-.41*cells);
    float power=(.26+1.66*limb)*exp(1.64*cells+1.5*convection-.91*field);
    return vec3(.85,2.08,5.9)*power*(1.-.86*spots);
}
vec3 corona(vec3 rd,vec3 light,float along){
    vec3 closest=(rd*max(0.,along)-light)/star.w;
    float height=max(0.,length(closest)-1.);
    if(height>9.)return vec3(0);
    vec3 axis=normalize(closest);
    vec3 v=axis;
    v.xz=rot(1.8*phase)*v.xz;
    float stream=fbm(v*13.+phase*.8,4);
    float rays=n(v*111.+stream*4.+phase)-.5;
    float envelope=.18*exp(-height*1.62)+.028*exp(-height*.56);
    float jets=exp(-height*4.+stream*2.)*(.56+.41*rays);
    // Short tangential chords through the low corona resolve the bright
    // knots at the tips of rising, optically thin plumes.
    float plumes=0.;
    if(height<.52){
        for(int j=0;j<5;j++){
            vec3 p=closest+rd*(.12*float(j)-.24);
            float h=length(p)-1.;
            p.xz=rot(1.8*phase)*p.xz;
            vec3 q=normalize(p);
            float g=fbm(q*13.+vec3(.0,h,phase),3);
            float curl=fbm(q*48.+g*4.+vec3(.0,h*7.-phase*12.,.0),4);
            plumes+=exp(-h*21.+4.*g+3.2*curl)*.26;
        }
    }
    vec3 ray=rd*camera,sun=light*camera;
    vec2 a=abs(normalize(ray.xy*sun.z-sun.xy*ray.z+vec2(.00001)));
    float diffraction=exp(-height*1.17)*(exp(-a.y*65.)+.28*exp(-a.x*96.));
    return vec3(.095,.32,1.13)*(envelope+jets+.36*diffraction)+vec3(.33,.92,1.76)*plumes;
}
void main(){
    vec2 scr=(uv-.5)*vec2(1.,aspect);
    vec3 rd=camera*normalize(vec3(scr,-focal));
    float depth=1e8,mid=dot(-eye,rd);
    vec3 col;
    int nearest=-1;
    for(int i=0;i<9;i++){
        vec4 b=bodies[i];
        vec2 h=hitSphere(eye,rd,b);
        if(h.x<0.)continue;
        float t=h.x-sqrt(max(0.,h.y));
        if(i==1||i==5){
            float extra=(i==1?.065:.43)*b.w*b.w;
            if(h.y < -extra)continue;
            t=terrainHit((eye-b.xyz)/b.w,rd,max(0.,h.x-sqrt(h.y+extra))/b.w,i)*b.w;
        }else if(h.y<=0.)continue;
        if(t>0.&&t<depth){depth=t;nearest=i;}
    }
    if(nearest>=0){
        vec4 b=bodies[nearest];
        vec3 N=normalize(eye-b.xyz+depth*rd);
        if(nearest==3)col=photosphere(N,rd);
        else col=shadePlanet(N,-rd,b,nearest);
    }else col=galaxy(rd,0.);
    for(int j=0;j<4;j++){
        int i=j==3?8:j;
        vec4 b=bodies[i];
        vec2 h=hitSphere(eye,rd,b);
        if(nearest!=i&&h.x>0.&&h.x<depth&&h.y>-.18*b.w*b.w){
            vec3 norm=normalize(eye+rd*h.x-b.xyz);
            float sun=sat(dot(norm,normalize(-b.xyz))+.09);
            float blue=sat(dot(norm,normalize(star.xyz-b.xyz)));
            float optical=max(0.,-h.y)*vec4(85.,147.,74.,87.)[j]/(b.w*b.w);
            float air=smoothstep(0.,.14,h.x/b.w)*(exp(-optical)+.014*exp(-optical*.26))*smoothstep(-.18,-.09,h.y/(b.w*b.w));
            vec3 tint=i==0?vec3(1.,.83,.63):i==1?vec3(1.,.41,.12):i==8?vec3(.65,.28,1.):vec3(.065,.37,1.);
            vec3 scatter=tint*(.009+1.64*sun)+vec3(.07,.32,.89)*blue*.62;
            col=col*exp(-air*1.62)+air*scatter;
        }
    }
    vec3 light=star.xyz-eye;
    float along=dot(light,rd);
    // Fade the extended corona through the side view instead of clipping a hemisphere.
    float visibility=smoothstep(-.45,.65,along/length(light));
    if(nearest!=3)visibility*=smoothstep(-star.w,star.w,depth-along);
    if(visibility>0.&&nearest!=3)col+=visibility*corona(rd,light,along);
    float impact=length(cross(eye,rd))/lensScale;
    bool farRing=dot(planet0.xyz,rd)>0.;
    if(farRing)col=rings(col,rd,depth);
    // From inside the disk, even rays pointing away from the origin can hit gas.
    float closest=mid>0.?impact:length(eye)/lensScale;
    if(closest<16.&&depth>max(0.,mid-13.5*lensScale)){
        col=mix(col,blackHole(rd,col,depth),1.-smoothstep(12.,16.,closest));
        if(depth>mid)col+=smoothstep(2.32,2.91,impact)*smoothstep(0.,1.,mid)*vec3(.048,.014,.003)*exp(-abs(impact-3.1)*1.25);
    }
    if(!farRing)col=rings(col,rd,depth);
    // Match the debris pass projection so foreground worlds hide distant fragments.
    if(mid>0.&&impact<2.60)depth=min(depth,mid);
    float viewZ=depth*dot(rd,-camera[2]);
    gl_FragDepth=clamp(1.-.02/max(.02,viewZ),0.,1.);
    float vig=1.-.52*dot(uv-.5,uv-.5);
    vec3 x=max(col,vec3(0.));
    float peak=max(x.r,max(x.g,x.b));
    pixel=vec4(sqrt(x/(x+.94))*vig,smoothstep(.56,3.4,peak));
}
