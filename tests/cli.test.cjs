// SPDX-License-Identifier: MIT
// No remote requests or real portraits. All outputs are temporary.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const cli = path.resolve(__dirname,'../voxel.cjs');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'voxel-lab-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  function run(args, error, env = process.env) {
    const r = spawnSync(process.execPath,[cli,...args],{cwd:dir,env,encoding:'utf8',timeout:30000});
    assert.ifError(r.error);
    assert.equal(r.status,error ? 1 : 0, r.stderr + r.stdout);
    if (error) assert.match(r.stderr,error);
    assert.ok(!fs.readdirSync(dir).some(file => file.startsWith('.voxel-')));
    return r.stdout;
  }
  const read = name => fs.readFileSync(path.join(dir,name));
  const save = (name, data) => fs.writeFileSync(path.join(dir,name),JSON.stringify(data));
  return {dir,run,read,save};
}

function glb(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
}

test('CLI renders demo GLB and rest-pose VOX and refuses overwrites', t => {
  const { run, read } = setup(t);
  assert.match(run(['--help']),/--authorized/);
  run(['--demo','--motion','wave','--seconds','3','--out','renders/test.glb']);
  const bytes = read('renders/test.glb'), doc = glb(bytes);
  assert.equal(doc.nodes.length,10);
  assert.equal(doc.accessors[doc.animations[0].samplers[0].input].count,73);
  run(['--out','renders/test.glb'],/already exists/);
  assert.deepEqual(read('renders/test.glb'),bytes);
  run(['--color','#ddbb99','--out','bot.vox']);
  const vox = read('bot.vox');
  assert.equal(vox.toString('ascii',0,4),'VOX ');
  assert.equal(vox.readUInt32LE(16),vox.length-20);
});

test('CLI scene, camera and time overrides produce valid distinct PNG frames', t => {
  const { run, save, read } = setup(t);
  save('scene.json',{shots:[{motion:'jump',seconds:1},{motion:'walk',seconds:1}],
    camera:'front', width:120,height:160,fps:8});
  const args = ['--scene','scene.json','--camera','orbit','--size','140x180','--fps','6','--seconds','1'];
  run([...args,'--out','a.png']);
  run([...args,'--frame','5','--out','b.png']);
  run([...args,'--frame','6','--out','c.png'],/frame from 0 to 5/);
  const a = read('a.png');
  assert.equal(a.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(a.readUInt32BE(16),140);
  assert.equal(a.readUInt32BE(20),180);
  assert.ok(!a.equals(read('b.png')));
});

test('CLI handles local inputs for both collections with explicit permission', t => {
  const { run, save, read } = setup(t);
  // A square picture of the workshop robot exercises PNG decoding without collection art.
  run(['--size','120x120','--out','bot.png']);
  for (const collection of ['nakamigos','cloaks']) {
    const cloak = collection === 'cloaks';
    const attributes = [{trait_type:'Type',value:'Demo'}];
    if (cloak) attributes.push({trait_type:'Power/Strength',value:5});
    save('test.json',{name:(cloak ? 'CLOAKS' : 'Nakamigos')+' #0',attributes});
    const args = ['--collection',collection,'--id','0','--png','bot.png','--metadata','test.json',
      '--cap','--motion','walk','--out',collection+'.glb'];
    run(args,/--authorized/);
    run([...args,'--authorized']);
    assert.equal(glb(read(collection+'.glb')).scenes[0].name,collection+'-0');
  }
});

test('CLI rejects invalid selections, unsafe scene fields and unbounded clips', t => {
  const { run, save, dir } = setup(t);
  const args = ['--out','bad.glb'];
  for (const [flags,err] of [
    [['--collection','cloaks','--id','0'],/--authorized/],
    [['--collection','cloaks','--id','20000','--authorized'],/--id/],
    [['--collection','nakamigos','--id','4','--authorized','--png','missing.png'],/--metadata/],
    [['--seconds','61'],/60/], [['--fps','0'],/fps/], [['--motion','fly'],/motion/],
    [['--frame','2'],/PNG/], [['--size','4096x4096'],/megapixels/], [['--camera','bad'],/camera/],
    [['--extra'],/Unknown/], [['--demo','--demo'],/Duplicate/]
  ]) run([...args,...flags],err);
  const shots = [{motion:'walk',seconds:1}];
  for (const scene of [{shots,authorized:true},{shots,script:'untrusted'}, {shots:[{...shots[0],url:'somewhere'}]}]) {
    save('scene.json',scene);
    run([...args,'--scene','scene.json'],/Unknown/);
  }
  run(['--size','101x100','--out','bad.mp4'],/even width/);
  assert.deepEqual(fs.readdirSync(dir),['scene.json']);
});

test('CLI cleans up if FFmpeg is unavailable', t => {
  const {dir,run} = setup(t);
  run(['--size','96x96','--out','absent.mp4'],/FFmpeg/,{...process.env,PATH:dir});
  assert.deepEqual(fs.readdirSync(dir),[]);
});

test('CLI MP4 encodes the expected number of changing frames when libx264 is installed', t => {
  const available = spawnSync('ffmpeg',['-hide_banner','-encoders'],{encoding:'utf8'});
  if (!available.stdout?.includes('libx264 ')) return t.skip('FFmpeg with libx264 is optional.');
  const {dir,run} = setup(t);
  run(['--motion','run','--seconds','1','--fps','6','--size','96x120','--out','clip name.mp4']);
  const decoded = spawnSync('ffmpeg',['-v','error','-i','clip name.mp4','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{cwd:dir});
  assert.equal(decoded.status,0,decoded.stderr.toString());
  const stride = 96*120*3;
  assert.equal(decoded.stdout.length,6*stride);
  assert.ok(!decoded.stdout.subarray(0,stride).equals(decoded.stdout.subarray(-stride)));
});
