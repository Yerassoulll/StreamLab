'use strict';
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const sha = data => createHash('sha256').update(data).digest('hex');
const put = (name, data) => fs.writeFileSync(name, data, { flag: 'wx' });
module.exports = { sha, put, M: 1024 ** 2 };
