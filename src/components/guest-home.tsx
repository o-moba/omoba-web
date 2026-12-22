'use client';
import { FeedbackLink } from './feedback-link';
import { Trailer } from './trailer';
import { practice } from './browser-hint';
import Link from 'next/link';
import { useLocale } from '@/components/locale-provider';
import { useMarket } from '@/components/market-profile';
import { ReleaseList } from '@/components/releases';
import { dictionaries } from '@/lib/i18n';
import { RATING_FACTS, classesClaim } from '@/lib/landing-translations';
import { releaseStatus, type Release } from '@/lib/releases.mjs';

export type GuestHomeData = { facts: { classes: number }; releases: Release[]; unavailable: boolean };

/** The game's four ways to play, named as the game names them (client/i18n queue.json, home.json). */
const MODES = [
  ['Ranked', 'Ten players, rated, never filled with bots.'],
  ['Casual PvP', 'Everyone searching plays together; bots fill the empty seats. Unrated, earns experience.'],
  ['vs Bots', 'You or your party against server bots.'],
  ['Offline practice', 'Every class on your device, without a server or an account.'],
] as const;

const captures = [
  { file: 'desktop-gameplay', title: 'Desktop combat', alt: 'Emberveil duels an enemy by the bridge.' },
  { file: 'desktop-shop', title: 'Desktop shop', alt: 'Equipment prices and recommendations for Emberveil.' },
  { file: 'mobile-gameplay-preview', title: 'Touch controls', alt: 'Wildspark on the bridge with a joystick and ability buttons.' },
  { file: 'mobile-shop-preview', title: 'Mobile shop', alt: 'Touch shop with six equipment cards for Wildspark.' },
] as const;

function Capture({ file, alt, title }: { file: string; alt: string; title: string }) {
  const { t } = useLocale();
  const mobile = file.startsWith('mobile-');
  const src = '/media/screenshots/048/' + file + '.webp';
  return <a href={src} className="landing-shot">
    <img src={src} alt={t(alt)} width={mobile ? 852 : 1600} height={mobile ? 393 : 900}
      loading={file === 'beta-gameplay' ? 'eager' : 'lazy'} decoding="async" />
    <span>{t(title)} <span aria-hidden="true">↗</span></span>
  </a>;
}

/**
 * The guest home: a market's landing on this portal (`marketLanding`, RU: LR-22). Every
 * claim is counted or named from the game (hero classes from its catalog snapshot, the
 * map and the modes as the game shows them), the downloads come from the market's release
 * catalog with SHA-256 and size, and the age sign comes from the market's legal table.
 * Legal documents, support and community links are in the page footer.
 */
export function GuestHome({ home, loginHref, signInLabel, feedback }: { feedback: boolean; home: GuestHomeData; loginHref: string; signInLabel: string }) {
  const { t, locale } = useLocale();
  const { features, legal } = useMarket();
  const w = dictionaries[locale];
  const status = home.releases[0] ? releaseStatus(home.releases[0].test_status, locale) : null;
  return <div className="landing" data-guest-home>
    <section className="card portal-welcome landing-hero">
      <div className="portal-welcome-copy">
        <span className="eyebrow">{t('FREE · OPEN SOURCE · 5V5')}</span>
        <h1>{t('Five against five on the Verdant Arena.')}</h1>
        <p className="landing-lead" data-landing-claim>{classesClaim(locale, home.facts.classes)} {t('Ranked and casual matches with other players, games against bots and offline practice.')}</p>
        <div className="landing-actions">
          <a className="button primary" href="/play">{practice[locale].play} →</a>
          <a className="button" href="#trailer">{practice[locale].trailer}</a>
          <a className="button" href="#screenshots">{t('Screenshots')}</a>
          <a className="button" href="#download">{t('Download the game')} ↓</a>
          {feedback && <FeedbackLink className="button"/>}
          <Link className="button" href={loginHref}>{signInLabel} →</Link>
        </div>
        <p className="landing-badges">
          {status ? <span className="tag" title={t('Release status')} data-landing-status>{status}</span> : null}
          {legal.ageRating ? <span className="age-sign" title={t('Age rating')} aria-label={t('Age rating') + ' ' + legal.ageRating} data-age-rating>{legal.ageRating}</span> : null}
        </p>
      </div>
      <Capture file="beta-gameplay" title="Desktop practice · 0.48.0 preview" alt="Dawnweaver fires a beam across the bridge." />
    </section>
    <section className="landing-section" id="trailer" aria-labelledby="trailer-title">
      <h2 id="trailer-title">{practice[locale].trailer} · OMOBA 0.47.0</h2>
      <Trailer label={practice[locale].trailer} />
      <p className="muted">{practice[locale].hint}</p>
    </section>
    <section className="landing-section" id="screenshots" aria-labelledby="screenshots-title">
      <h2 id="screenshots-title">{t('Screenshots')} · OMOBA 0.48.0</h2>
      <p className="muted">{t('Local practice with bots. The mobile layout was captured on a computer.')}</p>
      <div className="landing-shots">{captures.map(shot => <Capture key={shot.file} {...shot} />)}</div>
    </section>
    <section className="landing-section" aria-labelledby="landing-modes">
      <h2 id="landing-modes">{t('Modes')}</h2>
      <div className="landing-modes">{MODES.map(([name, description]) => <section className="card" key={name} data-landing-mode><h3>{t(name)}</h3><p className="muted">{t(description)}</p></section>)}</div>
    </section>
    <section className="card landing-section" aria-labelledby="landing-rating" data-landing-rating>
      <h2 id="landing-rating">{t('Rating')}</h2>
      <ul className="landing-facts">{RATING_FACTS.map((fact) => <li key={fact}>{t(fact)}</li>)}</ul>
    </section>
    <section className="landing-section" id="download" aria-labelledby="landing-download">
      <div className="section-heading"><h2 id="landing-download">{t('Download')}</h2><Link href="/download">{t('All downloads')} →</Link></div>
      {home.unavailable ? <p role="status" className="notice">{t('The download list is unavailable right now. Try again later.')}</p>
        : home.releases.length === 0 ? <p className="notice">{w.noRelease}</p>
        : <><ReleaseList releases={home.releases}/><p className="muted">{t('Check the file you downloaded: its SHA-256 must match the one shown here.')}</p></>}
    </section>
    <section className="card landing-section" aria-labelledby="landing-account">
      <h2 id="landing-account">{t('Your progress')}</h2>
      <p className="muted">{features.vkSignIn
        ? t('Sign in here with VK, OK or Mail.ru to create your profile, then use the same account in the game: Profile → Sign in with VK ID. Already playing? Link your existing profile from the game first to keep your progress.')
        : t('The game creates your profile when you first start it. To see your matches here, connect the game to this site: Profile → Link or recover account.')}</p>
      <Link className="button" href={loginHref}>{signInLabel} →</Link>
    </section>
  </div>;
}
