import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type PressableProps,
  type ViewProps,
  type ViewInstance,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { cn } from '@/utils/cn';

type Anchor = { x: number; y: number; width: number; height: number };

type AnchoredMenuProps = {
  children: React.ReactNode;
  disabled?: boolean;
  menuWidth?: number;
  accessibilityLabel?: string;
  enableHaptics?: boolean;
};

type AnchoredMenuContextValue = {
  setTrigger: (instance: ViewInstance | null) => void;
  visible: boolean;
  anchor: Anchor | null;
  disabled: boolean;
  menuWidth: number;
  accessibilityLabel: string;
  openMenu: () => void;
  closeMenu: () => void;
  runAction: (action: () => void) => void;
};

const AnchoredMenuContext = createContext<AnchoredMenuContextValue | null>(null);

function useAnchoredMenu() {
  const context = useContext(AnchoredMenuContext);
  if (!context) {
    throw new Error('Anchored menu components must be used inside AnchoredMenu.');
  }
  return context;
}

const DEFAULT_MENU_WIDTH = 190;
const SCREEN_PADDING = 12;
const MENU_GAP = 4;

export function AnchoredMenu({
  children,
  disabled = false,
  menuWidth = DEFAULT_MENU_WIDTH,
  accessibilityLabel = 'Open menu',
  enableHaptics = true,
}: AnchoredMenuProps) {
  const triggerRef = useRef<ViewInstance>(null);
  const openRef = useRef(false);
  const measurementId = useRef(0);
  const [visible, setVisible] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const setTrigger = useCallback((instance: ViewInstance | null) => {
    triggerRef.current = instance;
  }, []);

  // Reset this component's state before rendering children, not in an effect.
  if (disabled && visible) setVisible(false);

  const closeMenu = useCallback(() => {
    openRef.current = false;
    measurementId.current += 1;
    setVisible(false);
  }, []);

  useEffect(() => {
    if (disabled) {
      openRef.current = false;
      measurementId.current += 1;
    }
  }, [disabled]);

  useEffect(
    () => () => {
      openRef.current = false;
      measurementId.current += 1;
    },
    []
  );

  const openMenu = useCallback(() => {
    if (disabled || openRef.current || !triggerRef.current) return;

    openRef.current = true;
    const id = ++measurementId.current;
    triggerRef.current.measureInWindow((x, y, width, height) => {
      if (!openRef.current || measurementId.current !== id) return;

      setAnchor({ x, y, width, height });
      setVisible(true);

      if (enableHaptics) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((error: unknown) => {
          if (__DEV__) console.warn('Menu haptic feedback is unavailable:', error);
        });
      }
    });
  }, [disabled, enableHaptics]);

  const runAction = useCallback(
    (action: () => void) => {
      if (!openRef.current) return;
      closeMenu();
      requestAnimationFrame(action);
    },
    [closeMenu]
  );

  const value = useMemo<AnchoredMenuContextValue>(
    () => ({
      setTrigger,
      visible: visible && !disabled,
      anchor,
      disabled,
      menuWidth,
      accessibilityLabel,
      openMenu,
      closeMenu,
      runAction,
    }),
    [
      setTrigger,
      visible,
      anchor,
      disabled,
      menuWidth,
      accessibilityLabel,
      openMenu,
      closeMenu,
      runAction,
    ]
  );

  return <AnchoredMenuContext.Provider value={value}>{children}</AnchoredMenuContext.Provider>;
}

export function AnchoredMenuTrigger({
  children,
  className,
  disabled = false,
  hitSlop = 12,
  accessibilityLabel,
  accessibilityState,
  onPress,
  ...props
}: PressableProps & { className?: string }) {
  const {
    setTrigger,
    disabled: menuDisabled,
    accessibilityLabel: menuAccessibilityLabel,
    visible,
    openMenu,
  } = useAnchoredMenu();
  const isDisabled = menuDisabled || !!disabled;

  return (
    <View ref={setTrigger} collapsable={false}>
      <Pressable
        {...props}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? menuAccessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled: isDisabled, expanded: visible }}
        disabled={isDisabled}
        hitSlop={hitSlop}
        onPress={(event) => {
          if (isDisabled) return;
          onPress?.(event);
          if (!event.isDefaultPrevented()) openMenu();
        }}
        className={cn(
          'active:bg-muted/50 items-center justify-center rounded-full',
          isDisabled && 'opacity-40',
          className
        )}>
        {children}
      </Pressable>
    </View>
  );
}

export function AnchoredMenuContent({
  children,
  className,
  style,
  onLayout,
  ...props
}: ViewProps & { className?: string }) {
  const menu = useAnchoredMenu();
  const window = useWindowDimensions();
  const [measurement, setMeasurement] = useState<{ anchor: Anchor; height: number } | null>(null);
  const { anchor } = menu;

  if (!menu.visible || !anchor) return null;

  const width = Math.min(menu.menuWidth, Math.max(0, window.width - SCREEN_PADDING * 2));
  const maxHeight = Math.max(0, window.height - SCREEN_PADDING * 2);
  const height = measurement?.anchor === anchor ? Math.min(measurement.height, maxHeight) : null;
  const desiredTop = anchor.y + anchor.height + MENU_GAP;
  const openAbove = height !== null && desiredTop + height > window.height - SCREEN_PADDING;
  const top = Math.max(
    SCREEN_PADDING,
    Math.min(
      openAbove ? anchor.y - (height ?? 0) - MENU_GAP : desiredTop,
      window.height - SCREEN_PADDING - (height ?? 0)
    )
  );
  const right = Math.max(
    SCREEN_PADDING,
    Math.min(window.width - (anchor.x + anchor.width), window.width - width - SCREEN_PADDING)
  );

  return (
    <Modal
      visible
      transparent
      presentationStyle="overFullScreen"
      statusBarTranslucent
      onRequestClose={menu.closeMenu}>
      <View style={styles.modalRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={menu.closeMenu}
          style={StyleSheet.absoluteFill}
          className="bg-black/10"
        />
        <View
          {...props}
          accessibilityRole="menu"
          accessibilityViewIsModal
          className={cn('absolute overflow-hidden rounded-xl bg-background', className)}
          style={[
            styles.menu,
            style,
            { top, right, width, maxHeight, opacity: height === null ? 0 : 1 },
          ]}
          onLayout={(event) => {
            const measuredHeight = event.nativeEvent.layout.height;
            setMeasurement((previous) =>
              previous?.anchor === anchor && previous.height === measuredHeight
                ? previous
                : { anchor, height: measuredHeight }
            );
            onLayout?.(event);
          }}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function AnchoredMenuItem({
  children,
  className,
  disabled = false,
  accessibilityState,
  onPress,
  ...props
}: PressableProps & { className?: string }) {
  const menu = useAnchoredMenu();
  const isDisabled = menu.disabled || !!disabled;

  return (
    <Pressable
      {...props}
      accessibilityRole="menuitem"
      accessibilityState={{ ...accessibilityState, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={(event) => {
        if (isDisabled) return;
        event.persist();
        menu.runAction(() => onPress?.(event));
      }}
      className={cn(
        'active:bg-muted/50 min-h-[52px] flex-row items-center gap-3 px-4',
        isDisabled && 'opacity-40',
        className
      )}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  menu: {
    position: 'absolute',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
});
