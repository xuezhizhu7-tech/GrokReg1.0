const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');
const source = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

test('后台同步历史代理字段时不会调用已删除的代理面板代码', () => {
  assert.doesNotMatch(html, /id="row-ip-proxy-enabled"/);
  assert.match(
    source,
    /if \(\s*typeof updateIpProxyUI === 'function'\s*&& \(\s*message\.payload\.ipProxyEnabled !== undefined/
  );
});
