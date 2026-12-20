// SPDX-License-Identifier: MIT
// Synthetic geometry only. Decode the output independently, including chunk headers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { encode } = require('../src/glb.js');

function read(bytes) {
  assert.ok(bytes instanceof Uint8Array);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = at => view.getUint32(at, true);
  assert.equal(word(0), 0x46546c67);
  assert.equal(word(4), 2);
  assert.equal(word(8), bytes.length);
  const end = 20 + word(12);
  assert.equal(end % 4, 0);
  assert.equal(word(16), 0x4e4f534a);
  const doc = JSON.parse(new TextDecoder().decode(bytes.slice(20, end)));
  assert.equal(word(end), doc.buffers[0].byteLength);
  assert.equal(word(end + 4), 0x004e4942);
  assert.equal(end + 8 + word(end), bytes.length);
  for (const b of doc.bufferViews) {
    assert.equal(b.byteOffset % 4, 0);
    assert.ok(b.byteLength > 0 && b.byteOffset + b.byteLength <= word(end));
  }
  function values(id) {
    const a = doc.accessors[id];
    const b = doc.bufferViews[a.bufferView];
    const [size, get] = {5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32']}[a.componentType];
    const width = {SCALAR: 1, VEC3: 3, VEC4: 4}[a.type];
    assert.equal(size * width * a.count, b.byteLength);
    const start = end + 8 + b.byteOffset;
    return Array.from({length: a.count}, (_, i) =>
      Array.from({length: width}, (_, k) => view[get](start + size * (i * width + k), true)));
  }
  return { doc, values };
}

function quad(part, axis, side) {
  const vertices = [[0,0], [1,0], [1,1], [0,1]].map(([a, b]) => {
    const v = [0, 0, 0];
    v[axis] = side > 0 ? 1 : 0;
    v[(axis+1)%3] = a;
    v[(axis+2)%3] = b;
    return v;
  });
  return { part, axis, side, vertices, c: '#ff8008' };
}
const faces = [0, 1, 2].flatMap(axis => [-1, 1].map(side => quad(5, axis, side)));
const identity = [[0,0,0], [1,0,0], [0,1,0], [0,0,1]];
const pose = () => Array(10).fill(identity);
const base = { faces, frames: [pose()], fps: 24, name: 'Test 🎬' };
const dot = (a,b) => a.reduce((sum, x, i) => sum + x*b[i], 0);
const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
const close = (a,b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);
const vector = (a,b) => { assert.equal(a.length,b.length); a.forEach((v,i) => close(v,b[i])); };

test('static head, surface orientation, metric bounds and linear vertex colors', () => {
  const { doc, values } = read(encode(base));
  assert.equal(doc.scenes[0].name, base.name);
  assert.deepEqual(doc.scenes[0].nodes, [0]);
  assert.equal(doc.nodes[0].name, 'Head');
  assert.ok(!doc.animations);
  const { attributes, indices } = doc.meshes[0].primitives[0];
  const p = values(attributes.POSITION), normals = values(attributes.NORMAL);
  const ids = values(indices).flat();
  assert.equal(ids.length, 36);
  vector(doc.accessors[attributes.POSITION].min, [0,0,0]);
  vector(doc.accessors[attributes.POSITION].max, [.045,.045,.045]);
  for (const c of values(attributes.COLOR_0)) vector(c, [1, .2158605, .0024282]);
  for (let i = 0; i < ids.length; i += 3) {
    const [a, b, c] = ids.slice(i, i+3);
    const edge = j => p[j].map((v,k) => v-p[a][k]);
    const n = cross(edge(b),edge(c));
    const out = faces[Math.floor(i/6)];
    close(n[out.axis] * out.side, .045 ** 2);
    for (const idx of [a,b,c]) close(dot(normals[idx],n), .045 ** 2);
  }
});

test('world-space keys reproduce rotations around all axes without sign jumps', () => {
  const frames = Array.from({ length: 49 }, (_, i) => {
    const frame = pose(), a = i * Math.PI / 24, s = Math.sin(a), c = Math.cos(a);
    frame[0] = [[i,2,-3], [1,0,0], [0,c,s], [0,-s,c]];
    frame[2] = [[0,0,0], [c,0,-s], [0,1,0], [s,0,c]];
    frame[5] = [[0,0,0], [c,s,0], [-s,c,0], [0,0,1]];
    return frame;
  });
  const clip = { ...base, frames, faces: [quad(5, 0, -1), quad(0, 2, 1), quad(2, 1, -1)] };
  const output = encode(clip);
  assert.deepEqual(output, encode(clip));
  const { doc, values } = read(output);
  const anim = doc.animations[0];
  assert.equal(anim.channels.length, 6);
  assert.deepEqual(doc.nodes.map(n => n.name), ['Torso', 'UpperArm.R', 'Head']);
  for (const { target, sampler } of anim.channels) {
    const {input, output, interpolation} = anim.samplers[sampler];
    assert.equal(interpolation, 'LINEAR');
    const keys = values(output), times = values(input).flat();
    assert.equal(keys.length, frames.length);
    assert.deepEqual(doc.accessors[input].min, [0]);
    assert.deepEqual(doc.accessors[input].max, [2]);
    vector(doc.nodes[target.node][target.path], keys[0]);
    keys.forEach((v, i) => {
      close(times[i], i/24);
      const part = [0, 2, 5][target.node], expected = frames[i][part];
      if (target.path === 'translation') {
        vector(v, expected[0].map(n => n*.045));
      } else {
        assert.equal(target.path, 'rotation');
        close(dot(v,v), 1);
        if (i) assert.ok(dot(v, keys[i-1]) >= 0);
        const axis = v.slice(0,3);
        for (let j = 1; j <= 3; j++) {
          const e = identity[j], u = cross(axis, e), h = cross(axis, u);
          vector(e.map((x,k) => x + 2*(v[3]*u[k] + h[k])), expected[j]);
        }
      }
    });
  }
});

test('a floating head retains its scale and orientation', () => {
  const head = pose();
  head[5] = [[0, 12, 0], [0, 1.88, 0], [-1.88, 0, 0], [0, 0, 1.88]];
  const { doc, values } = read(encode({ ...base, frames: [head, pose()] }));
  const node = doc.nodes[0], anim = doc.animations[0];
  vector(node.scale, [1.88,1.88,1.88]);
  vector(node.rotation, [0,0,Math.SQRT1_2,Math.SQRT1_2]);
  const channel = anim.channels.find(c => c.target.path === 'scale');
  const scales = values(anim.samplers[channel.sampler].output);
  vector(scales[0], node.scale);
  vector(scales[1], [1,1,1]);
});

test('empty clips, out-of-range part IDs and missing transforms fail early', () => {
  for (const patch of [{faces: []}, {fps: 0}, {frames: []}, {frames: [[]]}, {faces: [quad(10,0,-1)]}]) {
    assert.throws(() => encode({ ...base, ...patch }));
  }
});
