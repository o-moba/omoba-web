'use client';

import { useState, type FormEvent } from 'react';
import { api, ApiFailure } from '@/lib/client-api';
import { useLocale } from './locale-provider';

export default function EmailPasswordSignIn({ returnTo, useCode }: { returnTo: string; useCode: () => void }) {
  const { t } = useLocale();
  const [action, setAction] = useState<'sign_in' | 'register' | 'confirm'>('sign_in');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function show(next: typeof action) {
    setError('');
    setAction(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    const credentials = { email: form.get('email'), returnTo };
    try {
      if (action === 'register') {
        await api('auth/email/password', 'POST', { action, ...credentials });
        show('confirm');
      } else {
        const password = form.get('password');
        const reply = await api<{ location: string }>('auth/email/password', 'POST',
          action === 'confirm' ? { action, code: form.get('code'), password } : { action, ...credentials, password });
        window.location.assign(reply.location);
      }
    } catch (failure) {
      switch (failure instanceof ApiFailure ? failure.code : '') {
        case 'invalid_or_expired_code': setError('The code is incorrect or expired.'); break;
        case 'invalid_email_or_password': setError('Email or password is incorrect.'); break;
        case 'password_already_set': setError('This email already has a password. Sign in with your password or a code.'); break;
        case 'password_length': setError('Use at least 15 characters for your password.'); break;
        default: setError(failure instanceof ApiFailure && failure.status === 429
          ? 'Too many requests. Please wait a moment.' : 'Email sign-in is unavailable. Try again.');
      }
    } finally { setBusy(false); }
  }

  return <form key={action} onSubmit={submit} data-email-password={action}>
    {action === 'confirm' ? <>
      <p role="status">{t('Check your email for an eight-digit code.')}</p>
      <label>{t('Email code')} <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required /></label>
    </> : <label>{t('Email address')} <input name="email" type="email" autoComplete="username" maxLength={254} required /></label>}
    {action !== 'register' ? <label>{t(action === 'confirm' ? 'New password' : 'Password')}
      <input name="password" type="password" autoComplete={action === 'confirm' ? 'new-password' : 'current-password'}
        minLength={action === 'confirm' ? 15 : undefined} maxLength={256} required />
    </label> : null}
    {action === 'confirm' ? <p>{t('Use at least 15 characters for your password.')}</p> : null}
    <button type="submit" disabled={busy}>{t(action === 'sign_in' ? 'Sign in with password' : action === 'register' ? 'Send a one-time code' : 'Confirm email')}</button>
    {action === 'sign_in' ? <button type="button" disabled={busy} onClick={() => show('register')}>{t('Create an account')}</button>
      : <button type="button" disabled={busy} onClick={() => show(action === 'confirm' ? 'register' : 'sign_in')}>{t(action === 'confirm' ? 'Request another code' : 'Sign in with password')}</button>}
    {action === 'confirm' ? <button type="button" disabled={busy} onClick={() => show('sign_in')}>{t('Sign in with password')}</button> : null}
    {action !== 'confirm' ? <button type="button" disabled={busy} onClick={useCode}>{t('Sign in with a one-time code')}</button> : null}
    {error ? <p role="alert" className="notice error">{t(error)}</p> : null}
  </form>;
}
