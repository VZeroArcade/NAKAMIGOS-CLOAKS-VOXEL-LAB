// All poses are angles in radians. Joint transforms inherit their parent's pivot.
const dances=['Disco Fever','Robot','Side Shuffle','Jump Around','The Twist','Running Man']
const {sin,cos,PI}=Math
function ease(x){x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function pose(t,m,d,held){
 const a={x:0,y:0,roll:0,twist:0,nod:0,tilt:0,lean:0}
 const beat=PI*2*t,p=sin(beat),q=cos(beat),pulse=p*p
 const ph=t%1.75,prep=ease(ph/.25)-ease((ph-.25)/.16),land=ease((ph-1.03)/.17)-ease((ph-1.2)/.36)
 const u=Math.max(0,Math.min(1,(ph-.41)/.68)),air=4*u*(1-u),crouch=prep+.84*land
 const lift=ease((ph-.25)/.33)-ease((ph-.97)/.33)
 if(m===3){a.y=6.3*air;a.lean=.31*crouch-.06*air;a.nod=.12*crouch-.1*lift}
 if(m===4){a.tilt=(held?1:-1)*.085;a.roll=a.tilt*.55}
 if(m===5){
  a.nod=.12*sin(2*beat);a.x=1.45*p;a.roll=.09*p;a.twist=.19*q
  if(d===1){a.twist=.34*Math.tanh(p*5);a.nod=.12*Math.tanh(q*6);a.roll=0;a.x=p*.7}
  if(d===2){a.x=2.5*p;a.tilt=-.19*p;a.roll=-.11*p}
  if(d===3){a.x=0;a.roll=.06*q;a.twist=0;a.y=3.4*Math.max(0,1-Math.pow((t%.5-.22)/.19,2))}
  if(d===4){a.x=.8*q;a.twist=.54*p;a.roll=-.12*q;a.tilt=.12*q}
  if(d===5){a.x=0;a.twist=-.22*p;a.lean=.2;a.y=.8*pulse}
 }
 for(let s of [-1,1]){
  let arm=0,out=0,bend=0,elbow=0,hip=0,knee=0,spread=0
  const occupied=held&&s===1,free=held?-1:1
  const v=p*s,w=q*s
  if(m===1||m===2){
   const run=m===2,k=s*sin(t*(run?10:6)),back=s*cos(t*(run?10:6))
   hip=(run?.85:.48)*k-.13;knee=.22+Math.max(0,back)*(run?1.05:.52)
   arm=-(run?.74:.45)*k+.13;bend=run?-.88:-.28
   a.lean=run?.13:.035
  }
  if(m===3){
   hip=-.91*crouch-air*(s===1?.9:.38);knee=1.76*crouch+air*(s===1?1.24:1.02)
   spread=.16*air;arm=.64*prep-.28*lift+.21*land
   out=.16*crouch+lift*(s===free?1.92:.92);elbow=(s===free?.38:.64)*lift;bend=-.36*crouch-.24*lift
  }
  if(m===4){
   const wave=ease(t/.4)*(1-ease((t%3.3-2.55)/.48))*ease(t%3.3/.4)
   if(s===free){out=wave*1.77;elbow=wave*(1.2+.46*sin(t*10));arm=-.12*wave;bend=-.12*wave}
   else out=.075
  }
  if(m===5){
   knee=.28+.52*pulse;hip=-knee/2;spread=.11
   if(d===0){let reach=.5+.5*v;out=.38+1.55*reach;elbow=.32*reach;arm=-.27;bend=-.58*(1-reach)}
   if(d===1){out=.48;arm=.75*Math.tanh(w*6);bend=-1.48;elbow=.25;knee=.42+.33*Math.tanh(sin(2*beat)*4);hip=-knee/2}
   if(d===2){spread=.08+.48*Math.max(0,w);out=.45+.41*v;elbow=.2;bend=-.86;arm=.56*w;knee+=.66*Math.max(0,-w)}
   if(d===3){out=.32+1.58*a.y/3.4;elbow=.65;spread=.42*a.y/3.4;knee=.84-.66*a.y/3.4;hip=-knee/2}
   if(d===4){arm=.64*v;out=.29+.16*w;bend=-1.14;hip+=.32*v;knee+=.3*Math.max(0,-v)}
   if(d===5){hip=-.82*v-.34;knee=.53+.97*Math.max(0,v);arm=.72*v+.18;bend=-1.07;out=.17}
  }
  if(occupied){out=.035+out*.06;arm=arm*.22;elbow=0;bend=-.08}
  Object.assign(a,{['arm'+s]:arm,['out'+s]:out*s,['bend'+s]:bend,['elbow'+s]:elbow*s,['hip'+s]:hip,['knee'+s]:knee,['spread'+s]:spread*s})
 }
 return a
}
function joint(parent,x,y,z,rx=0,ry=0,rz=0){
 const a=cos(rx),b=sin(rx),c=cos(ry),d=sin(ry),e=cos(rz),f=sin(rz)
 return (X,Y,Z)=>{
  X-=x;Y-=y;Z-=z
  const v=Y*a-Z*b,w=Y*b+Z*a,u=X*e-v*f
  return parent(x+c*u+d*w,y+X*f+v*e,z+c*w-d*u)
 }
}
function rig(a,hover){
 let root=(x,y,z)=>[x,y,z],waist=joint(root,0,11,0,a.lean,a.twist,a.roll)
 let bones=[waist,null,null,null,null,joint(waist,0,25,0,a.nod,-a.twist*.33,a.tilt)]
 let floor=100
 for(const s of [-1,1]){
  const leg=s<0?1:3,arm=leg+1
  bones[arm]=joint(waist,s*5.5,20,.5,a['arm'+s],0,a['out'+s])
  bones[arm+5]=joint(bones[arm],s*5.5,15,.5,a['bend'+s],0,a['elbow'+s])
  bones[leg]=joint(root,s*2,11,0,a['hip'+s],0,a['spread'+s])
  bones[leg+5]=joint(bones[leg],s*2,6,0,a['knee'+s])
  for(let x of [0,s*4])for(let z of [-2,5])floor=Math.min(floor,bones[leg+5](x,0,z)[1])
 }
 return bones.map((fn,i)=>{
  const o=fn(0,0,0),vectors=[[1,0,0],[0,1,0],[0,0,1]].map(v=>fn(...v).map((n,j)=>n-o[j]))
  o[0]+=a.x;o[1]+=a.y-floor+(i===5?hover:0)
  return [o,...vectors]
 })
}

// Non-humanoid silhouettes stay intact in every animation.
function specialRig(type,t,m,d){
 const balloon=type==='Balloon',speed=m===2?9:m===1?5:3,pulse=Math.sin(t*speed),active=m!==0;
 const roll=balloon?.08*pulse:(active?.09*pulse:0);
 const rise=balloon?1.1+Math.sin(t*2.7)*.8+(m===3?Math.max(0,Math.sin(t*3))*4:0):(m===3?Math.max(0,Math.sin(t*3))*4:active?.16*Math.abs(pulse):0);
 const fn=joint((x,y,z)=>[x,y,z],0,balloon?29:4,0,0,m===5?.16*pulse:0,roll);
 const o=fn(0,0,0),vectors=[[1,0,0],[0,1,0],[0,0,1]].map(v=>fn(...v).map((n,j)=>n-o[j]));
 o[0]+=balloon?.65*pulse:active?.65*pulse:0;o[1]+=rise;
 return Array.from({length:10},()=>[o,...vectors]);
}

// A single floating head has no hips, foot contacts or arm pivots.
// Blend these channels just like the normal poses when the action changes.
function ghostPose(t,m,d){
 const beat=2*PI*t,p=sin(beat),q=cos(beat),pulse=sin(2*beat)
 const a={x:.48*sin(t*1.65),y:1.05*sin(t*2.45),z:0,
  roll:.075*sin(t*2),nod:.045*cos(t*2.45),turn:.09*sin(t*1.65)}
 if(m===1||m===2){
  const run=m===2,stride=t*(run?10.6:5.6),step=sin(stride)
  a.x=(run?1.65:1.25)*step
  a.y=(run?1.7:1.12)*sin(2*stride-.75)
  a.z=(run?1:.5)*cos(stride)
  a.roll=-(run?.21:.14)*step
  a.turn=(run?.21:.13)*cos(stride)
  a.nod=(run?.22:.06)+.07*cos(2*stride)
 }else if(m===3){
  const ph=t%1.75,u=Math.max(0,Math.min(1,(ph-.32)/.86)),air=4*u*(1-u)
  const dip=ease(ph/.23)-ease((ph-.23)/.09)
  const settle=ease((ph-1.18)/.13)-ease((ph-1.31)/.44)
  a.x=1.1*sin(2*PI*u);a.y=10.6*air-2*dip-1.45*settle
  a.nod=.22*(dip+settle)-.18*sin(2*PI*u)
  a.roll=.28*sin(2*PI*u);a.turn=.24*air
 }else if(m===4){
  // Wave with two quick tilts and a nod.
  const ph=t%2.5,w=ease(ph/.32)*(1-ease((ph-1.6)/.58))
  a.x=1.7*w;a.y=.75*sin(ph*PI*.8)+w
  a.roll=w*(.19+.28*sin(ph*7.6));a.turn=.26*w;a.nod=.14*w*sin(ph*7.6-.5)
 }else if(m===5){
  switch(d){
   case 0: Object.assign(a,{x:2.5*p,y:1.7*pulse,roll:.3*p,nod:-.18*pulse,turn:.32*q});break
   case 1: Object.assign(a,{x:1.9*Math.tanh(5*p),y:1.2*Math.tanh(5*pulse),roll:0,nod:.14*Math.tanh(5*q),turn:.44*Math.tanh(5*p)});break
   case 2: Object.assign(a,{x:4.3*p,y:-1.6*cos(2*beat),roll:-.36*p,turn:.24*q});break
   case 3: {
    const u=(t%.56)/.56
    Object.assign(a,{x:1.2*sin(PI*t/.56),y:7*4*u*(1-u)-1,roll:.32*sin(PI*t/.56),nod:.22*cos(2*PI*u)})
    break
   }
   case 4: Object.assign(a,{x:1.1*q,y:1.2*pulse,turn:.92*p,roll:.19*q,nod:.12*pulse});break
   case 5: Object.assign(a,{x:1.85*p,y:1.7*cos(2*beat),z:2.3*q,turn:-.36*p,roll:.25*pulse,nod:.2+.1*q});break
  }
 }
 return a
}
function ghostRig(a){
 // The portrait spans y=27..37. Rotate about its center, then frame the
 // head independently of full-body characters. Export coordinates stay intact.
 const rotate=joint((x,y,z)=>[x,y,z],0,0,0,a.nod,a.turn,a.roll)
 const size=1.88,X=rotate(size,0,0),Y=rotate(0,size,0),Z=rotate(0,0,size)
 const o=[a.x,20.5+a.y,a.z].map((n,i)=>n-32*Y[i]-.5*Z[i])
 return Array(10).fill([o,X,Y,Z])
}

function snowRig(a){
 const body=joint((x,y,z)=>[x,y,z],0,5,0,a.lean*.35,a.twist,a.roll*.6)
 const bones=Array(10).fill(body)
 bones[5]=joint(body,0,25,0,a.nod,0,a.tilt*.6)
 for(const s of [-1,1]){
  const i=s<0?2:4
  bones[i]=bones[i+5]=joint(body,s*5.5,20,0,a['arm'+s]*.65,0,a['out'+s]*.62)
 }
 return bones.map(fn=>{
  const o=fn(0,0,0),v=[[1,0,0],[0,1,0],[0,0,1]].map(p=>fn(...p).map((x,i)=>x-o[i]))
  o[0]+=a.x;o[1]+=a.y
  return [o,...v]
 })
}
const VoxelMotion = {dances, pose, rig, specialRig, snowRig, ghostPose, ghostRig, ease};
if (typeof module !== 'undefined') module.exports = VoxelMotion;
else globalThis.VoxelMotion = VoxelMotion;
