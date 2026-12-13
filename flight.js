// Distances in scene units. Simulated kilometres are for the instruments only.
export const KM=3200, STEP=1/120, LENS_SCALE=2.15;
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
  [[-7,1.9,32],2.88,-.0105,.07],
  [[46,-5,5],2.15,.0078,-.09],
  [[-35,6,-46],2.66,.0056,.16],
  [[41,17,55],4.5,.0039,-.08],
  [[-3.4,.44,2.9],.52,.129,.16,1],
  [[-9,-4,-22],.82,-.016,.32],
  [[-38,-10,13],1.56,.0088,-.3],
  [zero,2.598*LENS_SCALE,0,0],
  [[3.1,3.9,-5.5],.53,-.089,.22,0]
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
  [0,[3.95,.57,2.25]], [7,[-1,2.4,15]], [1,[-4.4,1.5,2.8]],
  [3,[-10,-2,-5]], [1,[.65,1.48,2.84]], [7,[14,-2,-4]],
  [2,[5,1,1]], [5,[-2,.6,-2]], [6,[3,1,-1]], [0,[4,.5,6]]
];
export function create(){
  const p=[-3,2.4,38], f=unit([-.195,.015,-1]);
  return {p,f,u:unit(cross(cross(f,up),f)),v:mul(f,.24),t:0,b:system(0),auto:false,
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
  s.auto=true;s.age=0;s.burst=0;s.match=-1;s.boost=false;s.parked=false;
}
export function step(s,c,dt=STEP){
  s.t+=dt;s.b=system(s.t);
  if(s.auto)cruise(s,dt);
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
    const target=s.match>=0?s.b[s.match].v:s.parked?zero:mul(s.f,speed);
    const power=turbo?16:s.parked?9:s.match>=0?3.8:len(s.v)>5.6?10:s.boost?3.6:2.7;
    if(s.parked||s.match>=0)s.v=approach(s.v,target,dt*power);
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
    const floor=b.r+[.12,.14,.11,1.9,.055,.14,.09,2.5,.055][i];
    const gap=len(d)-floor,closing=dot(n,relative);
    // Limit only the inward component. Preserve tangential travel and fly-bys.
    const miss=len(cross(relative,d))/Math.max(1e-6,len(relative));
    if(gap>0&&miss>floor+.18)continue;
    const cap=Math.min(Math.sqrt(17*Math.max(0,gap)),gap/dt);
    if(closing>cap){s.v=add(s.v,n,cap-closing);s.slow||=closing-cap>.0001}
  }
  s.jet+=((s.burst>0&&!s.slow?1:0)-s.jet)*(1-Math.exp(-12*dt));
  const power=s.auto||s.parked||s.match>=0||s.slow?0:s.boost?1:c.z>0?.74:.47;
  s.engine+=(power-s.engine)*(1-Math.exp(-9*dt));
  s.p=add(s.p,s.v,dt);
}
export const idle=()=>({z:0,yaw:0,pitch:0,roll:0,turbo:false,fast:false,brake:false});

// Chase camera. Smooth the frame independently of the ship's thrust and bank.
// The hull is modelled in 3 m units, with the local +Z axis pointing aft.
export function chase(s,dt,lens,aspect){
  if(s.auto){
    s.follow=null;
    return s;
  }
  const a=1-Math.exp(-dt*8.5);
  const prev=s.follow||s;
  const f=unit(add(mul(prev.f,1-a),s.f,a));
  const right=unit(cross(f,add(mul(prev.u,1-a),s.u,a)));
  const u=unit(cross(right,f));
  s.follow={f,u};
  const pitch=-Math.min(.095,.105*aspect/lens);
  const front=rotate(f,right,pitch),top=rotate(u,right,pitch);
  const distance=Math.max(8.15,17.8*lens,8.8*lens/aspect)*(1+.12*s.engine);
  const height=distance*Math.min(.32,.17*aspect/lens);
  const offset=add(mul(front,-distance),top,height);
  const cam={...s,f:front,u:top,p:add(s.p,offset,3/(KM*1000))};
  const shipUp=rotate(s.u,s.f,s.bank);
  const local=v=>[dot(v,right),dot(v,top),-dot(v,front)];
  cam.hull={matrix:[...local(cross(s.f,shipUp)),...local(shipUp),...local(mul(s.f,-1))],
    offset:[0,-height,-distance]};
  return cam;
}
