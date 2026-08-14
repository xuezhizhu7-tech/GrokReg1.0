const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('sidepanel/sidepanel.html', 'utf8');
const source = fs.readFileSync('sidepanel/sidepanel.js', 'utf8');

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function parseHtmlStructure(source) {
  const root = { tag: '#document', id: '', parent: null, children: [] };
  const stack = [root];
  const elementsById = new Map();
  const normalized = source.replace(/<!--[\s\S]*?-->/g, '');
  const tagPattern = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)([^>]*)>/g;
  let match;

  while ((match = tagPattern.exec(normalized))) {
    const closing = match[1] === '/';
    const tag = match[2].toLowerCase();
    const attributes = match[3] || '';

    if (closing) {
      const current = stack[stack.length - 1];
      assert.equal(current.tag, tag, `HTML 标签未正确闭合：期望 </${current.tag}>，实际 </${tag}>`);
      stack.pop();
      continue;
    }

    const parent = stack[stack.length - 1];
    const id = attributes.match(/\bid\s*=\s*"([^"]+)"/)?.[1] || '';
    const node = { tag, id, parent, children: [] };
    parent.children.push(node);

    if (id) {
      assert.equal(elementsById.has(id), false, `HTML 中存在重复 ID：${id}`);
      elementsById.set(id, node);
    }

    if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(attributes)) {
      stack.push(node);
    }
  }

  assert.deepEqual(stack.map((node) => node.tag), ['#document'], 'HTML 存在未闭合标签');
  return elementsById;
}

function assertInside(elementsById, childId, ancestorId) {
  const child = elementsById.get(childId);
  assert.ok(child, `缺少元素 #${childId}`);
  let current = child.parent;
  while (current) {
    if (current.id === ancestorId) {
      return;
    }
    current = current.parent;
  }
  assert.fail(`#${childId} 不在 #${ancestorId} 内`);
}

test('sidepanel is divided into gateway, domain mail, and workflow log sections', () => {
  const elementsById = parseHtmlStructure(html);

  assert.match(html, />中转网关设置<\/h2>/);
  assert.match(html, />域名邮箱设置<\/h2>/);
  assert.match(html, />流程以及日志<\/h2>/);

  [
    'row-source-selector',
    'row-sub2api-url',
    'row-sub2api-email',
    'row-sub2api-password',
    'row-grok-sub2api-group',
    'row-chenyme-grok2api-url',
    'row-chenyme-grok2api-username',
    'row-chenyme-grok2api-password',
  ].forEach((id) => assertInside(elementsById, id, 'gateway-settings-section'));

  [
    'row-custom-password',
    'row-mail-provider',
    'row-auto-run-controls',
    'cloudflare-temp-email-section',
    'cloud-mail-section',
  ].forEach((id) => assertInside(elementsById, id, 'mail-settings-section'));

  [
    'row-grok-sso-status',
    'row-grok-sso-settings',
    'status-bar',
    'steps-section',
    'log-section',
  ].forEach((id) => assertInside(elementsById, id, 'workflow-log-section'));

  assert.equal((html.match(/class="steps-list"/g) || []).length, 1);
  assert.equal((html.match(/id="log-area"/g) || []).length, 1);
  assert.match(source, /function updateWorkflowRuntimeCardVisibility\(\)/);
  assert.match(source, /workflowRuntimeCard\.style\.display = hasVisibleRuntimeRow \? '' : 'none'/);
  assert.match(source, /function updateGrokSub2ApiGrok2ApiUploadUi[\s\S]*?\[rowGrokSsoStatus, rowGrokSsoSettings\][\s\S]*?updateWorkflowRuntimeCardVisibility\(\);/);
});
