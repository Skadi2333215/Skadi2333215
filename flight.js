// Distances in scene units. Simulated kilometres are for the instruments only.
export const KM=3200, STEP=1/120, LENS_SCALE=3.87;
export const add=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
export const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const len=a=>Math.hypot(...a), unit=a=>mul(a,1/(len(a)||1));
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const zero=[0,0,0], up=[0,1,0];
const rotate=(a,n,t)=>add(add(mul(a,Math.cos(t)),cross(n,a),Math.sin(t)),n,dot(a,n)*(1-Math.cos(t)));
const approach=(a,b,amount)=>{const v=add(b,a,-1);return add(a,v,Math.min(1,amount/(len(v)||1)))};
// Inclined circular orbits. Child velocities include the parent's translation.
export const projects=[0,1,2,9];
// Orbit radius, initial direction, body radius, tangential speed, inclination, parent.
// Separate orbital shells leave room for the two moons and the outer ice ring.
const orbits=[
  [96,[-7,1.9,32],8.64,-.86,.07],
  [161,[46,-5,5],6.45,.91,-.09],
  [190,[-35,6,-46],7.98,.81,.16],
  [222,[41,17,55],9,.69,-.08],
  [13.5,[-3.4,.44,2.9],1.56,.58,.16,1],
  [60,[-9,-4,-22],2.46,-.96,.32],
  [139,[-38,-10,13],4.68,.91,-.3],
  [0,zero,2.598*LENS_SCALE,0,0],
  [22,[3.1,3.9,-5.5],1.59,-.66,.22,0],
  [127,[21,6,-29],6.12,-.82,.18]
].map(([radius,p,r,speed,k,parent])=>({
  p:mul(unit(p),radius),r,w:radius?speed/radius:0,parent,
  axis:unit([k,1,(-p[1]-k*p[0])/(p[2]||1)])
}));
export function system(t){
  const bodies=[];
  for(const o of orbits){
    const p=rotate(o.p,o.axis,o.w*t),v=mul(cross(o.axis,p),o.w),parent=bodies[o.parent];
    bodies.push({p:parent?add(parent.p,p):p,v:parent?add(parent.v,v):v,r:o.r});
  }
  return bodies;
}
export function metrics(s,b){
  const d=add(b.p,s.p,-1);
  return {range:len(d)-b.r,closing:dot(unit(d),add(s.v,b.v,-1))};
}
export function turn(s,yaw,pitch,roll=0){
  s.f=rotate(s.f,s.u,-yaw);
  const right=unit(cross(s.f,s.u));
  s.f=unit(rotate(s.f,right,pitch));
  s.u=rotate(cross(right,s.f),s.f,roll);
}
// Cruise uses the same velocity and avoidance rules as manual flight.
const launchOffset=[10.7,.7,14.4];
const tour=[
  [0,[11.85,1.71,6.75]], [7,[-1.9,4.56,28.5]], [1,[-13.2,4.5,8.4]],
  [3,[-19,-3.8,-9.5]], [1,[1.95,4.44,8.52]], [7,[26.6,-3.8,-7.6]],
  [9,[12,3,6]], [2,[15,3,3]], [5,[-6,1.8,-6]], [6,[9,3,-3]], [0,launchOffset]
];
export function create(){
  const p=add(system(0)[0].p,launchOffset), f=unit([-.123,.015,-1]);
  return {p,f,u:unit(cross(cross(f,up),f)),v:mul(f,1.55),t:0,b:system(0),auto:true,wide:1,tilt:0,route:-1,arrived:false,
    burst:0,jet:0,bank:0,engine:.5,parked:false,steer:0,lift:0,
    leg:0,age:0,match:-1,slow:false,boost:false};
}
function cruise(s,dt){
  const [i,offset]=tour[s.leg],b=s.b[i],delta=add(b.p,s.p,-1);
  const target=add(delta,offset),dist=len(target);
  // Steer around intervening bodies, including the central lens.
  let dir=unit(target);
  for(const o of s.b){
    const to=add(o.p,s.p,-1),ahead=dot(to,dir),safe=o.r+(o===s.b[7]?3:.55);
    if(ahead<0||ahead>dist)continue;
    const side=add(to,dir,-ahead),miss=len(side);
    if(miss<safe&&ahead<safe*4){
      const away=miss>.001?unit(side):s.u;
      dir=unit(add(dir,away,-1.3*(safe-miss)/Math.max(.2,ahead)));
    }
  }
  const speed=Math.min(8.4,Math.sqrt(3.8*dist),.07+dist*.52);
  s.v=approach(s.v,add(b.v,dir,speed),dt*2.5);
  // Frame the first ring and the lens together, then follow the arriving world.
  const weight=s.leg===0?1.34:0;
  const gaze=unit(add(unit(delta),unit(mul(s.p,-1)),weight));
  face(s,gaze,dt,.44);
  s.age+=dt;
  if((dist<.36&&(s.leg===0||s.age>4))||s.age>Math.max(60,len(target)/2+40)){
    s.leg=(s.leg+1)%tour.length;
    s.age=0;
  }
}
function face(s,gaze,dt,rate,vertical=up){
  let axis=cross(s.f,gaze),angle=Math.acos(clamp(dot(s.f,gaze),-1,1));
  axis=len(axis)<1e-7?s.u:unit(axis);
  const amount=Math.min(rate*dt,angle*dt*(rate>.5?3.6:1.65));
  s.f=unit(rotate(s.f,axis,amount));
  s.u=rotate(s.u,axis,amount);
  const level=cross(cross(s.f,vertical),s.f);
  if(len(level)>.05)s.u=unit(add(s.u,unit(level),dt*.85));
  const bank=clamp(dot(axis,s.u)*-amount/dt,-1,1)*.45;
  s.bank+=(bank-s.bank)*(1-Math.exp(-dt*4));
}
export function pilot(s){
  s.softDock=false;s.dwell=0;s.auto=false;s.route=-1;s.arrived=false;s.steer=s.lift=0;
}
function automatic(s,id){
  s.softDock=false;s.dwell=0;s.auto=true;s.route=id;s.arrived=false;s.match=-1;
  s.age=0;s.burst=0;s.boost=false;s.parked=false;
}
export function navigate(s,id){
  automatic(s,id);
  s.detour=null;s.north=null;
}
// In the destination's moving frame, aim just outside the nearest occluding
// limb. Keep the chosen side while passing it, even for a head-on approach.
function approachCourse(s,dir,distance){
  let near=distance,block=null,away,limit;
  for(const [i,o] of s.b.entries()){
    if(i===s.route)continue;
    const d=add(o.p,s.p,-1),z=dot(d,dir);
    if(z<=0||z>=near)continue;
    const side=add(d,dir,-z),miss=len(side);
    const safe=o.r+(i===7?4:i===3?2.8:.85);
    if(miss>=safe)continue;
    near=z;block=i;
    const ref=s.detour?.id===i?s.detour.away:miss>.01?mul(side,-1):s.u;
    away=unit(add(ref,dir,-dot(ref,dir)));
    limit=Math.asin(Math.min(1,safe/len(d)))-Math.atan2(-dot(side,away),z);
  }
  s.detour=block===null?null:{id:block,away};
  if(!s.detour)return dir;
  const angle=clamp(limit*1.18,0,1.55);
  return add(mul(dir,Math.cos(angle)),away,Math.sin(angle));
}
function inbound(s,dt){
  const b=s.b[s.route],d=add(b.p,s.p,-1),dir=unit(d);
  const gap=len(d)-b.r-.18;
  const course=approachCourse(s,dir,len(d)-b.r);
  const speed=clamp(Math.min(gap*1.12,Math.sqrt(16*Math.max(0,gap))),-.3,22);
  const closing=s.softDock?clamp(gap*.85,-.1,.5):speed;
  const travel=add(b.v,course,s.arrived?0:closing);
  if(s.softDock)s.v=add(s.v,add(travel,s.v,-1),1-Math.exp(-2.5*dt));
  else s.v=approach(s.v,travel,dt*10);
  // Flare into a low pass, with the local horizon just above the nose.
  const k=clamp(1-gap/b.r,0,1),flare=k*k*(3-2*k);
  if(k>0&&!s.north)s.north=Math.abs(dot(dir,s.u))<.96?s.u:s.f;
  const axis=unit(cross(dir,s.north||s.u));
  // Level the bow for takeoff. The camera can still see the curved surface.
  const angle=(Math.PI/2+.05)*flare;
  const gaze=rotate(course,axis,angle);
  const vertical=rotate(cross(axis,dir),axis,angle);
  s.tilt+=(flare*(Math.acos(clamp(b.r/len(d),0,1))+.05)-s.tilt)*(1-Math.exp(-dt*3.6));
  face(s,gaze,dt,1.28,k>0?vertical:up);
  if(Math.abs(gap)<.02&&len(add(s.v,b.v,-1))<.065&&dot(s.f,gaze)>.993)s.arrived=true;
}
export function engage(s){
  let best=Infinity;
  tour.forEach(([id,off],i)=>{
    const d=add(add(s.b[id].p,off),s.p,-1);
    const cost=len(d)+7*(1-dot(s.f,unit(d)));
    if(cost<best){best=cost;s.leg=i}
  });
  automatic(s,-1);
}
export function step(s,c,dt=STEP){
  const previous=s.b;
  s.t+=dt;s.b=system(s.t);
  // Carry the orbital acceleration into the ship's moving frame.
  if(s.softDock&&s.route>=0)s.v=add(s.v,add(s.b[s.route].v,previous[s.route].v,-1));
  s.wide+=((s.auto&&s.route<0?1:0)-s.wide)*(1-Math.exp(-dt*2.4));
  if(s.route<0)s.tilt*=Math.exp(-dt*3);
  if(s.route>=0)inbound(s,dt);
  else if(s.auto)cruise(s,dt);
  else{
    // Assisted thrust steers the velocity towards the bow, retaining a little slip.
    const response=1-Math.exp(-dt*10);
    s.steer+=(clamp(c.yaw,-1.5,1.5)-s.steer)*response;
    s.lift+=(clamp(c.pitch,-1.5,1.5)-s.lift)*response;
    turn(s,s.steer*dt*1.22,s.lift*dt*1.1,c.roll*dt*1.45);
    s.bank+=(clamp(s.steer,-1,1)*.69-s.bank)*(1-Math.exp(-dt*6));
    s.burst=c.brake?0:c.turbo?.48:Math.max(0,s.burst-dt);
    const turbo=s.burst>0;
    if(c.brake||c.fast||turbo||c.z>0)s.match=-1;
    if(c.brake)s.parked=true;
    else if(turbo||c.fast||c.z>0||Math.abs(c.yaw)+Math.abs(c.pitch)>.01)s.parked=false;
    s.boost=(turbo||c.fast)&&!s.parked&&s.match<0;
    const speed=turbo?10.8:s.boost?5.6:c.z>0?2.15:1.04;
    // Count uninterrupted proximity without changing the manual flight path.
    const quiet=!c.busy&&!c.brake&&!s.boost&&!c.z&&!s.parked&&s.match<0&&
      Math.abs(c.yaw)+Math.abs(c.pitch)+Math.abs(c.roll)<.01;
    const dock=quiet?projects.find(i=>metrics(s,s.b[i]).range<1.25):undefined;
    if(dock!==s.nearby)s.dwell=0;
    s.nearby=dock;
    s.dwell=dock===undefined?0:s.dwell+dt;
    const target=s.match>=0?s.b[s.match].v:s.parked?zero:mul(s.f,speed);
    const power=turbo?16:s.parked?9:s.match>=0?3.8:len(s.v)>5.6?10:s.boost?3.6:2.7;
    if(s.dwell>=1.5-1e-9){
      navigate(s,dock);
      s.softDock=true;
    }else if(s.parked||s.match>=0)s.v=approach(s.v,target,dt*power);
    else{
      const v=approach([len(s.v),0,0],[speed,0,0],power*dt)[0];
      const dir=add(s.v,s.f,Math.max(.06,len(s.v))*(Math.exp(5.5*dt)-1));
      // With an opposite heading, brake before reversing direction.
      s.v=dot(s.v,s.f)<-.45*len(s.v)?approach(s.v,zero,dt*3.2):mul(unit(dir),v);
    }
  }
  s.slow=false;
  for(const [i,b] of s.b.entries()){
    const d=add(b.p,s.p,-1),n=unit(d),relative=add(s.v,b.v,-1);
    const floor=b.r+[.12,.14,.11,1.9,.055,.4,.09,2.5,.055,.12][i];
    const gap=len(d)-floor,closing=dot(n,relative);
    // Limit only the inward component. Preserve tangential travel and fly-bys.
    const miss=len(cross(relative,d))/Math.max(1e-6,len(relative));
    if(gap>0&&miss>floor+.18)continue;
    const cap=Math.min(Math.sqrt(17*Math.max(0,gap)),gap/dt);
    if(closing>cap){s.v=add(s.v,n,cap-closing);s.slow||=closing-cap>.0001}
  }
  s.jet+=((s.burst>0&&!s.slow?1:0)-s.jet)*(1-Math.exp(-12*dt));
  const power=s.auto?clamp(.23+len(s.v)*.12,.24,1):s.parked||s.match>=0?0:s.slow?.34:s.boost?1:c.z>0?.74:.47;
  s.engine+=(power-s.engine)*(1-Math.exp(-9*dt));
  s.p=add(s.p,s.v,dt);
}
export const idle=()=>({z:0,yaw:0,pitch:0,roll:0,turbo:false,fast:false,brake:false});

