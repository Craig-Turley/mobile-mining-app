import { useVideoPlayer, VideoPlayer } from 'expo-video';
import {
  createContext,
  PropsWithChildren,
  RefObject,
  useCallback,
  useContext,
  useEffect,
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
  subscribeToTimeUpdates: (
    listener: TimeUpdateListener
  ) => () => void;
};

export const VideoContext =
  createContext<VideoContextValue | null>(null);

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
    throw new Error(
      'useVideo must be used within a VideoProvider'
    );
  }

  return context;
}

type VideoScreenProviderProps = PropsWithChildren<{
  source: MediaSource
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
  source: LocalMediaSource
}>;

export function LocalVideoProvider({
  source,
  children,
}: LocalProviderProps) {
  const player = useVideoPlayer(buildFullPath(source.relativePath), (player) => {
    player.timeUpdateEventInterval = 0.1;
  });

  const { isPlaying: playing } = useEvent(
    player,
    'playingChange',
    { isPlaying: player.playing }
  );

  const { status } = useEvent(
    player,
    'statusChange',
    { status: player.status }
  );

  const [initialized, setInitialized] = useState(
    player.status === 'readyToPlay'
  );

  useEffect(() => {
    if (status === 'readyToPlay') {
      setInitialized(true);
    }
  }, [status]);

  const methods = useMemo<
    Omit<VideoContextValue, 'playing' | 'ready'>
  >(
    () => ({
      play: async () => {
        player.play();
      },

      pause: async () => {
        player.pause();
      },

      seekTo: async (seconds) => {
        player.currentTime = seconds;
      },

      getTimestamp: async () => {
        return player.currentTime;
      },

      subscribeToTimeUpdates: (listener) => {
        const subscription = player.addListener(
          'timeUpdate',
          ({ currentTime }) => listener(currentTime)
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

  const viewValue = useMemo<VideoViewContextValue>(
    () => ({ type: 'local', player }),
    [player]
  );

  return (
    <VideoContext.Provider value={value}>
      <VideoViewContext.Provider value={viewValue}>
        {children}
      </VideoViewContext.Provider>
    </VideoContext.Provider>
  );
}

type YoutubeProviderProps = PropsWithChildren<{
  source: YoutubeMediaSource
}>;

export function YoutubeVideoProvider({
  source,
  children,
}: YoutubeProviderProps) {
  const playerRef = useRef<YoutubeIframeRef>(null);

  const [initialized, setInitialized] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playRequested, setPlayRequested] = useState(false);
  const onReady = useCallback(() => setInitialized(true), []);

  const getPlayer = useCallback(() => {
    if (!playerRef.current) {
      throw new Error('YouTube player is unavailable');
    }

    return playerRef.current;
  }, []);

  const onChangeState = useCallback((state: string) => {
    setPlaying(state === 'playing');

    if (state === 'playing') {
      setPlayRequested(true);
    }

    if (state === 'paused' || state === 'ended') {
      setPlayRequested(false);
    }
  }, []);

  const methods = useMemo<
    Omit<VideoContextValue, 'playing' | 'ready'>
  >(
    () => ({
      play: async () => {
        setPlayRequested(true);
      },

      pause: async () => {
        setPlayRequested(false);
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
            const timestamp =
              await getPlayer().getCurrentTime();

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
      <VideoViewContext.Provider value={viewValue}>
        {children}
      </VideoViewContext.Provider>
    </VideoContext.Provider>
  );
}
