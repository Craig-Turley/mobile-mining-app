import assert from 'node:assert/strict';
import test from 'node:test';
import { hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

function mountYoutube() {
  const rt = hookRuntime();
  const { YoutubeVideoProvider } = rt.load(new URL('./video-screen-context.tsx', import.meta.url), {
    'expo-video': {},
    expo: {},
    '@/lib/file-system': {},
  });
  let tree = rt.mount(YoutubeVideoProvider, {
    source: { type: 'youtube', videoId: 'test-video', captions: '[]' },
  });
  return {
    controls: () => tree.props.value,
    view: () => tree.props.children.props.value,
    render() {
      tree = rt.render();
    },
    event(state) {
      tree.props.children.props.value.onChangeState(state);
      tree = rt.render();
    },
    unmount: () => rt.unmount(),
  };
}

test('local readiness is latched per player and seeking uses the absolute native API', async () => {
  const rt = hookRuntime();
  let player = { status: 'loading', playing: false, currentTime: 0 };
  const { LocalVideoProvider } = rt.load(new URL('./video-screen-context.tsx', import.meta.url), {
    'expo-video': { useVideoPlayer: () => player },
    expo: { useEvent: (_player, _event, initial) => initial },
    '@/lib/file-system': { buildFullPath: (path) => path },
  });
  const props = { source: { type: 'local', videoId: 1, relativePath: 'video.mp4' } };
  assert.equal(rt.mount(LocalVideoProvider, props).props.value.ready, false);

  player.status = 'readyToPlay';
  const ready = rt.render().props.value;
  assert.equal(ready.ready, true);
  await ready.seekTo(25);
  assert.equal(player.currentTime, 25);

  player.status = 'loading';
  assert.equal(rt.render().props.value.ready, true);
  player = { status: 'loading', playing: false, currentTime: 0 };
  assert.equal(rt.render().props.value.ready, false);
  player.status = 'readyToPlay';
  assert.equal(rt.render().props.value.ready, true);
  rt.unmount();
});

test('YouTube custom controls reflect a pending request rather than waiting to toggle again', async () => {
  const player = mountYoutube();
  player.view().onReady();
  player.render();
  assert.equal(player.controls().ready, true);

  for (let i = 0; i < 3; i++) {
    await player.controls().play();
    player.render();
    assert.equal(player.controls().playing, true);
    assert.equal(player.view().playRequested, true);
    await player.controls().pause();
    player.render();
    assert.equal(player.controls().playing, false);
    assert.equal(player.view().playRequested, false);
  }
  player.unmount();
});

test('a delayed paused event does not cancel a custom play request', async () => {
  const player = mountYoutube();
  await player.controls().play();
  player.render();
  player.event('paused');
  assert.equal(player.view().playRequested, true);
  assert.equal(player.controls().playing, true);
  player.event('playing');
  assert.equal(player.controls().playing, true);
  player.unmount();
});

test('buffering preserves the pause action and delayed playing events do not undo a pause', async () => {
  const player = mountYoutube();
  player.event('playing');
  player.event('buffering');
  assert.equal(player.controls().playing, true);

  await player.controls().pause();
  player.render();
  player.event('playing');
  assert.equal(player.view().playRequested, false);
  assert.equal(player.controls().playing, false);
  player.event('paused');
  assert.equal(player.controls().playing, false);
  player.unmount();
});

test('embedded YouTube controls stay synchronized with custom controls after acknowledgements', async () => {
  const player = mountYoutube();
  await player.controls().play();
  player.render();
  player.event('playing');
  player.event('paused');
  assert.equal(player.controls().playing, false);
  assert.equal(player.view().playRequested, false);
  player.event('playing');
  assert.equal(player.controls().playing, true);
  player.event('ended');
  assert.equal(player.controls().playing, false);
  assert.equal(player.view().playRequested, false);
  player.unmount();
});
