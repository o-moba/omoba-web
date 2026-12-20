import { isIP } from 'node:net';

// The edge supplies the address. The regional API checks it against its own
// current country list. An old account region, locale or URL is insufficient.
/**
 * @param {string} market
 * @param {string} origin
 * @param {Record<string, string>} upstream
 * @param {typeof fetch} request
 */
export async function googleRegionAllowed(market, origin, upstream, request = fetch) {
  if (market !== 'global' || !isIP(upstream['X-Real-IP'])) return false;
  try {
    const response = await request(origin + '/v1/auth/region', {
      headers: upstream, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(2500),
    });
    return response.ok && response.headers.get('x-omoba-account-region') === 'global'
      && (await response.json()).region === 'global';
  } catch {
    return false;
  }
}
