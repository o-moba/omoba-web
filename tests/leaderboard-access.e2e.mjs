// Run after a production build. Only the loopback identity and season data are fixtures.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const market = process.env.OMOBA_MARKET || 'global';
const limited = market === 'global';
const session = 'f'.repeat(64);
let state = 'placement';
const profile = {
  profile_id: 'a'.repeat(64), nickname: 'Jade#1234', rating: 1510, rated_matches: 100,
  matches_played: 130, wins: 70, losses: 30, progression_xp: '4200', completed_public_matches: 10,
};
const player = () => ({ ...profile, ranked: { season_id: 2, started_at_ms: 1793923200000,
  ends_at_ms: 1801699200000, rated_matches: state === 'placement' ? 7 : 21, wins: 5, losses: 2 } });
const fixture = createServer(async (req,res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Omoba-Account-Region', market);
  function reply(data, status = 200) { res.writeHead(status); res.end(JSON.stringify(data)); }
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/v1/auth/pairings') return reply({pair_id:'a'.repeat(64), poll_secret:'b'.repeat(64),
    code:'ABCD2345', expires_at:new Date(Date.now()+300000).toISOString()});
  if (pathname === '/v1/auth/pairings/status') return reply({state:'approved'});
  if (pathname === '/v1/auth/pairings/complete') return reply({session_token:session});
  if (pathname === '/v1/auth/methods') return reply({account_region:market,methods:[]});
  if (req.headers.authorization !== 'Bearer '+session || state === 'expired') return reply({code:'session_expired'},401);
  if (pathname === '/v1/me') return reply({profile:player(),settings:{timezone:'UTC'},session:{session_id:'fixture'},social:[]});
  if (pathname === '/v1/leaderboard') {
    if (state === 'unavailable') return reply({code:'unavailable'},503);
    const listed = state !== 'hidden';
    const rank = state === 'ranked' ? 2 : null;
    const entries = rank ? [{...player(),nickname:'Birch#1234',profile_id:'b'.repeat(64),rating:1820,rank:1},{...player(),rank}] : [];
    return reply({entries, me:{...player(),rank,listed}, min_rated_matches:20, data_as_of:new Date().toISOString()});
  }
  return reply({code:'not_found'},404);
});
const listen = server => new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
const api = await listen(fixture);
const reservation = createServer();
const port = await listen(reservation);
await new Promise(resolve=>reservation.close(resolve));
const origin = 'http://127.0.0.1:'+port;
const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('OMOBA_')));
Object.assign(env,{ PORT:String(port), OMOBA_MARKET:market, OMOBA_ACCOUNT_MODE:limited?'leaderboard':'enabled',
  OMOBA_ACCOUNT_API_URL:'http://127.0.0.1:'+api, OMOBA_PORTAL_ORIGIN:origin, OMOBA_ALLOW_INSECURE_LOCAL:'1' });
if (!limited) env.OMOBA_VKID_CLIENT_ID = "12345";
const child = spawn(process.execPath,['scripts/start.mjs'],{env,stdio:'inherit'});
let browser;
try {
  for (let i=0;i<100;i++) {
    if (child.exitCode !== null) throw Error('Portal exited before startup');
    try { if ((await fetch(origin+'/leaderboard')).ok) break; } catch {}
    await delay(150);
  }
  browser = await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server']});
  const page = await browser.newPage({viewport:{width:852,height:393},locale:'en-US',isMobile:true,hasTouch:true});
  page.setDefaultTimeout(12000);
  if (!limited) await page.route("**/api/auth/vk/one-tap/prepare", route => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/leaderboard');
  const login = page.locator('[data-ladder-entry] a');
  assert.equal(await login.getAttribute('href'),'/login?returnTo=%2Fleaderboard');
  if (process.env.ENTRY_SCREEN) await page.screenshot({path:process.env.ENTRY_SCREEN});
  if (limited) {
    assert.equal((await page.request.get(origin+'/api/me/devices')).status(),404);
    assert.equal((await page.request.post(origin+'/api/auth/terms')).status(),404);
    const methods = await page.request.get(origin+'/api/auth/methods');
    assert.equal(methods.status(),200);
    assert.deepEqual((await methods.json()).methods,[]);
  }
  await login.click();
  await page.locator(limited ? '.login-card button.primary' : '[data-pairing] button').click();
  await page.locator('.pair-code').waitFor();
  await page.waitForURL(origin+'/leaderboard');
  await page.locator('.ladder-placement progress[value="7"]').waitFor();
  state='ranked';
  await page.locator('.portal-page-heading button').click();
  await page.locator('[data-leaderboard] tr.mine').waitFor();
  const rows = await page.locator('[data-leaderboard] tbody tr').allTextContents();
  assert.match(rows[0],/Birch/);
  assert.match(rows[1],/Jade/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if (process.env.LADDER_SCREEN) await page.screenshot({path:process.env.LADDER_SCREEN,fullPage:true});
  state='hidden';
  await page.reload();
  await page.locator('.leaderboard-me').filter({hasText:/hidden|скрыты/i}).waitFor();
  state='unavailable';
  await page.reload();
  await page.locator('[data-ladder-entry] button').waitFor();
  state='expired';
  await page.locator('[data-ladder-entry] button').click();
  await login.waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS', market, 'leaderboard entry, seasonal placement, ranking, opt-out, retry, expiry');
} finally {
  await browser?.close();
  child.kill();
  fixture.close();
}
