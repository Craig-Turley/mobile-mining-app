import Subtitle from './subtitle';
import { View, FlatList } from 'react-native';
import { useSubtitlePlayerContext } from '../contexts/subtitles-context';

export function SubtitlesPlayer() {
  const { subtitles, currentIndex } = useSubtitlePlayerContext();

  return (
    <View className="flex-1 bg-background p-2">
      <FlatList
        data={subtitles}
        extraData={currentIndex}
        keyExtractor={(item) => `${item.id}`}
        renderItem={({ item, index }) => (
          <Subtitle cue={item} active={currentIndex === index} />
        )}
      />
    </View>
  );
}
