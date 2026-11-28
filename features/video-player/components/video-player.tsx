import { PropsWithChildren, useState } from 'react';
import YoutubePlayer from 'react-native-youtube-iframe';
import { VideoView } from 'expo-video';
import { ActivityIndicator, View } from 'react-native';
import { useVideo, useVideoView } from '../contexts/video-screen-context';

export default function VideoPlayer() {
  const context = useVideoView();
  const [width, setWidth] = useState(0);

  return (
    <View
      style={{ width: '100%', aspectRatio: 16 / 9 }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {context.type === 'local' ? (
        <VideoView
          player={context.player}
          style={{ width: '100%', height: '100%' }}
          fullscreenOptions={{ enable: true }}
          allowsPictureInPicture
        />
      ) : width > 0 ? (
        <YoutubePlayer
          ref={context.playerRef}
          videoId={context.videoId}
          width={width}
          height={(width * 9) / 16}
          play={context.playRequested}
          onReady={context.onReady}
          onChangeState={context.onChangeState}
        />
      ) : null}
    </View>
  );
}

export function VideoReadyBoundary({ children }: PropsWithChildren) {
  const { ready } = useVideo();

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  return <>{children}</>;
}
