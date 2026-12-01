import React from 'react';
import { View, Text, FlatList, Linking, Alert } from 'react-native';
import { cssInterop, remapProps } from 'nativewind';
import { Ionicons } from '@expo/vector-icons';
import { DictionariesToolbar } from './components/dictionaries-toolbar';
import {
  AnchoredMenu,
  AnchoredMenuContent,
  AnchoredMenuItem,
  AnchoredMenuTrigger,
} from '@/components/ui/anchored-menu';
import { NOPMutationMapper, useAppLiveQuery } from '@/db/hooks/use-app-live-query';
import {
  deleteDictionaryByIdQuery,
  getDictionariesQuery,
} from '@/db/features/dictionaries/dictionaries.queries';
import { NOPQueryMapper } from '@/db/hooks/use-query';
import { StoredDictionary } from '@/db/dictionaries/schema';
import { useMutation } from '@/db/hooks/use-mutation';
import { cn } from '@/utils/cn';
import { NoDictionaries } from './components/no-dictionaries';
import { Button } from '@/components/ui/button';

remapProps(FlatList, {
  className: 'style',
  contentContainerClassName: 'contentContainerStyle',
});

cssInterop(Ionicons, {
  className: {
    target: 'style',
    nativeStyleToProp: { color: true },
  },
});

export const DictionariesScreen = () => {
  const { data: dictionaries, isLoading: isDictionariesLoading } = useAppLiveQuery(
    getDictionariesQuery(),
    NOPQueryMapper
  );

  const hasDictionaries = dictionaries.length > 0;

  const openGorakuWebsite = async () => {
    try {
      await Linking.openURL('https://goraku.app/dictionaries');
    } catch {
      Alert.alert('Unable to open website', 'Please visit https://goraku.app/dictionaries in your browser.');
    }
  };

  return (
    <View className="flex-1 bg-background">
      <DictionariesToolbar />
      {isDictionariesLoading ? (
        <Text className="text-foreground">Loading...</Text>
      ) : hasDictionaries ? (
        <FlatList
          data={dictionaries}
          contentInsetAdjustmentBehavior="automatic"
          className="flex-1"
          contentContainerClassName="p-3"
          renderItem={({ item }) => <DictionaryRow dictionary={item} />}
          keyExtractor={(item) => String(item.id)}
        />
      ) : (
        <View className="flex-1 items-center justify-center gap-4 p-4">
          <Text className="text-center text-foreground">No dictionaries detected. Please visit the Goraku website to find compatible dictionaries!</Text>
          <Button accessibilityRole="link" onPress={openGorakuWebsite}>
            <Text className="font-semibold text-primaryForeground">Visit Goraku</Text>
          </Button>
        </View>
      )}
    </View>
  );
};

const DictionaryRow: React.FC<{ dictionary: StoredDictionary }> = ({ dictionary }) => {
  const { mutate, isPending } = useMutation(deleteDictionaryByIdQuery, NOPMutationMapper);
  return (
    <View
      className={cn(
        'w-full flex-row items-start gap-3 rounded-2xl',
        'border border-border bg-surface p-4'
      )}>
      <Text className="flex-1 text-foreground">{dictionary.title}</Text>
      <AnchoredSettings id={dictionary.id} deleteById={mutate} disabled={isPending} />
    </View>
  );
};

const AnchoredSettings: React.FC<{
  id: number;
  deleteById: (id: number) => void;
  disabled: boolean;
}> = ({ id, disabled, deleteById }) => {
  return (
    <AnchoredMenu>
      <AnchoredMenuTrigger>
        <Ionicons name="ellipsis-vertical" size={18} className="text-mutedForeground" />
      </AnchoredMenuTrigger>
      <AnchoredMenuContent>
        <AnchoredMenuItem
          accessibilityLabel="Delete"
          disabled={disabled}
          onPress={() => deleteById(id)}>
          <Ionicons name="trash-outline" size={18} className="text-destructive" />
          <Text className="flex-1 text-[15px] font-medium text-destructive">Delete</Text>
        </AnchoredMenuItem>
      </AnchoredMenuContent>
    </AnchoredMenu>
  );
};
