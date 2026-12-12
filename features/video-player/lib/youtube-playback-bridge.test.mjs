import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

const require = createRequire(import.meta.url);
const { YOUTUBE_PLAYBACK_BRIDGE } = hookRuntime().load(
  new URL('./youtube-playback-bridge.ts', import.meta.url)
);

function host() {
  const listeners = [];
  const commands = [];
  const window = {
    addEventListener: (_name, listener) => listeners.push(listener),
    dispatchEvent: (event) => listeners.slice().forEach((listener) => listener(event)),
  };
  class MessageEvent {
    constructor(type, init) {
      this.type = type;
      this.data = init.data;
    }
  }
  // Message-handler contract from the hosted iframe_v2.html, inspected 2026-12-12:
  // https://lonelycpp.github.io/react-native-youtube-iframe/iframe_v2.html
  window.addEventListener('message', ({ data }) => {
    switch (data) {
      case 'playVideo':
      case 'pauseVideo':
        commands.push(data);
    }
  });
  const context = vm.createContext({ window, MessageEvent });
  return {
    commands,
    install: () => vm.runInContext(YOUTUBE_PLAYBACK_BRIDGE, context),
    send: (data) => window.dispatchEvent(new MessageEvent('message', { data })),
  };
}

test('the installed iframe library sends JSON commands that the hosted page needs translated', () => {
  const page = host();
  const path = require.resolve('react-native-youtube-iframe/package.json');
  const source = readFileSync(new URL('./src/YoutubeIframe.js', `file://${path}`), 'utf8');
  // Execute the installed library's actual command sender, not a replacement implementation.
  const sender = source.match(
    /const sendPostMessage = useCallback\(\s*([\s\S]*?),\s*\[playerReady\],?\s*\);/
  );
  assert.ok(sender, 'review the compatibility adapter if the library command sender changes');
  const sendPostMessage = vm.runInNewContext(`(${sender[1]})`, {
    playerReady: true,
    webViewRef: { current: { postMessage: page.send } },
  });

  sendPostMessage('playVideo', {});
  assert.deepEqual(page.commands, [], 'the hosted handler ignores the unadapted JSON envelope');
  page.install();
  sendPostMessage('playVideo', {});
  sendPostMessage('pauseVideo', {});
  assert.deepEqual(page.commands, ['playVideo', 'pauseVideo']);
});

test('installing at both WebView load stages does not duplicate commands', () => {
  const page = host();
  page.install();
  page.install();
  page.send(JSON.stringify({ eventName: 'playVideo', meta: {} }));
  page.send(JSON.stringify({ eventName: 'pauseVideo', meta: {} }));
  assert.deepEqual(page.commands, ['playVideo', 'pauseVideo']);
});

test('plain commands keep working and unrelated or malformed messages are ignored', () => {
  const page = host();
  page.install();
  for (const data of [
    'invalid JSON',
    'null',
    '42',
    '{}',
    { eventName: 'playVideo' },
    JSON.stringify({ eventName: 'getCurrentTime' }),
    JSON.stringify({ eventType: 'playerStateChange' }),
  ]) {
    page.send(data);
  }
  assert.deepEqual(page.commands, []);
  page.send('playVideo');
  page.send('pauseVideo');
  assert.deepEqual(page.commands, ['playVideo', 'pauseVideo']);
});
