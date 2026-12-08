'use client';
import Link from 'next/link';
import { Fragment } from 'react';
import { Brand } from '@/components/brand';
import { useLocale, LanguageSelector } from '@/components/locale-provider';
import { useMarket } from '@/components/market-profile';
import { legalLinks, signInNotice, type Block, type Inline, type LegalDocument, type LegalDocumentName, type LegalLinkKey } from '@/lib/legal.mjs';

function useLinkLabel() {
  const { t } = useLocale();
  return (key: LegalLinkKey) => {
    switch (key) {
      case 'privacy': return t('Privacy policy');
      case 'terms': return t('Terms of use');
      case 'offer': return t('Public offer');
      case 'contacts': return t('Contacts and requisites');
      case 'delete': return t('Delete account');
      case 'support': return t('Support');
      case 'source': return t('Source code');
      case 'vk': return t('VK community');
      case 'telegram': return 'Telegram';
    }
  };
}

/**
 * The market's legal and channel links (footer): Privacy, Terms, the offer (with
 * Supporter), account deletion, Support, Source and the community. Renders nothing in a market
 * without a legal table (global, cn), so their footers stay as they were.
 */
export function LegalLinks({ className = '' }: { className?: string }) {
  const { t } = useLocale();
  const { legal, features, supporterLinks } = useMarket();
  const label = useLinkLabel();
  const links = legalLinks(legal, features, supporterLinks);
  if (!links.length) return null;
  return <nav className={('legal-links ' + className).trim()} aria-label={t('Legal information and support')} data-legal-links>
    {links.map(link => link.external
      ? <a key={link.key} href={link.href} data-legal-link={link.key} rel="noreferrer noopener" target={link.href.startsWith('mailto:') ? undefined : '_blank'}>{label(link.key)}{link.href.startsWith('mailto:') ? '' : ' ↗'}</a>
      : <Link key={link.key} href={link.href} data-legal-link={link.key}>{label(link.key)}</Link>)}
  </nav>;
}

/** `{terms}` and `{privacy}` in a translated sentence become links. */
function withLinks(template: string, links: Record<string, React.ReactNode>) {
  return template.split(/(\{terms\}|\{privacy\})/).map((part, index) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={index}>{key && links[key] !== undefined ? links[key] : part}</Fragment>;
  });
}

/**
 * The notice next to sign-in (login card, `/connect`): signing in accepts the user
 * agreement and the processing described in the privacy policy, both linked.
 * Renders nothing without both documents (global, cn).
 */
export function SignInLegalNotice() {
  const { t } = useLocale();
  const { legal } = useMarket();
  const notice = signInNotice(legal);
  if (!notice) return null;
  return <p className="legal-notice" data-legal-notice data-legal-version={notice.version ?? undefined}>
    {withLinks(t('By signing in, you accept {terms} and agree to the processing of your personal data under {privacy}.'), {
      terms: <Link href={notice.terms} data-legal-link="terms">{t('the Terms of Use')}</Link>,
      privacy: <Link href={notice.privacy} data-legal-link="privacy">{t('the Privacy Policy')}</Link>,
    })}
  </p>;
}

function InlineText({ parts }: { parts: Inline[] }) {
  return <>{parts.map((part, index) => {
    switch (part.type) {
      case 'text': return <Fragment key={index}>{part.value}</Fragment>;
      case 'code': return <code key={index}>{part.value}</code>;
      case 'strong': return <strong key={index}><InlineText parts={part.children} /></strong>;
      case 'placeholder': return <mark key={index} className="legal-placeholder" data-legal-placeholder>{part.value}</mark>;
      case 'link': return part.href.startsWith('/')
        ? <Link key={index} href={part.href}><InlineText parts={part.children} /></Link>
        : <a key={index} href={part.href} rel="noreferrer noopener"><InlineText parts={part.children} /></a>;
    }
  })}</>;
}

