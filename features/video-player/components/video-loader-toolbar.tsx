import { useAppTheme } from '@/theme/theme-provider';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { VideoImportModal } from './video-import-modal';

export function VideoLoaderToolbar() {
  const { colors } = useAppTheme();
  const [importVisible, setImportVisible] = useState(false);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Library',
          headerLargeTitle: false,
          headerTitleStyle: {
            color: colors.foreground,
          },
          headerTransparent: false,
          headerStyle: {
            backgroundColor: colors.background,
          },
          // headerSearchBarOptions: {
          //   placeholder: 'Search...',
          //   hideWhenScrolling: false,
          // },
        }}
      />

      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="plus" onPress={() => setImportVisible(true)}>
          Import video
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      {importVisible && <VideoImportModal onClose={() => setImportVisible(false)} />}
    </>
  );
}
