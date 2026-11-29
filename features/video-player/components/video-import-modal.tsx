import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { useVideoImport } from '../lib/use-video-import';

type VideoImportModalProps = {
  onClose: () => void;
};

export function VideoImportModal({ onClose }: VideoImportModalProps) {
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
                label="Photos"
                icon="images-outline"
                className="flex-1"
                variant="secondary"
                disabled={busy}
                onPress={() => pick('photos')}
              />
              <Button
                label="Files"
                icon="folder-outline"
                className="flex-1"
                variant="secondary"
                disabled={busy}
                onPress={() => pick('file')}
              />
            </View>

            <Text className="mb-2 mt-5 font-semibold text-foreground">Subtitles</Text>
            <Text className="mb-3 text-mutedForeground" numberOfLines={2}>
              {subtitleName ?? 'No subtitle file selected'}
            </Text>
            <Button
              label="Choose SRT file"
              variant="secondary"
              disabled={busy}
              onPress={() => pick('subtitle')}
            />

            {error && (
              <Text accessibilityRole="alert" className="mt-4 text-destructive">
                {error}
              </Text>
            )}

            <View className="mt-6 flex-row justify-end gap-3">
              <Button label="Cancel" variant="secondary" disabled={busy} onPress={close} />
              <Button
                label={saving ? 'Importing…' : 'Import'}
                loading={saving}
                disabled={!canImport}
                onPress={submit}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
