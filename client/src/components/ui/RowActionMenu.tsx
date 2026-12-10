import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MaterialIcon } from '@/components/ui/MaterialIcon';

const activeMenus = new Set<HTMLDetailsElement>();
let listenersAttached = false;

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null;
  for (const menu of activeMenus) {
    if (menu.open && !menu.contains(target)) {
      menu.open = false;
    }
  }
}

function handleDocumentKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape') {
    return;
  }

  for (const menu of activeMenus) {
    if (menu.open) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  }
}

function registerMenu(menu: HTMLDetailsElement) {
  activeMenus.add(menu);
  if (!listenersAttached && typeof document !== 'undefined') {
    document.addEventListener('pointerdown', handleDocumentPointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown);
    listenersAttached = true;
  }

  return () => {
    activeMenus.delete(menu);
    if (activeMenus.size === 0 && listenersAttached && typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', handleDocumentPointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown);
      listenersAttached = false;
    }
  };
}

interface RowActionMenuProps {
  label: string;
  iconClassName?: string;
  children: (closeMenu: () => void) => ReactNode;
}

/**
 * Accessible row overflow menu backed by native `<details>`, dismissing on
 * outside pointer press, Escape, or keyboard focus leaving the menu without
 * closing prematurely when pointer clicks do not focus menu buttons.
 */
export function RowActionMenu({
  label,
  iconClassName = 'text-[20px]',
  children,
}: RowActionMenuProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [openUpward, setOpenUpward] = useState(false);

  const closeMenu = () => {
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
  };

  useEffect(() => {
    const menu = detailsRef.current;
    if (!menu) {
      return;
    }

    return registerMenu(menu);
  }, []);

  return (
    <details
      ref={detailsRef}
      className={`ledger-row-menu${openUpward ? ' open-upward' : ''}`}
      onToggle={(event) => {
        if (event.currentTarget.open && typeof window !== 'undefined') {
          const rect = event.currentTarget.getBoundingClientRect();
          const spaceBelow = window.innerHeight - rect.bottom;
          setOpenUpward(spaceBelow < 180 && rect.top > 180);
        }
      }}
      onBlur={(event) => {
        // Only dismiss on Tab/focus navigation to another element; Safari/Firefox leave relatedTarget null on button clicks.
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        ) {
          event.currentTarget.open = false;
        }
      }}
    >
      <summary className="ledger-icon-button" aria-label={label}>
        <MaterialIcon name="more_vert" className={iconClassName} />
      </summary>
      <div className="ledger-menu-options">{children(closeMenu)}</div>
    </details>
  );
}
