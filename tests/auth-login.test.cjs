const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('metaName reads user_metadata (successful login must not crash)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'shared-auth.js'), 'utf8');
  const line = (n) => src.split('\n').find((l) => l.startsWith('function ' + n + '('));
  const metaName = new Function(line('cleanName') + line('metaName') + 'return metaName;')();
  assert.strictEqual(metaName({ user_metadata: {} }), '');
  assert.strictEqual(metaName({ user_metadata: { full_name: 'Test' } }), 'Test');
});
