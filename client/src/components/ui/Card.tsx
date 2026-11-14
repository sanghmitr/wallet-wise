import { forwardRef, type HTMLAttributes, type PropsWithChildren } from 'react';
import { cn } from '@/lib/utils';

export const Card = forwardRef<
  HTMLDivElement,
  PropsWithChildren<HTMLAttributes<HTMLDivElement>>
>(function Card({ className, children, ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 md:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
});
