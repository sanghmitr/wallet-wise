import { useEffect, useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { currencyOptions } from '@/lib/format';
import { useAppData } from '@/store/AppDataContext';
import type { ThemePreference, UserSettingsInput } from '@/types/domain';

export function ProfileManager() {
  const { authProfile, settings, saveSettings, signOut, canPerformServerActions } = useAppData();
  const [draft, setDraft] = useState<UserSettingsInput>({ currency: settings.currency, theme: settings.theme });
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDraft({ currency: settings.currency, theme: settings.theme }); }, [settings.currency, settings.theme]);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try { await saveSettings(draft); } finally { setSaving(false); }
  }
  return <div className="mx-auto max-w-2xl space-y-5">
    <h1 className="page-title">Profile</h1>
    <Card>
      <h2 className="section-title">{authProfile?.displayName || (authProfile?.isAnonymous ? 'Guest account' : 'Your account')}</h2>
      <p className="mt-2 break-words text-sm text-on-surface-variant">{authProfile?.email || (authProfile?.isAnonymous ? 'You’re using Wallet Wise as a guest.' : 'Signed in with Google.')}</p>
    </Card>
    <Card><h2 className="section-title">Preferences</h2>
      <form className="mt-5 space-y-5" onSubmit={handleSubmit}>
        <label className="block space-y-2 text-sm"><span>Currency</span><select className="ledger-input" value={draft.currency} disabled={saving || !canPerformServerActions} onChange={(event) => setDraft((current) => ({ ...current, currency: event.target.value as UserSettingsInput['currency'] }))}>{currencyOptions.map((option) => <option key={option.value} value={option.value}>{option.label} ({option.value})</option>)}</select></label>
        <ChoiceChips label="Appearance" wrap value={draft.theme} disabled={saving || !canPerformServerActions} onChange={(value) => setDraft((current) => ({ ...current, theme: value as ThemePreference }))} options={[{ value: 'light', label: 'Light', icon: 'light_mode' }, { value: 'dark', label: 'Dark', icon: 'dark_mode' }, { value: 'system', label: 'Use device setting', icon: 'phone_iphone' }]} />
        {!canPerformServerActions && <p role="status" className="text-sm text-on-surface-variant">Connect to save preference changes.</p>}
        <Button type="submit" disabled={saving || !canPerformServerActions}>{saving ? 'Saving…' : 'Save preferences'}</Button>
      </form>
    </Card>
    <Button variant="ghost" onClick={() => void signOut()}>Sign out</Button>
  </div>;
}
