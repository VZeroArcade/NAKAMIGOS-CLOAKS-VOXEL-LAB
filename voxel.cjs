#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { deflateSync } = require('node:zlib');
const kit = require('./src/kit.js');
const source = require('./src/source.js');

const help = `Voxel Lab • Node.js 20+
  node voxel.cjs --demo --motion wave --seconds 3 --out renders/demo.glb
  node voxel.cjs --scene examples/showcase.json --out renders/showcase.mp4

Character
  --demo                         Workshop Bot, offline (default)
  --collection nakamigos|cloaks  Use with --id 0..19999 and --authorized
  --authorized                   Confirm you hold the token or have permission
                                 for this use. The kit does not verify ownership.
  --png FILE --metadata FILE     Use both for offline import. Otherwise a selected
                                 ID requests one portrait and record from GitHub.
  --color '#rrggbb'              Custom clothing or robot color
  --cap                          Add a cap to a supported collection character

Animation
  --motion NAME                  Default disco. Options include
                                 ${kit.motions.join(', ')}
  --seconds SECONDS              Duration from 0.25 to 60 (default 4)
  --scene FILE                   Local JSON with shots [{motion, seconds}, ...]
                                 and optional fps, camera, width and height.
                                 Flags take precedence. Motion replaces all
                                 motions. Seconds rescales the whole timeline.
  --fps N                        1 to 60 (default 24)
  --camera hero|orbit|front      PNG and MP4 camera (default hero)
  --size WIDTHxHEIGHT            PNG and MP4 dimensions (default 720x900)
                                 64 to 4096 per side, up to 9 megapixels.
                                 Use even sizes for MP4.
  --frame N                      Zero-based PNG frame (default 0)
  --out FILE                     Required. Choose a new .glb (animated), .vox
                                 (rest pose), .png (still) or .mp4 (H.264).
                                 Only MP4 needs FFmpeg with libx264 on PATH.
  --help                         Show this guide`;

function read(file, max) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > max) throw Error('Expected a regular file up to ' + max + ' bytes: ' + file);
  return fs.readFileSync(file);
}

function json(file) {
  const bytes = read(file, 64 * 1024);
  try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw Error('Invalid JSON in ' + file); }
}

function fields(obj, keys, title) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Expected a ' + title + ' object.');
  for (const key of Object.keys(obj)) {
    if (!keys.includes(key)) throw Error('Unknown ' + title + ' field ' + key);
  }
}

function number(value, flag) {
  if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(value)) throw Error('Invalid --' + flag);
  return Number(value);
}

function options(args) {
  const options = Object.create(null);
  for (const key of ['demo','authorized','cap','help']) options[key] = {type: 'boolean'};
  for (const key of ['collection','id','png','metadata','color','motion','seconds','scene','fps','size','camera','frame','out']) {
    options[key] = {type: 'string'};
  }
  const { values: a, tokens } = parseArgs({args, options, tokens: true});
  const seen = new Set();
  for (const { name } of tokens) {
    if (seen.has(name)) throw Error('Duplicate option --' + name);
    seen.add(name);
  }
  if (a.help || !args.length) return null;
  if (!a.out) throw Error('Specify a new file with --out.');
  const ext = path.extname(a.out).toLowerCase();
  if (!['.glb','.vox','.png','.mp4'].includes(ext)) throw Error('Choose .glb, .vox, .png or .mp4 output.');
  if (fs.existsSync(a.out)) throw Error('Output already exists. Choose a new file.');
  if (a.collection !== undefined || a.id !== undefined || a.png !== undefined || a.metadata !== undefined) {
    if (a.demo) throw Error('Use --demo or a collection character separately.');
    if (!['nakamigos','cloaks'].includes(a.collection)) throw Error('Choose --collection nakamigos or cloaks.');
    if (!/^\d{1,5}$/.test(a.id) || Number(a.id) > 19999) throw Error('Choose an --id from 0 to 19999.');
    a.id = Number(a.id);
    if (!a.authorized) throw Error('Use --authorized only if you hold the token or have permission for this use.');
    if (a.png !== undefined || a.metadata !== undefined) {
      if (!a.png || !a.metadata) throw Error('Offline import needs both --png and --metadata.');
    }
  } else if (a.cap) throw Error('The Workshop Bot has an antenna. Use --cap with a collection character.');
  if (a.color !== undefined && !/^#[0-9a-f]{6}$/i.test(a.color)) throw Error("Use --color '#rrggbb'.");

  // A scene can change presentation only. Input and output paths and permission
  // always come from explicit command-line options.
  const scene = a.scene === undefined ? {shots: [{motion: 'disco', seconds: 4}]} : json(a.scene);
  fields(scene, ['shots','fps','camera','width','height'], 'scene');
  if (!Array.isArray(scene.shots)) throw Error('Expected a scene with shots.');
  for (const shot of scene.shots) fields(shot, ['motion','seconds'], 'shot');
  let track = kit.timeline(scene.shots);
  if (a.motion !== undefined || a.seconds !== undefined) {
    const total = a.seconds === undefined ? track.duration : number(a.seconds, 'seconds');
    if (total < .25 || total > 60) throw Error('Use 0.25 to 60 seconds.');
    track = kit.timeline(track.shots.map(shot => ({
      motion: a.motion ?? shot.motion,
      seconds: a.seconds === undefined ? shot.seconds : total * (shot.seconds / track.duration)
    })));
  }
  const config = {fps:24, camera:'hero', width:720, height:900, ...scene};
  if (a.fps !== undefined) config.fps = number(a.fps, 'fps');
  if (a.camera !== undefined) config.camera = a.camera;
  if (a.size !== undefined) {
    const match = /^(\d+)x(\d+)$/.exec(a.size);
    if (!match) throw Error('Use --size WIDTHxHEIGHT.');
    config.width = Number(match[1]);
    config.height = Number(match[2]);
  }
  const { width, height, fps, camera } = config;
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) throw Error('Choose 1 to 60 fps.');
  if (!['hero','orbit','front'].includes(camera)) throw Error('Choose hero, orbit or front camera.');
  if (![width,height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096)) {
    throw Error('Width and height must be integers from 64 to 4096.');
  }
  if (width * height > 9000000) throw Error('Use a frame up to 9 megapixels.');
  if (ext === '.mp4' && (width%2 || height%2)) throw Error('MP4 needs even width and height.');
  const count = Math.round(track.duration * fps);
  if (!count) throw Error('Increase --fps or --seconds to cover at least one frame.');
  if (a.frame !== undefined && ext !== '.png') throw Error('Use --frame only for PNG output.');
  const frame = number(a.frame ?? '0', 'frame');
  if (!Number.isInteger(frame) || frame >= count) throw Error('Choose a frame from 0 to ' + (count-1) + '.');
  return {...a, ext, track, count, width, height, fps, frame, camera};
}

