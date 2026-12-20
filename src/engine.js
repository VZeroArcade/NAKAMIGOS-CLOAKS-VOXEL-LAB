// MIT • VZero Arcade. Front pixels are lifted from the token's 24 by 24 grid.
// Column depth, hidden faces, waist and lower limbs are inferred.
function tint(c,f){return '#'+c.slice(1).match(/../g).map(v=>Math.min(255,Math.round(parseInt(v,16)*f)).toString(16).padStart(2,'0')).join('')}
function mask(pix,cl){
 if(!cl)return pix.map(c=>c!=='#79a4f9')
 // Remove the three stat bars and edge-connected ambient glow.
 const rgb=pix.map(c=>parseInt(c.slice(1),16))
 function near(a,b,n){return Math.abs((a>>16)-(b>>16))<=n&&Math.abs((a>>8&255)-(b>>8&255))<=n&&Math.abs((a&255)-(b&255))<=n}
 let keep=new Uint8Array(576).fill(1),stack=[]
 for(let i=0;i<576;i++){
  if(i%24<4&&i<72)keep[i]=0
  else if(rgb[i]===0x5b6170){stack.push(i);keep[i]=0}
 }
 while(stack.length){
  let i=stack.pop()
  for(let j of [i-24,i+24,i-1,i+1]){
   if(!keep[j]||Math.abs(j%24-i%24)>1)continue
   if(near(rgb[j],0x5b6170,26)&&near(rgb[i],rgb[j],8)){stack.push(j);keep[j]=0}
  }
 }
 return keep
}
// Keep the unmodified reference portrait. Remove the original accessory strip
// before constructing a grip and a full 3D item in the arm's coordinate space.
function surface(t,source){
 const cl='Power/Strength' in t,active=mask(source,cl),pix=source.slice()
 const held=cl&&/^(Sword |Potion |Scythe)/.test(t.Accessory||'')?t.Accessory:null
 if(held)for(let row=8;row<24;row++)
  for(let x=20;x<24;x++)active[row*24+x]=0
 // The pale smoke is a preview effect, never solid head geometry.
 if(!cl&&t.Smoke==='Cig')for(const y of [4,6,8,9,10,11]){
  const i=y*24+17
  if(source[i]==='#a2b5da')active[i]=false
 }
 // The portrait shows the Spartan plume in profile. Remove it before
 // cleaning the outline so the exposed helmet rim borrows gold, not red.
 const spartan=!cl&&t['Hat/Helmet']==='Spartan Helmet'
 if(spartan)for(let i=0;i<12*24;i++){
  if(spartanReds.includes(source[i]))active[i]=false
 }
 const dark=c=>{let v=parseInt(c.slice(1),16);return cl?Math.max(v>>16,v>>8&255,v&255)<=24:v===0}
 // Only remove exterior ink. Sample the adjacent material on the inside
 // of the silhouette without editing eyes, interior seams or facial features.
 for(let i=0;i<576;i++){
  if(!active[i]||!dark(source[i]))continue
  const x=i%24,y=i/24|0,dx=x<12?1:-1
  let dirs=[]
  if(!active[i-dx])dirs.push(dx)
  if(!active[i-24])dirs.push(24)
  if(y<23&&!active[i+24])dirs.push(-24)
  if(!dirs.length)continue
  for(const step of [...dirs,dx,24,-24]){
   let j=i+step
   if(!active[j]||dark(source[j]))continue
   if(t.Smoke==="Cig"&&j>=326&&j<=329)continue
   if(y<17&&step===24&&y>=15)continue
   pix[i]=source[j];break
  }
 }
 // Remove only the residual dark outline next to the pink Balloon cheek.
 const cheek=13*24+15
 if(t.Type==='Balloon'&&source[cheek]==='#2e071c'&&source[cheek-1]==='#ff009f')
  pix[cheek]=source[cheek-1]
 // #3648 has no garment pixels below the head. The two scalloped corners
 // have no light neighbor for the ordinary edge sampler. Keep the eyes.
 const floatingHead=!cl&&t.Type==='Ghost'&&!active.slice(17*24).some(Boolean)
 if(floatingHead)for(let i=0;i<active.length;i++){
  if(active[i]&&pix[i]==='#000000'&&(!active[i-1]||!active[i+1]||!active[i-24]||!active[i+24]))
   pix[i]=i%24<=8?'#e4e4e4':'#ffffff'
 }
 return {active,pix,held,spartan,floatingHead}
}
const spartanReds=['#c40000','#9f0000','#9b0f17']
function spartanCrest(fill){
 // Two center columns straddle x=0. Follow the crown from the brow
 // (+z) to the back (-z), then drop behind the shell at the nape.
 const [red,shadow,tail]=spartanReds
 const profile=[38,39,39,39,39,39,39,38,38,37,35]
 for(const [i,top] of profile.entries()){
  const z=4-i,base=z>=-4?36:z===-5?31:30
  for(let y=base;y<=top;y++){
   const color=y<36?tail:y===36||i%2?shadow:red
   for(const x of [-1,0])fill(5,x,y,z,z,color)
  }
 }
}
function equip(name,source,fill){
 const block=(x,y,z,w,h,d,c)=>{for(let j=0;j<h;j++)for(let i=0;i<w;i++)fill(4,x+i,y+j,z,z+d-1,c)}
 const glove='#242536',leather='#74462d',gold='#efb44c',silver='#cfd9ee'
 // Closed fist, thumb and fingers wrap around the item.
 block(5,10,1,3,3,3,glove)
 block(6,11,3,2,2,2,'#39394a')
 if(name.startsWith('Potion')){
  const liquid=source[21*24+20]
  block(7,11,3,3,1,3,'#8aafc9')
  block(6,12,2,5,3,5,liquid)
  block(7,15,3,3,1,3,'#b3dfea')
  block(8,16,4,1,2,1,'#daf5f6')
  block(7,17,3,3,1,3,'#93bcd6')
  block(8,18,4,1,1,1,'#cb8743')
  block(7,13,7,1,2,1,'#eeffff')
  block(9,12,7,1,1,1,tint(liquid,.68))
  block(6,11,5,2,2,1,glove)
 }else if(name==='Scythe'){
  block(7,5,3,1,23,1,leather)
  block(7,8,3,1,6,1,'#50312b')
  block(7,26,3,2,2,1,gold)
  for(let x=0;x<6;x++)block(9+x,25-Math.floor(x*x/7),3,1,x<4?3:2,1,x<3?'#959fb7':silver)
  block(14,20,3,1,3,1,silver)
 }else{
  const blade=source[12*24+21]
  block(7,8,3,1,7,1,leather)
  block(7,8,3,1,1,1,gold)
  block(5,14,3,6,1,2,gold)
  block(7,14,5,2,1,1,blade)
  for(let i=0;i<15;i++){
   let x=7+Math.floor(i/5)
   block(x,15+i,3,2,1,2,blade)
   block(x,15+i,5,1,1,1,tint(blade,1.27))
   block(x+1,15+i,5,1,1,1,tint(blade,.78))
  }
  block(10,30,3,1,2,2,blade)
 }
}

