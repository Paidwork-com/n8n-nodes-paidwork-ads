'use strict';
// Reads the output of "n8n execute --rawOutput" from stdin: the package loads in a real n8n and talks to Paidwork Ads.
const assert = require('node:assert/strict');
const text = require('node:fs').readFileSync(0, 'utf8');
const run = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).data.resultData.runData;
const json = (name) => run[name][0].data.main[0][0].json;
console.log(JSON.stringify({ a: json('No click'), b: json('Unknown address'), c: json('Wrong key') }));
assert.equal(json('No click').status, 'skipped');
assert.match(String(json('Unknown address').error), /postback address/i);
assert.match(JSON.stringify(json('Wrong key').error), /auth|key|credential/i);
