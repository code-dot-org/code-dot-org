const { test } = require('node:test');
const assert = require('node:assert/strict');
const { approvedOrigin, configureEdgeAccess } = require('./edgeAccess');

test('PDF credentials are confined to the exact HTTPS staging origin', async () => {
  assert.ok(approvedOrigin('https://staging-studio.code.org/s/course'));
  for (const url of [
    'http://staging-studio.code.org/',
    'https://staging-studio.code.org:444/',
    'https://studio.code.org/',
    'https://staging-studio.code.org.example.org/',
    'https://alice@staging-studio.code.org/',
  ]) {
    assert.equal(approvedOrigin(url), false);
    const page = {};
    const check = await configureEdgeAccess(page, url);
    check();
  }
});
