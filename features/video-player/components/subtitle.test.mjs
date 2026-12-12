import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { deferred, hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (React.isValidElement(node)) return text(node.props.children);
  return typeof node === 'string' ? node : '';
}

test('subtitle tokenization ignores stale requests when the cue changes', async () => {
  const rt = hookRuntime();
  const requests = [];
  const { default: Subtitle } = rt.load(new URL('./subtitle.tsx', import.meta.url), {
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable' },
    '@/lib/subtitles': { secondsToTime: (v) => String(v) },
    '@/utils/cn': { cn: (...values) => values.filter(Boolean).join(' ') },
    '@kuzulabz/expo-kagome': {
      getTokens() {
        const request = deferred();
        requests.push(request);
        return request.promise;
      },
    },
    '@/lib/tokenizer': { getPosTag: () => 'noun', katakanaToHiragana: (v) => v },
    '../contexts/video-screen-context': { useVideo: () => ({ seekTo() {} }) },
    '../contexts/entry-modal-context': { useEntryModal: () => ({ setToken() {} }) },
  });
  const cue = (id, text) => ({ id, text, start: 0, end: 1 });
  rt.mount(Subtitle, { cue: cue(1, 'old') });
  rt.render({ cue: cue(2, 'new') });
  requests[0].resolve([{ surface_form: 'STALE', reading: '' }]);
  assert.ok(!text(await rt.settle()).includes('STALE'));
  requests[1].resolve([
    { surface_form: 'CURRENT', reading: '' },
    { surface_form: ' ', reading: '' },
  ]);
  assert.ok(text(await rt.settle()).includes('CURRENT'));
  rt.render({ cue: cue(3, 'last') });
  rt.unmount();
  requests[2].resolve([{ surface_form: 'UNMOUNTED', reading: '' }]);
  assert.ok(!text(await rt.settle()).includes('UNMOUNTED'));
});
