import { Button } from '@/components/ui/button';
import { allModelsQuery } from '@/db/features/models/models.queries';
import { useAppLiveQuery } from '@/db/hooks/use-app-live-query';
import { NOPQueryMapper } from '@/db/hooks/use-query';
import { useAppTheme } from '@/theme/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';

interface CustomAddModalProps {
  visible: boolean;
  initialModelApplicationId?: number | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (modelApplicationId: number) => void | Promise<void>;
}

export function CustomAddModal({
  visible,
  initialModelApplicationId,
  isSubmitting = false,
  onClose,
  onSubmit,
}: CustomAddModalProps) {
  const { colors } = useAppTheme();

  const { data: models, isLoading, error } = useAppLiveQuery(allModelsQuery(), NOPQueryMapper, []);

  const [selection, setSelection] = useState<{
    models: typeof models;
    visible: boolean;
    initialModelApplicationId: typeof initialModelApplicationId;
    id: number | null;
  }>(() => ({ models, visible, initialModelApplicationId, id: null }));
  const selectionIsCurrent =
    selection.models === models &&
    selection.visible === visible &&
    selection.initialModelApplicationId === initialModelApplicationId;

  // Reopening or refreshing the model list resets the selection before rendering children.
  if (!selectionIsCurrent) {
    setSelection({ models, visible, initialModelApplicationId, id: null });
  }

  const selectedModelId =
    models?.find((model) => selectionIsCurrent && model.applicationId === selection.id)
      ?.applicationId ??
    models?.find((model) => model.applicationId === initialModelApplicationId)?.applicationId ??
    models?.[0]?.applicationId ??
    null;

  const setSelectedModelId = (id: number) => {
    setSelection({ models, visible, initialModelApplicationId, id });
  };

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    onClose();
  };

  const handleSubmit = async () => {
    if (
      selectedModelId == null ||
      isSubmitting ||
      isLoading ||
      error != null ||
      !models?.some((model) => model.applicationId === selectedModelId)
    ) {
      return;
    }

    await onSubmit(selectedModelId);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      presentationStyle="overFullScreen"
      onRequestClose={handleClose}>
      <View className="flex-1 justify-center px-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close custom add modal"
          className="absolute inset-0 bg-black/60"
          disabled={isSubmitting}
          onPress={handleClose}
        />

        <View
          accessibilityViewIsModal
          className="overflow-hidden rounded-3xl border border-border bg-surface">
          <View className="flex-row items-center justify-between border-b border-border px-5 py-4">
            <View className="flex-1">
              <Text className="text-xl font-bold text-foreground">Add entry</Text>

              <Text className="mt-1 text-sm text-mutedForeground">
                Select the model you want to use.
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
              disabled={isSubmitting}
              className="ml-4 h-10 w-10 items-center justify-center rounded-full bg-muted"
              onPress={handleClose}>
              <Ionicons name="close" size={22} color={colors.foreground} />
            </Pressable>
          </View>

          <View className="px-5 py-5">
            <Text className="mb-2 text-sm font-semibold text-foreground">Model</Text>

            {error != null ? (
              <View className="rounded-2xl border border-border bg-background px-4 py-8">
                <Text className="text-center font-semibold text-foreground">
                  Could not load models
                </Text>
                <Text className="mt-1 text-center text-sm text-mutedForeground">
                  {error instanceof Error ? error.message : 'Close this dialog and try again.'}
                </Text>
              </View>
            ) : isLoading || (visible && models == null && error == null) ? (
              <View className="items-center justify-center rounded-2xl border border-border bg-background py-8">
                <ActivityIndicator color={colors.foreground} />
                <Text className="mt-3 text-sm text-mutedForeground">Loading models…</Text>
              </View>
            ) : models == null || models.length === 0 ? (
              <View className="items-center rounded-2xl border border-border bg-background px-4 py-8">
                <Ionicons name="warning-outline" size={26} color={colors.foreground} />

                <Text className="mt-3 text-center font-semibold text-foreground">
                  No models are available
                </Text>

                <Text className="mt-1 text-center text-sm text-mutedForeground">
                  Create a model before adding this entry.
                </Text>
              </View>
            ) : (
              <View className="mt-2 max-h-56 overflow-hidden rounded-2xl border border-border bg-background">
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={models.length > 4}>
                  {models.map((model, index) => {
                    const isSelected = model.applicationId === selectedModelId;

                    return (
                      <Pressable
                        key={model.applicationId}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: isSelected,
                        }}
                        className={`min-h-14 flex-row items-center px-4 py-3 ${
                          index !== models.length - 1 ? 'border-b border-border' : ''
                        }`}
                        onPress={() => setSelectedModelId(model.applicationId)}>
                        <Text
                          numberOfLines={2}
                          className={`flex-1 text-base ${
                            isSelected ? 'font-semibold text-primary' : 'text-foreground'
                          }`}>
                          {model.modelFormData.name}
                        </Text>

                        {isSelected && (
                          <Ionicons name="checkmark" size={21} color={colors.primary} />
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </View>

          <View className="flex-row gap-3 border-t border-border px-5 py-4">
            <View className="flex-1">
              <Button variant="secondary" disabled={isSubmitting} onPress={handleClose}>
                <Text className="text-sm font-semibold text-foreground">Cancel</Text>
              </Button>
            </View>

            <View className="flex-1">
              <Button
                disabled={
                  selectedModelId == null ||
                  models == null ||
                  models.length === 0 ||
                  isLoading ||
                  isSubmitting ||
                  error != null ||
                  !models.some((model) => model.applicationId === selectedModelId)
                }
                onPress={handleSubmit}>
                <Text className="text-sm font-semibold text-primaryForeground">
                  {isSubmitting ? 'Adding…' : 'Add'}
                </Text>
              </Button>
            </View>
          </View>

          {isSubmitting && (
            <View className="bg-surface/70 absolute inset-0 items-center justify-center">
              <ActivityIndicator color={colors.foreground} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
