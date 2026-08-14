const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');
const source = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

test('sidepanel secret fields stay plain text without privacy masking', () => {
  assert.doesNotMatch(html, /type="password"/);
  assert.doesNotMatch(html, /data-password-toggle="/);
  assert.match(source, /const PRIVACY_MASKED_INPUT_IDS = Object\.freeze\(\[\]\)/);
  assert.match(source, /const PRIVACY_MASKED_TEXTAREA_IDS = Object\.freeze\(\[\]\)/);
  assert.match(source, /Privacy masking disabled: always show plain text/);
  // known sensitive fields exist as text inputs
  [
    'input-sub2api-password',
    'input-chenyme-grok2api-password',
    'input-password',
    'input-cloud-mail-admin-password',
  ].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(html, new RegExp(`id="${id}"[^>]*type="text"|type="text"[^>]*id="${id}"`));
  });
});

test('removed password toggle buttons do not stop sidepanel initialization', () => {
  [
    'btn-toggle-password',
    'btn-toggle-vps-url',
    'btn-toggle-vps-password',
  ].forEach((id) => {
    assert.doesNotMatch(html, new RegExp(`id="${id}"`));
  });

  [
    'btnTogglePassword',
    'btnToggleVpsUrl',
    'btnToggleVpsPassword',
  ].forEach((variableName) => {
    assert.match(source, new RegExp(`${variableName}\\?\\.addEventListener\\('click'`));
  });
});
