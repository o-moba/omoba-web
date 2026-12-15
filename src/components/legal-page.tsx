import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cache } from 'react';
import { DeletionView } from '@/components/deletion';
import { ContactsView, LegalDocumentView } from '@/components/legal';
import { deletionText } from '@/lib/deletion-translations';
import { LEGAL_DIR, deletionPage, legalDocumentFile, legalDocumentVersion, parseLegalDocument, type LegalDocumentName } from '@/lib/legal.mjs';
import { getLocale } from '@/lib/locale-server';
import { assertMarket, marketLegal, marketLocale } from '@/lib/market-profile.mjs';
import { contourSiteUrl } from '@/lib/navigation.mjs';

/**
 * The market's document of its current legal version, read from
 * `legal/<market>/<version>/<name>.md` (traced into the standalone build by
 * next.config.ts), or null when the market has none (global, cn). A file whose
 * version differs from the market's table refuses to render (fail closed): the page
 * must show exactly the version the game asks players to accept.
 */
export const loadLegalDocument = cache(async (name: LegalDocumentName) => {
  const { market } = assertMarket();
  const legal = marketLegal(market);
  const file = legalDocumentFile(market, legal, name);
  if (!file) return null;
  // Scoped to the legal folder, so the build traces only it (next.config.ts includes it too).
  const document = parseLegalDocument(await readFile(join(process.cwd(), 'legal', file), 'utf8'));
  const version = legalDocumentVersion(legal, name);
  if (document.meta.version !== version)
    throw new Error('legal: ' + LEGAL_DIR + '/' + file + ' is version ' + document.meta.version + ' but the market asks for ' + version);
  return document;
});

export async function legalMetadata(name: LegalDocumentName): Promise<Metadata> {
  const document = await loadLegalDocument(name);
  return document ? { title: document.meta.title + ' · OMOBA' } : {};
}

/** `/privacy`, `/terms`, `/offer`: public, no account call; 404 where the market has no such document. */
export async function LegalPage({ name }: { name: LegalDocumentName }) {
  const document = await loadLegalDocument(name);
  if (!document) notFound();
  const { market } = assertMarket();
  const language = marketLocale(market) === 'ru' ? 'ru' : 'en';
  return <LegalDocumentView name={name} document={document} siteUrl={contourSiteUrl()} language={language} />;
}

/** The market's deletion page (`deletionPage`), or null where it has none (global, cn). */
function loadDeletionPage() {
  const { market } = assertMarket();
  return deletionPage(marketLegal(market));
}

export async function deletionMetadata(): Promise<Metadata> {
  return loadDeletionPage() ? { title: deletionText(await getLocale(), 'Delete your OMOBA account') } : {};
}

/** `/delete`: public, no account call; 404 where the market has no deletion page (O-15). */
export function DeletionPage() {
  const page = loadDeletionPage();
  if (!page) notFound();
  return <DeletionView page={page} siteUrl={contourSiteUrl()} />;
}

/**
 * `/contacts`: the offer's requisites section (`## … {#seller}` up to the next `##`)
 * and the personal data contact; 404 where the market has no offer (global, cn).
 */
export async function ContactsPage() {
  const document = await loadLegalDocument('offer');
  if (!document) notFound();
  const start = document.blocks.findIndex(block => block.type === 'h2' && block.id === 'seller');
  if (start < 0) throw new Error('legal: the offer has no requisites section (#seller)');
  const next = document.blocks.findIndex((block, index) => index > start && block.type === 'h2');
  const blocks = document.blocks.slice(start + 1, next < 0 ? undefined : next);
  const { market } = assertMarket();
  return <ContactsView blocks={blocks} email={marketLegal(market).privacyEmail} siteUrl={contourSiteUrl()} />;
}
