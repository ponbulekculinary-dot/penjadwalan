// Isolated integration test. Never connects to remote or production records.
import EmbeddedPostgres from 'embedded-postgres';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const password=randomBytes(24).toString('hex');
const port=55434;
let pgLog = '';
const cluster=new EmbeddedPostgres({databaseDir:mkdtempSync(join(tmpdir(),'kamera-password-')),user:'frame',password,port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:["-c","unix_socket_directories=","-c","listen_addresses=localhost"],onLog:(message)=>{ pgLog += message; },onError:(error)=>{ console.error(error); }});
let server, clusterStarted = false;
const run=(cmd,args,env)=>new Promise((resolve,reject)=>{const p=spawn(cmd,args,{env,stdio:'inherit'});p.on('error',reject);p.on('exit',code=>code===0?resolve():reject(Error(`${cmd} failed (${code})`)))});
try {
  await cluster.initialise();
  try { await cluster.start(); clusterStarted = true; }
  catch (cause) { throw Error('Local PostgreSQL failed to start: ' + pgLog, { cause }); }
  await cluster.createDatabase('frame');
  const databaseUrl=`postgresql://frame:${password}@localhost:${port}/frame`;
  const env={...process.env,DATABASE_URL:databaseUrl,DIRECT_URL:databaseUrl,AUTH_SECRET:randomBytes(32).toString('base64'),AUTH_URL:'http://localhost:3091',AUTH_TRUST_HOST:'true',FRAME_ALLOW_FIXTURE_PROVISION:'yes'};
  const client=cluster.getPgClient('frame'); await client.connect();
  await client.query(readFileSync('prisma/migrations/202611240001_initial/migration.sql','utf8'));
  // An already provisioned account must survive rollout unchanged.
  await client.query("UPDATE users SET password_hash=$1 WHERE name='EVAN'",['a'.repeat(32)+':'+ 'b'.repeat(64)]);
  await client.query(readFileSync('prisma/migrations/202612030001_initial_password_change/migration.sql','utf8'));
  const protectedAccount=(await client.query("SELECT password_hash,must_change_password FROM users WHERE name='EVAN'")).rows[0];
  assert.equal(protectedAccount.password_hash,'a'.repeat(32)+':'+ 'b'.repeat(64));
  assert.equal(protectedAccount.must_change_password,false);
  assert.equal(Number((await client.query('SELECT count(*) FROM users WHERE must_change_password=true')).rows[0].count),13);
  if (process.env.FRAME_CHECK_CAMERA_TOUR === '1') {
    const migrations = 'prisma/migrations';
    for (const name of readdirSync(migrations).sort()) {
      if (/^\d/.test(name) && name > '202612030001_initial_password_change')
        await client.query(readFileSync(join(migrations, name, 'migration.sql'), 'utf8'));
    }
    const salt = randomBytes(16);
    const hash = salt.toString('hex') + ':' + pbkdf2Sync(password, salt, 310000, 32, 'sha256').toString('hex');
    await client.query(
      "UPDATE users SET password_hash=$1, must_change_password=false WHERE name IN ('AYU','BOWO')",
      [hash],
    );
  }
  await client.end();
  if (process.env.FRAME_CHECK_CAMERA_TOUR !== '1') await run(process.execPath,['node_modules/tsx/dist/cli.mjs','--test','initial-password.test.ts'],env);
  server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3091','--hostname','127.0.0.1'],{env,stdio:['ignore','pipe','pipe']});
  let output='';server.stdout.on('data',b=>output+=b);server.stderr.on('data',b=>output+=b);
  const origin='http://localhost:3091';
  for(let i=0;i<100;i++) { try { if((await fetch(origin)).ok) break; } catch {} if(i===99) throw Error('Local Next server did not start: '+output); await new Promise(r=>setTimeout(r,200)); }
  if (process.env.FRAME_CHECK_CAMERA_TOUR === '1') {
    await run(process.execPath, ['--test', 'camera-tour-browser.test.mjs'], {
      ...env, FRAME_TOUR_TEST_ORIGIN: origin, FRAME_TOUR_TEST_PASSWORD: password,
    });
  } else {
    const jar=()=>{const cookies=new Map();return {async request(path,options={}) { const response=await fetch(origin+path,{...options,redirect:'manual',headers:{...options.headers,Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')}});for(const value of response.headers.getSetCookie()){const [name,...rest]=value.split(';')[0].split('=');cookies.set(name,rest.join('='));}return response; }}};
    const login=async(session,password)=>{
      const csrf=await (await session.request('/api/auth/csrf')).json();
      const result=await session.request('/api/auth/callback/credentials',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Auth-Return-Redirect':'1',Origin:origin},body:new URLSearchParams({csrfToken:csrf.csrfToken,username:'ayu',password,callbackUrl:origin})});
      return (await result.json()).url;
    };
    const first=jar(), second=jar();
    assert.ok(!(await login(first,'Password123')).includes('error='));
    assert.ok(!(await login(second,'Password123')).includes('error='));
    const screen=await (await first.request('/')).text();
    assert.ok(screen.includes('Ganti password sebelum melanjutkan'));
    assert.ok(!screen.includes('Generate Jadwal'));
    assert.equal((await first.request('/api/state')).status,403);
    const newPassword=randomBytes(24).toString('base64');
    assert.equal((await first.request('/api/password',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://untrusted.invalid'},body:JSON.stringify({current:'Password123',next:newPassword})})).status,403);
    assert.equal((await first.request('/api/password',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({current:'Password123',next:newPassword})})).status,200);
    assert.equal((await second.request('/api/state')).status,401);
    assert.equal((await first.request('/api/state')).status,401);
    assert.ok((await login(jar(),'Password123')).includes('error='));
    const personal=jar();assert.ok(!(await login(personal,newPassword)).includes('error='));
    assert.equal((await personal.request('/api/state')).status,200);
    assert.ok(!(await (await personal.request('/')).text()).includes('Ganti password sebelum melanjutkan'));
    console.log('PASS: migration preserves private passwords; real Auth.js login; forced page; API gate; CSRF; password change; concurrent session revocation; old login rejected; new login unlocks dashboard.');
  }
} finally { if(server) server.kill('SIGTERM'); if(clusterStarted) await cluster.stop(); }
