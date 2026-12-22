'use client';
import { FeedbackLink } from './feedback-link';
import { Brand } from '@/components/brand';
import { NavIcon } from '@/components/nav-icon';
import { DEFAULT_SITE_URL, GUEST_LINKS, PORTAL_NAV, mobileNav, portalNav, portalReturnTo, portalLoginHref } from '@/lib/navigation.mjs';
import Link from 'next/link';
import { api, ApiFailure } from '@/lib/client-api';
import DevicesView from './devices';
import ConnectView from './connect';
import { ProgressFollowsVk, RegistrationView, VkSignInButtons, fill, useMethodLabel, useSigninFailure, type SocialTicket } from './social';
import RegistrationTerms from './registration-terms';
import RegionalSignIn, { OtherAccountPortal } from './regional-sign-in';
import { useMarket } from './market-profile';
import { LegalLinks, SignInLegalNotice } from './legal';
import { GuestHome, type GuestHomeData } from './guest-home';
import { ReleaseList } from './releases';
import { pageReleases } from '@/lib/releases.mjs';
import SupporterView from './supporter';
import HeroTiersView from './hero-tiers';
import SupportersView from './supporters';
import { HeroRecognitionBadge } from './hero-recognition';
import {RankedTag, RankedSeason, RankedArchive, RankedChangeNotice} from './ranked-season';
import {rankedWords} from '@/lib/ranked-seasons.mjs';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { dictionaries, type Words } from '@/lib/i18n';
import { useLocale, LanguageSelector } from '@/components/locale-provider';
import { HERO_CLASSES, classArtwork, classDisplayName, meterPercent, playerResult, presentationWords, ratingBounds, recordRate, resultTone, teamSummaries, teamDisplayName, unratedReason } from '@/lib/portal-presentation.mjs';
import './portal-polish.css';
import type {Account,Profile,History,Friends,Match,Analytics,Sessions,Settings,Leaderboard} from '@/lib/types';

function errorText(error:unknown,w:Words) {
  if(error instanceof ApiFailure){if(error.code==='handle_taken')return w.handleTaken;if(error.code==='player_not_found')return w.playerNotFound;if(error.status===404)return w.private;if(error.status===409)return w.conflict;
    if(error.status===429)return w.rateLimited;if(error.code==='fresh_confirmation_required')return w.freshLogin;
    if(error.status===401)return w.loginNeeded;if(error.status>=500)return w.unavailable;}
  return w.loadError;
}
/** Loads `path`; refreshes every 30 s (5 s with `fast`) only while the tab is visible, and on focus. */
function useData<T>(path:string|null,fast=false) {
  const [data,setData]=useState<T|null>(null),[loadedPath,setLoadedPath]=useState<string|null>(null),[error,setError]=useState<unknown>(null),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  useEffect(()=>{if(!path){setData(null);setLoadedPath(null);setError(null);setBusy(false);return;} let live=true;setBusy(true);setError(null);
    api<T>(path).then(value=>{if(live){setData(value);setLoadedPath(path);}}).catch(e=>{if(live){setError(e);setData(null);setLoadedPath(path);}}).finally(()=>{if(live)setBusy(false);});
    return ()=>{live=false;};},[path,revision]);
  useEffect(()=>{if(!path)return;const refresh=()=>{if(document.visibilityState==='visible')setRevision(n=>n+1);};const timer=setInterval(refresh,fast?5000:30000);window.addEventListener('focus',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};},[path,fast]);
  // Never label one request's results with another request's filters/report URL.
  // Same-path background refreshes keep their already loaded content.
  return {data:loadedPath===path?data:null,error:loadedPath===path?error:null,busy:busy||!!path&&loadedPath!==path,refresh:()=>setRevision(n=>n+1)};
}
function Card({children,className=''}:{children:React.ReactNode;className?:string}) {return <section className={'card '+className}>{children}</section>;}
function Empty({text}:{text:string}){return <div className="empty"><span aria-hidden="true">◇</span><p>{text}</p></div>;}
function Status({error,busy,w,retry}:{error:unknown;busy:boolean;w:Words;retry:()=>void}){return <>{error?<div role="alert" className="notice error">{errorText(error,w)} <button onClick={retry}>{w.retry}</button></div>:null}{busy?<p role="status" className="muted portal-loading"><span aria-hidden="true"/>{w.loading}</p>:null}</>;}
const formatNumber=(n:number|string|null|undefined,locale:string)=>n==null?'—':typeof n==='string'?BigInt(n).toLocaleString(locale):new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(n);
const duration=(ms:string)=>`${Math.floor(Number(ms)/60000)}:${String(Math.floor(Number(ms)/1000)%60).padStart(2,'0')}`;
function time(value:string,tz:string,locale:string){return new Date(value).toLocaleString(locale,{timeZone:tz,dateStyle:'medium',timeStyle:'short'});}
function outcome(won:boolean|null,state:string,w:Words){return ['interrupted','remade'].includes(state)&&won===false?w.defeat:state==='remade'?w.remade:state==='interrupted'?w.interrupted:state==='abandoned'?w.abandoned:won===null?w.outcome:won?w.victory:w.defeat;}
function ClassIcon({name}:{name:string}){const image=classArtwork(name);return <span className={'class-icon '+name.toLowerCase()} aria-hidden="true">{image?<img src={image} width={32} height={32} alt=""/>:<NavIcon href="/workshop"/>}</span>;}
/** Current-season calibration progress or the calibrated tier. */
function NewcomerTag({account,className='tag'}:{account:Account;w:Words;className?:string}){return <RankedTag p={account.profile} total={account.rules.newcomer_matches} className={className}/>;}
function Metric({label,value,accent=false}:{label:string;value:React.ReactNode;accent?:boolean}){return <div className="metric"><span>{label}</span><strong className={accent?'accent':''}>{value}</strong></div>;}
function ProfileMetrics({p,w}:{p:Profile;w:Words}) {
  const {locale}=useLocale(),c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale),rate=recordRate(p.wins,p.losses);
  return <><RankedSeason p={p}/><div className="metrics career-metrics"><Metric label={w.rating} value={number(p.rating)} accent/><Metric label={c.matches} value={number(p.matches_played)}/><Metric label={c.record} value={<><span className="record-wins">{number(p.wins)}</span><i> / </i><span className="record-losses">{number(p.losses)}</span></>}/><Metric label={w.winRate} value={rate===null?'—':number(rate*100)+'%'}/></div>{p.abandons!==undefined?<p className="muted" data-abandon-total>{w.abandons}: {number(p.abandons)}</p>:null}<RankedArchive p={p}/></>;
}
function Copy({value,w}:{value:string;w:Words}){const[done,setDone]=useState(false);return <button onClick={()=>navigator.clipboard.writeText(value).then(()=>setDone(true)).catch(()=>setDone(false))}>{done?w.copied:w.copy}</button>;}

