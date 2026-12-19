'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/client-api';
import { OtherAccountPortal } from './regional-sign-in';
import { SignInLegalNotice } from './legal';
import { useMarket } from './market-profile';
import { useLocale } from './locale-provider';

export default function RegistrationTerms({ children, device = false }: { children: ReactNode; device?: boolean }) {
  const { market, legal } = useMarket();
  const { t } = useLocale();
  const [routing, setRouting] = useState(market === 'global' ? 'checking' : 'ready');
  useEffect(() => {
    if (market !== 'global') return;
    const controller = new AbortController();
    api<{ suggested_region?: string; methods: string[] }>('auth/methods', 'GET', undefined, undefined, controller.signal)
      .then(reply => setRouting(reply.suggested_region === 'ru' ? 'ru' : reply.methods?.length ? 'ready' : 'blocked'))
      .catch(() => { if (!controller.signal.aborted) setRouting('blocked'); });
    return () => controller.abort();
  }, [market]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState('');
  const [error, setError] = useState(false);
  const edition = market + '.' + legal.version;
  if (routing === 'checking') return null;
  if (routing === 'ru') return device
    ? <p role="status" data-russian-device-sign-in>{t('Check your network and restart sign-in in OMOBA. If your account is registered elsewhere, contact support.')}</p>
    : <OtherAccountPortal suggestedRussia />;
  if (accepted === edition) return children;
  if (routing === 'blocked' || !legal.version || !legal.terms || !legal.privacy) return <p role="status">{t('Registration is temporarily unavailable.')}</p>;
  return <form data-registration-terms className="login-secondary" onSubmit={async event => {
    event.preventDefault();
    if (!checked || busy) return;
    setBusy(true);
    try {
      await api('auth/terms', 'POST', { accepted: true, edition });
      setAccepted(edition);
    } catch { setError(true); }
    finally { setBusy(false); }
  }}>
    <p><strong>{legal.ageRating}</strong> · {t(market === 'ru' ? 'Account service in Russia' : 'International account service')}</p>
    {market === 'global' ? <p data-registration-beta>{t('Joining the international test is voluntary. The server may go offline and test progress may be reset.')}</p> : null}
    <p>{t('If you are under 12, do not register. Minors need permission from a parent or guardian.')}</p>
    <p className="muted" data-registration-region-help>{t('Check that this service covers your country of residence. If you are travelling or using a VPN and the region looks wrong, stop and contact support before entering your email.')}</p>
    {legal.supportEmail ? <a href={'mailto:' + legal.supportEmail}>{legal.supportEmail}</a> : null}
    <SignInLegalNotice />
    <label><input type="checkbox" required checked={checked} disabled={busy} onChange={event => setChecked(event.target.checked)} /> {t('I accept the terms of use for this service region.')}</label>
    <button className="primary" type="submit" disabled={!checked || busy}>{t('Continue')}</button>
    {error ? <p role="alert">{t('Registration is temporarily unavailable.')}</p> : null}
  </form>;
}