// A portrait viewport has much more sky above and below the flight path.
// Keep the destinations and hull legible without changing the simulation.
const portrait=aspect=>clamp((aspect-1)*1.25,0,1);
export function focalLength(s,aspect){
  return Math.min(.75+.18*portrait(aspect),.86*aspect)*
    (1-.065*s.wide-.095*s.jet-.115*Math.max(0,(s.engine-.47)/.53));
}

// Chase camera. Smooth the frame independently of the ship's thrust and bank.
// The hull is modelled in 3 m units, with the local +Z axis pointing aft.
export function chase(s,dt,lens,aspect){
  const wide=s.wide*s.wide*(3-2*s.wide);
  const a=1-Math.exp(-dt*(8.5-wide*3));
  const prev=s.follow||s;
  const f=unit(add(mul(prev.f,1-a),s.f,a));
  const right=unit(cross(f,add(mul(prev.u,1-a),s.u,a)));
  const u=unit(cross(right,f));
  s.follow={f,u};
  const pitch=-Math.min(.095,.105*aspect/lens)-s.tilt;
  const front=rotate(f,right,pitch),top=rotate(u,right,pitch);
  // Pull back for scale, keeping the silhouette readable on narrow screens.
  const framing=1.25*(1-.26*portrait(aspect));
  const distance=Math.max(9.7,22.8*lens,10.5*lens/aspect)*(1+.12*s.engine+.57*wide)*framing;
  const height=distance*Math.min(.32,.17*aspect/lens);
  const lateral=wide*.135*Math.sin(s.t*.19)*distance;
  const offset=add(add(mul(front,-distance),top,height),right,lateral);
  const cam={...s,f:front,u:top,p:add(s.p,offset,3/(KM*1000))};
  const shipUp=rotate(s.u,s.f,s.bank);
  const local=v=>[dot(v,right),dot(v,top),-dot(v,front)];
  cam.hull={matrix:[...local(cross(s.f,shipUp)),...local(shipUp),...local(mul(s.f,-1))],
    offset:[-lateral,-height,-distance]};
  return cam;
}
