import { Pressable, PressableProps } from 'react-native';
import { cn } from '@/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends PressableProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const containerVariants: Record<ButtonVariant, string> = {
  primary: 'bg-primary active:opacity-90',
  secondary: 'bg-secondary active:opacity-90',
  outline: 'border border-border bg-transparent active:bg-muted',
  ghost: 'bg-transparent active:bg-muted',
  destructive: 'bg-destructive active:opacity-90',
};

const sizeVariants: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-lg px-3',
  md: 'h-11 rounded-xl px-4',
  lg: 'h-13 rounded-xl px-5',
  icon: 'h-11 w-11 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  disabled = false,
  className,
  accessibilityRole = 'button',
  accessibilityState,
  ...props
}: ButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      disabled={disabled}
      className={cn(
        'flex-row items-center justify-center gap-2 overflow-hidden',
        containerVariants[variant],
        sizeVariants[size],
        disabled && 'opacity-50',
        className
      )}
    />
  );
}