function DocumentBlock({ block }: { block: Block }) {
  switch (block.type) {
    case 'h2': return <h2 id={block.id}><InlineText parts={block.inline} /></h2>;
    case 'h3': return <h3 id={block.id}><InlineText parts={block.inline} /></h3>;
    case 'p': return <p><InlineText parts={block.inline} /></p>;
    case 'note': return <p className="legal-note" role="note"><InlineText parts={block.inline} /></p>;
    case 'ul': return <ul>{block.items.map((item, index) => <li key={index}><InlineText parts={item} /></li>)}</ul>;
    case 'ol': return <ol start={block.start}>{block.items.map((item, index) => <li key={index}><InlineText parts={item} /></li>)}</ol>;
    case 'table': return <div className="legal-table"><table>
      <thead><tr>{block.head.map((cell, index) => <th key={index} scope="col"><InlineText parts={cell} /></th>)}</tr></thead>
      <tbody>{block.rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}><InlineText parts={cell} /></td>)}</tr>)}</tbody>
    </table></div>;
  }
}

const DOCUMENT_COPY = {
  ru: { draft: 'Проект — требует проверки юристом.',
    draftDetail: 'Это черновик документа, а не действующая редакция: оператор заменит его текстом, согласованным с юристом, до публичного запуска.',
    version: 'Редакция', effective: 'действует с', pending: 'не вступила в силу' },
  en: { draft: 'Draft for legal review.', draftDetail: 'This edition has no effective date.',
    version: 'Version', effective: 'effective', pending: 'pending' },
};

/** A legal document page: `/privacy`, `/terms`, `/offer` (readable without sign-in). */
export function LegalDocumentView({ name, document, siteUrl, language }: {
  name: LegalDocumentName; document: LegalDocument; siteUrl: string; language: 'ru' | 'en';
}) {
  const { t, locale } = useLocale();
  const copy = DOCUMENT_COPY[language];
  const { meta, blocks } = document;
  const effective = meta.effective ? new Date(meta.effective + 'T00:00:00Z').toLocaleDateString(language, { timeZone: 'UTC', dateStyle: 'long' }) : null;
  return <div className="legal-page">
    <header className="legal-header">
      <Link href="/" className="legal-brand" aria-label={t('OMOBA player portal')}><Brand section={t('Player portal')} /></Link>
      <div className="grow" />
      <LanguageSelector />
    </header>
    <main className="legal-main">
      <article lang={language} className="legal-document" data-legal-document={name} data-legal-version={meta.version} data-legal-status={meta.status}>
        {meta.status === 'draft' ? <div className="notice legal-draft" role="note" data-legal-draft><strong>{copy.draft}</strong> {copy.draftDetail}</div> : null}
        {language === 'ru' && locale !== 'ru' ? <p className="notice" lang={locale === 'zh' ? 'zh-CN' : locale}>{t('This document is available in Russian only.')}</p> : null}
        <h1>{meta.title}</h1>
        <p className="legal-meta" data-legal-meta>
          {copy.version} <strong>{meta.version}</strong> · {effective ? <>{copy.effective} {effective}</> : copy.pending}
          {meta.review ? <> · {meta.review}</> : null}
        </p>
        {blocks.map((block, index) => <DocumentBlock key={index} block={block} />)}
      </article>
    </main>
    <footer className="legal-page-footer"><a href={siteUrl}>OMOBA · {t('Website')} ↗</a><LegalLinks /></footer>
  </div>;
}

/**
 * `/contacts` (RU): the seller's requisites from the offer's requisites section
 * (`#seller`), so the offer stays their single source, plus the support address.
 */
export function ContactsView({ blocks, email, siteUrl }: { blocks: Block[]; email: string | null; siteUrl: string }) {
  const { t, locale } = useLocale();
  const ask = t('Questions about the game, accounts, payments and personal data: write to {email}.').split('{email}');
  return <div className="legal-page">
    <header className="legal-header">
      <Link href="/" className="legal-brand" aria-label={t('OMOBA player portal')}><Brand section={t('Player portal')} /></Link>
      <div className="grow" />
      <LanguageSelector />
    </header>
    <main className="legal-main">
      <article className="legal-document" data-contacts>
        {locale !== 'ru' ? <p className="notice" lang={locale === 'zh' ? 'zh-CN' : locale}>{t('This document is available in Russian only.')}</p> : null}
        <h1>{t('Contacts and requisites')}</h1>
        {email ? <p data-contacts-email>{ask[0]}<a href={'mailto:' + email}>{email}</a>{ask[1] ?? ''}</p> : null}
        <div lang="ru">{blocks.map((block, index) => <DocumentBlock key={index} block={block} />)}</div>
      </article>
    </main>
    <footer className="legal-page-footer"><a href={siteUrl}>OMOBA · {t('Website')} ↗</a><LegalLinks /></footer>
  </div>;
}
