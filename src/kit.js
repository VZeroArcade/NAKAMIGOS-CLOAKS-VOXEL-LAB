// SPDX-License-Identifier: MIT
// One scene representation for the local browser, CLI and animated GLB.
(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const engine = node ? require('./engine.js') : globalThis.VoxelEngine;
  const M = node ? require('./motion.js') : globalThis.VoxelMotion;
  const glb = node ? require('./glb.js') : globalThis.VoxelGLB;
  const motions = ['idle','walk','run','jump','wave','disco','robot','shuffle','bounce','twist','running-man'];
  const key = (x,y,z) => (x+24)*4096+y*64+z+24;

  // A VZero workshop robot built from boxes. This demo needs no collection files.
  function robot(color) {
    const parts = Array.from({length:6},()=>({cells:new Map()}));
    function box(part,x,y,z,w,h,d,c) {
      for(let i=x;i<x+w;i++) for(let j=y;j<y+h;j++) for(let k=z;k<z+d;k++)
        parts[part].cells.set(key(i,j,k),[i,j,k,c]);
    }
    const gold=color||'#ffcb19', ink='#171b25', slate='#384057', frost='#f2f1e8', light='#a5edff';
    box(0,-4,11,-3,8,12,7,ink);
    box(0,-4,13,-3,8,9,7,gold);
    box(0,-3,16,4,6,5,1,ink);
    for(let x=-2;x<2;x++) box(0,x,17+Math.floor(Math.abs(x+.5)),5,1,2,1,frost);
    box(0,-2,22,-2,4,3,5,slate);
    box(0,-1,11,4,2,2,1,frost);
    box(0,-3,14,-5,6,7,2,slate);
    for(let y=15;y<=19;y+=2) box(0,-2,y,-6,4,1,1,ink);
    for(let s of [-1,1]) {
      const a=s===-1?2:4, x=s===-1?-8:4, l=s===-1?-4:0;
      box(a,x,10,-2,4,12,5,ink);
      box(a,x,17,-2,4,5,5,gold);
      box(a,x,19,3,4,1,1,frost);
      box(a,x,13,-2,4,2,5,slate);
      box(a,x+1,10,3,2,2,1,slate);
      box(a-1,l,0,-2,4,11,5,slate);
      box(a-1,l,5,3,4,2,1,ink);
      box(a-1,l,1,-2,4,3,7,ink);
      box(a-1,l,2,5,4,1,1,gold);
      box(a-1,l,0,-2,4,1,8,frost);
    }
    box(5,-6,25,-5,12,12,11,gold);
    box(5,-7,26,-4,14,10,9,gold);
    box(5,-5,37,-4,10,1,9,gold);
    box(5,-6,27,5,12,8,2,ink);
    box(5,-5,28,7,10,6,1,'#0d1624');
    box(5,-4,31,8,2,2,1,light); box(5,2,31,8,2,2,1,light);
    box(5,-2,29,8,4,1,1,light);
    for(let x of [-8,6]){
      box(5,x,28,-2,2,6,5,slate);
      box(5,x===6?8:-9,29,-1,1,4,3,frost);
    }
    box(5,3,38,0,1,3,1,ink); box(5,3,41,0,2,2,2,'#ff594c');
    return parts;
  }

  function surfaces(model, type) {
    // Split at the joint while retaining the occupied forearm's entire prop.
    const chain=Array.from({length:10},()=>new Map());
    model.forEach(({cells},i)=>{
      for(const [k,v] of cells) {
        const lower=v[4]||((i===2||i===4)&&v[1]<15)||((i===1||i===3)&&v[1]<6);
        chain[lower?i+5:i].set(k,v);
      }
    });
    if(type!=='Snowman'&&!model[5].floatingHead) for(const s of [-1,1]) {
      const arm=chain[s<0?2:4], mid=s<0?-6:5, c=arm.get(key(mid,16,0))?.[3];
      if(!c) continue;
      for(let y of [15,19,20]) for(let x=mid-1;x<=mid+1;x++) for(let z=-1;z<=1;z++) {
        const k=key(x,y,z);
        if(!arm.has(k))arm.set(k,[x,y,z,c]);
      }
    }
    const out=[];
    chain.forEach((cells,part)=>{
      for(const [k,[x,y,z,c,,back]] of cells) for(let axis=0;axis<3;axis++) for(let side of [-1,1]){
        if(cells.has(k+side*[4096,64,1][axis]))continue;
        const vertices=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{
          const p=[x,y,z];p[axis]+=side>0?1:0;p[(axis+1)%3]+=u;p[(axis+2)%3]+=v;return p;
        });
        out.push({part,axis,side,vertices,c:axis===2&&side===1?c:back||c});
      }
    });
    if(!out.length)throw Error('Empty character. Check the source portrait.');
    return out;
  }

  function create(source=null,{color=null, cap=false}={}) {
    if(color&&!/^#[0-9a-f]{6}$/i.test(color)) throw Error('Choose a six-digit hex color.');
    const traits=source?.traits||{}, type=source?.collection==='cloaks'?'CLOAKS':traits.Type;
    const model=source?engine.build(traits,source.pixels,color,cap):robot(color);
    return {model,faces:surfaces(model,type),type, floating:!!model[5].floatingHead,
      holding:type==='CLOAKS' && /^(Sword |Potion |Scythe)/.test(traits.Accessory||''),
      name:source?source.collection+'-'+source.id:'Workshop Bot'};
  }

  function timeline(steps) {
    if(!Array.isArray(steps)||!steps.length||steps.length>60)throw Error('Choose 1 to 60 shots.');
    let duration=0;
    const shots=steps.map(({motion,seconds})=>{
      const index=motions.indexOf(motion);
      if(index<0)throw Error('Unknown motion. Choose '+motions.join(', '));
      if(!Number.isFinite(seconds)||seconds<.25||seconds>60)throw Error('Use 0.25 to 60 seconds per shot.');
      let start=duration;duration+=seconds;
      return {start,seconds,mode:Math.min(index,5),dance:Math.max(0,index-5),motion};
    });
    if(duration>60) throw Error('Keep the timeline to 60 seconds or less.');
    return {shots,duration};
  }
  function sample(actor,track,t) {
    let i=track.shots.length-1;
    while(i>0&&track.shots[i].start>t)i--;
    const shot=track.shots[Math.max(i,0)], elapsed=Math.max(0,t-shot.start);
    const pose=(s,time)=>actor.floating?M.ghostPose(time,s.mode,s.dance):M.pose(time,s.mode,s.dance,actor.holding);
    let current=pose(shot,elapsed);
    if(i>0 && elapsed<.22){
      const prior=track.shots[i-1],prev=pose(prior,prior.seconds);
      const f=M.ease(elapsed/.22);
      for(let k in current)current[k]=prev[k]*(1-f)+current[k]*f;
    }
    if(actor.floating)return M.ghostRig(current);
    if(actor.type==='Snowman')return M.snowRig(current);
    if(actor.type==='Balloon')return M.specialRig(actor.type,elapsed,shot.mode,shot.dance);
    return M.rig(current,(actor.type==='Ghost'?.65:0)+.18*Math.sin(t*3));
  }
  function animated(actor,track,fps=24) {
    if(!Number.isInteger(fps)||fps<1||fps>60)throw Error('Use 1 to 60 frames per second.');
    const frames=Array.from({length:Math.round(track.duration*fps)+1},(_,i)=>sample(actor,track,i/fps));
    return glb.encode({faces:actor.faces,frames,fps,name:actor.name});
  }
  // MagicaVoxel v150 stores a single color per cell in a rest pose.
  function vox(parts) {
    let colors=[],grid=new Map();
    for(let p of parts)for(let [x,y,z,c] of p.cells.values()){
      if(!colors.includes(c))colors.push(c);
      grid.set([x,y,z].join(),[x+24,23-z,y,colors.indexOf(c)+1]);
    }
    if(colors.length>255) throw Error('Too many colors for VOX. Export GLB instead.');
    const int=n=>[n&255,n>>8&255,n>>16&255,n>>24&255],str=s=>Array.from(s,c=>c.charCodeAt(0));
    const chunk=(s,data)=>[...str(s),...int(data.length),...int(0),...data];
    let rgba=new Array(1024).fill(0);
    colors.forEach((c,i)=>rgba.splice(i*4,4,...c.slice(1).match(/../g).map(v=>parseInt(v,16)),255));
    const body=[...chunk('SIZE',[48,48,48].flatMap(int)),...chunk('XYZI',[...int(grid.size),...[...grid.values()].flat()]),...chunk('RGBA',rgba)];
    return new Uint8Array([...str('VOX '),...int(150),...str('MAIN'),...int(0),...int(body.length),...body]);
  }
  const kit={motions,create,timeline,sample,animated,vox};
  if(node)module.exports=kit;
  else globalThis.VoxelKit=kit;
})();
