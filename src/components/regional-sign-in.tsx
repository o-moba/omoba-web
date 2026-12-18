'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiFailure } from '@/lib/client-api';
import { otherAccountLogin } from '@/lib/contour.mjs';
import { useContour } from './contour';
import { useLocale } from './locale-provider';
import { useMarket } from './market-profile';
import EmailPasswordSignIn from './email-password-sign-in';

export function OtherAccountPortal({ suggestedRussia = false }: { suggestedRussia?: boolean }) {
  const { t } = useLocale();
  const { market } = useMarket();
  const contour = useContour();
  const href = otherAccountLogin(contour, market);
  if (!href) return null;
  const label = t(market === 'global' ? 'Sign in to a Russian account' : 'Sign in to an international account');
  return <div className={suggestedRussia ? 'notice' : 'login-secondary'} data-account-region-switch>
    {suggestedRussia ? <p>{t('Your network is in Russia.')}</p> : null}
    <a className={suggestedRussia ? 'button primary' : undefined} href={href} referrerPolicy="no-referrer">{label}</a>
  </div>;
}

export default function RegionalSignIn({ returnTo, method, device = false }: {
  returnTo: string; method?: 'email' | 'google'; device?: boolean;
}) {
  const { t } = useLocale();
  const { market } = useMarket();
  const [options, setOptions] = useState<{ methods: string[]; suggestedRussia: boolean; emailPassword: boolean } | null>(null);
  const [sent, setSent] = useState(false);
  const [oneTimeCode, setOneTimeCode] = useState(false);
  const [enterEmail, setEnterEmail] = useState(method === 'email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api<{ methods: string[]; suggested_region?: string; email_password?: boolean }>('auth/methods', 'GET', undefined, undefined, controller.signal)
      .then(reply => setOptions({ methods: Array.isArray(reply.methods) ? reply.methods : [], suggestedRussia: reply.suggested_region === 'ru', emailPassword: reply.email_password === true }))
      .catch(() => { if (!controller.signal.aborted) setOptions({ methods: [], suggestedRussia: false, emailPassword: false }); });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (sent) {
        const reply = await api<{ location: string }>('auth/email', 'POST', { code: form.get('code') });
        window.location.assign(reply.location);
      } else {
        await api('auth/email', 'POST', { email: form.get('email'), returnTo });
        setSent(true);
      }
    } catch (failure) {
      setError(failure instanceof ApiFailure && failure.code === 'invalid_or_expired_code'
        ? 'The code is incorrect or expired.' : 'Email sign-in is unavailable. Try again.');
    } finally { setBusy(false); }
  }

  const regionSwitch = device ? null : <OtherAccountPortal />;
  if (options === null) return regionSwitch;
  const { methods, suggestedRussia, emailPassword } = options;
  if (suggestedRussia && market === 'global') {
    return device
      ? <p role="status" className="notice" data-russian-device-sign-in>{t('Check your network and restart sign-in in OMOBA. If your account is registered elsewhere, contact support.')}</p>
      : <OtherAccountPortal suggestedRussia />;
  }
  if (method === 'google' && !methods.includes('google')) return <p role="alert" className="notice">{t('Registration is temporarily unavailable.')}</p>;
  if (method === 'email' && !methods.includes('email')) return <p role="alert" className="notice">{t('Email sign-in is unavailable. Try again.')}</p>;
  if (!methods.includes('google') && !methods.includes('email')) return regionSwitch;
  return <><div className="login-secondary" data-regional-sign-in>
    {method !== 'email' && methods.includes('google') ? <a className="button primary" href={'/api/auth/google/start?returnTo=' + encodeURIComponent(returnTo)}>{t('Continue with Google')}</a> : null}
    {method !== 'google' && methods.includes('email') ? enterEmail ? emailPassword && !oneTimeCode
      ? <EmailPasswordSignIn returnTo={returnTo} useCode={() => setOneTimeCode(true)} />
      : <form onSubmit={submit}>
      {sent ? <><p role="status">{t('Check your email for an eight-digit code.')}</p>
        <label>{t('Email code')} <input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required /></label>
        <button type="submit" disabled={busy}>{t('Confirm sign-in')}</button>
        <button type="button" disabled={busy} onClick={() => { setSent(false); setError(''); }}>{t('Request another code')}</button>
      </> : <><label>{t('Email address')} <input key="email" name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <button type="submit" disabled={busy}>{t('Send a one-time code')}</button></>}
      {emailPassword && !sent ? <button type="button" disabled={busy} onClick={() => { setError(''); setOneTimeCode(false); }}>{t('Sign in with password')}</button> : null}
      {error ? <p role="alert" className="notice error">{t(error)}</p> : null}
    </form> : <button onClick={() => setEnterEmail(true)}>{t('Continue with email')}</button> : null}
  </div>{regionSwitch}</>;
}
