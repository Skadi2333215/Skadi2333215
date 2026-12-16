#version 300 es
precision highp float;
precision highp sampler3D;
// Camera and all scene geometry are in 3D. The origin is the central mass.
in vec2 uv;
out vec4 pixel;
uniform sampler3D volume;
uniform sampler2D sky;
uniform vec3 eye;
uniform float phase,aspect,focal;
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
// Two layers of sub-pixel suns on the celestial sphere.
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
    return hue*(exp(-d*155.)*(.34+3.*pow(f,7.))+.16*exp(-d*24.)*pow(f,9.));
}
vec3 galaxy(vec3 dir,float blur){
    vec2 st=vec2(atan(dir.x,-dir.z)/TAU,asin(clamp(dir.y,-1.,1.))/PI)+.5;
    vec3 c=textureLod(sky,st,blur).rgb; return c*c*1.35+(pinpoints(dir,105.,.15)+pinpoints(dir,232.,.19)*.53)*exp(-blur);
}
// Thin disk: several narrow rotating annuli, advected density waves, orbital beaming.
vec4 disk(vec3 p,float order){
    float r=length(p);
    if(r<2.1||r>16.)return vec4(0);
    vec2 a=normalize(p.xz);
    float t=TAU*phase*2.35*pow(3./max(r,2.5),1.5);
    vec2 w=rot(-t)*a;
    vec2 drift=rot(-2.*t+.65*r)*a;
    float ripple=fbm(vec3(w*7.,r*1.75),5)+.62*fbm(vec3(drift*6.6,r*3.),4);
    float radius=r+.74*ripple+.057*sin(6.*r+dot(w,vec2(1,2)));
    radius+=.14*fbm(vec3(drift*47.,r*11.),5);
    float filaments=fbm(vec3(radius*8.5,w*5.8),6);
    float fine=n(vec3(radius*76.,rot(t*2.)*a*12.))-.5;
    float gas=fbm(vec3(w*26.,r*6.),5);
    float fil=exp(filaments*7.6+fine*.93+gas*3.6+ripple*1.35);
    float inner=smoothstep(2.18,2.92,r+.36*ripple);
    float outer=1.-smoothstep(5.,13.5,r);
    float fall=pow(3.1/max(2.81,r),3.65);
    float boost=clamp(1.+.49*dot(a,normalize(vec2(eye.z,-eye.x)+.0001))*sqrt(3./r),.16,2.1);
    float flux=inner*outer*fall*boost*boost*fil;
    vec3 hot=mix(vec3(1.,.246,.088),vec3(1.,.68,.54),sat(.68*fall+.75*gas+.19));
    float power=order<.5?4.45:(order<1.5?1.85:.6);
    float face=smoothstep(-.64,.2,dot(normalize(p),normalize(eye)));
    power*=mix(.205*exp(-.52*(r-3.))*(order>.5?.54:1.),pow(r/3.,1.41),face);
    power*=.58+1.95*smoothstep(-.25,.29,ripple+gas);
    float plume=pow(max(0.,a.x),3.)*exp(-abs(r-3.3)*.8);
    hot+=vec3(1.,.63,.28)*plume*.69;
    return vec4(hot*power*flux,inner*outer*sat(.44+fil*.52));
}
// Integrate the Schwarzschild null-geodesic equation in inverse radius u=1/r.
// Each ray stays in the plane spanned by the observer and its initial tangent.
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
    float warp=.001*fbm(vec3(8.*tangent+2.*sin(phase*TAU)),5);
    float planeDot=dot(diskN,radial)+warp;
    float next=mod(atan(-planeDot,dot(diskN,tangent)+warp),PI);
    float angle=0.,alpha=1.,order=0.;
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
                vec4 d=disk(pt,order);
                acc+=alpha*d.rgb;
                alpha*=1.-d.a;
            }
            order++;
            next+=PI;
        }
        if(un<=0.&&depth<dot(-eye,ray))return acc+alpha*bg;
        if(un<=0.){
            angle+=h*u/(u-un);
            vec3 dir=normalize(cos(angle)*radial+sin(angle)*tangent);
            float blur=clamp(-log2(max(.001,impact-2.59))+.5,0.,3.);
            // Layer foreground stars with the lensed background.
            float farWeight=(.025+.64*(1.-smoothstep(2.8,5.9,impact)))*(1.-smoothstep(0.,.3,z));
            acc+=alpha*(galaxy(dir,blur)*farWeight+bg*(1.-farWeight));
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
    acc+=vec3(1.,.67,.40)*exp(-rim*87.)*.72;
    float sun=pow(max(0.,tangent.x),18.)*exp(-abs(impact-3.2)*2.6);
    acc+=sun*vec3(1.,.52,.21)*.24*smoothstep(2.59,2.81,impact);
    float sampleY=abs(dot(tangent,diskN));
    float halo=exp(-abs(impact-3.05)*1.42)*exp(-sampleY*12.);
    acc+=halo*vec3(1.,.62,.35)*(1.5+tangent.x)*smoothstep(2.5,2.85,impact);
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
    float a=smoothstep(1.17,1.45,r)*(1.-smoothstep(2.03,2.14,r));
    a*=1.-.93*smoothstep(1.752,1.765,r)*(1.-smoothstep(1.81,1.82,r));
    a*=1.-.76*smoothstep(1.97,1.98,r)*(1.-smoothstep(1.99,2.,r));
    float structure=.54+.32*fbm(vec3(r*55.,1.,4.),5)+.34*n(vec3(r*615.,5.,0.));
    return a*structure*(1.-.47*smoothstep(1.53,1.61,r)*(1.-smoothstep(1.65,1.69,r)));
}
// Carve the same basin into the silhouette and the shading normal.
float elevation(vec3 v,int id){
    v.xz=rot(phase*TAU)*v.xz;
    float terrain=fbm(v*6.,5);
    if(id==5)return .19*terrain+.055*sin(5.*v.y+3.*v.x);
    float d=length(v-normalize(vec3(-.74,.19,.65)));
    return .035*terrain+.007*exp(-abs(d-.29)*110.)-.016*(1.-smoothstep(.22,.295,d));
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
vec3 terrainNormal(vec3 p,int id){
    float e=.001,h=elevation(p,id);
    vec3 g=vec3(elevation(normalize(p+vec3(e,0,0)),id),elevation(normalize(p+vec3(0,e,0)),id),elevation(normalize(p+vec3(0,0,e)),id))-h;
    return normalize(p-(g-p*dot(g,p))/e);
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
    float mu=dot(N,l), limb=1.-sat(dot(N,view));
    float edge=pow(limb,3.4);
    float day=smoothstep(-.09,.18,mu);
    vec3 warm=vec3(1.,.78,.54);
    float cold=max(0.,dot(N,blue))*eclipse;
    day=max(day,smoothstep(0.,.23,cold)*.78);
    vec3 P=N;
    float spin=TAU*phase*(id==2?.73:id==4?.36:id==6?.54:1.);
    P.xz=rot(spin)*P.xz;
    float h=fbm(P*5.,8);
    float m=fbm(P*34.+2.6*h,6);
    vec3 base,lit=vec3(0),glint=vec3(0);
    float diffuse=sat(mu);
    if(id==8){
        float bands=sin(25.*P.y+6.*h+2.*m);
        base=mix(vec3(.19,.065,.43),vec3(.91,.72,1.),sat(.5+.31*bands+.8*h+.35*m));
        lit=vec3(.51,.17,1.)*edge*(.08+.6*day);
    }else if(id==0){
        vec3 q=N;
        q.xy=rot(-.392)*q.xy;
        q.yz=rot(.218)*q.yz;
        q.xz=rot(TAU*phase*(1.+.035*sin(18.*q.y)))*q.xz;
        float wind=fbm(q*6.+fbm(q*5.,4),7);
        float band=q.y+.04*wind;
        float a=fbm(vec3(q.xz*5.,band*55.),7);
        float cirrus=fbm(q*48.+3.*a,6);
        base=mix(vec3(.066,.092,.139),vec3(.66,.57,.42),sat(.47+1.92*a+.38*cirrus+.29*wind+.12*sin(58.*band)));
        base+=vec3(.21,.24,.27)*smoothstep(.12,.5,wind+cirrus+.32*a);
        float shadow=-dot(ringAxis,N)/dot(ringAxis,l);
        if(shadow>0.)diffuse*=1.-.94*ringDensity(length(N+shadow*l));
        float frost=-dot(ringAxis,N)/dot(ringAxis,blue);
        if(frost>0.)cold*=1.-.93*ringDensity(length(N+frost*blue));
        float eddy=exp(-pow(abs(band-.21)*15.,2.))*sin(wind*39.+q.x*6.+q.z*2.);
        base*=1.+.23*eddy+.27*cirrus;
        lit=vec3(.76,.86,1.)*edge*(.05+day*1.9);
    }else if(id==1||id>=4){
        // Angular rocky terrain and multi-scale crater rims in planet space.
        vec3 q=P;
        float occlusion=1.;
        vec3 bN=(id==1||id==5)?terrainNormal(N,id):N;
        float relief=0.;
        for(int j=0;j<4;j++){
            float size=5.*pow(2.4,float(j));
            vec3 cell=q*size;
            vec3 nearest=floor(cell);
            vec3 center=nearest+.5+vec3(hash(nearest+1.),hash(nearest+2.),hash(nearest+3.))*.36-.18;
            vec3 delta=cell-center;
            float r=length(delta)/(.072+.24*hash(nearest+4.));
            float pit=1.-smoothstep(.6,.98,r);
            float rim=exp(-abs(r-1.)*11.);
            occlusion*=1.-.68*pit;
            relief+=.5*rim;
            delta.xz=rot(-spin)*delta.xz;
            bN+=normalize(delta)*(.61*rim-.88*pit);
        }
        vec3 detail=vec3(m,fbm(P*47.,5),fbm(55.*P,5));
        detail.xz=rot(-spin)*detail.xz;
        bN=normalize(bN+detail*.65);
        cold=max(0.,dot(bN,blue))*smoothstep(-.06,.1,dot(N,blue))*occlusion*eclipse;
        diffuse=max(dot(bN,l),0.)*smoothstep(-.06,.11,mu)*occlusion;
        float strata=sin(100.*(h*.34+P.y)+1.4*m);
        base=mix(vec3(.135,.054,.034),vec3(.91,.58,.32),sat(.55+1.3*h+.78*m+relief+.08*strata));
        base=mix(base,vec3(.67,.64,.56),smoothstep(.11,.37,m-.68*h));
        base*=1.+.42*fbm(P*340.,5)+.22*fbm(P*1330.,4);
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
        if(id==4||id==7)base=vec3(.56,.73,.88)*(.79+.71*m+.24*relief);
        if(id==5)base*=vec3(.23,.26,.3);
        if(id==6)base=mix(vec3(.12,.14,.19),vec3(.67,.63,.53),sat(.45+2.*h+.39*m));
        if(id==1)lit=vec3(1.,.47,.19)*edge*(.025+day*.44);
    }else{
        float land=smoothstep(.055,.092,h+.13*m);
        base=mix(vec3(.004,.032,.108),vec3(.072,.174,.135)+vec3(.28,.25,.18)*sat(h*3.+m),land);
        vec3 cloudPos=P;
        cloudPos.xz=rot(.32*h+P.y*.36+.38*phase)*P.xz;
        float vapor=fbm(cloudPos*10.+1.9*fbm(P*9.,4),8)+.44*m;
        float clouds=smoothstep(.035,.4,vapor);
        float high=smoothstep(.15,.39,fbm(cloudPos*27.+.4*phase,6));
        base*=1.-.38*smoothstep(.1,.38,fbm(cloudPos*10.+1.9*fbm(P*9.,4)+.13*blue,6));
        base=mix(base,vec3(.9,.93,.97),max(clouds,.55*high));
        glint+=vec3(.42,.72,1.)*pow(sat(dot(reflect(-blue,N),view)),70.)*(1.-land)*(1.-clouds);
        base=mix(base,vec3(.8,.93,1),smoothstep(.79,.92,abs(P.y)+.14*m));
        glint+=vec3(1.,.86,.64)*pow(sat(dot(reflect(-l,N),view)),30.)*(1.-land)*(1.-clouds);
        lit=vec3(.077,.42,1.15)*edge*(.11+2.45*day);
        float lat=abs(P.y+.135*P.x+.054*P.z)-.75+.128*fbm(P*7.,5);
        float aurora=exp(-abs(lat)*40.)*(.42+.58*n(vec3(P.xz*66.,3.)));
        lit+=vec3(.01,.59,.55)*aurora*(1.-day)*(.52+.48*sin(8.*P.x+TAU*phase));
    }
    return base*(vec3(.009,.013,.022)+warm*diffuse*1.95+vec3(.43,.72,1.12)*cold*1.04)+lit+glint;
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
    float ice=n(q*453.)*.3+n(q*72.)*.15;
    float rad=(.05+pow(a,3.)*1.2+ice*.94)*(.019+shadow*.89);
    return mix(color,vec3(1.,.84,.69)*rad+cold*vec3(.18,.25,.36)*a,sat(a*1.14));
}
vec3 photosphere(vec3 N,vec3 rd){
    N.xz=rot(.67*phase)*N.xz;
    float cells=fbm(N*19.+phase*.8,6);
    float convection=fbm(N*66.+cells*4.-phase,5);
    float limb=pow(sat(dot(N,-rd)),.55);
    return vec3(.42,1.05,2.95)*max(.29,.54+limb*1.29+cells*1.65+convection*1.4);
}
void main(){
    vec2 scr=(uv-.5)*vec2(1.,aspect);
    vec3 rd=camera*normalize(vec3(scr,-focal));
    float depth=1e8,mid=dot(-eye,rd);
    vec3 col=galaxy(rd,0.);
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
    }
    for(int j=0;j<4;j++){
        int i=j==3?8:j;
        vec4 b=bodies[i];
        vec2 h=hitSphere(eye,rd,b);
        if(nearest!=i&&h.x>0.&&h.x<depth&&h.y>-.18*b.w*b.w){
            vec3 norm=normalize(eye+rd*h.x-b.xyz);
            float light=max(dot(norm,normalize(-b.xyz)),dot(norm,normalize(star.xyz-b.xyz))*.7);
            float air=exp(min(0.,h.y)*vec4(64.,90.,39.,52.)[j]/(b.w*b.w));
            vec3 tint=i==0?vec3(.65,.72,.88):i==1?vec3(1.,.41,.12):i==8?vec3(.65,.28,1.):vec3(.065,.37,1.);
            col+=air*tint*(.06+1.4*sat(light+.09));
        }
    }
    vec3 light=star.xyz-eye;
    float along=dot(light,rd);
    // Fade the extended corona through the side view instead of clipping a hemisphere.
    float visibility=smoothstep(-.45,.65,along/length(light));
    if(nearest!=3)visibility*=smoothstep(-star.w,star.w,depth-along);
    if(visibility>0.&&nearest!=3){
        vec3 perp=rd*max(0.,along)-light;
        float d=max(0.,length(perp)/star.w-1.);
        vec3 a=normalize(perp+.00001);
        float flare=fbm(a*12.+phase*.9,5);
        float haze=exp(-d*4.)*(.55+.43*flare)+.11*exp(-d*.91);
        float spike=pow(abs(a.x),290.)+pow(abs(a.y),290.);
        col+=visibility*vec3(.16,.45,1.15)*(haze+exp(-d*1.33)*(.27*spike+.3*flare*flare));
    }
    float impact=length(cross(eye,rd))/lensScale;
    bool farRing=dot(planet0.xyz,rd)>0.;
    if(farRing)col=rings(col,rd,depth);
    // From inside the disk, even rays pointing away from the origin can hit gas.
    float closest=mid>0.?impact:length(eye)/lensScale;
    if(closest<16.&&depth>max(0.,mid-13.5*lensScale)){
        col=mix(col,blackHole(rd,col,depth),1.-smoothstep(12.,16.,closest));
        if(depth>mid)col+=smoothstep(0.,1.,mid)*vec3(.095,.032,.009)*exp(-abs(impact-3.1)*1.38);
    }
    if(!farRing)col=rings(col,rd,depth);
    // Match the debris pass projection so foreground worlds hide distant fragments.
    if(mid>0.&&impact<2.60)depth=min(depth,mid);
    float viewZ=depth*dot(rd,-camera[2]);
    gl_FragDepth=clamp(1.-.02/max(.02,viewZ),0.,1.);
    float vig=1.-.33*dot(scr,scr)/(1.+dot(scr,scr));
    pixel=vec4(pow(1.-exp(-max(col,vec3(0.))),vec3(.49))*vig,1.);
}
