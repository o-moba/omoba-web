import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleRegionAllowed } from '../src/lib/google-region.mjs';
import { accountUpstreamHeaders } from '../src/lib/security.mjs';

test('Russia and missing or ambiguous addresses never query Google eligibility', async () => {
  let requests = 0;
  for (const [market, ip] of [['ru','192.0.2.3'],['global',''],['global','192.0.2.2, 192.0.2.3']]) {
    assert.equal(await googleRegionAllowed(market,'https://example.org',{'X-Real-IP': ip},async () => { requests++; }),false);
  }
  assert.equal(requests,0);
});

test('only a current Global answer from the Global API enables Google', async () => {
  const headers = {'X-Real-IP': '192.0.2.12'};
  for (const [service, region, allowed] of [['ru','global',false],['global','ru',false],['global',null,false],['global','global',true]]) {
    const send = async (url, options) => {
      assert.equal(url,'https://example.org/v1/auth/region');
      assert.equal(options.headers,headers);
      assert.equal(options.redirect,'error');
      return Response.json({region},{headers:{'x-omoba-account-region':service}});
    };
    assert.equal(await googleRegionAllowed('global','https://example.org',headers,send), allowed);
  }
  assert.equal(await googleRegionAllowed('global','https://example.org',headers,async () => {throw new Error('offline');}),false);
});

test('a caller cannot replace the trusted Vercel address with X-Real-IP', () => {
  const upstream = accountUpstreamHeaders(new Headers({'x-real-ip':'192.0.2.1','x-vercel-forwarded-for':'192.0.2.2'}),
    {VERCEL:'1',OMOBA_TRUST_LOOPBACK_PROXY:'1',OMOBA_ACCOUNT_MODE:'disabled',OMOBA_PORTAL_ORIGIN:'https://app.omoba.io'});
  assert.equal(upstream['X-Real-IP'],'192.0.2.2');
});
