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
