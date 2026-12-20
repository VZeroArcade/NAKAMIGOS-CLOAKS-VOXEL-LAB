// SPDX-License-Identifier: MIT
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const K=globalThis.VoxelKit, canvas=$('stage'), ctx=canvas.getContext('2d',{alpha:false});
  const draw=VoxelRender.renderer(canvas.width,canvas.height);
  const saves=[...document.querySelectorAll('[data-save]')];
  const choices=[...document.querySelectorAll('[data-key]')];
  const dyes=[...document.querySelectorAll('.swatch')];
  const name=()=>collection==='nakamigos'?'Nakamigos':'CLOAKS';
  let source=null,actor=K.create(),collection='demo',revision=0,angle=0,dye=null,track;
  let play=!matchMedia('(prefers-reduced-motion: reduce)').matches, time=0, last=0, drag=null, busy=false;
  const recordingType=window.MediaRecorder&&canvas.captureStream&&
    ['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  const allowed=()=>collection==='demo'||(source&&$('allow').checked&&$('export').checked);
  function sync(){
    for(const el of saves)el.disabled=busy||!allowed()||(el.dataset.save==='video'&&!recordingType);
    $('load').disabled=busy||!$('allow').checked;
    $('play').textContent=play?'Ⅱ':'▶';
    $('play').setAttribute('aria-label',play?'Pause':'Play');
  }
  function paint(){
    const frame=draw(actor,K.sample(actor,track,time),time,track.duration,$('camera').value,angle);
    ctx.putImageData(new ImageData(frame,canvas.width,canvas.height),0,0);
    $('clock').value=time.toFixed(1)+' / '+track.duration.toFixed(1);
    $('scrub').value=Math.round(1000*time/track.duration);
  }
  function tick(ms){
    if(play&&ms-last>=1000/30){
      time=(time+Math.min(.12,(ms-last)/1000))%track.duration; last=ms;paint();
    }
    requestAnimationFrame(tick);
  }
  function updateTrack(){
    time=0;track=K.timeline([{motion:$('action').value,seconds:Number($('seconds').value)}]);
    $('status').textContent='';paint();sync();
  }
  function build(){
    actor=K.create(source,{color:dye,cap:$('cap').checked});
    $('name').textContent=source?name()+' #'+source.id:'Workshop Bot';
    $('info').textContent=source?source.traits.Type:'Original demo';
    $('colors').hidden=actor.floating;
    $('hat').hidden=actor.type!=='Ghost'||actor.floating;
    dyes.forEach(el=>el.setAttribute('aria-pressed',String((el.dataset.dye||null)===dye)));
    paint();
  }
  function invalidate(){
    revision++;source=null;dye=null;angle=0;
    $('export').checked=$('cap').checked=false;
    $('traits').hidden=$('permission').hidden=true;
    $('traits').querySelector('dl').replaceChildren();
    $('error').textContent=$('status').textContent='';
    $('load').textContent='Load character';
    $('network').textContent=$('local').open?'Both files stay in this browser.':'Loads this ID from a community archive on GitHub. No wallet connection.';
    build();sync();
  }
  choices.forEach(el=>el.onclick=()=>{
    collection=el.dataset.key;
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
    $('tip').hidden=collection!=='demo';$('holder').hidden=collection==='demo';
    $('terms').href='https://nakamigos.io/#'+(collection==='cloaks'?'cloaks-licenseterms':'licenseterms');
    $('allow').checked=false;$('token').value=$('picture').value=$('metadata').value='';
    $('local').open=false;invalidate();
  });
  for(const el of [$('token'),$('picture'),$('metadata')])el.oninput=()=>{$('allow').checked=false;invalidate()};
  $('local').ontoggle=invalidate;
  $('allow').onchange=invalidate;$('export').onchange=sync;
  $('holder').onsubmit=async e=>{
    e.preventDefault();if(!$('allow').checked||busy)return;
    invalidate();
    const raw=$('token').value, id=Number(raw), v=revision;
    if(!/^\d{1,5}$/.test(raw)||id>19999){$('error').textContent='Enter an ID from 0 to 19999.';return}
    $('load').disabled=true;$('load').textContent='Loading…';
    try {
      let record;
      if($('local').open){
        const png=$('picture').files[0],metadata=$('metadata').files[0];
        if(!png||!metadata||png.size>4194304||metadata.size>65536)throw Error('Select a PNG up to 4 MiB and metadata up to 64 KiB.');
        record=await VoxelSource.decode(collection,id,JSON.parse(await metadata.text()),new Uint8Array(await png.arrayBuffer()),{authorized:true});
      }else record=await VoxelSource.load(collection,id,{authorized:true});
      if(revision!==v)return;
      source=record;build();
      $('permit').textContent='I have the right to export and use '+name()+' #'+id+' for my project.';
      $('permission').hidden=$('traits').hidden=false;
      const dl=$('traits').querySelector('dl');
      for(const [k,val] of Object.entries(source.traits)){
        const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=val;dl.append(dt,dd);
      }
      $('network').textContent='Loaded '+name()+' #'+id+'. Review the character before exporting.';
    }catch(err){if(v===revision){source=null;build();$('error').textContent=err.message}}
    finally{if(v===revision){$('load').textContent='Load character';sync()}}
  };
  dyes.forEach(el=>el.onclick=()=>{dye=el.dataset.dye||null;build()});
  $('cap').onchange=build;
  $('action').onchange=$('seconds').onchange=updateTrack;
  $('camera').onchange=$('reset').onclick=()=>{angle=0;paint()};
  $('play').onclick=()=>{play=!play;last=performance.now();sync()};
  $('scrub').oninput=()=>{play=false;time=track.duration*Number($('scrub').value)/1000;paint();sync()};
  canvas.onpointerdown=e=>{if(!busy){drag=e.clientX;canvas.setPointerCapture(e.pointerId)}};
  canvas.onpointermove=e=>{if(drag!==null&&!busy){angle+=(e.clientX-drag)*.016;drag=e.clientX;paint()}};
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onkeydown=e=>{if(!busy&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();angle+=e.key==='ArrowLeft'?-.18:.18;paint()}};
  function video(){
    const stream=canvas.captureStream(30);
    return new Promise((resolve,reject)=>{
      const parts=[];
      let rec,timer;
      const close=()=>{clearTimeout(timer);stream.getTracks().forEach(t=>t.stop())};
      try{
        rec=new MediaRecorder(stream,{mimeType:recordingType,videoBitsPerSecond:5500000});
        rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
        rec.onerror=()=>{close();reject(Error('Recording failed. Use the local MP4 command.'))};
        rec.onstop=()=>{close();resolve(new Blob(parts,{type:recordingType.split(';')[0]}))};
        time=0;paint();rec.start();last=performance.now();play=true;
        timer=setTimeout(()=>{if(rec.state!=='inactive')rec.stop()},track.duration*1000);
      }catch(err){close();reject(err)}
    });
  }
  for(const el of saves)el.onclick=async e=>{
    if(!e.isTrusted||busy||!allowed())return;
    const rev=revision, mode=el.dataset.save, initial=play;
    const controls=[...document.querySelectorAll('main input,main button, main select, #prompt')].filter(b=>!b.disabled);
    busy=true;controls.forEach(b=>b.disabled=true);
    $('status').textContent=mode==='video'?'Recording… Keep this tab in view.':'Preparing file…';
    try{
      let blob,ext=mode;
      if(mode==='glb')blob=new Blob([K.animated(actor,track)],{type:'model/gltf-binary'});
      if(mode==='vox')blob=new Blob([K.vox(actor.model)],{type:'application/octet-stream'});
      if(mode==='png')blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(mode==='video'){blob=await video();ext=blob.type==='video/mp4'?'mp4':'webm'}
      if(!blob||blob.size<32||rev!==revision||!allowed())throw Error('Save stopped. Review your character and try again.');
      const a=document.createElement('a');
      a.download=actor.name.replaceAll(' ','-')+'-'+$('action').value+'.'+ext;
      const url=URL.createObjectURL(blob);a.href=url;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      $('status').textContent='Download requested for '+a.download;
    }catch(err){$('status').textContent=err.message}
    finally{play=initial;busy=false;controls.forEach(b=>b.disabled=false);sync()}
  };
  $('prompt').onclick=()=>{
    const cast=source?name()+' #'+source.id:'the offline Workshop Bot';
    const extras=[dye?'Use outfit color '+dye+'.':'',$('cap').checked?'Keep the backward cap.':''].filter(Boolean).join(' ');
    $('text').value='Use https://github.com/VZeroArcade/NAKAMIGOS-CLOAKS-VOXEL-LAB and read AGENTS.md. Animate '+cast+' with the '+$('action').value+' motion for '+track.duration+' seconds. Use the '+$('camera').value+' camera. '+(extras?extras+' ':'')+(source?'Confirm my rights before loading the ID. ':'')+'Show me a preview frame, then export an animated GLB and a vertical 1080×1920 MP4 locally. Keep the files private.';
    $('copy').textContent='Copy prompt';$('guide').showModal();
  };
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText($('text').value);$('copy').textContent='Copied'}
    catch{$('text').focus();$('text').select();$('copy').textContent='Select Copy'}
  };
  $('close').onclick=()=>$('guide').close();
  if(!recordingType)document.querySelector('[data-save=video]').textContent='Video via CLI';
  window.addEventListener('pageshow',e=>{if(e.persisted){$('allow').checked=false;invalidate()}});
  updateTrack();requestAnimationFrame(tick);
})();
