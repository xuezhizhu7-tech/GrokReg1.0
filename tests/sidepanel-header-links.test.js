const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const sidepanelSource = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

test('sidepanel html omits project homepage and release links', () => {
  const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');

  assert.doesNotMatch(html, /id="link-repo-home"/);
  assert.match(html, /<span id="extension-update-status" class="header-version-title">/);
  assert.doesNotMatch(html, /id="btn-release-log"/);
  assert.doesNotMatch(html, /id="btn-open-release"/);
  assert.doesNotMatch(html, /打开 GitHub Releases 页面/);
  assert.doesNotMatch(html, /update-service\.js/);
  assert.doesNotMatch(html, /id="update-section"/);
  assert.match(html, /id="config-menu-shell"[^>]*hidden[^>]*style="display:none;"/);
});

test('sidepanel only reads the local manifest version', () => {
  assert.match(sidepanelSource, /function initializeExtensionVersionInfo\(\)/);
  assert.match(sidepanelSource, /chrome\.runtime\.getManifest\(\)/);
  assert.doesNotMatch(sidepanelSource, /SidepanelUpdateService/);
  assert.doesNotMatch(sidepanelSource, /initializeReleaseInfo/);
});
