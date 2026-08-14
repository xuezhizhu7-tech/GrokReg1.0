const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('background.js', 'utf8');

function extractFunction(name) {
  const start = source.indexOf(`async function ${name}(`);
  assert.notEqual(start, -1, `missing ${name}`);
  let parenDepth = 0;
  let signatureEnded = false;
  let bodyStart = -1;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '(') {
      parenDepth += 1;
    } else if (source[index] === ')') {
      parenDepth -= 1;
      if (parenDepth === 0) signatureEnded = true;
    } else if (source[index] === '{' && signatureEnded) {
      bodyStart = index;
      break;
    }
  }
  assert.notEqual(bodyStart, -1, `missing body for ${name}`);
  let depth = 0;
  for (let index = bodyStart; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`unterminated ${name}`);
}

test('extension action explicitly opens the side panel in the current window', async () => {
  const openCalls = [];
  const chrome = {
    sidePanel: {
      open: async (options) => openCalls.push(options),
    },
  };
  const createApi = new Function('chrome', `
    ${extractFunction('openSidePanelForActionTab')}
    return { openSidePanelForActionTab };
  `);
  const api = createApi(chrome);

  await api.openSidePanelForActionTab({ windowId: 27 });

  assert.deepEqual(openCalls, [{ windowId: 27 }]);
  assert.match(source, /setPanelBehavior\(\{ openPanelOnActionClick: false \}\)/);
  assert.match(source, /chrome\.action\.onClicked\.addListener/);
});

test('extension action rejects an invalid current window', async () => {
  const chrome = { sidePanel: { open: async () => {} } };
  const createApi = new Function('chrome', `
    ${extractFunction('openSidePanelForActionTab')}
    return { openSidePanelForActionTab };
  `);
  const api = createApi(chrome);

  await assert.rejects(
    api.openSidePanelForActionTab({}),
    /无法打开侧边栏：当前窗口信息无效/
  );
});
