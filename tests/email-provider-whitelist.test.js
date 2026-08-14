const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');
const backgroundSource = fs.readFileSync('background.js', 'utf8');
const sidepanelSource = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

function getSelectOptions(selectId) {
  const match = html.match(new RegExp(`<select id="${selectId}"[^>]*>([\\s\\S]*?)<\\/select>`));
  assert.ok(match, `找不到下拉框：${selectId}`);
  return Array.from(match[1].matchAll(/<option value="([^"]+)"/g), (item) => item[1]);
}

function extractFunction(name) {
  const start = backgroundSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `找不到函数：${name}`);
  const bodyStart = backgroundSource.indexOf('{', start);
  let depth = 0;
  for (let index = bodyStart; index < backgroundSource.length; index += 1) {
    if (backgroundSource[index] === '{') depth += 1;
    if (backgroundSource[index] === '}') depth -= 1;
    if (depth === 0) return backgroundSource.slice(start, index + 1);
  }
  throw new Error(`函数未闭合：${name}`);
}

test('前端只保留邮箱服务下拉', () => {
  const expected = ['cloudflare-temp-email', 'cloudmail'];
  assert.deepEqual(getSelectOptions('select-mail-provider'), expected);
  assert.doesNotMatch(html, /id="select-email-generator"/);
});

test('邮箱生成服务始终跟随邮箱服务', () => {
  assert.match(sidepanelSource, /emailGenerator:\s*selectMailProvider\.value/);
  assert.match(sidepanelSource, /generator:\s*selectMailProvider\.value/);
  assert.doesNotMatch(sidepanelSource, /selectEmailGenerator/);
});

test('不支持的邮箱配置统一迁移到 Cloudflare Temp Email', () => {
  const api = Function(
    'CLOUD_MAIL_PROVIDER',
    'CLOUDFLARE_TEMP_EMAIL_PROVIDER',
    'CLOUD_MAIL_GENERATOR',
    'CLOUDFLARE_TEMP_EMAIL_GENERATOR',
    `${extractFunction('normalizeMailProvider')};${extractFunction('normalizeEmailGenerator')};return { normalizeMailProvider, normalizeEmailGenerator };`
  )('cloudmail', 'cloudflare-temp-email', 'cloudmail', 'cloudflare-temp-email');

  assert.equal(api.normalizeMailProvider('cloudmail'), 'cloudmail');
  assert.equal(api.normalizeMailProvider('unsupported-provider'), 'cloudflare-temp-email');
  assert.equal(api.normalizeEmailGenerator('cloudmail'), 'cloudmail');
  assert.equal(api.normalizeEmailGenerator('unsupported-generator'), 'cloudflare-temp-email');
});
