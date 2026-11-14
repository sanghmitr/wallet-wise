import { Link, NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { cn } from '@/lib/utils';

export interface NavigationItem {
  label: string;
  to: string;
  icon: string;
}

export const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', to: '/', icon: 'dashboard' },
  { label: 'Budgets', to: '/budgets', icon: 'query_stats' },
  { label: 'Payments', to: '/payments', icon: 'account_balance_wallet' },
  { label: 'Profile', to: '/profile', icon: 'person' },
];

interface NavigationProps {
  onAddExpense: () => void | Promise<void>;
  onSignOut?: () => void;
  onWakeServer?: () => void;
  serverStatus?: 'checking' | 'ready' | 'waking-server' | 'unavailable';
  isAddDisabled?: boolean;
}

function ServerStatusPill({
  serverStatus = 'checking',
  tone = 'default',
}: Pick<NavigationProps, 'serverStatus'> & { tone?: 'default' | 'inverse' }) {
  const isReady = serverStatus === 'ready';
  const isWaking = serverStatus === 'waking-server';

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em]',
        tone === 'inverse'
          ? isReady
            ? 'bg-white/12 text-white'
            : 'bg-white/8 text-white/72'
          : isReady
            ? 'bg-primary-container text-on-primary-container'
            : 'bg-surface-container-low text-on-surface-variant',
      )}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full',
          isReady ? 'bg-emerald-400' : 'bg-amber-400',
          isWaking ? 'animate-pulse' : '',
        )}
      />
      {isReady
        ? 'Online'
        : isWaking
          ? 'Waking'
          : serverStatus === 'checking'
            ? 'Checking'
            : 'Offline'}
    </div>
  );
}

export function DesktopSidebar({
  onAddExpense,
  onSignOut,
  onWakeServer,
  serverStatus,
  isAddDisabled,
}: NavigationProps) {
  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[15rem] lg:flex-col lg:overflow-y-auto lg:border-r lg:border-outline-variant lg:bg-surface-container-lowest lg:p-5 lg:text-on-surface">
      <div className="relative">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-on-surface text-background">
            <MaterialIcon
              name="account_balance_wallet"
              filled
              className="text-[22px]"
            />
          </div>
          <div>
            <p className="font-display text-lg font-medium tracking-[-0.02em]">
              Wallet Wise
            </p>
          </div>
        </div>

        <div className="mt-5">
          {serverStatus !== 'ready' && <ServerStatusPill serverStatus={serverStatus} />}
        </div>
      </div>

      <nav aria-label="Main navigation" className="relative mt-8 space-y-2">
        {navigationItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium tracking-[0.01em] transition',
                isActive
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
              )
            }
          >
            <MaterialIcon name={item.icon} className="text-[19px]" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="relative mt-6 space-y-3">
        <Button
          className="w-full justify-center gap-2"
          onClick={onAddExpense}
          disabled={isAddDisabled}
        >
          <MaterialIcon name="add" filled className="text-[18px]" />
          Add Transaction
        </Button>

        {serverStatus !== 'ready' && onWakeServer ? (
          <Button
            variant="ghost"
            className="w-full justify-center gap-2 border-outline-variant text-on-surface hover:bg-surface-container-low"
            onClick={onWakeServer}
            disabled={serverStatus === 'waking-server'}
          >
            <MaterialIcon
              name={serverStatus === 'waking-server' ? 'autorenew' : 'power'}
              className={serverStatus === 'waking-server' ? 'animate-spin text-[18px]' : 'text-[18px]'}
            />
            {serverStatus === 'waking-server' ? 'Waking Server' : 'Wake Server'}
          </Button>
        ) : null}
      </div>

      <div className="relative mt-auto border-t border-outline-variant pt-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
          Assistant
        </p>
        <p className="mt-3 text-sm leading-6 text-on-surface-variant">
          Ask about your spending.
        </p>
        <Link
          to="/chat"
          className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <MaterialIcon name="forum" className="text-[18px]" />
          Open Assistant
        </Link>
        {onSignOut ? (
          <button
            onClick={onSignOut}
            className="mt-3 inline-flex items-center gap-2 rounded-full px-2 py-2 text-sm text-on-surface-variant transition hover:text-on-surface"
          >
            <MaterialIcon name="logout" className="text-[18px]" />
            Sign out
          </button>
        ) : null}
      </div>
    </aside>
  );
}

export function MobileTopBar({
  onSignOut,
  onWakeServer,
  serverStatus,
}: Pick<NavigationProps, 'onSignOut' | 'onWakeServer' | 'serverStatus'>) {
  return (
    <header className="mobile-app-header sticky top-0 z-40 flex items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-4 lg:hidden">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-on-surface text-background">
          <MaterialIcon name="account_balance_wallet" filled className="text-[20px]" />
        </div>
        <div>
          <p className="font-display text-[0.98rem] font-medium tracking-[-0.02em] text-on-surface">
            Wallet Wise
          </p>
          {serverStatus !== 'ready' && <ServerStatusPill serverStatus={serverStatus} />}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {serverStatus !== 'ready' && onWakeServer ? (
          <button
            onClick={onWakeServer}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-low hover:text-on-surface"
            aria-label="Wake server"
          >
            <MaterialIcon
              name={serverStatus === 'waking-server' ? 'autorenew' : 'power'}
              className={serverStatus === 'waking-server' ? 'animate-spin' : ''}
            />
          </button>
        ) : null}
        <Link
          to="/chat"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary-container text-primary"
          aria-label="Open AI assistant"
        >
          <span>
            <MaterialIcon name="forum" filled className="text-[20px]" />
          </span>
        </Link>
        {onSignOut ? (
          <button
            onClick={onSignOut}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-low hover:text-on-surface"
            aria-label="Sign out"
          >
            <MaterialIcon name="logout" />
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function BottomNavigation({
  onAddExpense,
  isAddDisabled,
}: NavigationProps) {
  return (
    <nav aria-label="Mobile navigation" className="mobile-tab-bar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center gap-1 border-t border-outline-variant bg-surface-container-lowest px-2 pt-2 text-on-surface lg:hidden">
      {navigationItems.slice(0, 2).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cn(
              'flex min-h-12 min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition',
              isActive
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface',
            )
          }
        >
          <MaterialIcon name={item.icon} />
          {item.to === '/' ? 'Home' : item.label}
        </NavLink>
      ))}
      <button
        onClick={onAddExpense}
        disabled={isAddDisabled}
        className="flex min-h-12 min-w-0 flex-col items-center gap-1 rounded-lg bg-primary px-1 py-1.5 text-[11px] font-semibold text-on-primary transition active:scale-95 disabled:opacity-50"
      >
        <MaterialIcon name="add_circle" filled />
        Add
      </button>
      {navigationItems.filter((item) => item.to === '/payments' || item.to === '/profile').map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cn(
              'flex min-h-12 min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition',
              isActive
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface',
            )
          }
        >
          <MaterialIcon name={item.icon} />
          {item.to === '/' ? 'Home' : item.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function FloatingActionButton({
  onAddExpense,
  isAddDisabled,
}: NavigationProps) {
  return (
    <button
      onClick={onAddExpense}
      disabled={isAddDisabled}
      className="fixed bottom-28 right-5 z-30 hidden h-14 w-14 items-center justify-center rounded-full bg-on-surface text-background shadow-ambient transition hover:scale-[1.03] disabled:opacity-55 lg:flex"
      aria-label="Add expense"
    >
      <MaterialIcon name="add" filled className="text-[28px]" />
    </button>
  );
}