// Reconstruct the cropped pixel jersey numerals as compact 3x5 glyphs.
const jerseys={
 'BBall - Nique':['21','#bf0b1a','#f2c400'],'BBall - Legend':['33','#006813','#ffffff'],
 'BBall - King':['23','#760c02','#c0ac70'],'BBall - Doctor':['6','#022e9c','#ffffff'],
 'BBall - Mamba':['8','#491490','#ffffff'],
 'Football - Det':['20','#0f81d4','#ffffff'],'Football - Sweetness':['34','#012052','#ffffff'],
 'Football - Broadway J':['12','#007419','#ffffff'],'Football - Prime':['21','#970c00','#ffffff'],
 'Football - Ice Bowl':['15','#005114','#ffffff'],'Football - Cle':['32','#5d300a','#ffffff'],
 'Football - Johnny Football':['19','#00187b','#ffffff']
};
const numerals={0:['111','101','101','101','111'],1:['010','110','010','010','111'],2:['111','001','111','100','111'],3:['111','001','111','001','111'],4:['101','101','111','001','001'],5:['111','100','111','001','111'],6:['111','100','111','101','111'],7:['111','001','010','010','010'],8:['111','101','111','101','111'],9:['111','101','111','001','111']};
const longHair={'Long Black':'#171616','Long Blonde':'#ffce00','Long Ginger':'#ff7c00','Long Pink':'#ff37ff','Dreads Long':'#171616'};
function jerseyNumber(parts,fill,jersey,custom){
 const [number,base,ink]=jersey,cloth=custom||base;
 // Restore a continuous fabric panel. Both surfaces are embedded in the shirt.
 for(let x=-4;x<4;x++)for(let y=11;y<=21;y++)fill(0,x,y,-3,3,y===11?tint(cloth,.78):cloth);
 const width=number.length*4-1,start=-Math.floor(width/2);
 for(let i=0;i<number.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++){
  if(numerals[number[i]][row][col]!=='1')continue;
  const x=start+i*4+col,y=20-row;
  fill(0,x,y,3,3,ink);fill(0,-x-1,y,-3,-3,ink);
 }
}
// Raised hood fabrics sampled from the original garment swatches.
function hoodFabric(t,custom){
 if(t['Shirt/Jacket']==='Hoodie')return custom||'#4b4646'
 const name=t.Cloak
 if(!name||name.startsWith('Hood Down'))return null
 const special={'Chain Mail Hood':'#373b46','Executioner Hood':'#253b3b','Dark Enlightened':'#171d1f','Young Enlightened':'#1f2e1e','Enlightened Slate':'#23282a','Enlightened Master':'#283c2e','Sorceress Cloak Grey':'#3f1c27','Archer Cloak Grey':'#21212d','Olive Cloak':'#27251f'}
 return custom||special[name]||({Grey:'#21212a',Blue:'#121831',Olive:'#14251b',Brown:'#211d17'})[name.match(/Grey|Blue|Olive|Brown/)?.[0]]||null
}
// Only the collar, lining and raised hood share the head mesh with the face.
// Match garment swatches by trait so skin, hair, eyes and hats keep their colors.
const collarSwatches={
 'Faux Fur':'a1712e 8f5e23 a5793f','Faux Shearling':'987953 695438 a3855f',
 'Faux Diplomat':'efaac6 ffc3e0','Burrr Scarf':'9b7d34 9e8039 b49957 a98e4f 850000',
 'Turtleneck White':'fff9e3 f4eed9','Turtleneck Black':'272727 2b2b2b 2f2f2f',
 'French Navy Sweater':'101b55 0d1645','Hef Robe':'2e2e2e','Work Jacket':'3d2400',
 'Cobra Top':'ecb100','Dojo Top':'850000','Scrubs':'a52c67','Dress Shirt Blue':'001119',
 'Spartan Armor':'b10000 c40000','Royal Red':'ff001d ff0000','Royal Purple':'e400ff c900ff',
 Superhero:'ff001d ff0000',Blue:'001c87',Checkered:'3c022e',Purple:'400d51',
 Varsity:'ffffff',BBall:'052680 640903 00410e 330d62 39106e bf0b1a',
 Football:'ffffff d1d1d1 005114 00187b e8e8e8'
}
const hoodSwatches={
 Grey:'21212a 1a1b21 15161b 16171d 21212d 1a1b24 1b1c22 1f1f26 18191e',
 Blue:'121831 0f1327 0e0f20 11172c 0e1123',Olive:'14251b 0f1c14 0b110f 0c1410 27251f',
 Brown:'211d17 191612 0e0d0b 12100d',
 'Young Enlightened':'0f170f 0c110c 172518 1f2e1e',
 'Dark Enlightened':'131617 111417 171d1f 151819 0d0e10 0e1011 111415 010204',
 'Enlightened Master':'16150d 10100a 232215 2c2a1b 283c2e',
 'Enlightened Slate':'101314 1c1f22 23282a 0c0d0f',
 'Executioner Hood':'141414 292929 212121 0f0f0f 253b3b',
 'Chain Mail Hood':'111417 21252e 2f323c 262832 13171b 2a2e38 292c37 161a1f 1f2229 161c22 171d23 30343f 313743 232932 292c35 15191e 323843 2d3039 303641 282e37 16191e 20232c 2c303d 373b46 343740 2c303b 363b47 323844 3a3f4c 050609 21272d 21252a 191c1f 0d0e11 1c2025 181b21'
}
function outfitDye(t,custom){
 const shirt=t['Shirt/Jacket'],cloak=t.Cloak||''
 const group=shirt?.match(/^(Varsity|BBall|Football) /)?.[1]||shirt
 const collar=new Set([group,t.Tie,t.Cape,t['Vest/Armor']].flatMap(k=>collarSwatches[k]?.split(' ')||[]))
 const hood=new Set((hoodSwatches[cloak.match(/Grey|Blue|Olive|Brown/)?.[0]||cloak]||'').split(' '))
 if(shirt==='Hoodie')hood.add('4b4646')
 if(cloak.startsWith('Wizard '))for(const c of ['554f3d','676049','575240','474233','827a5f'])hood.add(c)
 const ninja={Midnight:['272727','2f2f2f'],Crimson:['960000','ae0000'],Snow:['cfcfcf','e8e8e8','ffffff']}[t['Ninja Outfit']]
 const cache=new Map()
 function tone(c){
  if(!cache.has(c)){
   // Preserve checks, seams and highlights using only the selected hue.
   const n=parseInt(c.slice(1),16),luma=(n>>16)*.299+(n>>8&255)*.587+(n&255)*.114
   let value=c==='#000000' ? .29 : .57+.43*luma/255
   if(t.Tie&&['#3c022e','#001c87','#400d51'].includes(c))value=.33
   if(t.Tie&&['#76004c','#002cd4','#6c0195'].includes(c))value=.56
   cache.set(c,tint(custom,value))
  }
  return cache.get(c)
 }
 function upper(c,row,x){
  const v=c.slice(1)
  if(hood.has(v))return true
  if(row>=15&&collar.has(v))return true
  return ninja&&ninja.includes(v)&&(row>=8||!t['Hat/Helmet'])&&!(row===10&&x>=-3&&x<=3)
 }
 return {tone,upper}
}
const bodySkin={'Human Latte':'#c9a56d','Human Boba':'#e6b7b8','Human Pumpkin Spice':'#c48153','Human Mocha':'#8e6432','Human Coffee':'#75480f','Human Invisible':'#bcd2fc',Frog:'#008100',Bot:'#bbc4c6',Crocodile:'#69b847'}
function build(t,source,custom,cap=false){
 const parts=[0,11,11,20,20,25].map(y=>({y,cells:new Map()}))
 let gear=false
 function fill(part,x,y,back,front,c,side=c){
  let cells=parts[part].cells
  for(let z=back;z<=front;z++)cells.set((x+24)*4096+y*64+z+24,[x,y,z,z===front?c:side,gear])
 }
 const cl='Power/Strength' in t,ghost=t.Type==='Ghost',balloon=!cl&&t.Type==='Balloon',snowman=!cl&&t.Type==='Snowman',hair=!hoodFabric(t,custom)&&!cl&&!balloon&&longHair[t.Hair],jersey=!cl&&!balloon&&!snowman&&jerseys[t['Shirt/Jacket']],ink='#151620',shoe=cl||ghost?ink:'#f8f8ff',legs=cl||ghost?'#302e3c':'#375588'
 const {active,pix,held,spartan,floatingHead}=surface(t,source)
 if(floatingHead){
  parts[5].floatingHead=true
  for(let i=0;i<active.length;i++){
   if(!active[i])continue
   const x=i%24-12,y=41-Math.floor(i/24)
   const inset=Math.max(0,Math.abs(x+.5)-2.5,y-34)
   fill(5,x,y,-4+inset,4,pix[i],x<=-4?'#e4e4e4':'#ffffff')
  }
  return parts
 }
 const dye=custom&&outfitDye(t,custom)
 const skinColors={'Human Latte':'#c9a56d','Human Boba':'#e6b7b8','Human Pumpkin Spice':'#c48153','Human Mocha':'#8e6432','Human Coffee':'#75480f','Human Invisible':'#bcd2fc'};
 const skin=skinColors[t.Type]||at(-3,11)||'#ae7953';
 function at(x,y){let i=y*24+x+12;return active[i]?pix[i]:null}
 function fabric(x){
  let c=at(x,23)||at(x,22)||at(x<0?-3:2,23)||ink
  return custom||(jersey&&Math.abs(x+.5)<4?jersey[1]:c)
 }
 // The collar belongs to the head mesh, while the tail crosses the waist.
 // Keep neckwear on the front surface regardless of its color or pattern.
 const dress=t.Tie&&(custom||({'Dress Shirt White':'#ffffff','Dress Shirt Blue':'#73e7ff','Dress Shirt Pink':'#ffb1e7'})[t['Shirt/Jacket']]||at(-3,23)||ink)
 const royal=t.Cape==='Royal Red'?['#ff001d','#d60008','#ab0000']:t.Cape==='Royal Purple'?['#e400ff','#c900ff','#750099']:null
 const hood=hoodFabric(t,custom)
 const crown=t['Hat/Helmet']==='Crown'
 for(let i=0;i<576;i++){
  if(!active[i])continue
  const x=i%24-12,row=Math.floor(i/24),y=41-row,d=Math.abs(x+.5)
  if((balloon||snowman)&&row>=17)continue
  if(!cl&&!hair&&t['Facial Hair']&&row===16&&d>=3.5&&source[i]==='#000000')continue
  // Shirt outlines one row above a Ghost's shoulders are not part of its head.
  if(ghost && row===16 && source[i]==='#000000' && !active[i-24])continue
  const head=row<17,arm=row>=19&&d>4,part=head?5:arm?(x<0?2:4):0
  let c=pix[i],front=head?4:3,back=head?-4:-3,side=c
  if(head){
   if(ghost && (row===14||row===13&&d>=4) && c==='#000000') c=side=x<0?'#e4e4e4':'#ffffff'
   if(c==='#000000'&&row>=9&&row<16&&d>=4&&!cl&&!ghost)side=at(x-Math.sign(x),row)||c
   let edge=d>5||row<3
   if(edge){back=-2;front=3}
   if(d>7){back=-1;front=1}
   if(row>=8&&row<=12&&d<4.5&&(t.Glasses||t.Eyewear))front=5
   if(row>=12&&row<=16&&t['Facial Hair'])front=5
   if(crown&&row<=7){back=-5;front=5;side=row<5?'#fff100':'#ffcd00'}
   if(row<8&&t['Hat/Helmet']?.includes('Cap')){back=-5;front=5}
   if(row>=9&&row<=14&&d<4&&at(-4,row))side=at(-4,row)
   if(ghost&&row===14)side=c
   // Facial hair belongs on the front, not on the nape.
   if(!cl&&!hair&&t['Facial Hair']&&row>=12&&row<=16)side=skin;
   if(hair&&row>=8&&row<=16&&d>=3.5){side=hair}
   if(hair&&row>=8&&row<=16&&d<3.5)side=skin;
  }else{
   if(arm)back=-2
   if(c==='#000000'&&d>3)side=at(x-Math.sign(x),row)||c
   if(t.Chain&&/^#ff[cdfe]/.test(c))front++
  }
  // Lock portrait details to one front plane. Wrap fabric around the nape and shoulders.
  if(hood){
   if(head)front=4
   if(head||!cl||row<19)side=hood
  }
  if(snowman&&!hood&&row>=8&&row<15&&d<4)side="#f5f7fb"
  // Frog facial pixels belong only on the front. Leave caps and hoods intact.
  if(t.Type==='Frog'&&!hood&&head&&row>=9&&row<=15&&d<=5)
   side=row===15?'#006306':'#008100'
  // Royal clasps are portrait artwork, independent of Chain metadata.
  if(royal&&row>=19&&row<=21&&Math.abs(x)<=1)side=custom||at(-3,23)||royal[1]
  if(dress&&(row===16||row>16&&d<3))side=dress
  if(t.Smoke==="Cig"&&side==="#e91a29")side=at(x,12)||ink
  if(!cl&&t.Smoke==='Cig'&&row===13&&x>=2&&x<=5){
   // Restore the cheek behind the stem. Leave empty space beyond its edge.
   if(x>=4&&!active[i+24]&&!active[i-24])continue
   if(x===5&&!active[i+24])continue
   c=side=hood||longHair[t.Hair]||at(Math.min(x,3),12)||at(2,14)||ink
  }
  // The original right edge borrows cheek pixels and a beard can change
  // the depth. Keep both metal walls flush, with artwork on the front only.
  if(spartan&&row>=6&&row<=15){
   front=4
   side='#fdc300'
   if(d>=(row===6||row===15?3.5:4.5))c=side
  }else if(dye){
   if(!head){
    const skin=c===bodySkin[t.Type]&&!t['Ninja Outfit']
    const jewelry=(t.Chain||royal)&&d<4&&['#fff500','#ffda00','#f6da0c','#fce85f','#f9cf1d'].includes(c)
    if(!skin&&!jewelry)c=dye.tone(c)
    side=hood||dress||(skin||jewelry?custom:c)
   }else if(dye.upper(c,row,x)){
    c=dye.tone(c)
    side=hood||dress||c
   }else if(dye.upper(side,row,x))side=dye.tone(side)
  }
  fill(part,x,y,back,front,c,side)
  if(hair&&head&&row>=8&&row<=16){
   // Actual hair volume on right, left and back; face pixels remain unaltered.
   const depth=back;
   if(d>=3.5)fill(5,x,y,depth,front-1,hair);
   if(d<=5.5)fill(5,x,y,depth-1,depth,hair);
  }
 }
 if(hair){
  for(let row=8;row<=16;row++){
   const y=41-row;
   for(const x of [-5,4])fill(5,x,y,-3,2,hair);
  }
 }
 if(spartan)spartanCrest(fill)
 // Cover the full rear hemisphere, including the forehead above the old row-8 hairline.
 // Keep the portrait plane, accessory faces and any hat or hood intact.
 const rearHair=!cl&&!hood&&!t['Hat/Helmet']&&longHair[t.Hair]
 if(rearHair){
  for(const cell of parts[5].cells.values()){
   if(cell[2]<=0)cell[3]=rearHair
  }
 }
 // Project the accessory artwork onto the front only. Backing color is
 // also used on exposed side faces by the preview and mesh exporter.
 const gaming=t.Headphones==='Gaming Headset',vr=/^VR (Red|Blue)$/.test(t.Glasses)
 if(!cl&&(gaming||vr)){
  const cells=parts[5].cells,fronts=new Map()
  const base=hood||rearHair||(t.Hair?'#171616':t.Type==='Snowman'?'#f5f7fb':t.Type==='Bot'?'#bbc4c6':t.Type==='Frog'?'#008100':({'Human Latte':'#c9a56d','Human Boba':'#e6b7b8','Human Pumpkin Spice':'#c48153','Human Mocha':'#8e6432','Human Coffee':'#75480f','Human Invisible':'#bcd2fc'})[t.Type]||at(0,12)||'#c9a56d')
  for(const v of cells.values()){
   const key=v[0]*64+v[1]
   fronts.set(key,Math.max(fronts.get(key)??-99,v[2]))
  }
  for(const v of cells.values()){
   const [x,y,z,c]=v,row=41-y,d=Math.abs(x+.5),face=z===fronts.get(x*64+y)
   const strap=vr&&(row===9||row===10)
   const backing=strap?'#141417':base
   if(strap||vr&&(row===8||row===11)&&d<=5||gaming&&row>=3&&row<=15){
    if(face)v[5]=backing
    else v[3]=backing
   }
  }
 }
 // Keep the face on the portrait plane, including when viewed under the chin.
 // The head turns independently from the shirt, so seal both sides of that seam.
 const locks=!cl&&longHair[t.Hair]
 if(locks){
  const coat=hood||locks,depth=new Map()
  for(const [x,y,z] of parts[5].cells.values())depth.set(x*64+y,Math.max(depth.get(x*64+y)??-99,z))
  for(const v of parts[5].cells.values()){
   const [x,y,z]=v
   if(t['Hat/Helmet']&&y>=33||vr&&(y===31||y===32))continue
   if(z===depth.get(x*64+y))v[5]=coat
   else v[3]=coat
  }
  for(const v of parts[0].cells.values()){
   if(v[1]!==24||Math.abs(v[0])>2)continue
   if(v[2]>=3)v[5]=coat
   else if(v[2]>0)v[3]=coat
  }
 }
 if(!cl&&t.Smoke==='Cig'){
  // A short connected stem angled away from the lips, with a single ember.
  for(let x=2;x<=4;x++)fill(5,x,28,x+3,Math.min(7,x+4),'#f9fafa')
  fill(5,5,28,7,8,'#e91a29','#b62820')
  parts[5].ember=[5.5,29,8.5]
 }
 if(balloon){
  // Only the original balloon and its one-voxel-thick trailing string.
  let previousX=0;
  for(let row=17;row<24;row++){
   const coords=[];for(let x=-8;x<=7;x++)if(active[row*24+x+12])coords.push(x);
   const x=coords.length?coords[Math.floor(coords.length/2)]:previousX;
   const top=24-(row-17)*2;
   for(let y=top;y>=top-1;y--)fill(5,x,y,0,0,'#f5f5f5');
   for(let q=Math.min(x,previousX);q<=Math.max(x,previousX);q++)fill(5,q,top,0,0,'#f5f5f5');
   previousX=x;
  }
  return parts;
 }
 if(snowman){snowBody(t,at,fill,custom);finishBack();return parts}
 if(ghost&&cap){
  for(let y=34;y<=39;y++)for(let x=-6;x<6;x++){
   if(y>=38&&Math.abs(x+.5)>4)continue
   fill(5,x,y,y===34?-10:-5,5,y===34&&Math.abs(x+.5)<3?'#454754':'#21212a')
  }
 }
 for(let x=-4;x<4;x++){
  const c=hood&&!cl?hood:fabric(x)
  for(let y=11;y<18;y++){
   let front=y===11?tint(c,.62):c
   // Continue the dyed tie below the cropped portrait, on the front only.
   if(dye&&dress&&(x===0||x===1)){
    const row=t.Tie==='Checkered'&&y%2?22:23
    front=dye.tone(at(x,row)||c)
   }
   fill(0,x,y,-3,3,front,dress||undefined)
  }
  const leg=x<0?1:3
  for(let y=0;y<11;y++)fill(leg,x,y,-2,y<3?4:2,y===0?(ghost?fabric(-3):'#999ba6'):y<3?shoe:y===3||x===0?tint(legs,.72):legs)
 }
 for(let s of [-1,1])for(let k=0;k<3;k++){
  const x=s<0?-5-k:4+k,arm=s<0?2:4,c=fabric(x)==="#000000"?fabric(x-s):fabric(x)
  const hand=ghost||cl?ink:spartan?bodySkin[t.Type]:at(-3,12)||'#ae7953'
  for(let y=10;y<18;y++)fill(arm,x,y,-2,2,y<13?hand:y===13?tint(c,.7):c)
 }
 if(jersey)jerseyNumber(parts,fill,jersey,custom);
 finishBack()
 function finishBack(){
  if(cl)return
  const shirt=t['Shirt/Jacket'],pendant=t.Chain==='Medallion',frog=t.Type==='Frog'
  if(!royal&&!pendant&&(!shirt||snowman||(!frog&&/^(Football|BBall)/.test(shirt))))return
  // Estimate the fabric from the lower outer panels, excluding center plackets and jewelry.
  const votes=new Map()
  for(let row of [23,22,21])for(let x of [-3,2,-4,3,-2,1]){
   const c=at(x,row)
   if(!c||['#000000','#fff500','#ffda00'].includes(c))continue
   votes.set(c,(votes.get(c)||0)+1)
  }
  const panel=dress||custom||hood||[...votes].sort((a,b)=>b[1]-a[1])[0]?.[0]||ink
  if(/Flannel$/i.test(shirt||'')&&!t.Tie&&!t.Cape){
   // Use four alternating plaid swatches from the original garment's outer
   // columns. The center placket, skin, and the legacy black arm seam are
   // front artwork, not fabric colors. Preserve the check under custom dyes.
   const swatch=(u,y)=>{
    const row=20+((23-y)%4+4)%4, x=-4+((u%4)+4)%4;
    const c=at(x,row),fallback=at(-2,row)||at(2,row);
    const base=c&&c!=='#000000'&&c!==skin?c:fallback&&fallback!=='#000000'&&fallback!==skin?fallback:panel;
    return dye?dye.tone(base):base;
   };
   for(const part of [0,2,4])for(const cell of parts[part].cells.values()){
    const [x,y,z,c,held]=cell;
    if(held||y>(part===0?24:22)||y<(part===0?11:13))continue;
    // Wrap rear and side faces, and continue the cropped front below row 23.
    // Keep the face, original collar, decorative placket, and hands intact.
    const front=z===(part===0?3:y<18?2:3);
    if(front&&y>=18)continue;
    if(front&&part===0&&x===0){cell[3]=dye?dye.tone('#000000'):'#252220';continue}
    const u=z<=0?x:z+x;
    cell[3]=swatch(u,y);
    if(cell.length>5)cell[5]=cell[3];
   }
   return
  }
  for(const cell of parts[0].cells.values()){
   const [x,y,z]=cell
   if(y<11||y>24||z>0)continue
   if(snowman&&(!shirt||y>=24))continue
   cell[3]=panel
  }
 }
 // Anchor the mantle to the torso, with a stepped hem and two raised folds.
 if(royal){
  for(let y=10;y<=24;y++)for(let x=-4;x<4;x++){
   const d=Math.floor(Math.abs(x+.5))
   if(y===10&&d===3)continue
   const fold=d===1&&y<22
   const back=-4-(y<18?1:0)-(fold?1:0)
   const c=royal[y===24||fold?0:d===3||y===10||d===0&&y<21?2:1]
   const shade=c===royal[0]?1:(c===royal[1] ? .84 : .65)
   fill(0,x,y,back,-4,custom?tint(custom,shade):c)
  }
 }
 gear=true; if(held)equip(held,source,fill)
 return parts
}
// Keep the portrait head. Wrap the cropped garment around two snowballs.
function snowBody(t,at,fill,custom){
 const shirt=t['Shirt/Jacket'],vest=t['Vest/Armor'],dressed=!!(shirt||vest),cool=shirt==='Cool G Sweater'
 const clean=c=>c&&c!=='#000000'&&c!=='#79a4f9'?c:null
 const sample=(x,row)=>clean(at(x,row))||clean(at(x<0?-3:3,row))||clean(at(2,22))||'#eeeeee'
 const stripe=Array.from({length:8},(_,i)=>sample(i-4,23))
 const yarn=(c)=>custom?tint(custom,.65+parseInt(c.slice(1,3),16)/650):c
 const wood='#784529',snow='#f5f7fb',short=/^Football/.test(shirt)
 function cloth(x,y,z){
  const row=y>=18?41-y:21+(18-y)%3
  if(cool)return yarn(stripe[((Math.abs(x+.5)>Math.abs(z)&&Math.abs(x+.5)>4?z:x)+12)%8])
  if(z>1&&x>=-4&&x<=3&&y>=18)return yarn(sample(x,row))
  if(/Sweater|Fur|Shearling|Robe/.test(shirt)&&z>0&&y<18)return yarn(sample(x<0?-3:3,22))
  return yarn(sample(x<0?-4:3,row))
 }
 for(let y=0;y<=24;y++){
  const base=9*Math.sqrt(Math.max(0,1-((y-6)/7.4)**2))
  const chest=7.6*Math.sqrt(Math.max(0,1-((y-17)/8.4)**2))
  const covered=dressed&&y>=11&&y<=23
  const r=Math.max(base,chest,covered&&y<=13?6.6:0)+(covered?.45:0)
  for(let x=-10;x<10;x++)for(let z=-10;z<=10;z++){
   const d=Math.hypot(x+.5,z)
   if(d>r)continue
   let c=covered?cloth(x,y,z):snow
   if(covered&&y===11)c=tint(c,.72)
   if(y===24||(!dressed&&y===23))c=at(0,15)||'#960000'
   if(!dressed&&y>=12&&y<=22&&z>0&&x>=-4&&x<=3)c=sample(x,Math.min(23,41-y))
   if(!dressed&&z>0&&x>=-1&&x<=0&&[13,14,18,19].includes(y)&&!t.Chain)c='#262633'
   fill(0,x,y,z,z,c)
  }
 }
 // Thin snowman arms fork beyond the cuffs. Each arm rotates as one piece.
 for(const s of [-1,1]){
  const arm=s<0?2:4
  function put(k,y,z,c){fill(arm,s<0?-k-1:k,y,z,z,c)}
  for(let k=5;k<=14;k++){
   let y=20-Math.floor((k-5)/2)
   const end=short?8:11
   if(shirt&&k<=end){
    const c=yarn(sample(s<0?-6:6,Math.min(23,k+13)))
    for(let dy=-1;dy<=1;dy++)for(let z=-1;z<=1;z++)put(k,y+dy,z,k===end?tint(c,.7):c)
   }else{
    put(k,y,0,wood)
    if(k%2===1)put(k,y+1,0,wood)
   }
  }
  put(13,17,0,wood);put(13,18,0,'#99613c');put(14,15,0,wood);put(15,15,0,'#99613c')
 }
}
if (typeof module !== 'undefined') module.exports = {build};
else globalThis.VoxelEngine = {build};
