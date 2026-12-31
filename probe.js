// Relay 01. Coordinates are in half-spans, +Z points out of the camera port.
import {add,mul,cross,dot,unit,len,probe,probeBasis,RELAY_UNIT,HULL_UNIT,clamp} from "./flight.js?v=23";

export function relayFrame(view,focal,width,height){
  const target=probe(view),delta=add(target.p,view.p,-1),distance=len(delta);
  if(distance>=100)return null;
  const local=v=>[dot(v,cross(view.f,view.u)),dot(v,view.u),-dot(v,view.f)];
  const ray=unit(delta);
  if(distance>1&&view.b.some(b=>{
    const d=add(b.p,view.p,-1),along=dot(d,ray);
    return along>0&&along<distance&&len(cross(d,ray))<b.r;
  }))return null;

  // Move both models into the same chase-camera frame before contact.
  // Blend out the exaggerated distant silhouette over the last approach.
  const rel=add(target.p,view.shipPosition,-1);
  const t=clamp((len(rel)-.10)/.18,0,1),far=t*t*(3-2*t);
  const span=Math.min(width*.66,height*.56,width*.38+height*.1);
  const projected=Math.max(48,span/(1+distance/1.8)**.69)*clamp((100-distance)/15,0,1);
  if(projected<1)return null;
  const close=mul(add(view.hull.offset,local(rel),1/HULL_UNIT),HULL_UNIT/RELAY_UNIT);
  const z=dot(delta,view.f);
  if(far===1&&z<=0)return null;
  const distant=local(mul(delta,2*width*focal/projected/Math.max(z,.01)));
  const offset=add(mul(close,1-far),distant,far);
  if(offset[2]>=-.25)return null;
  const scale=width*focal/-offset[2],size=2*scale,x=offset[0]*scale,y=offset[1]*scale;
  if(Math.abs(x)>width/2+scale||Math.abs(y)>height/2+scale)return null;
  const [right,top,front]=probeBasis(view);
  // Project the navigation lamp on the lower instrument rack.
  const lamp=add(offset,local(add(mul(front,.184),top,-.156)));
  const lampX=lamp[0]*width*focal/-lamp[2]-x,lampY=y-lamp[1]*width*focal/-lamp[2];
  return {x,y:-y,size,offset,lampX,lampY,sharedDepth:far===0,
    planetLight:local(unit(add(view.b[0].p,target.p,-1))),
    matrix:[...local(right),...local(top),...local(front)],p:target.p};
}

