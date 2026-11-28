import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg' | 'sm';
  asChild?: boolean;
};

/** The pill button: PubliBike's shape, flat, in the twin's colours. */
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
          'bg-accent text-accent-ink hover:bg-accent-hover',
        variant === 'secondary' && 'bg-mauve text-white hover:bg-mauve-hover',
        variant === 'ghost' && 'text-ink hover:bg-surface-2',
        variant === 'danger' && 'bg-danger text-white hover:bg-danger-ink',
        className,
      )}
      {...props}
    />
  );
}
