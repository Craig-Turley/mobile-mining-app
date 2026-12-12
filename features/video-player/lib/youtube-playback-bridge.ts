// react-native-youtube-iframe 2.4.1 posts JSON envelopes, while its hosted
// iframe_v2.html currently handles plain command strings. Keep the existing
// player page and translate only the idempotent playback commands it expects.
// Install before and after loading (WebView's early injection is best-effort
// on Android); the guard prevents duplicate listeners on the same document.
export const YOUTUBE_PLAYBACK_BRIDGE = `
(function () {
  if (window.__gorakuYouTubePlaybackBridge) return;
  window.__gorakuYouTubePlaybackBridge = true;

  window.addEventListener('message', function (event) {
    if (typeof event.data !== 'string') return;
    var message;
    try {
      message = JSON.parse(event.data);
    } catch (_) {
      return;
    }
    if (!message || typeof message !== 'object') return;
    if (message.eventName !== 'playVideo' && message.eventName !== 'pauseVideo') return;

    window.dispatchEvent(new MessageEvent('message', { data: message.eventName }));
  });
})();
true;
`;
