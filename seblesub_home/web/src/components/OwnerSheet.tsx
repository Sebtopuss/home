import { useState } from 'preact/hooks';
import { Sheet } from '../ui.tsx';
import { api } from '../api.ts';
import { errorText, say } from '../store.ts';
import { t } from '../i18n.ts';

export function OwnerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setPw(''); setErr(''); onClose(); };
  return (
    <Sheet open={open} title={t('Owner mode')} onClose={close}>
      <form class="form" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setErr('');
        try { await api.unlock(pw); close(); say(t('Owner mode unlocked')); }
        catch (x) { setErr(errorText(x)); }
        finally { setBusy(false); }
      }}>
        <label class="field"><span>{t('Password')}</span>
          <input type="password" autocomplete="current-password" required value={pw} onInput={e => setPw((e.target as HTMLInputElement).value)} />
        </label>
        {err && <p class="error" role="alert">{err}</p>}
        <div class="row-btns end">
          <button type="button" class="pill" onClick={close}>{t('Cancel')}</button>
          <button type="submit" class="pill primary" disabled={busy || !pw}>{t('Unlock')}</button>
        </div>
      </form>
    </Sheet>
  );
}
