import React from 'react';
import { View, Text, Pressable, ViewProps, Alert } from 'react-native';
import { VideoLoaderToolbar } from './components/video-loader-toolbar';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/theme-provider';
import { FlatList } from 'react-native-gesture-handler';
import { useAppLiveQuery } from '@/db/hooks/use-app-live-query';
import { videosQuery } from '@/db/features/files/files.queries';
import { deleteVideo, insertSubtitle } from '@/db/features/files/files.services';
import { NOPQueryMapper } from '@/db/hooks/use-query';
import {
  AnchoredMenu,
  AnchoredMenuContent,
  AnchoredMenuItem,
  AnchoredMenuTrigger,
} from '@/components/ui/anchored-menu';
import { LocalMediaSource } from './lib/player-sources';
import { cn } from '@/utils/cn';
import { getFile } from '@/lib/file-system';

export const VideoLibraryScreen: React.FC = () => {
  const { data, isError } = useAppLiveQuery(videosQuery(), NOPQueryMapper);

  return (
    <View className="flex-1 gap-4 bg-background p-4">
      <VideoLoaderToolbar />
      <YoutubeButton />
      <View className="flex-1">
        {isError ? (
          <View>
            <Text className="text-foreground">There was an error retrieving your videos</Text>
          </View>
        ) : (
          <FlatList
            data={data}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{
              paddingBottom: 8,
              gap: 12,
            }}
            renderItem={(v) => (
              <VideoRow
                videoId={v.item.id}
                videoName={v.item.name}
                relativePath={v.item.relative_path}
              />
            )}
            keyExtractor={(v) => String(v.id)}
          />
        )}
      </View>
    </View>
  );
};

const YoutubeButton: React.FC = () => {
  const openWebview = () => {
    router.push({
      pathname: '/youtube-web-view',
    });
  };

  return (
    <Pressable onPress={openWebview}>
      <View className={cn('w-full flex-row items-center gap-3 rounded-2xl p-3', 'bg-surface')}>
        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-background">
          <Ionicons name="logo-youtube" size={20} className="text-primary" />
        </View>

        <View className="min-w-0 flex-1">
          <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
            Watch from YouTube
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={20} className="shrink-0 text-mutedForeground" />
      </View>
    </Pressable>
  );
};

interface VideoRowProps extends ViewProps {
  videoId: number;
  videoName: string;
  relativePath: string;
}

const VideoRow = ({ videoId, videoName, relativePath }: VideoRowProps) => {
  const { colors } = useAppTheme();

  return (
    <View className="flex-row items-center overflow-hidden rounded-2xl border border-border bg-surface">
      <Pressable
        className="active:bg-background/40 min-h-16 min-w-0 flex-1 flex-row items-center gap-3 p-3"
        accessibilityRole="button"
        accessibilityLabel={`Play ${videoName}`}
        onPress={() => {
          router.push({
            pathname: '/video-player',
            params: {
              sourceString: JSON.stringify({
                type: 'local',
                videoId,
                relativePath,
              } satisfies LocalMediaSource),
            },
          });
        }}>
        <Text
          className="flex-1 text-base font-semibold text-foreground"
          numberOfLines={1}
          ellipsizeMode="tail">
          {videoName}
        </Text>
      </Pressable>

      <AnchoredMenu>
        <AnchoredMenuTrigger
          className="mr-2 h-12 w-12"
          hitSlop={0}
          accessibilityLabel={`Open actions for ${videoName}`}>
          <Ionicons name="ellipsis-vertical" size={18} color={colors.mutedForeground} />
        </AnchoredMenuTrigger>

        <AnchoredMenuContent>
          <AnchoredMenuItem
            accessibilityLabel="Re-associate Subtitles"
            onPress={async () => {
              try {
                const file = await getFile({ src: 'file' });
                if (file === undefined) return;
                await insertSubtitle(videoId, file);
              } catch (error) {
                Alert.alert(
                  'Subtitle error',
                  error instanceof Error
                    ? error.message
                    : 'There was an issue with the provided subtitle file'
                );
              }
            }}>
            <Ionicons name="remove-circle-outline" size={18} color={colors.foreground} />
            <Text className="flex-1 text-[15px] font-medium text-foreground">
              Re-associate Subtitles
            </Text>
          </AnchoredMenuItem>

          <View className="mx-3 h-px bg-border" />

          <AnchoredMenuItem
            accessibilityLabel="Delete"
            onPress={async () => {
              await deleteVideo(videoId);
            }}>
            <Ionicons name="trash-outline" size={18} color={colors.destructive} />
            <Text className="flex-1 text-[15px] font-medium text-destructive">Delete</Text>
          </AnchoredMenuItem>
        </AnchoredMenuContent>
      </AnchoredMenu>
    </View>
  );
};
