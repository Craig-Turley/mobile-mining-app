import React from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EntryModalProvider } from './contexts/entry-modal-context';
import { VideoScreenProvider } from './contexts/video-screen-context';
import { MediaSource } from './lib/player-sources';
import VideoPlayerControlCenter from './components/video-control-center';
import { SubtitlePlayerProvider } from './contexts/subtitles-context';
import { SubtitlesPlayer } from './components/subtitles-player';
import VideoPlayer, { VideoReadyBoundary } from './components/video-player';

export const VideoPlayerScreen: React.FC = () => {
  const { sourceString } = useLocalSearchParams<{ sourceString: string }>();
  const source = JSON.parse(sourceString) as MediaSource;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <EntryModalProvider>
        <VideoScreenProvider key={sourceString} source={source}>
          <SafeAreaView edges={['top', 'right', 'left']} className="flex-1 bg-background">
            <VideoPlayer />
            {/* 
                NOTE: youtube player needs this boundary
                as a consequence every other players shared this as well
                it's fine though since we need to have a loading state anyways
            */}
            <VideoReadyBoundary>
              <SubtitlePlayerProvider source={source}>
                <SubtitlesPlayer />
                <VideoPlayerControlCenter className="mb-10 p-1" />
              </SubtitlePlayerProvider>
            </VideoReadyBoundary>
          </SafeAreaView>
        </VideoScreenProvider>
      </EntryModalProvider>
    </>
  );
};
