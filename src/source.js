// SPDX-License-Identifier: MIT
// One holder-authorized character per request. No metadata-supplied URL is followed.
(function () {
  'use strict';

  const sources = {
    nakamigos: {
      label: 'Nakamigos', folder: 'metadata',
      path: 'linxinglu/nakamigos-unofficial/ac58212264beb4b5fcb2abc69b5f20cdacc3ac04'
    },
    cloaks: {
      label: 'CLOAKS', folder: 'json',
      path: 'linxinglu/nakamigos-cloaks/9ff9523528f190e897e837ee1c52d5dcaa33e178'
    }
  };
  const imageLimit = 4 * 1024 * 1024;
  const metadataLimit = 64 * 1024;
  function check(collection, id, options) {
    if (options?.authorized !== true) throw Error('Confirm you hold this token or have permission for this use.');
    if (collection !== 'nakamigos' && collection !== 'cloaks') throw Error('Choose nakamigos or cloaks.');
    if (!Number.isInteger(id) || id < 0 || id > 19999) throw Error('Use a numeric ID from 0 to 19999.');
    return sources[collection];
  }

  function traitsFrom(collection, id, meta) {
    const label = sources[collection].label + ' #' + id;
    if (meta?.name !== label) throw Error('Expected metadata for ' + label + '.');
    if (!Array.isArray(meta.attributes) || meta.attributes.length > 64) throw Error('Invalid character attributes.');
    const traits = {};
    const isSafe = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 128 &&
      !/[\x00-\x1f\x7f]/.test(s) && !(s in Object.prototype) && s !== 'prototype';
    for (const item of meta.attributes) {
      const key = item?.trait_type, value = item?.value;
      if (!isSafe(key) || Object.hasOwn(traits, key) || (!isSafe(value) && !Number.isSafeInteger(value))) {
        throw Error('Invalid or duplicate character trait.');
      }
      traits[key] = value;
    }
    if (typeof traits.Type !== 'string' ||
        (collection === 'cloaks') !== Object.hasOwn(traits, 'Power/Strength')) {
      throw Error('Character traits do not match this collection.');
    }
    return traits;
  }

  // The two archives use non-interlaced 8-bit RGB or RGBA. Check bounds before
  // any decoding and discard ancillary chunks, including embedded profiles.
  const crcTable = Uint32Array.from({length: 256}, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
    return n;
  });
  function inspect(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 57 || bytes.length > imageLimit ||
        [137,80,78,71,13,10,26,10].some((b, i) => bytes[i] !== b)) {
      throw Error('Provide a PNG portrait up to 4 MiB.');
    }
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const size = dv.getUint32(16);
    if (size < 24 || size > 4096 || size !== dv.getUint32(20) ||
        bytes[24] !== 8 || ![2, 6].includes(bytes[25]) || bytes[26] || bytes[27] || bytes[28]) {
      throw Error('Use a square non-interlaced 8-bit RGB or RGBA PNG, 24 to 4096 pixels wide.');
    }
    const parts = [bytes.subarray(0, 8)], compressed = [];
    for (let p = 8, count = 0; p + 12 <= bytes.length && count++ < 4096;) {
      const end = p + 12 + dv.getUint32(p);
      if (end > bytes.length) break;
      const tag = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
      let crc = -1;
      for (let i = p + 4; i < end - 4; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
      if ((~crc >>> 0) !== dv.getUint32(end - 4)) throw Error('Damaged PNG checksum.');
      if (p === 8 && (tag !== 'IHDR' || end !== 33)) throw Error('Invalid PNG header.');
      if (tag === 'IDAT') compressed.push(bytes.subarray(p + 8, end - 4));
      if (p === 8 || tag === 'IDAT' || tag === 'IEND') parts.push(bytes.subarray(p, end));
      else if ((tag !== 'PLTE' && /^[A-Z]/.test(tag)) || tag === 'acTL' || tag === 'tRNS') {
        throw Error('Unsupported PNG chunk. Use a static, opaque portrait.');
      }
      if (tag === 'IEND') {
        if (end !== bytes.length || end !== p + 12 || !compressed.length) break;
        return {size, channels: bytes[25] === 6 ? 4 : 3, parts, compressed};
      }
      p = end;
    }
    throw Error('Incomplete PNG portrait.');
  }

  function paeth(a, b, c) {
    const da = Math.abs(b - c), db = Math.abs(a - c), dc = Math.abs(a + b - 2*c);
    return da <= db && da <= dc ? a : db <= dc ? b : c;
  }

  function nodePixels({size, channels, compressed}) {
    const stride = 1 + channels * size;
    let raw;
    try {
      raw = require('node:zlib').inflateSync(Buffer.concat(compressed), {maxOutputLength: size * stride});
    } catch {
      throw Error('Could not decompress the portrait PNG.');
    }
    if (raw.length !== stride * size) throw Error('Incomplete PNG scanlines.');
    for (let start = 0; start < raw.length; start += stride) {
      const filter = raw[start];
      if (!filter) continue;
      if (filter > 4) throw Error('Invalid PNG scanline filter.');
      for (let i = start + 1; i < start + stride; i++) {
        const left = i > start + channels;
        const a = left ? raw[i - channels] : 0;
        const b = start ? raw[i - stride] : 0;
        const c = left && start ? raw[i - stride - channels] : 0;
        raw[i] += filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a+b) >> 1 : paeth(a,b,c);
      }
    }
    return sample(size, channels, raw, stride, 1);
  }

  async function browserPixels({size, parts}) {
    const bitmap = await createImageBitmap(new Blob(parts, {type: 'image/png'}), {colorSpaceConversion: 'none'});
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      ctx.drawImage(bitmap, 0, 0);
      return sample(size, 4, ctx.getImageData(0, 0, size, size).data, size * 4, 0);
    } finally {
      bitmap.close();
    }
  }

  function sample(size, channels, bytes, stride, offset) {
    const center = n => Math.floor((n + .5) * size / 24);
    return Array.from({length: 576}, (_, i) => {
      const p = offset + center(i % 24) * channels + center(Math.floor(i / 24)) * stride;
      if (channels === 4 && bytes[p+3] !== 255) throw Error('Use the original portrait with its opaque background.');
      const rgb = (bytes[p] << 16) | (bytes[p+1] << 8) | bytes[p+2];
      return '#' + rgb.toString(16).padStart(6, '0');
    });
  }

  async function decode(collection, id, meta, png, options) {
    check(collection, id, options);
    const traits = traitsFrom(collection, id, meta);
    const parsed = inspect(png);
    const pixels = typeof document === 'undefined' ? nodePixels(parsed) : await browserPixels(parsed);
    return {collection, id, traits, pixels};
  }

  async function read(url, cap) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(url, {
        signal: controller.signal, redirect: 'error', credentials: 'omit',
        referrerPolicy: 'no-referrer', cache: 'no-store'
      });
      if (!response.ok || !response.body) throw Error('Mirror returned HTTP ' + response.status + '.');
      if (Number(response.headers.get('content-length')) > cap) throw Error('Source file is too large.');
      const reader = response.body.getReader();
      const data = new Uint8Array(cap);
      let n = 0;
      for (;;) {
        const {value, done} = await reader.read();
        if (done) return data.subarray(0, n);
        if (n + value.length > cap) throw Error('Source file is too large.');
        data.set(value, n);
        n += value.length;
      }
    } catch (error) {
      throw Error('Could not read the GitHub mirror. Check your connection or use local files. ' + error.message);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  async function load(collection, id, options) {
    const source = check(collection, id, options);
    const base = 'https://raw.githubusercontent.com/' + source.path + '/';
    const bytes = await read(base + source.folder + '/' + id, metadataLimit);
    let meta;
    try {
      meta = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
    } catch {
      throw Error('The mirror returned invalid JSON metadata.');
    }
    traitsFrom(collection, id, meta);
    const png = await read(base + 'images/' + id + '.png', imageLimit);
    return decode(collection, id, meta, png, options);
  }

  globalThis.VoxelSource = {load, decode};
  if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.VoxelSource;
})();