function Login({w,onConnected,returnTo,leaderboardOnly}:{leaderboardOnly:boolean;w:Words;onConnected:()=>void;returnTo:string}) {
  const { t, locale } = useLocale();
  const c=presentationWords(locale);
  const { features } = useMarket();const params=useSearchParams();const failure=useSigninFailure()(params.get('signin'));
  const[pair,setPair]=useState<{code:string;expires_at:string}|null>(null),[state,setState]=useState(''),[error,setError]=useState<unknown>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{if(!pair)return;let live=true,active=false;const poll=async()=>{if(active)return;active=true;try {
    const result=await api<{state:string}>('auth/pairings/status','POST',{});if(!live)return;setState(result.state);
    if(result.state==='approved'||result.state==='consumed'){await api('auth/pairings/complete','POST',{});if(live){setPair(null);onConnected();}}
    if(['expired','denied','cancelled'].includes(result.state))setPair(null);
  }catch(e){if(live)setError(e);}finally{active=false;}}; const timer=setInterval(poll,3000);return()=>{live=false;clearInterval(timer);};},[pair,onConnected]);
  async function start(){setBusy(true);setError(null);try{setPair(await api('auth/pairings','POST',{}));setState('pending');}catch(e){setError(e);}finally{setBusy(false);}}
  // Markets with VK ID (ru): VK, OK and Mail.ru first; game pairing stays the secondary path.
  const pairing=<>{pair?<><div className="pair-code" aria-label={pair.code}>{pair.code.slice(0,4)}—{pair.code.slice(4)}</div><p>{w.pairHelp}</p><p role="status" className="accent">{w.awaiting}</p><time className="muted">{new Date(pair.expires_at).toLocaleTimeString(locale)}</time><div><button onClick={async()=>{try{await api('auth/pairings/cancel','POST',{});setPair(null);setState('cancelled');}catch(e){setError(e);}}}>{w.cancel}</button></div></>:<><p role="status">{state==='denied'?w.denied:['expired','cancelled'].includes(state)?w.expired:''}</p><button className={features.vkSignIn?'':'primary'} disabled={busy} onClick={start}>{w.createPair}</button></>}</>;
  if (leaderboardOnly) return <Card className="login-card">
    <span className="eyebrow">{w.leaderboard}</span>
    <h1>{w.login}</h1>
    <p>{w.ladderPair}</p>
    <Status error={error} busy={busy} w={w} retry={start}/>
    {pairing}
  </Card>;
  return <div className="portal-login-layout"><section className="portal-login-story"><span className="eyebrow">{c.signIn}</span><h2>{c.signInIntro}</h2><div className="login-benefits"><span><NavIcon href="/me/matches"/>{w.matches}</span><span><NavIcon href="/me/stats"/>{w.stats}</span><span><NavIcon href="/friends"/>{w.friends}</span></div><Link className="button" href="/play">{c.play} <span aria-hidden="true">→</span></Link></section><Card className="login-card"><span className="eyebrow">{t("OMOBA ACCOUNT")}</span>{failure?<p role="alert" className="notice error" data-signin-failure>{failure}</p>:null}
    {params.get('regionalSignIn') === 'failed' ? <p role="alert" className="notice error">{t('Sign-in did not complete. Try again.')}</p> : null}
    {features.vkSignIn?<><h1>{t('Sign in to OMOBA')}</h1><p>{t('New players can create a profile here. If you already play, link your existing profile from the game first.')}</p><RegistrationTerms><VkSignInButtons returnTo={returnTo}/><SignInLegalNotice/><ProgressFollowsVk/><RegionalSignIn returnTo={returnTo}/></RegistrationTerms>
      <div className="login-secondary" data-pairing><h2>{t('Or connect your game')}</h2><p>{w.pairingIntro}</p><Status error={error} busy={busy} w={w} retry={start}/>{pairing}</div></>
    :<><h1>{w.login}</h1><RegistrationTerms><RegionalSignIn returnTo={returnTo}/></RegistrationTerms><p>{w.pairingIntro}</p><Status error={error} busy={busy} w={w} retry={start}/>{pairing}</>}
    <p className="muted separated">{t('Use the same sign-in method on a new device. If the region is wrong, stop and contact support before creating an account.')}</p><Link href="/download">{w.download} ↗</Link></Card></div>;
}

function FilterBar({w,stats=false}:{w:Words;stats?:boolean}){
  const { locale } = useLocale();
  const params=useSearchParams(),router=useRouter(),path=usePathname();
  function update(key:string,value:string){const next=new URLSearchParams(params.toString());next.delete('cursor');if(value)next.set(key,value);else next.delete(key);router.replace(path+'?'+next);}
  return <div className="filters"><label>{w.period}<select value={params.get('days')||'30'} onChange={e=>update('days',e.target.value)}>{['7','30','90','all'].map(v=><option key={v} value={v}>{v==='all'?w.allTime:v+' '+w.days}</option>)}</select></label>
    <label>{w.hero}<select value={params.get('hero_class')||''} onChange={e=>update('hero_class',e.target.value)}><option value="">{w.all}</option>{HERO_CLASSES.map(hero=><option key={hero.id} value={hero.id}>{classDisplayName(hero.id,locale)}</option>)}</select></label>
    <label>{w.matches}<select value={params.get('rated')||(stats?'true':'all')} onChange={e=>update('rated',e.target.value)}><option value="all">{w.all}</option><option value="true">{w.rated}</option><option value="false">{w.unrated}</option></select></label>
    {!stats?<label>{w.outcome}<select value={params.get('outcome')||''} onChange={e=>update('outcome',e.target.value)}><option value="">{w.all}</option><option value="win">{w.victory}</option><option value="loss">{w.defeat}</option><option value="interrupted">{w.interrupted}</option><option value="abandoned">{w.abandoned}</option><option value="remade">{w.remade}</option></select></label>:null}</div>;
}
function query(params:URLSearchParams,stats=false){const q=new URLSearchParams(params);if(!q.has('days'))q.set('days','30');if(!q.has('rated'))q.set('rated',stats?'true':'all');return q.toString();}
function HistoryView({w,tz,locale,compact=false}:{w:Words;tz:string;locale:string;compact?:boolean}) {
  const c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  const params=useSearchParams(),router=useRouter(),path=usePathname();
  const {data,error,busy,refresh}=useData<History>('me/matches?'+(compact?'limit=5&days=all':query(new URLSearchParams(params.toString()))));
  return <>
    {!compact?<div className="page-heading portal-page-heading"><div><span className="eyebrow">{c.career}</span><h1>{w.matches}</h1><p>{c.historyIntro}</p></div><Link className="button" href="/play">{c.play} →</Link></div>:null}
    <Card className={'history-card'+(compact?' is-compact':'')}>
      <div className="section-heading"><div><span className="section-kicker">{compact?c.career:c.allResults}</span><h2>{compact?w.latest:w.allMatches}</h2></div>{compact?<Link href="/me/matches">{w.allMatches} →</Link>:<button onClick={refresh}>{w.refresh}</button>}</div>
      {!compact?<FilterBar w={w}/>:null}
      <Status error={error} busy={busy&&!data} w={w} retry={refresh}/>
      {data?.matches.length===0?<Empty text={w.noMatches}/>:null}
      <div className="match-list">{data?.matches.map(m=>{
        const tone=resultTone(m.won,m.outcome);
        return <Link className={'match-row '+tone} key={m.result_id} href={'/matches/'+encodeURIComponent(m.result_id)} data-result={tone}>
          <ClassIcon name={m.hero_class}/>
          <div className="match-identity"><strong className="outcome-label"><span className="outcome-indicator" aria-hidden="true"/>{outcome(m.won,m.outcome,w)}</strong><small>{classDisplayName(m.hero_class,locale)} · {duration(m.duration_ms)}</small></div>
          <div className="match-kda"><b>{m.kills}<i> / </i>{m.deaths}<i> / </i>{m.assists}</b><small>K / D / A</small></div>
          <div className="damage-cell"><b>{number(m.damage_to_heroes)}</b><small>{w.damage}</small></div>
          <div className="match-end"><b className={m.rating&&m.rating.delta!==0?(m.rating.delta>0?'rating-up':'rating-down'):''}>{m.rating?w.rating+' '+(m.rating.delta>0?'+':'')+number(m.rating.delta):m.rated?'—':w.unratedOne}</b><small>{time(m.ended_at,tz,locale)}</small></div>
          <span className="match-open" aria-hidden="true">→</span>
        </Link>;
      })}</div>
      {data?.next_cursor&&!compact?<div className="history-pagination"><button onClick={()=>{const q=new URLSearchParams(params);q.set('cursor',data.next_cursor!);router.push(path+'?'+q);}}>{w.next} →</button></div>:null}
    </Card>
  </>;
}

