const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('background wires remaining Grok publishers only', () => {
  const source = fs.readFileSync('background.js', 'utf8');
  assert.match(source, /const DEFAULT_ACTIVE_FLOW_ID = 'grok'/);
  assert.match(source, /targetId: 'chenyme-grok2api'/);
  assert.match(source, /flows\/grok\/background\/publisher-chenyme-grok2api\.js/);
  assert.doesNotMatch(source, /flows\/grok\/background\/publisher-webchat2api\.js/);
  assert.doesNotMatch(source, /flows\/grok\/background\/publisher-grok2api\.js/);
  assert.match(source, /'grok-upload-sso-to-chenyme-grok2api'/);
  assert.match(source, /'grok-start-sub2api-oauth'/);
});
