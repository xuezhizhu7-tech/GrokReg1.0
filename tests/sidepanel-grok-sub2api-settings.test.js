const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');
const source = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');
const grokFlowSource = fs.readFileSync('flows/grok/index.js', 'utf8');
const readme = fs.readFileSync('README.md', 'utf8');

test('sidepanel exposes source controls and hides advanced SUB2API routing fields', () => {
  [
    'row-sub2api-url',
    'row-sub2api-email',
    'row-sub2api-password',
    'row-chenyme-grok2api-url',
    'input-chenyme-grok2api-url',
    'row-chenyme-grok2api-username',
    'input-chenyme-grok2api-username',
    'row-chenyme-grok2api-password',
    'input-chenyme-grok2api-password',
    'row-grok-sub2api-group',
    'input-grok-sub2api-group',
    'row-grok-sub2api-account-priority',
    'input-grok-sub2api-account-priority',
    'row-grok-sub2api-default-proxy',
    'input-grok-sub2api-default-proxy',
  ].forEach((id) => assert.match(html, new RegExp(`id="${id}"`)));

  [
    'row-sub2api-account-priority',
    'row-sub2api-default-proxy',
    'row-grok-sub2api-account-priority',
    'row-grok-sub2api-default-proxy',
  ].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"[^>]*hidden[^>]*style="display:none;"`));
  });
  assert.doesNotMatch(grokFlowSource, /'row-grok-sub2api-account-priority'/);
  assert.doesNotMatch(grokFlowSource, /'row-grok-sub2api-default-proxy'/);
  assert.doesNotMatch(grokFlowSource, /'row-grok-register-status'/);
  assert.doesNotMatch(grokFlowSource, /'row-grok-upload-status'/);

  assert.doesNotMatch(html, /id="row-grok2api-url"/);
  assert.doesNotMatch(html, /id="row-grok-webchat2api-url"/);
  assert.doesNotMatch(html, /id="row-grok-sub2api-grok2api-upload"/);
  assert.match(html, /<input type="text" id="input-grok-sub2api-group"/);
  assert.match(html, /id="input-sub2api-url"[\s\S]*?placeholder="填写 SUB2API 管理后台地址，例如 https:\/\/你的域名\/admin\/accounts"/);
  assert.match(html, /id="input-sub2api-email"[^>]*placeholder="填写 SUB2API 管理员邮箱"/);
  assert.match(html, /id="input-sub2api-password"[\s\S]*?placeholder="填写 SUB2API 管理员密码"/);
  assert.match(html, /id="input-grok-sub2api-group"[\s\S]*?placeholder="填写 SUB2API 中用于接收 Grok 账号的分组名称"/);
  assert.doesNotMatch(html, /id="grok-sub2api-group-picker"/);
  assert.doesNotMatch(html, /id="btn-add-grok-sub2api-group"/);
  assert.match(html, /id="input-grok-sub2api-account-priority"/);
  assert.doesNotMatch(source, /grokSub2ApiGroupPicker/);
  assert.doesNotMatch(source, /handleAddGrokSub2ApiGroup/);
  assert.match(source, /grokSub2apiGroupNames:\s*groupName \? \[groupName\] : \[\]/);
  assert.match(html, /option value="chenyme-grok2api"/);
  assert.match(html, /option value="sub2api"/);
  assert.doesNotMatch(html, /option value="webchat2api"/);
  assert.doesNotMatch(html, /option value="grok2api"/);
});

test('sidepanel keeps legacy CPA settings hidden in the Grok-only product', () => {
  [
    'row-vps-url',
    'row-vps-password',
    'row-local-cpa-step9-mode',
  ].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"[^>]*style="display:none;"`));
  });
});

test('sidepanel hides unused Grok account, automation, and OAuth rows', () => {
  [
    'row-custom-password',
    'row-auto-run-controls',
    'row-step6-cookie-settings',
    'row-shared-auto-run',
    'row-auto-run-thread-interval',
    'row-step-execution-range',
    'row-oauth-display',
    'row-oauth-callback',
  ].forEach((id) => {
    assert.match(html, new RegExp(`id="${id}"[^>]*hidden[^>]*style="display:none;"`));
  });
});

test('sidepanel target normalize only accepts remaining grok sources', () => {
  assert.match(source, /const grokTargets = new Set\(\['chenyme-grok2api', 'sub2api'\]\)/);
  assert.match(source, /'chenyme-grok2api':\s*'https:\/\/github\.com\/chenyme\/grok2api'/);
  assert.match(source, /normalizedTargetId === 'chenyme-grok2api'/);
  assert.doesNotMatch(source, /normalizedTargetId === 'webchat2api'/);
});

test('README documents only chenyme and SUB2API sources', () => {
  assert.match(readme, /GROK2API/);
  assert.match(readme, /SUB2API/);
  assert.doesNotMatch(readme, /webchat2api/);
  assert.doesNotMatch(readme, /jiujiu532/);
});
