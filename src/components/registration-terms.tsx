'use client';
import { useState, type ReactNode } from 'react';
import { api } from '@/lib/client-api';
import { useMarket } from './market-profile';
import { useLocale } from './locale-provider';

export default function RegistrationTerms({ children }: { children: ReactNode }) {
  const { market, legal } = useMarket();
  const { t } = useLocale();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState('');
  const [error, setError] = useState(false);
  const edition = market + '.' + legal.version;
  if (accepted === edition) return children;
  if (!legal.version || !legal.terms || !legal.privacy) return <p role="status">{t('Registration is temporarily unavailable.')}</p>;
  return <form className="login-secondary" onSubmit={async event => {
    event.preventDefault();
    if (!checked || busy) return;
    setBusy(true);
    try {
      await api('auth/terms', 'POST', { accepted: true, edition });
      setAccepted(edition);
    } catch { setError(true); }
    finally { setBusy(false); }
  }}>
    <p>{t(market === 'ru' ? 'Account service in Russia' : 'International account service')}</p>
    <p><a target="_blank" rel="noreferrer" href="/terms">{t('Terms of use')}</a> · <a target="_blank" rel="noreferrer" href="/privacy">{t('Privacy policy')}</a></p>
    <label><input type="checkbox" required checked={checked} disabled={busy} onChange={event => setChecked(event.target.checked)} /> {t('I accept the terms of use for this service region.')}</label>
    <button className="primary" type="submit" disabled={!checked || busy}>{t('Continue')}</button>
    {error ? <p role="alert">{t('Registration is temporarily unavailable.')}</p> : null}
  </form>;
}
