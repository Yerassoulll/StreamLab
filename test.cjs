'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { pack, parse } = require('./arc10.cjs');
const { save, latest, S } = require('./journal9.cjs');
const { layout } = require('./tree11.cjs');
const { checkHeader } = require('./compat13.cjs');

test('directory round trip and corrupt footer rejection', () => {
  const files = [{name:'demo/sample.txt', size:4, crc:123}];
  const buf = pack(Buffer.from('test'), files);
  assert.deepEqual(parse(buf).files, files);
  buf[buf.length - 1] ^= 1;
  assert.throws(() => parse(buf));
});

test('reject traversal, device names and case collisions', () => {
  const root = path.resolve('demo');
  for (const name of ['../file', 'con.txt', 'dir/..', 'x:y']) {
    assert.throws(() => layout(root, [[1, 0, name]]));
  }
  assert.throws(() => layout(root, [[1,0,'File'], [1,0,'file']]));
  assert.equal(layout(root, [[2,0,'dir/ok']])[0].end, 2);
});

test('reject unknown LOLZ profiles', () => {
  assert.throws(() => checkHeader('000000000000000000'));
  checkHeader('444828e01f80101f08');
});

test('recover previous checkpoint after a short write', () => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'streamlab-'));
  const file = path.join(dir, 'journal');
  const fd = fs.openSync(file, 'wx+');
  try {
    fs.ftruncateSync(fd, S * 2);
    const pending = [{ from:1, to:20, len:4 }];
    const carry = Buffer.from('tail');
    save(fd, {seq:0, pending}, carry);
    save(fd, {seq:1, pending:[]}, Buffer.alloc(0), true);
    assert.deepEqual(latest(fd), {seq:0, pending, carry});
    save(fd, {seq:1, pending:[]}, Buffer.alloc(0));
    assert.equal(latest(fd).seq, 1);
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
});

const { inspectArchive } = require('./ui/archive.js');
const { plan } = require('./ui/app.js');

test('browser reads a synthetic FreeArc directory without loading the payload', async () => {
  const files = [{name:'demo/one.txt',size:14,crc:15},{name:'two.txt',size:28,crc:16}];
  const archive = new Blob([pack(Buffer.alloc(1024*1024),files)]);
  let read = 0;
  const source = {size:archive.size, slice(a,b) { read += b-a; return archive.slice(a,b); }};
  assert.deepEqual(await inspectArchive(source), files.map(({name,size}) => ({name,size})));
  assert.ok(read < 8192);
});

test('browser rejects corrupt metadata and unrelated files', async () => {
  const buf = pack(Buffer.from('abc'), [{name:'demo.txt',size:3,crc:0}]);
  buf[buf.indexOf('demo.txt')] ^= 1;
  await assert.rejects(inspectArchive(new Blob([buf])));
  await assert.rejects(inspectArchive(new Blob(['unrelated'])));
});

test('space estimate includes the journal even for small outputs', () => {
  const MiB = 2 ** 20;
  assert.equal(plan(100*MiB, 250*MiB, 0).minimum, 214*MiB);
  assert.equal(plan(250*MiB, 100*MiB, 0).minimum, 64*MiB);
});
