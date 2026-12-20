// SPDX-License-Identifier: MIT
// Voxel Lab • A rigid glTF node per moving part. All input poses are world-space.
(function () {
  'use strict';

  const names = [
    'Torso', 'UpperLeg.R', 'UpperArm.R', 'UpperLeg.L', 'UpperArm.L',
    'Head', 'LowerLeg.R', 'Forearm.R', 'LowerLeg.L', 'Forearm.L'
  ];
  const metres = 0.045;
  const linear = Array.from({ length: 256 }, (_, n) => {
    const s = n / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });

  function point(p) {
    return p?.length === 3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]);
  }

  function quaternion([x, y, z], previous) {
    // Columns of the rotation matrix. Use the largest diagonal near half turns.
    const trace = x[0] + y[1] + z[2];
    let q;
    if (trace > 0) {
      q = [y[2] - z[1], z[0] - x[2], x[1] - y[0], 1 + trace];
    } else if (x[0] >= y[1] && x[0] >= z[2]) {
      q = [1 + x[0] - y[1] - z[2], x[1] + y[0], x[2] + z[0], y[2] - z[1]];
    } else if (y[1] >= z[2]) {
      q = [x[1] + y[0], 1 + y[1] - x[0] - z[2], y[2] + z[1], z[0] - x[2]];
    } else {
      q = [x[2] + z[0], y[2] + z[1], 1 + z[2] - x[0] - y[1], x[1] - y[0]];
    }
    // q and -q describe the same pose. Keep a continuous track for interpolation.
    const flip = previous && q.reduce((sum, v, i) => sum + v * previous[i], 0) < 0;
    const scale = (flip ? -1 : 1) / Math.hypot(...q);
    return q.map(v => v * scale);
  }

  function encode({ faces, frames, fps, name = 'Voxel Lab' }) {
    if (!Array.isArray(faces) || !faces.length) throw new Error('Missing voxel faces');
    if (!Array.isArray(frames) || !frames.length) throw new Error('Missing animation frames');
    if (!Number.isFinite(fps) || fps <= 0) throw new Error('Invalid fps');
    if (typeof name !== 'string' || !name.trim()) throw new Error('Missing clip name');

    const groups = names.map(() => []);
    for (const face of faces) {
      const { part, axis, side, vertices, c } = face;
      if (!Number.isInteger(part) || !groups[part] || ![0, 1, 2].includes(axis) ||
          ![-1, 1].includes(side) || vertices?.length !== 4 || !vertices.every(point) ||
          !/^#[0-9a-f]{6}$/i.test(c)) throw new Error('Invalid voxel face');
      groups[part].push(face);
    }

    const doc = {
      asset: { version: '2.0', generator: 'VZero Arcade Voxel Lab' },
      scene: 0, scenes: [{ name, nodes: [] }], nodes: [], meshes: [],
      materials: [{ name: 'Voxel', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: .86 } }],
      buffers: [{ byteLength: 0 }], bufferViews: [], accessors: []
    };
    const chunks = [];
    let offset = 0;
    function store(data, width, target, bounds) {
      const type = width === 1 ? 'SCALAR' : 'VEC' + width;
      const componentType = data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5125;
      const view = { buffer: 0, byteOffset: offset, byteLength: data.byteLength };
      if (target) view.target = target;
      const bufferView = doc.bufferViews.push(view) - 1;
      const bytes = new Uint8Array(data.byteLength);
      const binary = new DataView(bytes.buffer);
      const put = { 5123: 'setUint16', 5125: 'setUint32', 5126: 'setFloat32' }[componentType];
      for (let i = 0; i < data.length; i++) {
        if (!Number.isFinite(data[i])) throw new Error('Value outside glTF range');
        binary[put](i * data.BYTES_PER_ELEMENT, data[i], true);
      }
      chunks.push(bytes);
      offset += bytes.length; // Indices are in groups of six. Every view is 4-byte aligned.
      return doc.accessors.push({ bufferView, type, componentType, count: data.length / width, ...bounds }) - 1;
    }
    const anim = { name, samplers: [], channels: [] };
    let input;
    if (frames.length > 1) {
      doc.animations = [anim];
      const times = Float32Array.from({ length: frames.length }, (_, i) => i / fps);
      if (times[1] <= 0) throw new Error('Invalid animation times');
      input = store(times, 1, null, { min: [0], max: [times[times.length - 1]] });
    }

    groups.forEach((quads, part) => {
      if (!quads.length) return;
      const count = 4 * quads.length;
      const positions = new Float32Array(3 * count);
      const normals = new Float32Array(3 * count);
      const colors = new Float32Array(3 * count);
      const Indices = count < 65536 ? Uint16Array : Uint32Array;
      const indices = new Indices(6 * quads.length);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      quads.forEach(({ axis, side, vertices, c }, i) => {
        const rgb = parseInt(c.slice(1), 16);
        const color = [linear[rgb >> 16], linear[(rgb >> 8) & 255], linear[rgb & 255]];
        const start = 4 * i;
        vertices.forEach((v, j) => {
          const at = 3 * (start + j);
          normals[at + axis] = side;
          colors.set(color, at);
          for (let k = 0; k < 3; k++) {
            positions[at + k] = v[k] * metres;
            min[k] = Math.min(min[k], positions[at + k]);
            max[k] = Math.max(max[k], positions[at + k]);
          }
        });
        const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (let j = 0; j < 6; j++) indices[i * 6 + j] = start + order[j];
      });

      const attributes = {
        POSITION: store(positions, 3, 34962, { min, max }),
        NORMAL: store(normals, 3, 34962),
        COLOR_0: store(colors, 3, 34962)
      };
      const primitive = { attributes, indices: store(indices, 1, 34963), material: 0 };
      const mesh = doc.meshes.push({ name: names[part], primitives: [primitive] }) - 1;

      const shifts = new Float32Array(3 * frames.length);
      const scales = new Float32Array(3 * frames.length);
      const turns = new Float32Array(4 * frames.length);
      let last;
      frames.forEach((frame, i) => {
        const pose = frame?.[part];
        if (pose?.length !== 4 || !pose.every(point)) {
          throw new Error('Missing or invalid ' + names[part] + ' pose at frame ' + i);
        }
        shifts.set(pose[0].map(v => v * metres), i * 3);
        // A floating head, for example, has enlarged basis vectors. Separate
        // their lengths from the rotation to retain both size and orientation.
        const axes = pose.slice(1).map((axis, j) => {
          const length = Math.hypot(...axis);
          if (length < 1e-8 || !Number.isFinite(length)) throw new Error('Invalid pose scale');
          scales[3*i+j] = length;
          return axis.map(v => v / length);
        });
        last = quaternion(axes, last);
        turns.set(last, i * 4);
      });
      // Static viewers start on the first actual frame.
      const node = doc.nodes.push({
        name: names[part], mesh,
        translation: Array.from(shifts.slice(0, 3)),
        rotation: Array.from(turns.slice(0, 4)),
        scale: Array.from(scales.slice(0, 3))
      }) - 1;
      doc.scenes[0].nodes.push(node);
      if (frames.length > 1) {
        const tracks = [['translation', store(shifts, 3)], ['rotation', store(turns, 4)]];
        if (scales.some((value, i) => value !== scales[i % 3])) tracks.push(['scale', store(scales, 3)]);
        for (const [path, output] of tracks) {
          const sampler = anim.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1;
          anim.channels.push({ sampler, target: { node, path } });
        }
      }
    });

    doc.buffers[0].byteLength = offset;
    const json = new TextEncoder().encode(JSON.stringify(doc));
    const size = Math.ceil(json.length / 4) * 4;
    const result = new Uint8Array(28 + size + offset);
    const header = new DataView(result.buffer);
    function word(at, n) { header.setUint32(at, n, true); }
    word(0, 0x46546c67); word(4, 2); word(8, result.length);
    word(12, size); word(16, 0x4e4f534a);
    result.set(json, 20);
    result.fill(32, 20 + json.length, 20 + size);
    word(20 + size, offset); word(24 + size, 0x004e4942);
    let pos = 28 + size;
    for (const bytes of chunks) { result.set(bytes, pos); pos += bytes.length; }
    return result;
  }

  globalThis.VoxelGLB = { encode };
  if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.VoxelGLB;
})();
