import Subtitle from './subtitle';
import { View, FlatList } from 'react-native';
import { useSubtitlePlayerContext } from '../contexts/subtitles-context';
import { useEffect, useRef } from 'react';
import { SubtitleCue } from '@/lib/subtitles';

export function SubtitlesPlayer() {
  const { subtitles, currentIndex } = useSubtitlePlayerContext();
  const flatListRef = useRef<FlatList<SubtitleCue>>(null);
  const scrollTarget = useRef<{ index: number; retried: boolean } | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (currentIndex < 0 || currentIndex >= subtitles.length) return;
    scrollTarget.current = { index: currentIndex, retried: false };
    flatListRef.current?.scrollToIndex({
      index: currentIndex,
      animated: true,
      viewPosition: 0,
    });

    return () => {
      scrollTarget.current = null;
      if (retryTimer.current !== null) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
  }, [currentIndex, subtitles]);

  return (
    <View className="flex-1 bg-background p-2">
      <FlatList
        ref={flatListRef}
        data={subtitles}
        extraData={currentIndex}
        keyExtractor={(item) => `${item.id}`}
        renderItem={({ item, index }) => <Subtitle cue={item} active={currentIndex === index} />}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          const target = scrollTarget.current;
          if (!target || target.index !== index || target.retried) return;

          target.retried = true;
          flatListRef.current?.scrollToOffset({
            offset: averageItemLength * index,
            animated: false,
          });

          retryTimer.current = setTimeout(() => {
            retryTimer.current = null;
            if (scrollTarget.current !== target) return;

            flatListRef.current?.scrollToIndex({
              index: target.index,
              animated: true,
              viewPosition: 0,
            });
          }, 250);
        }}
      />
    </View>
  );
}