async function character(o) {
  let data = null;
  if (o.collection) {
    const permission = {authorized: o.authorized};
    data = o.png
      ? await source.decode(o.collection, o.id, json(o.metadata), read(o.png, 4*1024*1024), permission)
      : await source.load(o.collection, o.id, permission);
  }
  return kit.create(data, {color:o.color, cap:o.cap});
}

// Opaque or transparent 8-bit RGBA, no ancillary chunks or personal metadata.
function png(rgba, width, height) {
  const table = Uint32Array.from({length:256}, (_, x) => {
    for (let n=0; n<8; n++) x = (x>>>1) ^ (x&1 ? 0xedb88320 : 0);
    return x;
  });
  function chunk(tag, data) {
    const bytes = Buffer.alloc(data.length + 12);
    bytes.writeUInt32BE(data.length);
    bytes.write(tag, 4, 4, 'ascii');
    bytes.set(data, 8);
    let crc = -1;
    for (let n=4; n<bytes.length-4; n++) crc = table[(crc ^ bytes[n]) & 255] ^ (crc >>> 8);
    bytes.writeUInt32BE(~crc >>> 0, bytes.length - 4);
    return bytes;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = 4 * width;
  const rows = Buffer.alloc((1 + stride) * height);
  for (let y=0; y<height; y++) rows.set(rgba.subarray(y*stride, (y+1)*stride), y*(stride+1)+1);
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))
  ]);
}

async function movie(file, frame, {width, height, fps, count}) {
  const child = spawn('ffmpeg', [
    '-nostdin', '-hide_banner', '-loglevel', 'error', '-n',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s:v', width+'x'+height, '-r', String(fps), '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file
  ], {stdio:['pipe','ignore','inherit'], shell:false});
  const stop = () => child.kill();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    const done = new Promise((resolve, reject) => {
      child.once('error', e => reject(e.code === 'ENOENT' ? Error('Install FFmpeg with libx264 to export MP4.') : e));
      child.once('close', code => code === 0 ? resolve() : reject(Error('FFmpeg did not finish.')));
    });
    async function* frames() {
      // The renderer reuses its backing array. Buffer.from(view) copies each frame.
      for (let i=0; i<count; i++) yield Buffer.from(frame(i));
    }
    const [result, stream] = await Promise.allSettled([done, pipeline(frames(), child.stdin)]);
    if (stream.status === 'rejected' && !['EPIPE','ERR_STREAM_PREMATURE_CLOSE'].includes(stream.reason.code)) {
      throw stream.reason;
    }
    if (result.status === 'rejected') throw result.reason;
    if (stream.status === 'rejected') throw stream.reason;
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

async function write(file, actor, o) {
  if (o.ext === '.glb') return fs.writeFileSync(file,kit.animated(actor,o.track,o.fps));
  if (o.ext === '.vox') return fs.writeFileSync(file,kit.vox(actor.model));
  const draw = require('./src/render.js').renderer(o.width, o.height);
  const frame = i => {
    const t = i / o.fps;
    return draw(actor,kit.sample(actor,o.track,t),t,o.track.duration,o.camera);
  };
  if (o.ext === '.png') return fs.writeFileSync(file,png(frame(o.frame),o.width,o.height));
  return movie(file,frame,o);
}

async function main() {
  const o = options(process.argv.slice(2));
  if (!o) return console.log(help);
  const actor = await character(o);
  const out = path.resolve(o.out), dir = path.dirname(out);
  fs.mkdirSync(dir, {recursive:true});
  // Keep incomplete renders private and never overwrite a file created mid-render.
  const temp = fs.mkdtempSync(path.join(dir,'.voxel-'));
  const file = path.join(temp, 'render'+o.ext);
  try {
    await write(file, actor, o);
    fs.copyFileSync(file, out, fs.constants.COPYFILE_EXCL);
  } finally {
    fs.rmSync(temp,{recursive:true,force:true});
  }
  console.log('Saved ' + o.out);
}

main().catch(error => {
  console.error('Voxel Lab • ' + error.message);
  process.exitCode = 1;
});
