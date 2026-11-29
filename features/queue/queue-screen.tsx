import React, { useState } from 'react';
import { cssInterop } from 'nativewind';
import { ActivityIndicator, View, Text, FlatList, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { QueueItemWithModel } from '@/db/app/schema';
import { NOPQueryMapper } from '@/db/hooks/use-query';
import { useAppLiveQuery } from '@/db/hooks/use-app-live-query';
import {
  allQueueItemsQuery,
  clearQueueQuery,
  deleteFromQueueQuery,
} from '@/db/features/queue/queue.queries';
import { Button } from '@/components/ui/button';
import {
  AnchoredMenu,
  AnchoredMenuContent,
  AnchoredMenuItem,
  AnchoredMenuTrigger,
} from '@/components/ui/anchored-menu';
import { cn } from '@/utils/cn';
import { QueueToolbar } from './components/queue-toolbar';
import { CustomExportModal } from './components/custom-export-modal';
import { exportQueueToAnki } from './lib/export-to-anki';
import { clearQueue } from './lib/clear-queue-alert';
import { SafeAreaView } from 'react-native-safe-area-context';

cssInterop(Ionicons, {
  className: {
    target: 'style',
    nativeStyleToProp: {
      color: true,
    },
  },
});

export const QueueScreen: React.FC = () => {
  const { data: queuedItems, isLoading } = useAppLiveQuery(allQueueItemsQuery(), NOPQueryMapper);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const exportFunc = async (deckId: number) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportQueueToAnki(deckId, queuedItems);
      clearQueue(clearQueueQuery);
    } catch (error) {
      console.error('Failed to export Anki deck:', error);
      Alert.alert('Anki export failed', error instanceof Error ? error.message : String(error));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <QueueToolbar />
      {isLoading ? (
        <View className="flex-1">
          <Text className="text-foreground">Loading...</Text>
        </View>
      ) : (
        <FlatList
          data={queuedItems}
          contentInsetAdjustmentBehavior="automatic"
          className="flex-1"
          contentContainerClassName="gap-3 p-3"
          renderItem={({ item }) => <QueueRow queItem={item} />}
          keyExtractor={(item) => String(item.applicationId)}
        />
      )}
      {/* NativeTabs already applies the bottom safe area on Android. */}
      <SafeAreaView style={{ flex: 0 }}>
        <View className="shrink-0 bg-background px-4 pb-4 pt-3">
          <Button
            accessibilityLabel="Export"
            onPress={async () => {
              setIsModalOpen(true);
            }}
            disabled={isLoading || queuedItems.length === 0 || isExporting}
            accessibilityState={{ busy: isExporting }}>
            {isExporting ? (
              <ActivityIndicator />
            ) : (
              <Text className="text-sm font-semibold text-primaryForeground">Export</Text>
            )}
          </Button>
        </View>
      </SafeAreaView>

      <CustomExportModal
        visible={isModalOpen}
        initialDeckApplicationId={0}
        isSubmitting={isExporting}
        onClose={() => setIsModalOpen(false)}
        onSubmit={exportFunc}
      />
    </View>
  );
};

const QueueRow: React.FC<{ queItem: QueueItemWithModel }> = ({ queItem }) => {
  const title = queItem.entry.expression;
  const model = queItem.model.name;

  return (
    <View
      className={cn(
        'w-full flex-row items-start gap-3 rounded-2xl',
        'border border-border bg-surface p-4'
      )}>
      <View className="min-w-0 flex-1 gap-2 active:opacity-70">
        <Text className="shrink font-semibold text-foreground" numberOfLines={1}>
          {title}
        </Text>
        {queItem.entry.reading !== '' && queItem.entry.reading !== title && (
          <Text className="text-sm text-mutedForeground">{queItem.entry.reading}</Text>
        )}

        <View className="flex-row items-center gap-1">
          <Ionicons name="layers" size={14} className="text-mutedForeground" />

          <Text className="shrink text-sm text-mutedForeground" numberOfLines={1}>
            {model}
          </Text>
        </View>
      </View>

      <AnchoredMenu>
        <AnchoredMenuTrigger className="shrink-0" accessibilityLabel={`Open actions for ${title}`}>
          <Ionicons name="ellipsis-vertical" size={18} className="text-mutedForeground" />
        </AnchoredMenuTrigger>

        <AnchoredMenuContent>
          <AnchoredMenuItem
            accessibilityLabel="Delete"
            onPress={async () => deleteFromQueueQuery(queItem.applicationId)}>
            <Ionicons name="trash-outline" size={18} className="text-destructive" />
            <Text className="flex-1 text-[15px] font-medium text-destructive">Delete</Text>
          </AnchoredMenuItem>
        </AnchoredMenuContent>
      </AnchoredMenu>
    </View>
  );
};
