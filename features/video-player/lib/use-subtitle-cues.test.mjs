import assert from 'node:assert/strict';
import test from 'node:test';
import { deferred, hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

function mount() {
  const rt = hookRuntime();
  const requests = [];
  const { useParseSubtitlesCues } = rt.load(new URL('./use-subtitle-cues.ts', import.meta.url), {
    '@/db/features/files/files.queries': {
      videoByIdQuery(id) {
        const request = deferred();
        requests.push({ ...request, id });
        return request.promise;
      },
      subtitleByIdQuery: async (id) => [{ relative_path: `subtitle-${id}` }],
    },
    '@/lib/file-system': { openFile: async (path) => path },
    '@/lib/subtitles': {
      parseSubtitles: (text) => [{ start: 0, end: 1, text }],
      parseYoutubeSubtitles: (cues) => cues,
    },
  });
  const source = (videoId) => ({ type: 'local', videoId, relativePath: `${videoId}.mp4` });
  rt.mount(useParseSubtitlesCues, source(1));
  return { rt, requests, source };
}

test('source changes show loading immediately, including returning to a previous source', async () => {
  const { rt, requests, source } = mount();
  requests[0].resolve([{ subtitle_id: 1 }]);
  assert.equal((await rt.settle()).data[0].text, 'subtitle-1');

  assert.equal(rt.render(source(2)).loading, true);
  const returning = rt.render(source(1));
  assert.equal(returning.loading, true);
  assert.deepEqual(returning.data, []);

  requests[1].resolve([{ subtitle_id: 2 }]);
  assert.equal((await rt.settle()).loading, true);
  requests[2].resolve([{ subtitle_id: 3 }]);
  assert.equal((await rt.settle()).data[0].text, 'subtitle-3');
  rt.unmount();
});

test('current failures are reported, while errors from a cancelled request are ignored', async () => {
  const { rt, requests, source } = mount();
  rt.render(source(2));
  requests[0].reject(new Error('Old source failure'));
  assert.equal((await rt.settle()).error, null);
  requests[1].resolve([]);
  const failed = await rt.settle();
  assert.equal(failed.loading, false);
  assert.equal(failed.error, 'Video not found.');
  rt.unmount();
});