function MatchView({id,w,tz,locale,me}:{id:string;w:Words;tz:string;locale:string;me:string}) {
  const {t}=useLocale(),c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  const {data,error,busy,refresh}=useData<{match:Match}>('matches/'+encodeURIComponent(id)),m=data?.match;
  const teams=m?teamSummaries(m):[],ownResult=m?playerResult(m,me):null,tone=m?resultTone(ownResult,m.outcome):'neutral';
  return <>
    <div className="match-back"><Link href="/me/matches">← {w.allMatches}</Link></div>
    <Status error={error} busy={busy&&!data} w={w} retry={refresh}/>
    {m?<>
      <section className={'match-banner '+tone}>
        <div className="match-banner-copy"><span className="eyebrow">{c.report}</span><h1>{outcome(ownResult,m.outcome,w)}</h1><div className="match-meta"><span>{time(m.ended_at,tz,locale)}</span><span>{duration(m.duration_ms)}</span><span className="tag">{m.rated?w.ratedOne:w.unratedOne}</span></div></div>
        <div className="match-score" aria-label={c.score} data-match-team-summary>{teams.map((team,index)=><div className={'score-team '+team.result} key={team.id}><span>{w.team} {teamDisplayName(team.id,locale)}</span><strong>{number(team.kills)}</strong><small>{team.result==='won'?w.victory:team.result==='lost'?w.defeat:c.undecided}</small>{index<teams.length-1?<i aria-hidden="true">:</i>:null}</div>)}</div>
      </section>
      {m.end_reason==='surrender'?<p className="muted" data-match-surrender>{w.matchSurrender}</p>:null}
      {!m.rated?<div className="notice" data-unrated-reason>{w.noReward}{m.unrated_reason?' · '+unratedReason(m.unrated_reason,w):''}</div>:null}
      {teams.length>0&&teams.every(team=>team.result==='neutral')?<p className="muted">{c.noResult}</p>:null}
      <div className="team-panels">{teams.map((team,index)=><Card key={team.id} className={'team-card team-'+index+' '+team.result}>
        <div className="team-heading"><div><span className="section-kicker">{team.result==='won'?c.winner:team.result==='lost'?c.loser:c.undecided}</span><h2>{w.team} {teamDisplayName(team.id,locale)}</h2></div><div className="team-kills"><strong>{number(team.kills)}</strong><span>{c.kills}</span></div></div>
        <div className="team-totals"><span><b>{number(team.damage)}</b> {c.teamDamage}</span><span><b>{number(team.structures)}</b> {c.structures}</span></div>
        <div className="scoreboard-cols" aria-hidden="true"><span>{w.players}</span><span>K / D / A</span><span>{w.damage}</span></div>
        <div className="scoreboard">{team.participants.map(p=><details key={p.player_id} className={p.profile_id===me?'mine':''}>
          <summary>
            <ClassIcon name={p.hero_class}/>
            <div className="score-player"><strong>{p.nickname}{p.profile_id===me?<em className="self-badge">{c.you}</em>:null}{p.is_bot?<em className="bot-badge">{w.bot}</em>:null}</strong><small>{classDisplayName(p.hero_class,locale)} · {p.avatar||p.sprite_character||t('Default')}</small></div>
            <b className="score-kda">{p.stats.kills}<i> / </i>{p.stats.deaths}<i> / </i>{p.stats.assists}</b>
            <div className="score-damage"><b>{number(p.stats.damage_to_heroes)}</b><span className="damage-meter" aria-hidden="true"><span style={{width:(team.damage?100*p.stats.damage_to_heroes/team.damage:0)+'%'}}/></span></div>
            <span className="detail-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div className="detail-grid"><span className="player-detail-heading">{c.details}</span>
            {([['structures','damage_to_structures'],['creeps','damage_to_creeps'],['taken','damage_taken'],['minions','minion_last_hits'],['jungle','jungle_last_hits'],['towers','structures_destroyed'],['finalLevel','final_level']] as const).map(([label,key])=><Metric key={key} label={w[label]} value={number(p.stats[key])}/>)}
            <Metric label={w.rating} value={p.rating?(p.rating.delta>0?'+':'')+number(p.rating.delta):'—'}/><Metric label={w.xp} value={number(p.progression_xp_gained)}/>
            {p.participation?.abandoned?<span className="notice error" data-player-abandon>{w.playerAbandoned}</span>:p.disconnected?<span className="notice error">{w.disconnected}</span>:null}{p.profile_id?<Link className="button player-profile-link" href={'/players/'+p.profile_id}>{w.profile} ↗</Link>:null}
          </div>
        </details>)}</div>
      </Card>)}</div>
      <p className="muted match-historical">{w.historical}</p>
    </>:null}
  </>;
}

