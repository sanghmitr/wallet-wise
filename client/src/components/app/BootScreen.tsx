import { Button } from '@/components/ui/Button';
import { MaterialIcon } from '@/components/ui/MaterialIcon';

type BootScreenVariant = 'loading' | 'waking-server' | 'error';

interface BootScreenProps {
  variant?: BootScreenVariant;
  errorMessage?: string | null;
  onRetry?: () => void | Promise<void>;
}

function getCopy(variant: BootScreenVariant) {
  if (variant === 'error') {
    return {
      title: 'Unable to load your workspace',
      description: 'Check your connection, then try again.',
      badgeIcon: 'sync_problem',
    };
  }

  if (variant === 'waking-server') {
    return {
      title: 'Setting things up',
      description: 'Preparing your workspace. This can take a moment after inactivity.',
      badgeIcon: 'autorenew',
    };
  }

  return {
    title: 'Setting things up',
    description: 'Getting your workspace ready.',
    badgeIcon: 'hourglass_top',
  };
}

export function BootScreen({
  variant = 'loading',
  errorMessage,
  onRetry,
}: BootScreenProps) {
  const copy = getCopy(variant);

  return (
    <div className="relative min-h-screen overflow-hidden px-5 py-8 sm:px-6 lg:px-8">
      <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center justify-center">
        <div className="w-full max-w-2xl rounded-xl border border-outline-variant bg-surface-container-lowest p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-on-surface text-background">
              <MaterialIcon
                name="account_balance_wallet"
                filled
                className="text-[22px]"
              />
            </div>
            <p className="font-display text-xl font-medium tracking-[-0.03em] text-on-surface">
              Wallet Wise
            </p>
          </div>

          <div className="mt-8 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary">
              <MaterialIcon
                name={copy.badgeIcon}
                className={variant === 'waking-server' ? 'animate-spin text-[22px]' : 'text-[22px]'}
              />
            </div>
            <div>
              <h1 className="font-display text-[2rem] font-medium tracking-[-0.04em] text-on-surface sm:text-[2.5rem]">
                {copy.title}
              </h1>
              <p className="mt-3 text-base leading-7 text-on-surface-variant">
                {copy.description}
              </p>
            </div>
          </div>

          {variant !== 'error' && (
            <p role="status" className="mt-6 flex items-center gap-3 text-sm text-on-surface-variant">
              <MaterialIcon name="autorenew" className="animate-spin text-[20px]" />
              Connecting to your workspace…
            </p>
          )}

          {errorMessage ? (
            <div role="alert" className="mt-5 rounded-lg border border-error/20 bg-error/6 px-4 py-3 text-sm text-on-surface">
              {errorMessage}
            </div>
          ) : null}

          {variant === 'error' && onRetry ? (
            <Button className="mt-6 gap-2" onClick={() => void onRetry()}>
              <MaterialIcon name="refresh" className="text-[18px]" />
              Retry
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
