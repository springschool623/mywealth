import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Sheet({ open, onOpenChange, title, header, children, className }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 transition-[visibility] duration-300 lg:hidden',
        open ? 'visible pointer-events-auto' : 'invisible pointer-events-none',
      )}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-label={title ?? 'Menu'}
    >
      <div
        className={cn(
          'fixed inset-0 bg-background/70 backdrop-blur-sm transition-opacity duration-300',
          open ? 'opacity-100' : 'opacity-0',
        )}
        onClick={() => onOpenChange(false)}
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card p-4 shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          open ? 'translate-x-0' : '-translate-x-full',
          className,
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="min-w-0 flex-1">
            {header ?? <span className="text-sm font-semibold text-foreground">{title ?? 'MyWealth'}</span>}
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Đóng menu"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>
  );
}
