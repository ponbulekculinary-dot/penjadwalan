import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, createHash, pbkdf2Sync } from "node:crypto";
import { spawn } from "node:child_process";
const password = randomBytes(24).toString("hex");
const port=55436;
const cluster=new EmbeddedPostgres({databaseDir:mkdtempSync(join(tmpdir(),"kamera-recovery-")),user:"frame",password,port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:["-c","unix_socket_directories=","-c","listen_addresses=localhost"],onLog:()=>{},onError:console.error});
let started=false, server;
try {
  await cluster.initialise(); await cluster.start(); started=true; await cluster.createDatabase("frame");
  const client=cluster.getPgClient("frame"); await client.connect();
  for(const name of readdirSync("prisma/migrations").sort()) if(/^\d/.test(name)) await client.query(readFileSync(join("prisma/migrations",name,"migration.sql"),"utf8"));
  await client.end();
  const databaseUrl=`postgresql://frame:${password}@localhost:${port}/frame`;
  await new Promise((resolve,reject)=>{const p=spawn(process.execPath,["--import","tsx","--test","recovery.test.ts"],{env:{...process.env,DATABASE_URL:databaseUrl,DIRECT_URL:databaseUrl},stdio:"inherit"});p.on("error",reject);p.on("exit",code=>code===0?resolve():reject(Error("Recovery test failed")));});
  // Exercise the real Next/Auth.js entry point against the same isolated DB.
  const old="fixture-old-password";
  const salt=randomBytes(16);
  const hash=salt.toString("hex")+":"+pbkdf2Sync(old,salt,310000,32,"sha256").toString("hex");
  const temp="R!"+randomBytes(18).toString("base64url");
  const setup=cluster.getPgClient("frame"); await setup.connect();
  await setup.query("UPDATE users SET password_hash=$1, must_change_password=false, password_version=4 WHERE name='YUSIFA'",[hash]);
  await setup.query("UPDATE recovery_challenges SET secret_hash=$1,password_version=4,expires_at=NOW()+interval '15 minutes',consumed=false WHERE member='YUSIFA' AND purpose='reset'",[createHash("sha256").update(temp).digest("hex")]);
  await setup.end();
  const origin="http://localhost:3092";
  const env={...process.env,DATABASE_URL:databaseUrl,DIRECT_URL:databaseUrl,AUTH_SECRET:randomBytes(32).toString("base64"),AUTH_URL:origin,AUTH_TRUST_HOST:"true",RECOVERY_SMTP_USER:"",RECOVERY_SMTP_KEY:"",RECOVERY_FROM_EMAIL:""};
  server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-p","3092","--hostname","127.0.0.1"],{env,stdio:["ignore","pipe","pipe"]});
  let output="";server.stdout.on("data",b=>output+=b);server.stderr.on("data",b=>output+=b);
  for(let i=0;i<100;i++){try{if((await fetch(origin)).ok)break;}catch{} if(i===99)throw Error("Local Next server did not start: "+output);await new Promise(r=>setTimeout(r,200));}
  const jar=()=>{const cookies=new Map();return {async request(path, options={}) { const response=await fetch(origin+path,{...options,redirect:"manual",headers:{...options.headers,Cookie:[...cookies].map(([k,v])=>k+"="+v).join("; ")}}); for(const value of response.headers.getSetCookie()){const [name,...rest]=value.split(";")[0].split("=");cookies.set(name,rest.join("="));}return response; }}};
  const login=async(session,password)=>{
    const csrf=await (await session.request("/api/auth/csrf")).json();
    const response=await session.request("/api/auth/callback/credentials",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded","X-Auth-Return-Redirect":"1",Origin:origin},body:new URLSearchParams({csrfToken:csrf.csrfToken,username:"yusifa",password,callbackUrl:origin})});
    return (await response.json()).url;
  };
  const assert=(await import("node:assert/strict")).default;
  assert.ok((await (await fetch(origin)).text()).includes("Lupa Password?"));
  const oldSession=jar(), resetSession=jar();
  assert.ok(!(await login(oldSession,old)).includes("error="));
  assert.equal((await oldSession.request("/api/recovery")).status,200);
  const unavailable=await fetch(origin+"/api/recovery",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({action:"forgot",email:"yusifa@example.test"})});
  assert.equal(unavailable.status,503);
  assert.ok(!(await login(resetSession,temp)).includes("error="));
  assert.ok((await (await resetSession.request("/")).text()).includes("Ganti password sebelum melanjutkan"));
  assert.equal((await resetSession.request("/api/schedule")).status,403);
  assert.equal((await oldSession.request("/api/recovery")).status,401);
  const next=randomBytes(20).toString("base64url");
  assert.equal((await resetSession.request("/api/password",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({current:temp,next})})).status,200);
  assert.ok((await login(jar(),temp)).includes("error="));
  assert.ok(!(await login(jar(),next)).includes("error="));
  console.log("PASS: real login with temporary password, forced password-change screen, old session revoked and new password accepted.");
} finally { if(server)server.kill("SIGTERM"); if(started) await cluster.stop(); }
