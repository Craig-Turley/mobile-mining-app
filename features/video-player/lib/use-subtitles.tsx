import { useCallback, useEffect, useState } from 'react';
import { SubtitleCue } from '@/lib/subtitles';
import { VideoContextValue } from '../contexts/video-screen-context';

export function findCurrentSubtitleIndex(
  subtitles: SubtitleCue[],
  currentTime: number
): number {
  let left = 0;
  let right = subtitles.length - 1;
  let result = -1;
  const currentTimeMs = Math.round(currentTime * 1000);

  while (left <= right) {
    const mid = Math.floor((left + right) / 2);

    // NOTE: players can report a seek position fractionally below the cue start. so annoying
    if (Math.round(subtitles[mid].start * 1000) <= currentTimeMs) {
      result = mid;
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }

  return result;
}

export type SubtitleContextValue = {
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

type SubtitlePlayer = Pick<
  VideoContextValue,
  'seekTo' | 'getTimestamp' | 'subscribeToTimeUpdates'
>;

export function useSubtitlePlayback(
  player: SubtitlePlayer,
  subtitles: SubtitleCue[]
): SubtitleContextValue {
  const {
    seekTo,
    getTimestamp,
    subscribeToTimeUpdates,
  } = player;

  const [currentIndex, setCurrentIndex] = useState(-1);

  const currentSubtitle = subtitles[currentIndex] ?? null;

  const hasCurrent = currentSubtitle !== null;
  const hasNext = currentIndex + 1 < subtitles.length;
  const hasPrevious = currentIndex > 0;

  useEffect(() => {
    let cancelled = false;
    let receivedUpdate = false;

    const update = (timestamp: number) => {
      if (cancelled) return;

      setCurrentIndex(
        findCurrentSubtitleIndex(subtitles, timestamp)
      );
    };

    const unsubscribe = subscribeToTimeUpdates((timestamp) => {
      receivedUpdate = true;
      update(timestamp);
    });

    void getTimestamp()
      .then((timestamp) => {
        if (!receivedUpdate) {
          update(timestamp);
        }
      })
      .catch(console.error);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    subtitles,
    getTimestamp,
    subscribeToTimeUpdates,
  ]);

  const seekToSubtitle = useCallback(
    async (index: number) => {
      const subtitle = subtitles[index];

      if (!subtitle) return;

      await seekTo(subtitle.start);

      setCurrentIndex(index);
    },
    [subtitles, seekTo]
  );

  const nextSubtitle = useCallback(async () => {
    await seekToSubtitle(currentIndex + 1);
  }, [currentIndex, seekToSubtitle]);

  const previousSubtitle = useCallback(async () => {
    await seekToSubtitle(currentIndex - 1);
  }, [currentIndex, seekToSubtitle]);

  const repeatSubtitle = useCallback(async () => {
    await seekToSubtitle(currentIndex);
  }, [currentIndex, seekToSubtitle]);

  return {
    subtitles,
    currentIndex,
    currentSubtitle,

    hasCurrent,
    hasNext,
    hasPrevious,

    seekToSubtitle,
    nextSubtitle,
    previousSubtitle,
    repeatSubtitle,
  };
}
