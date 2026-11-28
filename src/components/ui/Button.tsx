import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg' | 'sm';
  asChild?: boolean;
};

/** The pill button: PubliBike's shape and drop shadow, in the twin's colours. */
export function Button({ variant = 'primary', size = 'md', asChild, className, ...props }: Props) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition',
        'disabled:cursor-not-allowed disabled:opacity-50 active:translate-y-px',
        size === 'lg' && 'min-h-12 px-7 text-lg',
        size === 'md' && 'min-h-11 px-5 text-base',
        size === 'sm' && 'min-h-9 px-4 text-sm',
        variant === 'primary' &&
          'bg-accent text-accent-ink shadow-[0_4px_14px_-4px_var(--accent)] hover:brightness-110',
        variant === 'secondary' && 'bg-mauve text-white shadow-[0_3px_8px_-3px_rgb(0_0_0/0.5)] hover:brightness-110',
        variant === 'ghost' && 'text-ink hover:bg-surface-2',
        variant === 'danger' && 'bg-[#c4203a] text-white hover:brightness-110',
        className,
      )}
      {...props}
    />
  );
}