export function relayMesh(){
  const vertices=[];
  // Match the pilot craft's paint. The fourth component selects the surface
  // treatment (1 solar, 2 optics, 3 reflector, 4 insulation, 5 radiator).
  const ivory=[.57,.61,.66],steel=[.27,.34,.43],carbon=[.068,.09,.14],ink=[.026,.039,.067];
  const rim=[.72,.76,.81],foil=[.78,.48,.18,4],brass=[.94,.39,.075];
  const cells=[.064,.094,.17,1],glass=[.045,.19,.29,2],ceramic=[.64,.67,.71,3];
  const radiator=[.19,.23,.28,5],silver=[.43,.47,.52];
  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  function tri(a,b,c,color){
    for(const v of [a,b,c])vertices.push(...v,color[0],color[1],color[2],color[3]||0);
  }
  function quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color)}
  function box(center,w,h,d,color){
    const pts=Array.from({length:8},(_,i)=>center.map((n,j)=>n+((i & (1<<j)) ? .5 : -.5)*[w,h,d][j]));
    for(const [a,b,c,e] of [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]])
      quad(pts[a],pts[b],pts[c],pts[e],color);
  }
  // Revolve a stepped profile around an arbitrary shaft.
  function lathe(origin,axis,profile,count=24){
    const u=unit(cross(axis,Math.abs(axis[0])<.9?X:Y)),v=cross(axis,u);
    let last;
    for(const [along,r,color] of profile){
      const center=add(origin,axis,along);
      const row=Array.from({length:count},(_,i)=>{
        const a=2*Math.PI*i/count;
        return add(add(center,u,r*Math.cos(a)),v,r*Math.sin(a));
      });
      if(last)for(let i=0;i<count;i++){
        const j=(i+1)%count;
        quad(last[i],last[j],row[j],row[i],color);
      }
      last=row;
    }
  }
  function strut(a,b,r,color){
    const d=add(b,a,-1);
    lathe(a,unit(d),[[0,r],[len(d),r,color]],6);
  }

  // Chamfered pressure enclosure with separate removable face plates.
  function housing(x,y,z,w,h,d,paint){
    const bevel=Math.min(w,h,d)*.13;
    const ring=(scale,depth)=>[[-.72,-1],[.72,-1],[1,-.72],[1,.72],[.72,1],[-.72,1],[-1,.72],[-1,-.72]]
      .map(([a,b])=>[x+a*(w/2-scale),y+b*(h/2-scale),z+depth]);
    const back=ring(0,-d/2),lip=ring(0,d/2-bevel),face=ring(bevel,d/2);
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      quad(back[i],back[j],lip[j],lip[i],steel);
      quad(lip[i],lip[j],face[j],face[i],silver);
      tri([x,y,z+d/2],face[i],face[j],paint);
      tri([x,y,z-d/2],back[j],back[i],carbon);
    }
  }
  function harness(points,r,color){
    for(let i=1;i<points.length;i++)strut(points[i-1],points[i],r,color);
  }
  lathe([0,0,0],Y,[[-.225,0],[-.225,.117,ink],[-.211,.138,steel],[-.186,.153,foil],
    [-.172,.169,carbon],[-.164,.17,rim],[-.126,.174,steel],[-.119,.174,ink],
    [.082,.174,carbon],[.09,.18,silver],[.119,.18,ivory],[.124,.17,ink],
    [.149,.157,foil],[.153,.15,steel],[.153,0,carbon]],12);
  housing(0,-.037,.139,.284,.219,.084,carbon);
  // Off-axis optical payload. Nested baffles shade the recessed entrance pupil.
  housing(-.068,.004,.18,.148,.142,.056,ivory);
  lathe([-.068,.004,0],Z,[[.204,.058],[.224,.058,steel],[.228,.052,rim],[.235,.052,carbon],
    [.24,.054,brass],[.266,.054,ink],[.269,.055,silver],[.274,.055,carbon],
    [.276,.047,steel],[.272,.044,ink],[.251,.042,ink],[.248,.036,steel],
    [.244,.035,glass],[.249,.021,glass],[.25,0,glass]],32);
  housing(.065,.024,.184,.102,.108,.032,ivory);
  box([.065,.027,.202],.078,.074,.009,radiator);
  housing(.071,-.063,.183,.119,.069,.031,silver);
  box([.075,-.058,.201],.086,.023,.009,ink);
  for(let j=0;j<3;j++)box([.052+.02*j,-.058,.207],.011,.006,.004,j===0?[.18,.62,1.1]:steel);
  housing(-.045,-.102,.176,.156,.048,.033,ivory);
  box([-.048,-.097,.194],.078,.009,.004,brass);
  box([0,-.156,.166],.042,.024,.034,ink);
  for(const sign of [-1,1]){
    // Load rails, external thermal pipes and paired latches.
    housing(sign*.153,-.012,.081,.061,.237,.094,ivory);
    for(const y of [-.094,.057])box([sign*.154,y,.131],.043,.018,.012,steel);
    harness([[sign*.13,.123,.106],[sign*.148,.094,.156],[sign*.148,-.105,.157],
      [sign*.115,-.164,.14]],.005,foil);
    for(let j=0;j<6;j++)box([sign*.18,-.117+j*.016,-.033],.044,.006,.15,silver);
    // Articulated array drives with restrained gold insulation.
    const axis=mul(X,sign);
    lathe([0,0,0],axis,[[.151,.058],[.188,.058,carbon],[.19,.059,rim],[.216,.059,steel],
      [.219,.045,ink],[.232,.044,foil],[.235,.04,carbon],[.242,.038,silver],
      [.246,.022,ink],[.285,.022,steel],[.285,0,carbon]],16);
    for(const h of [-1,1]){
      strut([sign*.231,0,0],[sign*.303,h*.106,0],.006,ivory);
      strut([sign*.276,0,0],[sign*.303,h*.106,0],.004,steel);
    }
    harness([[sign*.18,.05,.04],[sign*.23,.065,.04],[sign*.29,.025,.026],[sign*.32,0,0]],.004,carbon);
    // Stiff rear truss, three separately hinged panels and corner fittings.
    for(let j=0;j<3;j++){
      const x=sign*(.413+j*.238);
      box([x,0,0],.228,.24,.012,ink);
      for(const h of [-1,1]){
        box([x,.119*h,0],.228,.006,.017,silver);
        box([x+.112*h,0,0],.005,.238,.017,steel);
        box([x,.057*h,.007],.216,.109,.003,cells);
        box([x,.058*h,-.007],.218,.108,.003,carbon);
        box([x-sign*.119,.084*h,0],.028,.015,.019,steel);
        box([x-sign*.119,.084*h,.011],.009,.014,.006,foil);
        strut([x-.106,.107*h,-.011],[x+.106,-.107*h,-.011],.004,steel);
      }
      box([x,0,.009],.225,.004,.003,steel);
    }
    box([sign*.995,.11,0],.015,.01,.018,sign>0?[.06,1.3,.92]:[1.6,.07,.03]);
  }

  // Recessed access panel and folded thermal covers on the reverse face.
  housing(0,-.015,-.144,.242,.216,.084,steel);
  for(const x of [-.058,.058]){
    box([x,-.012,-.19],.108,.162,.012,ivory);
    box([x,-.012,-.197],.088,.141,.005,radiator);
    box([x,.074,-.198],.041,.009,.006,brass);
  }
  // One deployable magnetometer boom and an offset thermal instrument.
  for(const z of [-.044,.044]){
    strut([-.049,-.199,z],[-.144,-.447,0],.0045,silver);
    strut([-.123,-.166,z],[-.144,-.447,0],.0045,steel);
  }
  for(let j=0;j<4;j++){
    const t=j/4;
    strut([-.049-.095*t,-.199-.248*t,.044*(1-t)],[-.123-.021*t,-.166-.281*t,.044*(1-t)],.003,steel);
  }
  housing(-.145,-.446,0,.044,.056,.054,steel);
  strut([-.145,-.465,0],[-.176,-.556,0],.003,rim);
  lathe([.097,-.172,0],mul(Y,-1),[[0,.038],[.06,.038,carbon],[.067,.041,foil],
    [.102,.041,steel],[.104,.035,rim],[.107,.035,carbon],[.107,0,ink]],16);
  for(let j=0;j<4;j++)box([.097,-.245-j*.008,0],.094,.003,.088,steel);
  strut([.128,.091,-.066],[.32,.295,-.113],.004,steel);
  strut([.32,.295,-.113],[.364,.341,-.121],.002,rim);

  // Gimbal, parabolic dish, back ribs and three thin feed supports.
  lathe([0,0,0],Y,[[.143,.082],[.16,.082,ink],[.166,.068,silver],[.201,.068,steel],
    [.207,.044,carbon],[.218,.044,foil],[.23,.023,steel],[.241,.011,ink],[.241,0,ink]],16);
  const pivot=[0,.243,0],axis=unit([-.48,.74,.56]);
  const profile=[[0,0]];
  for(let j=1;j<=12;j++)profile.push([.00058*j*j,.023*j,steel]);
  profile.push([.089,.277,rim],[.092,.272,carbon]);
  for(let j=12;j>=0;j--)profile.push([.008+.00058*j*j,.0226*j,ceramic]);
  lathe(pivot,axis,profile,64);
  lathe(pivot,axis,[[.007,.038],[.012,.036,carbon],[.014,.029,silver],[.016,.026,ink],[.016,0,steel]],16);
  const a=unit(cross(axis,Z)),b=cross(axis,a),focus=add(pivot,axis,.234);
  for(let i=0;i<12;i++){
    const t=i*Math.PI/6+.43,radial=add(mul(a,Math.cos(t)),b,Math.sin(t));
    const point=(r,h)=>add(add(pivot,axis,h),radial,r);
    harness([point(.03,-.014),point(.13,.009),point(.207,.04),point(.275,.082)],.005,silver);
    if(i%4===0){
      strut(point(.254,.082),focus,.004,carbon);
      strut(point(.254,.082),point(.218,.106),.005,rim);
    }
  }
  lathe(focus,axis,[[-.033,0],[-.033,.025,ink],[0,.014,silver],[.025,.014,foil],[.025,0,steel]],12);
  return new Float32Array(vertices);
}
