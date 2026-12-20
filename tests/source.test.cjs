// SPDX-License-Identifier: MIT
// Synthetic PNGs only. These tests do not connect to GitHub or include collection assets.
const assert = require('node:assert/strict');
const test = require('node:test');
const { deflateSync } = require('node:zlib');
const api = require('../src/source.js');
const allowed = {authorized: true};
const metadata = (id, cloak = false) => ({
  name: (cloak ? 'CLOAKS #' : 'Nakamigos #') + id,
  image: 'https://invalid.example/ignore-this.png',
  attributes: [
    {trait_type: 'Type', value: 'Studio test'},
    ...(cloak ? [{trait_type: 'Power/Strength', value: 48}] : [])
  ]
});

function chunk(tag, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(tag, 4);
  data.copy(out, 8);
  let crc = 0xffffffff;
  for (const n of out.subarray(4, -4)) {
    crc ^= n;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  out.writeUInt32BE((~crc) >>> 0, 8 + data.length);
  return out;
}

function png(width = 24, channels = 4, alpha = 255) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(width, 4);
  header.set([8, channels === 4 ? 6 : 2], 8);
  const step = width * channels;
  const row = Buffer.alloc(step), filtered = Buffer.alloc(width * (step + 1));
  for (let y = 0; y < width; y++) {
    const prev = Buffer.from(row);
    const pos = y * (step+1);
    filtered[pos] = y % 5;
    for (let x = 0; x < width; x++) {
      row.set([x, y, 255-x, alpha].slice(0, channels), x * channels);
    }
    for (let i = 0; i < step; i++) {
      const left = row[i - channels] ?? 0, up = prev[i], diag = prev[i - channels] ?? 0;
      const estimate = left + up - diag;
      const nearest = [left, up, diag].sort((a,b) => Math.abs(a-estimate) - Math.abs(b-estimate))[0];
      const predict = [0, left, up, Math.floor((left + up)/2), nearest][y % 5];
      filtered[pos+1+i] = row[i] - predict;
    }
  }
  const image = deflateSync(filtered);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', image.subarray(0, 8)),
    chunk('IDAT', image.subarray(8)), chunk('IEND', Buffer.alloc(0))
  ]);
}

test('sample a single RGB or RGBA portrait, including all five PNG row filters', async () => {
  assert.equal(globalThis.VoxelSource, api);
  for (const [size, channels] of [[24,3],[48,4],[53,4]]) {
    const bytes = png(size, channels);
    const {pixels, traits, id, collection} = await api.decode('nakamigos', 0, metadata(0), bytes, allowed);
    assert.equal(id, 0);
    assert.equal(collection, 'nakamigos');
    assert.deepEqual(traits, {Type: 'Studio test'});
    assert.equal(pixels.length, 576);
    const center = n => Math.floor(size * (2*n+1) / 48);
    for (let i = 0; i < 576; i++) {
      const x = center(i%24), y = center(Math.floor(i/24));
      assert.equal(pixels[i], '#' + Buffer.from([x, y, 255-x]).toString('hex'));
    }
  }
});

test('reject missing permission, malformed ID, wrong collection or unsafe traits', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected request'); });
  for (const options of [undefined, {}, {authorized: 1}, {authorized: 'true'}]) {
    await assert.rejects(api.load('cloaks', 0, options), /permission/);
    await assert.rejects(api.decode('cloaks', 0, {}, null, options), /permission/);
  }
  for (const id of [-1, 20000, NaN, 1.2, '12', '../other']) {
    await assert.rejects(api.load('cloaks', id, allowed), /numeric ID/);
  }
  await assert.rejects(api.load('constructor', 8, allowed), /Choose/);
  assert.equal(fetch.mock.callCount(), 0);
  const decode = m => api.decode('cloaks', 8, m, new Uint8Array(), allowed);
  await assert.rejects(decode(metadata(9, true)), /Expected/);
  await assert.rejects(decode({...metadata(8, true), attributes: metadata(8).attributes}), /collection/);
  for (const name of ['Type', '__proto__', 'constructor', 'prototype']) {
    const meta = metadata(8, true);
    meta.attributes.push({trait_type: name, value: 'other'});
    await assert.rejects(decode(meta), /duplicate/);
  }
});

test('reject damaged, unsupported and oversized images', async () => {
  const decode = image => api.decode('cloaks', 19999, metadata(19999, true), image, allowed);
  const damaged = png();
  damaged[45] ^= 1;
  await assert.rejects(decode(damaged), /checksum/);
  await assert.rejects(decode(png(23)), /square/);
  await assert.rejects(decode(png(24, 4, 0)), /opaque/);
  await assert.rejects(decode(png().subarray(0, -2)), /Incomplete/);
  await assert.rejects(decode(new Uint8Array(4*1024*1024+1)), /4 MiB/);
});

test('fetch only pinned per-ID records and never follow metadata URLs', async t => {
  const id = 19999;
  for (const cloak of [false, true]) {
    const collection = cloak ? 'cloaks' : 'nakamigos';
    const requests = [];
    const stub = t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests.push(url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'no-referrer');
      return new Response(url.endsWith('.png') ? png() : JSON.stringify(metadata(id, cloak)));
    });
    const result = await api.load(collection, id, allowed);
    stub.mock.restore();
    assert.equal(result.collection, collection);
    if (cloak) assert.equal(result.traits['Power/Strength'], 48);
    const base = 'https://raw.githubusercontent.com/linxinglu/' + (cloak ?
      'nakamigos-cloaks/9ff9523528f190e897e837ee1c52d5dcaa33e178/' :
      'nakamigos-unofficial/ac58212264beb4b5fcb2abc69b5f20cdacc3ac04/');
    assert.deepEqual(requests, [base + (cloak ? 'json/' : 'metadata/') + id, base + 'images/' + id + '.png']);
  }
});

test('a failed or oversized metadata request stops before image retrieval', async t => {
  for (const [response, message] of [
    [new Response('Missing', {status: 404}), /404/],
    [new Response('not JSON'), /invalid JSON/],
    [new Response(JSON.stringify(metadata(3))), /Expected/],
    [new Response('x'.repeat(65537)), /too large/],
    [new Response('x', {headers: {'content-length': '65537'}}), /too large/],
  ]) {
    const stub = t.mock.method(globalThis, 'fetch', async () => response);
    await assert.rejects(api.load('nakamigos', 2, allowed), message);
    assert.equal(stub.mock.callCount(), 1);
    stub.mock.restore();
  }
});