function StatsView({account,w,tz,locale}:{account:Account;w:Words;tz:string;locale:string}) {
  const {t}=useLocale(),c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  const params=useSearchParams();
  // Results still being projected: poll every 5 s until the projection catches up, else 30 s.
  const [fast,setFast]=useState(false);
  const {data,error,busy,refresh}=useData<Analytics>('me/statistics?'+query(new URLSearchParams(params.toString()),true),fast);
  useEffect(()=>setFast((data?.pending_results??0)>0),[data]);
  const points=data?.rating||[],bounds=ratingBounds(points);
  const chartX=(index:number)=>58+(index+1)*552/Math.max(1,points.length),chartY=(rating:number)=>bounds?174-(rating-bounds.min)*142/(bounds.max-bounds.min):174;
  return <>
    <div className="page-heading portal-page-heading"><div><span className="eyebrow">{t('YOUR PROGRESS')}</span><h1>{w.stats}</h1><p>{c.statsIntro}</p></div></div>
    <div className="card stats-filters"><FilterBar w={w} stats/></div>
    <Status error={error} busy={busy&&!data} w={w} retry={refresh}/>
    {data?<>
      {data.pending_results>0?<div className="notice">{w.updating} · {data.pending_results}</div>:null}
      <Card className="stats-overview"><div className="metrics"><Metric label={w.sample} value={number(data.summary.matches)}/><Metric label={w.winRate} value={data.summary.win_rate==null?'—':number(data.summary.win_rate*100)+'%'}/><Metric label="KDA" value={number(data.summary.kda)}/><Metric label={w.dmgMinute} value={number(data.summary.damage_per_minute)} accent/></div>
        <div className="stats-record"><span className="record-wins">{number(data.summary.wins)} {w.wins}</span><span className="record-losses">{number(data.summary.losses)} {w.losses}</span><small>{w.kdaHelp}</small></div>
        {data.summary.matches<5?<p className="notice sample-notice">{w.smallSample}</p>:null}
      </Card>
      <div className="stats-detail-layout">
        <Card className="rating-card"><div className="section-heading"><div><span className="section-kicker">{w.rating}</span><h2>{w.ratingHistory}</h2></div>{points.length?<strong className="latest-rating">{number(points[points.length-1].after)}</strong>:null}</div>
          <NewcomerTag account={account} w={w} className="muted newcomer-line"/>
          {data.rating_truncated?<p className="muted">{t('Showing the latest 1000 rating changes.')}</p>:null}
          {bounds&&points.length?<><svg viewBox="0 0 640 214" role="img" aria-label={w.ratingHistory} className="rating-chart">
            <defs><linearGradient id="portal-rating-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--omoba-cobalt)" stopOpacity=".28"/><stop offset="100%" stopColor="var(--omoba-cobalt)" stopOpacity="0"/></linearGradient></defs>
            {[0,.5,1].map(tick=>{const value=bounds.min+(bounds.max-bounds.min)*tick,y=chartY(value);return <g key={tick}><text x="0" y={y+4}>{number(value)}</text><line x1="58" y1={y} x2="610" y2={y} stroke="currentColor" opacity=".14" strokeDasharray="3 5"/></g>;})}
            <polygon fill="url(#portal-rating-fill)" points={'58,174 58,'+chartY(points[0].before)+' '+points.map((p,i)=>chartX(i)+','+chartY(p.after)).join(' ')+' 610,174'}/>
            <polyline fill="none" stroke="var(--omoba-crystal)" strokeWidth="2.5" strokeLinejoin="round" points={'58,'+chartY(points[0].before)+' '+points.map((p,i)=>chartX(i)+','+chartY(p.after)).join(' ')}/>
            <circle cx="58" cy={chartY(points[0].before)} r="3.5" fill="var(--panel)" stroke="var(--omoba-crystal)" strokeWidth="2"/>
            {points.map((p,i)=><circle key={p.result_id} cx={chartX(i)} cy={chartY(p.after)} r={i===points.length-1?4:2.5} fill="var(--omoba-crystal)"/>)}
            <text x="58" y="204">{new Date(points[0].ended_at).toLocaleDateString(locale,{timeZone:tz,month:'short',day:'numeric'})}</text><text x="610" y="204" textAnchor="end">{new Date(points[points.length-1].ended_at).toLocaleDateString(locale,{timeZone:tz,month:'short',day:'numeric'})}</text>
          </svg><details className="rating-table"><summary>{w.ratingHistory} · {w.matches}</summary><ul>{points.map(p=><li key={p.result_id}><Link href={'/matches/'+p.result_id}>{time(p.ended_at,tz,locale)}</Link><span>{number(p.before)} → {number(p.after)}</span><strong className={p.delta>0?'rating-up':p.delta<0?'rating-down':''}>{p.delta>0?'+':''}{number(p.delta)}</strong></li>)}</ul></details></>:<Empty text={c.ratingEmpty}/>}
        </Card>
        <Card className="class-performance"><div className="section-heading"><div><span className="section-kicker">{c.performance}</span><h2>{w.byClass}</h2></div></div>
          {!data.classes.length?<Empty text={c.classesEmpty}/>:data.classes.map(row=><div className="class-row" key={row.hero_class}><ClassIcon name={row.hero_class}/><div className="class-performance-copy"><div><strong>{classDisplayName(row.hero_class,locale)}</strong><span>{number(row.matches)} {w.matches.toLowerCase()}</span></div><div className="class-win-rate"><span className="win-rate-track" aria-hidden="true"><span style={{width:(meterPercent(row.win_rate)??0)+'%'}}/></span><b>{row.win_rate==null?'—':number(row.win_rate*100)+'%'}</b></div><small>{number(row.kda)} KDA <span>·</span> {w.winRate}</small></div></div>)}
        </Card>
      </div>
      {data.data_as_of?<p className="muted stats-asof">{w.asOf} {time(data.data_as_of,tz,locale)}</p>:null}
    </>:null}
  </>;
}

function Overview({account,w,tz,locale}:{account:Account;w:Words;tz:string;locale:string}) {
  const {t}=useLocale(),{features}=useMarket(),c=presentationWords(locale),p=account.profile;
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  return <>
    <section className="career-hero">
      <div className="career-identity"><span className="eyebrow">{c.career}</span><h1>{p.nickname}</h1><p>{c.careerIntro}</p><div className="career-level"><span>{w.level} <b>{number(p.level)}</b></span><NewcomerTag account={account} w={w}/>{features.supporter&&p.supporter?<HeroRecognitionBadge recognition={p.supporter}/>:null}</div></div>
      <div className="career-next"><Link className="button primary" href="/play"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="m8 4 13 8-13 8Z"/></svg>{c.play}</Link><small>{c.practice}</small></div>
    </section>
    <Card className="career-summary"><ProfileMetrics p={p} w={w}/><div className="profile-strip"><span>{number(p.rated_matches)} {w.ratedMatches.toLowerCase()}</span><span>{number(p.progression_xp)} {w.xp}</span><Link href="/me/stats">{w.stats} →</Link><Link href="/leaderboard">{w.leaderboard} →</Link></div></Card>
    <HistoryView w={w} tz={tz} locale={locale} compact/>
    <Card className="player-identity-card"><div><span className="section-kicker">{c.account}</span><h2>{c.accountHint}</h2><p className="code">{p.nickname}</p></div><div className="identity-actions"><Copy value={p.nickname} w={w}/><Link className="button" href="/friends">{w.friends}</Link><Link className="button" href="/settings">{w.settings}</Link><Link className="button" href="/devices">{t('Devices')}</Link></div></Card>
  </>;
}

