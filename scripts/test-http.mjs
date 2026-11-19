import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Production smoke test: no browser automation or external API required.
const probe = createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
const base = `http://127.0.0.1:${port}`;
const standalone=process.env.JOBRADAR_STANDALONE==='1';
const runtime=resolve('.next/standalone');
if(standalone){
  cpSync('public',resolve(runtime,'public'),{recursive:true});
  cpSync('.next/static',resolve(runtime,'.next/static'),{recursive:true});
  mkdirSync(resolve(runtime,'scripts'),{recursive:true});
  cpSync('scripts/tailor_pdf.py',resolve(runtime,'scripts/tailor_pdf.py'));
}
const child = spawn(process.execPath, standalone?['server.js']:['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], { cwd:standalone?runtime:process.cwd(),stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOSTNAME:'127.0.0.1',PORT:String(port),NEXT_TELEMETRY_DISABLED: '1', APP_URL: base, NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' } });
let logs = '';
let launchError;
child.on('error', error => { launchError = error; });
child.stdout.on('data', data => { logs = (logs + data).slice(-4000); });
child.stderr.on('data', data => { logs = (logs + data).slice(-4000); });

async function ready() {
  for (let i = 0; i < 60; i++) {
    if (launchError) throw launchError;
    if (child.exitCode !== null) throw new Error(`Production server exited early. Run npm run build first.\n${logs}`);
    try { const response = await fetch(base + '/login', { signal: AbortSignal.timeout(1000) }); if (response.ok) return; } catch { /* Server is still booting. */ }
    await delay(250);
  }
  throw new Error(`Production server did not start.\n${logs}`);
}

try {
  await ready();
  const health=await fetch(base+'/api/health');assert.equal(health.status,200);assert.deepEqual(await health.json(),{ok:true});assert.equal(health.headers.get('cache-control'),'no-store');
  console.log('PASS production liveness endpoint');
  for (const path of ['/', '/jobs', '/assistant', '/cvs', '/suggested', '/settings', '/onboarding']) {
    const response = await fetch(base + path, { redirect: 'manual' });
    if (response.status === 307) assert.match(response.headers.get('location') ?? '', /\/login$/);
    else {
      assert.equal(response.status, 200);
      assert.match(await response.text(), /NEXT_REDIRECT[^<]*\/login/);
    }
    console.log(`PASS ${path}: anonymous visitor blocked`);
  }
  for (const path of ['/login', '/auth/confirm']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'same-origin');
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/);
    const policy = response.headers.get('content-security-policy') ?? '';
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce, 'CSP nonce is required');
    assert.ok(!policy.includes("'unsafe-eval'"));
    const html = await response.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    assert.ok(scripts.length > 0, 'Next hydration scripts must exist');
    assert.ok(scripts.every(tag => tag.includes(`nonce="${nonce}"`)), `Unnonced script on ${path}`);
    assert.match(html, /JobRadar/);
    console.log(`PASS ${path}: HTML, CSP, nonce, privacy headers`);
  }
  for (const path of ['/api/auth/login', '/api/auth/confirm', '/api/auth/logout', '/api/onboarding']) {
    const response = await fetch(base + path, { method: 'POST', redirect: 'manual', headers: { origin: 'https://outside.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=outside@example.invalid' });
    assert.equal(response.status, 403, path);
    console.log(`PASS ${path}: cross-origin POST blocked`);
  }
  const unavailable = await fetch(base + '/api/auth/login', { method: 'POST', redirect: 'manual', headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=outside@example.invalid' });
  assert.equal(unavailable.status, 303);
  assert.match(unavailable.headers.get('location') ?? '', /status=unavailable/);
  const cvRequest = origin => fetch(base + '/api/cvs', {method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action:'init',label:'Test',filename:'test.pdf',size:100})});
  assert.equal((await cvRequest('https://outside.example')).status,403);
  assert.equal((await cvRequest(base)).status,401);
  console.log('PASS CV API: cross-origin and anonymous writes blocked');
  assert.equal((await fetch(base+'/api/jobs')).status,401);
  for(const origin of ['https://outside.example',base])assert.equal((await fetch(base+'/api/jobs',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})).status,origin===base?401:403);
  console.log('PASS Jobs API: unauthenticated and cross-origin access blocked');
  for(const path of ['/api/assistant','/api/discovery','/api/tailor']){
    if(path!=='/api/tailor')assert.equal((await fetch(base+path)).status,401,path);
    for(const origin of ['https://outside.example',base])assert.equal((await fetch(base+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'})).status,origin===base?401:403,path);
    console.log(`PASS ${path}: unauthenticated and cross-origin writes blocked`);
  }
  const manifest = await (await fetch(base + '/manifest.webmanifest')).json();
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) assert.equal((await fetch(base + icon.src)).status, 200);
  for (const asset of ['/icons/apple-touch-icon.png', '/sw.js', '/offline.html']) assert.equal((await fetch(base + asset)).status, 200);
  assert.match(await (await fetch(base + '/robots.txt')).text(), /Disallow: \//);
  console.log('PASS PWA assets and robots policy');
} finally {
  child.kill('SIGTERM');
}
