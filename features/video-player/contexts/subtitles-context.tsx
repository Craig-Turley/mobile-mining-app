import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { SubtitleCue } from '@/lib/subtitles';
import { useVideo } from './video-screen-context';
import { useSubtitlePlayback } from '../lib/use-subtitles';
import { useParseSubtitlesCues } from '../lib/use-subtitle-cues';
import { MediaSource } from '../lib/player-sources';
import { ActivityIndicator, Alert, View } from 'react-native';
import { router } from 'expo-router';

export type SubtitleContextValue = {
  loading: boolean;
  error: string | null;
  subtitles: SubtitleCue[];

  currentIndex: number;
  currentSubtitle: SubtitleCue | null;

  hasCurrent: boolean;
  hasNext: boolean;
  hasPrevious: boolean;

  seekToSubtitle: (index: number) => Promise<void>;
  nextSubtitle: () => Promise<void>;
  previousSubtitle: () => Promise<void>;
  repeatSubtitle: () => Promise<void>;
};

type SubtitlePlayerProviderProps = PropsWithChildren<{
  source: MediaSource
}>;

const SubtitleContext =
  createContext<SubtitleContextValue | null>(null);

export function SubtitlePlayerProvider({ source, children }: SubtitlePlayerProviderProps) {
  const video = useVideo();
  const { data, loading, error } = useParseSubtitlesCues(source);
  const playback = useSubtitlePlayback(video, data);
  const value = { ...playback, loading, error };

  useEffect(() => {
    if (!error) return;

    Alert.alert('Subtitle error', error, [
      {
        text: 'OK',
        onPress: () => router.replace('/(tabs)/(index)'),
      },
    ]);
  }, [error]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator />
      </View>
    );
  }

  return <SubtitleContext.Provider value={value}>{children}</SubtitleContext.Provider>;
}

export function useSubtitlePlayerContext() {
  const context = useContext(SubtitleContext);

  if (!context) {
    throw new Error('useSubtitlePlayerContext must be used inside SubtitlePlayerProvider');
  }

  return context;
}