/** The top 100 by rating past the newcomer bracket (opted-out players left out), with the caller's own standing first. */
function LeaderboardEntry({w, login, retry}: {
  w: Words;
  login?: {href: string; label: string};
  retry?: () => void;
}) {
  return <section className="card ladder-entry" data-ladder-entry>
    <div className="ladder-mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 8h20v8c0 8-5 13-10 13s-10-5-10-13V8Zm0 4H7c0 7 2 11 10 12m17-12h7c0 7-2 11-10 12M24 29v8m-9 3h18"/>
      </svg>
    </div>
    <div>
      <h1>{w.leaderboard}</h1>
      <p role="status">{login ? w.ladderSignIn : retry ? w.unavailable : w.ladderUnavailable}</p>
      {login && <Link className="button primary" href={login.href}>{login.label}</Link>}
      {retry && <button onClick={retry}>{w.retry}</button>}
    </div>
  </section>;
}

function LeaderboardView({w,tz,locale,me,login,leaderboardOnly}:{leaderboardOnly:boolean;w:Words;tz:string;locale:string;me:string;login:{href:string;label:string}}){
  const c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  const {data,error,busy,refresh}=useData<Leaderboard>('leaderboard?limit=100');
  if (error instanceof ApiFailure && error.status === 401) return <LeaderboardEntry w={w} login={login}/>;
  if (error instanceof ApiFailure && (error.status === 404 || error.status >= 500))
    return <LeaderboardEntry w={w} retry={refresh}/>;
  const total=String(data?.min_rated_matches??20),own=data?.me,played=own?.ranked?.rated_matches??own?.rated_matches??0;
  const rw=rankedWords(locale),matchesLabel=own?.ranked?rw.seasonMatches:w.ratedMatches;
  return <>
    <div className="page-heading portal-page-heading"><div><span className="eyebrow">{c.career}</span><h1>{w.leaderboard}</h1><p>{fill(own?.ranked?rw.ladderIntro:w.leaderboardIntro,{total})}</p></div><button disabled={busy} onClick={refresh}>{w.refresh}</button></div>
    <Status error={error} busy={busy&&!data} w={w} retry={refresh}/>
    {data&&own?<>
      <Card className="leaderboard-me" data-leaderboard-me>{!own.listed?<p className="muted">{leaderboardOnly ? w.ladderUnlisted : <Link href="/settings">{w.leaderboardHidden}</Link>}</p>
        :own.rank!=null?<div className="metrics"><Metric label={w.yourPlace} value={'#'+number(own.rank)} accent/><Metric label={w.rating} value={number(own.rating)}/><Metric label={matchesLabel} value={number(played)}/></div>
        :played<Number(total)?<div className="ladder-placement">
          <strong>{own.ranked ? fill(rw.placement,{n:String(played),total}) : fill(w.leaderboardNewcomer,{n:String(played),total})}</strong>
          <progress aria-label={matchesLabel} max={Number(total)} value={played}/>
          <span className="muted">{w.ladderPlacement}</span>
        </div>
        :<div className="metrics"><Metric label={w.rating} value={number(own.rating)} accent/><Metric label={matchesLabel} value={number(played)}/></div>}{own.ranked?<RankedSeason p={{...own,profile_id:me,nickname:''}}/>:null}</Card>
      <Card className="leaderboard-card">{data.entries.length===0?<Empty text={fill(w.leaderboardEmpty,{total})}/>:<div className="leaderboard-scroll"><table className="leaderboard-table" data-leaderboard>
        <thead><tr><th>{w.rank}</th><th>{w.player}</th><th>{w.rating}</th><th>{matchesLabel}</th><th>{w.winsLosses}</th></tr></thead>
        <tbody>{data.entries.map(entry=><tr key={entry.profile_id} className={entry.profile_id===me?'mine':''}><td>#{number(entry.rank)}</td><td>{leaderboardOnly ? entry.nickname : <Link href={'/players/'+entry.profile_id}>{entry.nickname}</Link>} <RankedTag p={entry}/>{entry.profile_id===me?<em className="self-badge">{c.you}</em>:null}</td><td>{number(entry.rating)}</td><td>{number(entry.ranked?.rated_matches??entry.rated_matches)}</td><td><span className="record-wins">{number(entry.ranked?.wins??entry.wins)}</span> / <span className="record-losses">{number(entry.ranked?.losses??entry.losses)}</span></td></tr>)}</tbody>
      </table></div>}</Card>
      {data.data_as_of?<p className="muted stats-asof">{w.asOf} {time(data.data_as_of,tz,locale)}</p>:null}
    </>:null}
  </>;
}

function FriendsView({w}:{w:Words}){
  const { t } = useLocale();
  const[found,setFound]=useState<Profile|null>(null);
  const {data,error,busy,refresh}=useData<Friends>('me/friends');const[code,setCode]=useState(''),[actionError,setActionError]=useState<unknown>(null),[pending,setPending]=useState(false);
  async function act(id:string,action:string,etag?:string){setPending(true);setActionError(null);try{await api('me/friend-actions','POST',{target_profile_id:id,action,...(etag?{expected_etag:etag}:{})});refresh();}catch(e){setActionError(e);}finally{setPending(false);}}
  async function find(){setPending(true);setActionError(null);setFound(null);try{const result=await api<{players:Profile[]}>('players?query='+encodeURIComponent(code.trim()));if(!result.players.length)throw new ApiFailure('player_not_found',404);setFound(result.players[0]);}catch(e){setActionError(e);}finally{setPending(false);}}
  return <><h1>{w.friends}</h1><Card><form className="search" onSubmit={e=>{e.preventDefault();void find();}}><label>{w.friendSearchHelp}<input value={code} onChange={e=>{setCode(e.target.value);setFound(null);}} maxLength={45} placeholder={t("Nickname#1234")} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={pending}/></label><button className="primary" disabled={pending||!/^[^#]{1,20}#[0-9]{4}$/u.test(code.trim())}>{w.search}</button></form>{found?<div className="friend-row"><strong>{found.nickname}</strong><button disabled={pending} onClick={()=>void act(found.profile_id,'request')}>{w.addFriend}</button></div>:null}</Card><Status error={error||actionError} busy={busy} w={w} retry={refresh}/>
    {(['incoming','friends','outgoing'] as const).map(group=><Card key={group}><h2>{w[group]} <span className="count">{data?.[group].length??'—'}</span></h2>{data?.[group].length===0?<Empty text={w.empty}/>:null}{data?.[group].map(f=><div className="friend-row" key={f.profile.profile_id}><div className="avatar">{f.profile.nickname.slice(0,1)}</div><div className="grow"><Link href={'/players/'+f.profile.profile_id}><strong>{f.profile.nickname}</strong></Link> <RankedTag p={f.profile}/><small>{group==='friends'?w[f.presence==='playing'?'playing':f.presence==='online'?'online':f.presence==='offline'?'offline':'unknown']:'…'}</small></div>{(group==='incoming'?['accept','reject']:group==='outgoing'?['cancel']:['remove']).map(action=><button key={action} disabled={pending} onClick={()=>void act(f.profile.profile_id,action,f.etag)}>{w[action as keyof Words]}</button>)}</div>)}</Card>)}</>;
}

function PlayersView({id,w,me}:{id?:string;w:Words;me?:string}){
  const { t } = useLocale();const { features, supporterLinks } = useMarket();
  const[search,setSearch]=useState(''),[submitted,setSubmitted]=useState(''),[actionError,setActionError]=useState<unknown>(null),[sent,setSent]=useState(false);
  const {data,error,busy,refresh}=useData<{profile?:Profile;players?:Profile[];access?:string}>(id?'players/'+id:submitted?'players?query='+encodeURIComponent(submitted):null);
  return <><h1>{w.players}</h1>{!id?<Card><form className="search" onSubmit={e=>{e.preventDefault();setSubmitted(search.trim());}}><label>{w.searchHelp}<input value={search} onChange={e=>setSearch(e.target.value)} maxLength={80}/></label><button className="primary" disabled={search.trim().length<2}>{w.search}</button></form></Card>:null}<Status error={error||actionError} busy={busy} w={w} retry={refresh}/>
    {data?.profile?<Card><span className="eyebrow">{data.access==='contact'?w.contacts:w.public}</span><h2>{data.profile.nickname}</h2>{features.supporter&&data.profile.supporter?<HeroRecognitionBadge recognition={data.profile.supporter}/>:null}{supporterLinks?<p><Link href="/supporters">{t("Meet the supporters")}</Link></p>:null}{data.profile.rating!=null?<ProfileMetrics p={data.profile} w={w}/>:<p className="muted">{w.limitedStats}</p>}{me&&me!==data.profile.profile_id?<button disabled={sent} onClick={async()=>{try{await api('me/friend-actions','POST',{target_profile_id:data.profile!.profile_id,action:'request'});setSent(true);}catch(e){setActionError(e);}}}>{sent?w.outgoing:w.addFriend}</button>:null}</Card>:null}
    {data?.players?<Card>{data.players.length===0?<Empty text={w.empty}/>:data.players.map(p=><Link className="friend-row" href={'/players/'+p.profile_id} key={p.profile_id}><div className="avatar">{p.nickname.slice(0,1)}</div><strong>{p.nickname}</strong><span>↗</span></Link>)}</Card>:null}</>;
}

function SocialLink({account,w,update}:{account:Account;w:Words;update:()=>void}){
  const { t, locale } = useLocale();const methodLabel=useMethodLabel();
  const[error,setError]=useState<unknown>(null),[done,setDone]=useState(false),[busy,setBusy]=useState(false);
  // Older Account APIs omit `social`: treated as no linked account.
  const vk=(Array.isArray(account.social)?account.social:[]).find(entry=>entry.provider==='vk');
  async function unlink(){if(!window.confirm(t('Unlink this VK account? You can still sign in through the game.')))return;setBusy(true);setError(null);try{await api('me/social/vk','DELETE');setDone(true);update();}catch(e){setError(e);}finally{setBusy(false);}}
  return <Card><h2>VK ID</h2>{error instanceof ApiFailure&&error.code==='recovery_required_before_unlink'?<p role="alert" className="notice">{t('Connect a game device or create recovery codes before unlinking your only sign-in method.')}</p>:error instanceof ApiFailure&&error.code==='fresh_confirmation_required'?<p role="alert" className="notice">{t('Sign in again to confirm this action: it needs a sign-in within the last 10 minutes.')}</p>:<Status error={error} busy={busy} w={w} retry={()=>setError(null)}/>}
    {done?<p role="status" className="notice">{t('VK account unlinked.')}</p>:null}
    {vk?<div className="friend-row"><div className="grow"><strong>{methodLabel(vk.method)}</strong><small>{fill(t('Linked: {method} · {date}'),{method:methodLabel(vk.method),date:new Date(vk.linked_at).toLocaleDateString(locale,{timeZone:account.settings.timezone})})}</small></div><button disabled={busy} onClick={()=>void unlink()}>{t('Unlink VK')}</button></div>
      :<p className="muted">{t('No VK account is linked. Link one in the game: Profile → “Sign in with VK”.')}</p>}</Card>;
}

function SettingsView({account,w,update}:{account:Account;w:Words;update:()=>void}){
  const { t, locale } = useLocale();const { features } = useMarket();
  const[s,setS]=useState<Settings>(account.settings),[nickname,setNickname]=useState(account.profile.nickname),[error,setError]=useState<unknown>(null),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  const sessions=useData<Sessions>('me/sessions');useEffect(()=>setS(account.settings),[account.settings]);
  async function save(path:string,body:unknown){setBusy(true);setError(null);setSaved(false);try{await api(path,'PATCH',body);setSaved(true);update();}catch(e){setError(e);}finally{setBusy(false);}}
  return <><h1>{w.settings}</h1><Status error={error} busy={busy} w={w} retry={update}/>{saved?<p role="status" className="notice">{w.saved}</p>:null}<Card><form onSubmit={e=>{e.preventDefault();void save('me/profile',{nickname});}}><label>{w.nickname}<input value={nickname} onChange={e=>setNickname(e.target.value)} maxLength={45} pattern="[^#]{1,20}#[0-9]{4}" placeholder={t("Nickname#1234")} autoCapitalize="none" spellCheck={false}/><small>{w.handleHelp}</small></label><button disabled={busy}>{w.save}</button></form></Card>
    <Card><h2>{w.privacy}</h2><form onSubmit={e=>{e.preventDefault();void save('me/settings',{...s,leaderboard_listed:s.leaderboard_listed??true,expected_version:s.version,version:undefined});}}>{(['public_profile_enabled','public_stats_enabled','discoverable'] as const).map((key,i)=><label className="toggle" key={key}><input type="checkbox" checked={s[key]} disabled={i>0&&!s.public_profile_enabled} onChange={e=>setS({...s,[key]:e.target.checked,...(key==='public_profile_enabled'&&!e.target.checked?{public_stats_enabled:false,discoverable:false}:{})})}/>{[w.publicProfile,w.publicStats,w.discoverable][i]}</label>)}<p className="muted">{w.privacyHelp}</p>
      {typeof s.leaderboard_listed==='boolean'?<><label className="toggle"><input type="checkbox" checked={s.leaderboard_listed} onChange={e=>setS({...s,leaderboard_listed:e.target.checked})} data-leaderboard-listed/>{w.listedOnLeaderboard}</label><p className="muted">{w.listedHelp}</p></>:null}<div className="filters"><label>{w.language}<LanguageSelector /></label><label>{w.timezone}<input value={s.timezone} onChange={e=>setS({...s,timezone:e.target.value})} list="timezones"/><datalist id="timezones">{['UTC','Europe/Moscow','Asia/Shanghai','Europe/Berlin','America/New_York'].map(v=><option key={v} value={v}/>)}</datalist></label></div><button disabled={busy} className="primary">{w.save}</button></form></Card>
    {features.vkSignIn?<SocialLink account={account} w={w} update={update}/>:null}<Card><h2>{w.sessions}</h2><p className="muted">{w.revokeHelp}</p><Status error={sessions.error} busy={sessions.busy} w={w} retry={sessions.refresh}/>{sessions.data?.sessions.map(session=><div className="friend-row" key={session.session_id}><div className="grow"><strong>{session.label}{session.current?' · '+w.currentSession:''}</strong><small>{new Date(session.last_seen).toLocaleString(locale,{timeZone:account.settings.timezone})}</small></div><button onClick={async()=>{try{await api('me/sessions/'+session.session_id,'DELETE');sessions.refresh();if(session.current)update();}catch(e){setError(e);}}}>{w.revoke}</button></div>)}</Card></>;
}
// Direct downloads only, sizes in MB and the status in the page language (LR-22); the
// game's update button opens `?platform=<its platform>`, which is listed first.
function Downloads({w}:{w:Words}){const{data,error,busy,refresh}=useData<unknown>('releases');const releases=data?pageReleases(data):null;const platform=useSearchParams().get('platform');return <><h1>{w.downloadsTitle}</h1><p>{w.downloadsHelp}</p><Status error={error} busy={busy} w={w} retry={refresh}/>{releases?.length===0?<Card><Empty text={w.noRelease}/></Card>:null}{releases?<ReleaseList releases={releases} platform={platform}/>:null}</>;}

function GameNextStep({ account }: { account: Account }) {
  const { t } = useLocale();
  const { market, features } = useMarket();
  const linked = account.social?.some(method =>
    method.provider === 'email' || (market === 'ru' && features.vkSignIn && method.provider === 'vk') || (market === 'global' && method.provider === 'google'));
  if (!linked || market === 'cn') return null;
  const vkOnly = market === 'ru' && account.social?.every(method => method.provider === 'vk');
  const message = vkOnly
    ? 'Open Profile → “Sign in with VK ID”. Use the same VK, OK or Mail.ru account you used here.'
    : market === 'ru'
      ? 'Install OMOBA and use your Russian account’s sign-in method.'
      : 'Install OMOBA and use your international account’s sign-in method.';
  return <section className="card" data-game-next-step>
    <h2>{t('Continue in the game')}</h2>
    <p>{t(message)}</p>
    <Link className="button primary" href="/download">{t('Download the game')} →</Link>
  </section>;
}

/** `home`: the guest home's data, given only on `/` where the market's landing is this portal (LR-22). */
export default function Portal({initialAccount,initiallyUnavailable,leaderboardOnly=false,accountDisabled=false,siteUrl=DEFAULT_SITE_URL,socialTicket:initialTicket=null,home=null}:{leaderboardOnly?:boolean;initialAccount:Account|null;initiallyUnavailable:boolean;accountDisabled?:boolean;siteUrl?:string;socialTicket?:SocialTicket|null;home?:GuestHomeData|null}){
  const[account,setAccount]=useState(initialAccount),[unavailable,setUnavailable]=useState(initiallyUnavailable);
  const[socialTicket,setSocialTicket]=useState(initialTicket),[signingOut,setSigningOut]=useState(false);
  const { features, landing, legal, providers, supporterLinks } = useMarket();
  const { locale, t } = useLocale();
  const c=presentationWords(locale);
  const number=(value:Parameters<typeof formatNumber>[0])=>formatNumber(value,locale);
  const path=usePathname();const router=useRouter();const w=dictionaries[locale],tz=account?.settings.timezone||'UTC';
  const reload=useCallback(async()=>{try{setAccount(await api<Account>('me'));setUnavailable(false);}catch(e){if(e instanceof ApiFailure&&e.status===401){setAccount(null);setUnavailable(false);}else setUnavailable(true);}},[]);
  const loginParams=useSearchParams();const returnTo=leaderboardOnly?'/leaderboard':portalReturnTo(loginParams.get('returnTo'),features);
  const loginHref=portalLoginHref(leaderboardOnly || path==='/login'?returnTo:path+(loginParams.size?'?'+loginParams.toString():''),features);
  // Sign-out also drops an unlinked VK ID ticket (the BFF clears both cookies).
  const signOut=useCallback(async()=>{setSigningOut(true);try{await api('auth/logout','POST',{});setAccount(null);setSocialTicket(null);router.push(leaderboardOnly?'/leaderboard':'/me');}catch{setUnavailable(true);}finally{setSigningOut(false);}},[router]);
  const signInLabel=features.vkSignIn?t('Sign in'):w.login;
  const connected=useCallback(()=>{void reload();router.push(returnTo);},[reload,router,returnTo]);
  // The account refreshes every 30 s while the tab is visible, and on focus.
  useEffect(()=>{if(!account)return;const focus=()=>void reload();const tick=()=>{if(document.visibilityState==='visible')focus();};window.addEventListener('focus',focus);const timer=setInterval(tick,30000);return()=>{window.removeEventListener('focus',focus);clearInterval(timer);};},[Boolean(account),reload]);
  const titles:Record<string,string>={'/me':w.overview,'/me/matches':w.matches,'/me/stats':w.stats,'/leaderboard':w.leaderboard,'/players':w.players,'/friends':w.friends,'/creators':t('Creators'),'/market':t('Market'),'/sponsor':t('Community sculptures'),'/workshop':t('Workshop'),'/supporter':t('Hero'),'/supporters':t('Supporters'),'/devices':t('Devices'),'/settings':w.settings};
  // Only pages this market serves (no Ekza pages in ru/cn, no Supporter pages in cn);
  // the Supporter navigation also follows the one Supporter-links switch (LR-67/LR-68).
  const nav=portalNav(PORTAL_NAV,features,supporterLinks)
    .filter(href=>!leaderboardOnly || ['/leaderboard','/creators','/workshop','/market'].includes(href)).map(href=>[href,titles[href]] as const);
  // Where `/` is the market's landing (LR-22) the brand leads there and no other website is linked.
  const ownLanding=landing.home==='portal',brandHref=leaderboardOnly?'/leaderboard':ownLanding?'/':'/me';
  const experimental=(href:string)=>href==='/workshop'&&landing.workshop==='experimental'?<em className="nav-tag" data-experimental>{t('experimental')}</em>:null;
  const guestLinks=portalNav(GUEST_LINKS,features);
  const ladderLogin={href:portalLoginHref('/leaderboard',features),label:signInLabel};
  let content:React.ReactNode;
  if (path === '/' && home && !account) content = <GuestHome feedback={!accountDisabled} home={home} loginHref={portalLoginHref('/me',features)} signInLabel={signInLabel}/>;
  else if (path === '/supporters' && features.supporter) content = <SupportersView accountDisabled={accountDisabled}/>;
  // Hero tiers through YooKassa (RU, LR-67): prices and the offer are readable without sign-in.
  else if (path === '/supporter' && features.supporter && providers.includes('yookassa')) content = <HeroTiersView signedIn={Boolean(account)} accountDisabled={accountDisabled} loginHref={portalLoginHref('/supporter',features)}/>;
  else if(path==='/leaderboard' && !account && (accountDisabled || !socialTicket))
    content=<LeaderboardEntry w={w} login={accountDisabled || unavailable ? undefined : ladderLogin}
      retry={unavailable && !accountDisabled ? () => void reload() : undefined}/>;
  else if (accountDisabled)
    content = (
      <Card className="portal-welcome">
        <div className="portal-welcome-copy">
          <span className="eyebrow">{t("OMOBA · GUEST PROTOTYPE")}</span>
          <h1>
            {path === "/me/matches" || path.startsWith("/matches/") ? w.matches : t("Find your play.")}
          </h1>
          <p className="portal-guest-status" role="status">
            {t("Guest mode · browser drafts")}
          </p>
          <p>
            {features.ekza
              ? t("This site provides the asset library, class builder, browser drafts and JSON downloads. Sign-in, match history, account saves and Ekza connection are currently disabled.")
              : t("This site provides the class builder, browser drafts and JSON downloads. Sign-in, match history and account saves are currently disabled.")}
          </p>
          <Link className="button primary" href="/workshop">
            {t("Open class workshop")} →
          </Link>
          {guestLinks.includes("/creators") ? <Link className="button" href="/creators">{t("Asset library")}</Link> : null}
          {guestLinks.includes("/sponsor") ? <Link className="button" href="/sponsor">{t("Community sculptures")}</Link> : null}
          {guestLinks.includes("/market") ? <Link className="button" href="/market">{t("Market")}</Link> : null}
          {path === '/login' || path === '/me' ? <OtherAccountPortal /> : null}
        </div>
        <figure className="portal-welcome-art">
          <img
            src="/art/supporter/spellblade.webp"
            alt={
              t("OMOBA spellblade illustration")
            }
            width={1024}
            height={1024}
          />
          <figcaption>
            {t("OMOBA concept art · not an in-game skin")}
          </figcaption>
        </figure>
      </Card>
    );
  else if(path==='/connect')content=<ConnectView signedIn={Boolean(account)} currentProfileId={account?.profile.profile_id??null} socialTicket={socialTicket} onAccountChanged={reload}/>;
  else if(path==='/login')content=<Login leaderboardOnly={leaderboardOnly} w={w} onConnected={connected} returnTo={returnTo}/>;
  // A confirmed but unlinked VK ID: finish registration in the game (public pages stay as they are).
  else if(!account&&socialTicket&&path!=='/download'&&!path.startsWith('/players/'))content=<RegistrationView ticket={socialTicket} busy={signingOut} onSignOut={()=>void signOut()}><Downloads w={w}/></RegistrationView>;
  else if(path==='/download')content=<Downloads w={w}/>;
  else if(path.startsWith('/players/'))content=<PlayersView id={path.split('/')[2]} w={w} me={account?.profile.profile_id}/>;
  else if(!account)content=<><div className="hero"><span className="eyebrow">{t("OMOBA · PLAYER PORTAL")}</span><h1>{w.title}</h1><p>{w.intro}</p><Link className="button primary" href={loginHref}>{signInLabel} →</Link><Link className="button" href="/download">{w.download}</Link><ProgressFollowsVk/></div><div className="value-grid">{[[w.matches,w.historical],[w.stats,w.ratingHistory],[w.friends,w.friendCode]].map(([title,description])=><Card key={title}><h2>{title}</h2><p className="muted">{description}</p></Card>)}</div></>;
  else if(path==='/me/matches')content=<HistoryView w={w} tz={tz} locale={locale}/>;
  else if(path.startsWith('/matches/'))content=<MatchView id={path.split('/')[2]} me={account.profile.profile_id} w={w} tz={tz} locale={locale}/>;
  else if(path==='/me/stats')content=<StatsView account={account} w={w} tz={tz} locale={locale}/>;
  else if(path==='/leaderboard')content=<LeaderboardView leaderboardOnly={leaderboardOnly} key={account.profile.profile_id} login={ladderLogin} w={w} tz={tz} locale={locale} me={account.profile.profile_id}/>;
  else if(path==='/friends')content=<FriendsView w={w}/>;
  else if(path==='/players')content=<PlayersView w={w} me={account.profile.profile_id}/>;
  else if(path==='/supporter'&&features.supporter)content=<SupporterView locale={locale} nickname={account.profile.nickname}/>;
  else if(path==='/devices')content=<DevicesView locale={locale} nickname={account.profile.nickname}/>;
  else if(path==='/settings')content=<SettingsView account={account} w={w} update={()=>void reload()}/>;
  else if(path==='/'||path==='/me')content=<>{path==='/me'&&account.profile.matches_played===0&&account.profile.progression_xp==='0'?<GameNextStep account={account}/>:null}<Overview account={account} w={w} tz={tz} locale={locale}/></>;
  else content=<Card><Empty text={w.private}/></Card>;
  return <div className="shell portal-shell"><aside className="sidebar"><Link href={brandHref} className="brand"><Brand section={t("Player portal")} /></Link><Link className="button primary sidebar-play" href="/play"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="m8 4 13 8-13 8Z"/></svg>{c.play}</Link><nav aria-label={t("Main")}>{nav.map(([href,title])=><Link key={href} href={href} className={(path===href||(href==='/me/matches'&&path.startsWith('/matches/'))?'active ':'')+(['/devices','/settings'].includes(href)?'nav-utility':'')} aria-current={path===href?'page':undefined}><NavIcon href={href}/>{title}{experimental(href)}</Link>)}</nav><div className="sidebar-bottom">{ownLanding?null:<a className="button" href={siteUrl}>{t('OMOBA website')} ↗</a>}<Link className="button" href="/download">{w.download} ↗</Link><small>{t("OPEN SOURCE · OPEN MOBA")}</small></div></aside><div className="workspace"><header className="topbar"><Link href={brandHref} className="portal-mobile-brand" aria-label={t("OMOBA player portal")}><Brand section={t("Player portal")} /></Link><span className="beta">BETA</span><span className="muted topbar-location">{titles[path]||w.account}</span><div className="grow"/><LanguageSelector /><Link className="button topbar-play" href="/play">{c.play} <span aria-hidden="true">↗</span></Link>{account?<><Link className="account-link" href={leaderboardOnly?"/leaderboard":"/me"}>{account.profile.nickname}</Link><button disabled={signingOut} onClick={()=>void signOut()}>{w.logout}</button></>:accountDisabled?<span className="muted">{t('Guest prototype')}</span>:socialTicket?<button disabled={signingOut} onClick={()=>void signOut()}>{w.logout}</button>:<Link href={loginHref}>{signInLabel}</Link>}</header><main>{unavailable&&!accountDisabled&&(path!=='/leaderboard'||account)?<div role="alert" className="notice error">{w.unavailable} <button onClick={()=>void reload()}>{w.retry}</button></div>:null}{account?<RankedChangeNotice p={account.profile}/>:null}{content}</main><footer>{ownLanding?<Link href="/">OMOBA</Link>:<a href={siteUrl}>OMOBA · {t('Website')} ↗</a>}{!accountDisabled && <FeedbackLink/>}<LegalLinks/><a className="portal-credits" href="/art/portal/LICENSES.md">{c.credits}</a>{legal.ageRating?<span className="age-sign" title={t('Age rating')} aria-label={t('Age rating')+' '+legal.ageRating} data-age-rating>{legal.ageRating}</span>:null}<span>2026</span></footer></div><nav className="mobile-nav" aria-label={t("Mobile")}>{nav.filter(([p])=>leaderboardOnly || mobileNav(features,landing,supporterLinks).includes(p)).map(([href,title])=><Link href={href} key={href} className={path===href?'active':''}><NavIcon href={href}/>{title}</Link>)}</nav></div>;
}
