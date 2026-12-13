// Distances in scene units. Simulated kilometres are for the instruments only.
export const KM=3200, STEP=1/120;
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
const orbits=[
  [[-7,1.9,32],2.55,.0031,.07],
  [[46,-5,5],1.83,.00185,-.09],
  [[-35,6,-46],2.24,.00132,.16],
  [[41,17,55],4.1,.00096,-.08],
  [[-3.4,.44,2.9],.42,.049,.16,1],
  [[-9,-4,-22],.71,.005,.32],
  [[-38,-10,13],1.35,.0022,-.3],
  [zero,2.598,0,0]
].map(([p,r,w,k,parent])=>({p,r,w,parent,axis:unit([k,1,(-p[1]-k*p[0])/(p[2]||1)])}));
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
const tour=[
  [0,[3.55,.57,2.05]], [7,[-1,1.2,10]], [1,[-4.4,1.5,2.8]],
  [3,[-10,-2,-5]], [1,[.6,1.15,2.25]], [7,[9,-1,-3]],
  [2,[5,1,1]], [5,[-2,.6,-2]], [6,[3,1,-1]], [0,[4,.5,6]]
];
export function create(){
  const p=[-3,2.4,38], f=unit([-.364,-.063,-1]);
  return {p,f,u:unit(cross(cross(f,up),f)),v:[-.08,0,-.24],t:0,b:system(0),auto:true,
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
  const speed=Math.min(s.leg===0?.31:2.85,Math.sqrt(1.9*dist),.07+dist*.52);
  s.v=approach(s.v,add(b.v,dir,speed),dt*1.25);
  // Frame the first ring and the lens together, then follow the arriving world.
  const weight=s.leg===0?clamp(.38-s.age*.035,0,.38):0;
  const gaze=unit(add(unit(delta),unit(mul(s.p,-1)),weight));
  let axis=cross(s.f,gaze),angle=Math.acos(clamp(dot(s.f,gaze),-1,1));
  axis=len(axis)<1e-7?s.u:unit(axis);
  const amount=Math.min(.44*dt,angle*dt*1.65);
  s.f=unit(rotate(s.f,axis,amount));
  s.u=rotate(s.u,axis,amount);
  const level=cross(cross(s.f,up),s.f);
  if(len(level)>.05)s.u=unit(add(s.u,unit(level),dt*.85));
  s.age+=dt;
  if((dist<.36&&s.age>4)||s.age>Math.max(60,len(target)/2+40)){
    s.leg=(s.leg+1)%tour.length;
    s.age=0;
  }
}
export function engage(s){
  let best=Infinity;
  tour.forEach(([id,off],i)=>{
    const d=add(add(s.b[id].p,off),s.p,-1);
    const cost=len(d)+7*(1-dot(s.f,unit(d)));
    if(cost<best){best=cost;s.leg=i}
  });
  s.auto=true;s.age=0;s.match=-1;s.boost=false;
}
export function step(s,c,dt=STEP){
  s.t+=dt;s.b=system(s.t);
  if(s.auto)cruise(s,dt);
  else{
    turn(s,c.yaw*dt,c.pitch*dt,c.roll*dt);
    const thrust=add(add(mul(s.f,c.z),unit(cross(s.f,s.u)),c.x),s.u,c.y);
    if(c.brake||len(thrust)>.01)s.match=-1;
    if(c.brake)s.v=approach(s.v,zero,dt*2.2);
    else if(s.match>=0)s.v=approach(s.v,s.b[s.match].v,dt*1.8);
    else if(len(thrust)>.01)s.v=add(s.v,thrust,dt*(c.fast?2.7:.64)/Math.max(1,len(thrust)));
    if(c.fast){
      s.boost=true;
      if(len(s.v)>5.6)s.v=mul(unit(s.v),5.6);
    }else if(len(s.v)>1.04&&(s.boost||len(thrust)>.01)){
      s.v=mul(unit(s.v),Math.max(1.04,len(s.v)-dt*1.9));
    }else s.boost=false;
  }
  s.slow=false;
  for(const [i,b] of s.b.entries()){
    const d=add(b.p,s.p,-1),n=unit(d),relative=add(s.v,b.v,-1);
    const floor=b.r+[.12,.14,.11,1.9,.055,.14,.09,2.1][i];
    const gap=len(d)-floor,closing=dot(n,relative);
    // Limit only the inward component. Preserve tangential travel and fly-bys.
    const cap=Math.min(Math.sqrt(3.6*Math.max(0,gap)),gap/dt);
    if(closing>cap){s.v=add(s.v,n,cap-closing);s.slow||=closing-cap>.0001}
  }
  s.p=add(s.p,s.v,dt);
}
export const idle=()=>({x:0,y:0,z:0,yaw:0,pitch:0,roll:0,fast:false,brake:false});
