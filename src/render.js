// SPDX-License-Identifier: MIT
// Orthographic software renderer, shared by Node and the browser.
// Every exposed voxel side is a parallelogram. Inverting its two screen-space
// edges gives coverage and depth at the pixel center without a triangle seam.
(function () {
  'use strict';
  function renderer(w,h) {
    if(!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<1||w*h>9000000)
      throw Error('Invalid frame size.');
    const data=new Uint8ClampedArray(w*h*4),background=new Uint8ClampedArray(data.length);
    const zbuf=new Float32Array(w*h);
    const base=h*.829, cx=w*.5, scale=Math.min(w/43,h/56);
    const rgb=new Map();
    // Stage, horizon and recessed concentric lights. Fixed between frames.
    for(let j=0,p=0;j<h;j++)for(let i=0;i<w;i++,p+=4){
      const x=(i-cx)/scale,y=(j-base)/scale;
      const light=Math.exp(-.002*x*x-.0013*(y+22)**2);
      const warm=Math.exp(-.004*(x+13)**2-.006*(y+12)**2);
      let r=14+light*26+warm*34,g=17+light*33+warm*14,b=26+light*48+warm*5;
      const dx=Math.abs((i-cx)/scale/3-Math.round((i-cx)/scale/3));
      const dy=Math.abs((j-h*.5)/scale/3-Math.round((j-h*.5)/scale/3));
      if(dx*dx+dy*dy<.002){r+=16;g+=19;b+=20}
      if(y>-5.5) {
        const f=y+5.5,q=f+1;
        const L=Math.exp(-.003*x*x-f*.2);
        r=15+L*30;g=18+L*33;b=26+L*48;
        const a=x*1.7/q, v=48/q;
        if(Math.abs(a-Math.round(a))<.038/q*6||Math.abs(v-Math.round(v))<1.3/(q*q)){
          r+=L*22;g+=L*24;b+=L*27;
        }
      }
      const d=Math.hypot(x,y/.172), dn=Math.hypot(x,(y-.82)/.172);
      const spill=Math.exp(-.035*(dn-16)**2)*Math.max(0, Math.min(1,y*.3));
      r+=spill*70;g+=spill*38;b+=spill*4;
      if(d<16 || dn<16){
        const lit=y>0&&Math.hypot(x,(y-.49)/.172)<16&&Math.hypot(x,(y-.27)/.172)>16;
        r=lit?255:16;g=lit?194:17;b=lit?25:22;
      }
      if(d<16){
        let value=24+d*.95-y*2;
        r=value;g=value+4;b=value+13;
        if(d>15.84){r=133;g=140;b=158}
        if(Math.abs(d-14.65)<.081){r=253;g=198;b=23}
        if(d>13.5&&d<14.1&&Math.cos(Math.atan2(x,y/.172)*64)>.63){r=124;g=127;b=126}
        const shade=.73*Math.exp(-.02*x*x-.7*y*y);
        r*=1-shade;g*=1-shade;b*=1-shade;
      }
      background[p]=r; background[p+1]=g; background[p+2]=b; background[p+3]=255;
    }
    function draw(actor,bones,t,duration,camera='hero',angle=0) {
      data.set(background);zbuf.fill(-Infinity);
      const progress=Math.min(1,t/duration);
      const yaw=angle+(camera==='orbit'?Math.PI*2*progress:
        camera==='front'?0:-.42+.29*Math.sin(2*Math.PI*progress));
      const cy=Math.cos(yaw),sy=Math.sin(yaw),pitch=camera==='front'?0:.135;
      const cp=Math.cos(pitch),sp=Math.sin(pitch);
      const axes=bones.map(b=>b.map(([x,y,z])=>{
        const depth=z*cy-x*sy;
        return [(x*cy+z*sy)*scale,(depth*sp-y*cp)*scale,depth*cp+y*sp];
      }));
      for(const {part,axis,side,vertices,c} of actor.faces){
        const A=axes[part],N=A[axis+1];
        if(N[2]*side<.000001) continue;
        const [o,X,Y,Z]=A,[x,y,z]=vertices[0],U=A[(axis+1)%3+1],V=A[(axis+2)%3+1];
        const u=U[0],v=U[1],s=V[0],r=V[1],inv=1/(u*r-s*v);
        const left=cx+o[0]+x*X[0]+y*Y[0]+z*Z[0]-.5;
        const top=base+o[1]+x*X[1]+y*Y[1]+z*Z[1]-.5;
        const d=o[2]+x*X[2]+y*Y[2]+z*Z[2];
        const x0=Math.max(0,Math.ceil(left+Math.min(0,u)+Math.min(0,s)-.00001));
        const x1=Math.min(w-1,Math.floor(left+Math.max(0,u)+Math.max(0,s)+.00001));
        const y0=Math.max(0,Math.ceil(top+Math.min(0,v)+Math.min(0,r)-.00001));
        const y1=Math.min(h-1,Math.floor(top+Math.max(0,v)+Math.max(0,r)+.00001));
        const norm=side/Math.hypot(N[0]/scale,N[1]/scale,N[2]);
        const nx=N[0]/scale*norm,ny=-N[1]/scale*norm,nz=N[2]*norm;
        const L=.64+.33*nz+.36*ny-.14*nx, rim=Math.max(0,nx)**3;
        let col=rgb.get(c);
        if(!col){const n=parseInt(c.slice(1),16);col=[n>>16,(n>>8)&255,n&255];rgb.set(c,col)}
        const red=col[0]*L+18*rim+4*ny,green=col[1]*L+14*rim+4*ny,blue=col[2]*L+7*rim+9*(1-nz);
        for(let j=y0;j<=y1;j++) {
          let a=((x0-left)*r-(j-top)*s)*inv, b=((j-top)*u-(x0-left)*v)*inv;
          for(let i=x0,k=j*w+x0;i<=x1;i++,k++,a+=r*inv,b-=v*inv) {
            if(a<-.000001||a>1.000001||b<-.000001||b>1.000001)continue;
            const depth=d+a*U[2]+b*V[2];
            if(depth<=zbuf[k])continue;
            zbuf[k]=depth;
            const p=k*4;data[p]=red;data[p+1]=green;data[p+2]=blue;
          }
        }
      }
      if(actor.model[5].ember){
        const [x,y,z]=actor.model[5].ember, [o,X,Y,Z]=axes[5];
        for(let k=0;k<7;k++){
          const age=(t*.58+k/7)%1,drift=age*(2.4+.85*Math.sin(age*8-t*2));
          const px=cx+o[0]+x*X[0]+y*Y[0]+z*Z[0]+drift*scale*(cy+.65*sy);
          const py=base+o[1]+x*X[1]+y*Y[1]+z*Z[1]-(.42+age*8)*scale;
          const sz=(.17+.29*age)*scale;
          for(let j=Math.max(0,Math.round(py-sz));j<Math.min(h,py+sz);j++)
            for(let i=Math.max(0,Math.round(px-sz));i<Math.min(w,px+sz);i++)
              for(let n=0;n<3;n++){const p=(j*w+i)*4+n;data[p]+=(215-data[p])*.68*(1-age)}
        }
      }
      return data;
    }
    return draw;
  }
  if(typeof module!=='undefined')module.exports={renderer};
  else globalThis.VoxelRender={renderer};
})();
