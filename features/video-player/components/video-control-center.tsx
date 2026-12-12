import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { View, ViewProps } from 'react-native';
import { useVideo } from '../contexts/video-screen-context';
import { useSubtitlePlayerContext } from '../contexts/subtitles-context';
import { cn } from '@/utils/cn';

type ControlButtonProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  variant?: 'plain' | 'outline' | 'primary';
  iconClassName?: string;
  accessibilityLabel?: string;
};

const ControlButton = ({
  icon,
  onPress,
  variant = 'plain',
  iconClassName,
  accessibilityLabel,
}: ControlButtonProps) => {
  const variants = {
    plain: {
      button: '',
      icon: 'text-foreground',
    },
    outline: {
      button: 'border border-primary bg-surfaceElevated',
      icon: 'text-primary',
    },
    primary: {
      button: 'bg-primary',
      icon: 'text-foreground',
    },
  };

  const styles = variants[variant];

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={`items-center justify-center rounded-full p-5 ${styles.button}`}
      onPress={onPress}>
      <Ionicons name={icon} size={28} className={iconClassName ?? styles.icon} />
    </TouchableOpacity>
  );
};

export type VideoPlayerControlCenterProps = ViewProps;

export default function VideoPlayerControlCenter({
  className,
  ...rest
}: VideoPlayerControlCenterProps) {
  const { playing, play, pause } = useVideo();
  const { previousSubtitle, repeatSubtitle, nextSubtitle } = useSubtitlePlayerContext();

  return (
    <View className={cn('w-full flex-row items-center justify-evenly p-2', className)} {...rest}>
      <ControlButton icon="close-outline" onPress={router.back} />

      <ControlButton icon="play-skip-back-outline" onPress={previousSubtitle} />

      <ControlButton icon="reload" variant="outline" onPress={repeatSubtitle} />

      <ControlButton
        icon={playing ? 'pause' : 'play'}
        accessibilityLabel={playing ? 'Pause video' : 'Play video'}
        variant="primary"
        onPress={playing ? pause : play}
      />

      <ControlButton icon="play-skip-forward-outline" onPress={nextSubtitle} />
    </View>
  );
}
