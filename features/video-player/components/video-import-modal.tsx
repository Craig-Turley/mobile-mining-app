import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/theme-provider';
import { Button } from '@/components/ui/button';
import { useVideoImport } from '../lib/use-video-import';

type VideoImportModalProps = {
  onClose: () => void;
};

export function VideoImportModal({ onClose }: VideoImportModalProps) {
  const { colors } = useAppTheme();
  const { videoName, subtitleName, error, busy, saving, canImport, close, pick, submit } =
    useVideoImport(onClose);

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      onRequestClose={close}>
      <View className="flex-1 justify-center px-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel video import"
          className="absolute inset-0 bg-black/60"
          disabled={busy}
          onPress={close}
        />
        <View
          accessibilityViewIsModal
          className="max-h-[85%] rounded-3xl border border-border bg-surface p-5">
          <ScrollView>
            <Text className="text-xl font-bold text-foreground">Import video</Text>
            <Text className="mt-2 text-mutedForeground">
              Choose a video and its SRT subtitle file. Both are required.
            </Text>

            <Text className="mb-2 mt-5 font-semibold text-foreground">Video</Text>
            <Text className="mb-3 text-mutedForeground" numberOfLines={2}>
              {videoName ?? 'No video selected'}
            </Text>
            <View className="flex-row gap-3">
              <Button
                className="flex-1"
                variant="secondary"
                disabled={busy}
                onPress={() => pick('photos')}>
                <Ionicons name="images-outline" size={18} color={colors.foreground} />
                <Text className="text-sm font-semibold text-foreground">Photos</Text>
              </Button>
              <Button
                className="flex-1"
                variant="secondary"
                disabled={busy}
                onPress={() => pick('file')}>
                <Ionicons name="folder-outline" size={18} color={colors.foreground} />
                <Text className="text-sm font-semibold text-foreground">Files</Text>
              </Button>
            </View>

            <Text className="mb-2 mt-5 font-semibold text-foreground">Subtitles</Text>
            <Text className="mb-3 text-mutedForeground" numberOfLines={2}>
              {subtitleName ?? 'No subtitle file selected'}
            </Text>
            <Button variant="secondary" disabled={busy} onPress={() => pick('subtitle')}>
              <Text className="text-sm font-semibold text-foreground">Choose SRT file</Text>
            </Button>

            {error && (
              <Text accessibilityRole="alert" className="mt-4 text-destructive">
                {error}
              </Text>
            )}

            <View className="mt-6 flex-row justify-end gap-3">
              <Button variant="secondary" disabled={busy} onPress={close}>
                <Text className="text-sm font-semibold text-foreground">Cancel</Text>
              </Button>
              <Button
                accessibilityLabel={saving ? 'Importing video' : 'Import'}
                accessibilityState={{ busy: saving }}
                disabled={!canImport}
                onPress={submit}>
                {saving ? (
                  <ActivityIndicator />
                ) : (
                  <Text className="text-sm font-semibold text-primaryForeground">Import</Text>
                )}
              </Button>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
