import { useVideoPlayer, VideoPlayer } from 'expo-video';
import {
  createContext,
  PropsWithChildren,
  RefObject,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { YoutubeIframeRef } from 'react-native-youtube-iframe';
import { useEvent } from 'expo';
import { LocalMediaSource, MediaSource, YoutubeMediaSource } from '../lib/player-sources';
import { buildFullPath } from '@/lib/file-system';

// playback methods are source-independent but view bindings stay source-specific
export type TimeUpdateListener = (seconds: number) => void;
export type VideoContextValue = {
  ready: boolean;
  playing: boolean;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  getTimestamp: () => Promise<number>;
  subscribeToTimeUpdates: (listener: TimeUpdateListener) => () => void;
};

export const VideoContext = createContext<VideoContextValue | null>(null);

type VideoViewContextValue =
  | { type: 'local'; player: VideoPlayer }
  | {
      type: 'youtube';
      playerRef: RefObject<YoutubeIframeRef | null>;
      videoId: string;
      playRequested: boolean;
      onReady: () => void;
      onChangeState: (state: string) => void;
    };

const VideoViewContext = createContext<VideoViewContextValue | null>(null);

export function useVideoView() {
  const context = useContext(VideoViewContext);

  if (!context) {
    throw new Error('useVideoView must be used within a VideoScreenProvider');
  }

  return context;
}

export function useVideo() {
  const context = useContext(VideoContext);

  if (!context) {
    throw new Error('useVideo must be used within a VideoProvider');
  }

  return context;
}

type VideoScreenProviderProps = PropsWithChildren<{
  source: MediaSource;
}>;

export function VideoScreenProvider({ children, source }: VideoScreenProviderProps) {
  switch (source.type) {
    case 'local':
      return <LocalVideoProvider source={source}>{children}</LocalVideoProvider>;

    case 'youtube':
      return <YoutubeVideoProvider source={source}>{children}</YoutubeVideoProvider>;
  }
}

type LocalProviderProps = PropsWithChildren<{
  source: LocalMediaSource;
}>;

export function LocalVideoProvider({ source, children }: LocalProviderProps) {
  const player = useVideoPlayer(buildFullPath(source.relativePath), (player) => {
    player.timeUpdateEventInterval = 0.1;
  });

  const { isPlaying: playing } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const { status } = useEvent(player, 'statusChange', { status: player.status });

  const [initializedPlayer, setInitializedPlayer] = useState<VideoPlayer | null>(() =>
    player.status === 'readyToPlay' ? player : null
  );
  const initialized = initializedPlayer === player || status === 'readyToPlay';
  if (status === 'readyToPlay' && initializedPlayer !== player) {
    setInitializedPlayer(player);
  }

  const methods = useMemo<Omit<VideoContextValue, 'playing' | 'ready'>>(
    () => ({
      play: async () => {
        player.play();
      },

      pause: async () => {
        player.pause();
      },

      seekTo: async (seconds) => {
        // Expo Video exposes absolute seeking through this native player's mutable property.
        // eslint-disable-next-line react-hooks/immutability
        player.currentTime = seconds;
      },

      getTimestamp: async () => {
        return player.currentTime;
      },

      subscribeToTimeUpdates: (listener) => {
        const subscription = player.addListener('timeUpdate', ({ currentTime }) =>
          listener(currentTime)
        );

        return () => subscription.remove();
      },
    }),
    [player]
  );

  const value = useMemo<VideoContextValue>(
    () => ({
      ready: initialized,
      playing,
      ...methods,
    }),
    [initialized, playing, methods]
  );

  const viewValue = useMemo<VideoViewContextValue>(() => ({ type: 'local', player }), [player]);

  return (
    <VideoContext.Provider value={value}>
      <VideoViewContext.Provider value={viewValue}>{children}</VideoViewContext.Provider>
    </VideoContext.Provider>
  );
}

type YoutubeProviderProps = PropsWithChildren<{
  source: YoutubeMediaSource;
}>;

export function YoutubeVideoProvider({ source, children }: YoutubeProviderProps) {
  const playerRef = useRef<YoutubeIframeRef>(null);

  const [initialized, setInitialized] = useState(false);
  const [playback, setPlayback] = useState({
    reportedPlaying: false,
    requestedPlaying: false,
    pending: false,
  });
  const playRequested = playback.requestedPlaying;
  // Let another tap reverse an outstanding command, including during buffering.
  const playing = playback.pending ? playRequested : playback.reportedPlaying;
  const onReady = useCallback(() => setInitialized(true), []);

  const getPlayer = useCallback(() => {
    if (!playerRef.current) {
      throw new Error('YouTube player is unavailable');
    }

    return playerRef.current;
  }, []);

  const onChangeState = useCallback((state: string) => {
    if (state !== 'playing' && state !== 'paused' && state !== 'ended') return;
    const reportedPlaying = state === 'playing';
    setPlayback((previous) => {
      // An older state notification must not cancel a newer custom-control command.
      if (previous.pending && reportedPlaying !== previous.requestedPlaying) {
        return { ...previous, reportedPlaying };
      }
      // Once acknowledged, native iframe controls become authoritative again.
      return { reportedPlaying, requestedPlaying: reportedPlaying, pending: false };
    });
  }, []);

  const methods = useMemo<Omit<VideoContextValue, 'playing' | 'ready'>>(
    () => ({
      play: async () => {
        setPlayback((previous) => ({ ...previous, requestedPlaying: true, pending: true }));
      },

      pause: async () => {
        setPlayback((previous) => ({ ...previous, requestedPlaying: false, pending: true }));
      },

      seekTo: async (seconds) => {
        getPlayer().seekTo(seconds, true);
      },

      getTimestamp: async () => {
        return getPlayer().getCurrentTime();
      },

      subscribeToTimeUpdates: (listener) => {
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;

        async function update() {
          if (cancelled) return;

          try {
            const timestamp = await getPlayer().getCurrentTime();

            if (!cancelled) {
              listener(timestamp);
            }
          } catch (error) {
            if (!cancelled) {
              console.warn(error);
            }
          } finally {
            if (!cancelled) {
              timer = setTimeout(update, 200);
            }
          }
        }

        void update();

        return () => {
          cancelled = true;
          clearTimeout(timer);
        };
      },
    }),
    [getPlayer]
  );

  const value = useMemo<VideoContextValue>(
    () => ({
      ready: initialized,
      playing,
      ...methods,
    }),
    [initialized, playing, methods]
  );

  const viewValue = useMemo<VideoViewContextValue>(
    () => ({
      type: 'youtube',
      playerRef,
      videoId: source.videoId,
      playRequested,
      onReady,
      onChangeState,
    }),
    [source.videoId, playRequested, onReady, onChangeState]
  );

  return (
    <VideoContext.Provider value={value}>
      <VideoViewContext.Provider value={viewValue}>{children}</VideoViewContext.Provider>
    </VideoContext.Provider>
  );
}
