#!/usr/bin/env node
// Stage and promote the international production portal on its existing Vercel project.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = 'omoba-app';
const projectId = process.env.OMOBA_VERCEL_PROJECT_ID;
const scope = process.env.OMOBA_VERCEL_SCOPE;
const region = 'fra1';
const repo = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env };
for (const name of ['VERCEL_PROJECT_ID', 'VERCEL_ORG_ID', 'NOW_PROJECT_ID', 'NOW_ORG_ID']) {
  if (env[name]) throw new Error(`Unset ${name} before using the production deploy script`);
}

function vercel(args, cwd = repo, capture = true) {
  return execFileSync('npx', ['--yes', 'vercel@63.1.2', ...args, '--scope', scope], {
    cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
}

function projectMetadata() {
  if (!/^prj_[a-zA-Z0-9]+$/.test(projectId ?? '') || !/^[a-z0-9][a-z0-9-]*$/.test(scope ?? '')) {
    throw new Error('Provide OMOBA_VERCEL_PROJECT_ID and OMOBA_VERCEL_SCOPE for the international portal');
  }
  const live = JSON.parse(vercel(['api', `/v9/projects/${project}`]));
  if (live.id !== projectId || live.name !== project || !/^team_[a-z\d]+$/i.test(live.accountId ?? '')) {
    throw new Error('Vercel did not resolve the expected production project and team');
  }
  return live;
}

async function checkApi() {
  const response = await fetch('https://account.omoba.io/health/ready', {
    redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok || response.headers.get('x-omoba-account-region') !== 'global' ||
      (await response.json()).status !== 'ready') {
    throw new Error('The international Account API is not ready');
  }
}

function deploymentMetadata(reference) {
  const deployment = JSON.parse(vercel(['api', `/v13/deployments/${encodeURIComponent(reference)}`]));
  if (deployment.projectId !== projectId || deployment.target !== 'production' || deployment.readyState !== 'READY' ||
      deployment.regions?.length !== 1 || deployment.regions[0] !== region) {
    throw new Error('Expected a ready production deployment in the international project and Frankfurt');
  }
  return deployment;
}

async function stage(revision) {
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('Provide the full portal Git commit');
  const live = projectMetadata();
  await checkApi();
  const directory = mkdtempSync(join(tmpdir(), 'omoba-global-portal-'));
  try {
    const archive = join(directory, 'source.tar');
    execFileSync('git', ['archive', '--output', archive, revision], { cwd: repo, env });
    execFileSync('tar', ['-xf', archive, '-C', directory], { env });
    rmSync(archive);
    vercel(['link', '--yes', '--project', project], directory, false);
    const linkPath = join(directory, '.vercel/project.json');
    const link = JSON.parse(readFileSync(linkPath, 'utf8'));
    if (link.projectId !== live.id || link.orgId !== live.accountId) {
      throw new Error('Vercel linked the export to a different project or team');
    }
    const url = vercel(['deploy', '--prod', '--skip-domain', '--yes', '--project', project, '--regions', region,
      '-m', 'contour=production', '-m', 'market=global', '-m', `gitSha=${revision}`], directory).trim();
    const deploymentUrl = new URL(url);
    if (deploymentUrl.protocol !== 'https:' || !deploymentUrl.hostname.endsWith('.vercel.app') ||
        deploymentUrl.origin !== url) {
      throw new Error('Vercel returned an unexpected deployment URL');
    }
    const deployment = deploymentMetadata(deploymentUrl.hostname);
    if (deployment.meta?.gitSha !== revision || deployment.meta?.market !== 'global') {
      throw new Error('Vercel returned a deployment for a different source or market');
    }
    console.log(`Staged ${deploymentUrl.origin} (${deployment.id}) for ${revision}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function promote(id, revision) {
  if (!/^dpl_[a-z\d]+$/i.test(id ?? '') || !/^[a-f0-9]{40}$/.test(revision ?? '')) {
    throw new Error('Provide the staging deployment ID and its full Git commit');
  }
  projectMetadata();
  await checkApi();
  const deployment = deploymentMetadata(id);
  if (deployment.meta?.market !== 'global' || deployment.meta?.gitSha !== revision) {
    throw new Error('The staged deployment is from a different market or Git commit');
  }
  vercel(['promote', id, '--yes'], repo, false);
  const response = await fetch('https://app.omoba.io/', {
    redirect: 'manual', signal: AbortSignal.timeout(8000),
  });
  if (response.status >= 400) throw new Error(`The production portal returned HTTP ${response.status} after promotion`);
  const methods = await fetch('https://app.omoba.io/api/auth/methods', {
    redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!methods.ok || (await methods.json()).account_region !== 'global') {
    throw new Error('The promoted portal does not report the international account region');
  }
  console.log(`Promoted ${id} to https://app.omoba.io`);
}

try {
  const [mode, first, second, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error('Too many arguments');
  if (mode === 'check' && !first) {
    projectMetadata();
    await checkApi();
    console.log('International project and Account API ready');
  } else if (mode === 'stage' && first && !second) await stage(first);
  else if (mode === 'promote' && first && second) await promote(first, second);
  else throw new Error('Usage: node scripts/deploy-global.mjs check | stage <git-sha> | promote <deployment-id> <git-sha>');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
