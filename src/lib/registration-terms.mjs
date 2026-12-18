import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { legalDocumentFile, parseLegalDocument } from './legal.mjs';
import { marketLegal, marketName } from './market-profile.mjs';

export const termsCookie = secure => secure ? '__Host-omoba-terms' : 'omoba-terms';

/** Registration needs two published documents of exactly the same edition. */
export function registrationEdition(env = process.env, root = process.cwd()) {
  const market = marketName(env);
  const legal = marketLegal(market, env);
  if (!legal.version) return null;
  try {
    for (const name of ['privacy', 'terms']) {
      const file = legalDocumentFile(market, legal, name);
      if (!file) return null;
      const source = readFileSync(join(root, 'legal', file), 'utf8');
      const { meta } = parseLegalDocument(source);
      if (meta.version !== legal.version || meta.status !== 'final' || !meta.effective
          || meta.effective > new Date().toISOString().slice(0, 10) || source.includes('{{')) return null;
    }
    return { version: legal.version, key: market + '.' + legal.version };
  } catch { return null; }
}

export function acceptedEdition(request, secure) {
  const edition = registrationEdition();
  return edition && request.cookies.get(termsCookie(secure))?.value === edition.key ? edition.version : null;
}
