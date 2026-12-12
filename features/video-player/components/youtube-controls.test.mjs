import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { hookRuntime } from '../../../utils/testing/hook-runtime.mjs';

test('custom playback presses update the iframe prop, preserve its ref, and install the bridge', async () => {
  const provider = hookRuntime();
  const { YoutubeVideoProvider } = provider.load(
    new URL('../contexts/video-screen-context.tsx', import.meta.url),
    { 'expo-video': {}, expo: {}, '@/lib/file-system': {} }
  );
  let tree = provider.mount(YoutubeVideoProvider, {
    source: { type: 'youtube', videoId: 'test-video', captions: '[]' },
  });
  const controls = () => tree.props.value;
  const view = () => tree.props.children.props.value;
  const originalRef = view().playerRef;

  const ui = hookRuntime();
  const { default: ControlCenter } = ui.load(
    new URL('./video-control-center.tsx', import.meta.url),
    {
      'react-native': { View: 'View' },
      '@gorhom/bottom-sheet': { TouchableOpacity: 'TouchableOpacity' },
      '@expo/vector-icons': { Ionicons: 'Icon' },
      'expo-router': { router: { back() {} } },
      '../contexts/video-screen-context': { useVideo: controls },
      '../contexts/subtitles-context': { useSubtitlePlayerContext: () => ({}) },
      '@/utils/cn': { cn: (...values) => values.filter(Boolean).join(' ') },
    }
  );
  const screen = hookRuntime();
  const bridge = screen.load(new URL('../lib/youtube-playback-bridge.ts', import.meta.url));
  const { default: VideoPlayer } = screen.load(new URL('./video-player.tsx', import.meta.url), {
    'react-native': { View: 'View', ActivityIndicator: 'ActivityIndicator' },
    'expo-video': { VideoView: 'LocalVideo' },
    'react-native-youtube-iframe': { default: 'YoutubeIframe', __esModule: true },
    '../contexts/video-screen-context': { useVideo: controls, useVideoView: view },
    '../lib/youtube-playback-bridge': bridge,
  });
  const layout = screen.mount(VideoPlayer);
  layout.props.onLayout({ nativeEvent: { layout: { width: 390 } } });
  const iframe = () => {
    const view = screen.render().props.children;
    return view.type(view.props);
  };
  const button = () => {
    const control = React.Children.toArray(ui.mount(ControlCenter, {}).props.children).find(
      (node) => node.props.variant === 'primary'
    );
    return control.type(control.props);
  };

  iframe().props.onReady();
  tree = provider.render();
  assert.equal(controls().ready, true);
  assert.equal(button().props.accessibilityLabel, 'Play video');
  await button().props.onPress();
  tree = provider.render();
  assert.equal(iframe().props.play, true);
  assert.equal(button().props.accessibilityLabel, 'Pause video');

  // Another tap reverses the pending command before YouTube has acknowledged it.
  await button().props.onPress();
  tree = provider.render();
  assert.equal(iframe().props.play, false);
  iframe().props.onChangeState('playing');
  tree = provider.render();
  assert.equal(iframe().props.play, false);
  iframe().props.onChangeState('paused');
  tree = provider.render();
  assert.equal(button().props.accessibilityLabel, 'Play video');

  // Native iframe controls still update the custom control once no command is pending.
  iframe().props.onChangeState('playing');
  tree = provider.render();
  assert.equal(button().props.accessibilityLabel, 'Pause video');
  assert.equal(iframe().props.ref, originalRef);
  assert.equal(iframe().props.videoId, 'test-video');
  assert.equal(
    iframe().props.webViewProps.injectedJavaScriptBeforeContentLoaded,
    bridge.YOUTUBE_PLAYBACK_BRIDGE
  );
  assert.equal(iframe().props.webViewProps.injectedJavaScript, bridge.YOUTUBE_PLAYBACK_BRIDGE);
  provider.unmount();
  screen.unmount();
  ui.unmount();
});
