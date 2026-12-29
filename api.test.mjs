import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {d1,migrate,seed,client} from './test-support.mjs';
import {parseGenerationInstructions,generateWithInstructions} from './generation-instructions.js';

test('persistent database lifecycle, permissions, PK isolation, revision history and stale updates',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'frame-api-')),path=join(dir,'test.sqlite');let db=new DatabaseSync(path);migrate(db);seed(db,'IntegrationOnly!2026');let env={DB:d1(db)},call=client(env);
 try{
  assert.equal((await call('anon','/api/schedule')).status,401);
  assert.equal((await call('EMEN','/api/login',{username:'emen',password:'Password123'})).status,401);
  for(const user of ['EMEN','EVAN','YUSIFA','DEDY','BOWO','AGUS'])assert.equal((await call(user,'/api/login',{username:user,password:'IntegrationOnly!2026'})).status,200);
  const month='2026-11',get=async(user='EMEN')=>(await call(user,'/api/schedule?month='+month)).body;
  const write=async(user,action,extra={},snapshot)=>{const s=snapshot||await get(user);return call(user,'/api/schedule/'+action,{month,revision:s.revision,availabilityRevision:s.availabilityRevision,...extra})};
  assert.equal((await call('AGUS','/api/availability',{kind:'month_off',month})).status,201);
  assert.ok((await get()).availability.some(x=>x.member==='AGUS'));
  assert.equal((await get('DEDY')).availability,undefined);
  assert.equal((await write('DEDY','generate')).status,403);
  assert.equal((await write('EMEN','generate')).status,200);
  let s=await get();assert.equal(s.draft.length,110);assert.ok(s.draft.every(x=>x.member!=='AGUS'));assert.equal(s.issues.length,0);
  // Full-team PK is available in both Emen's and Evan's draft views.
  assert.deepEqual((await get("EVAN")).draftSummary.totals,s.draftSummary.totals);
  for(const viewer of ["YUSIFA","DEDY","BOWO"]){
    const v=await get(viewer);
    assert.equal(v.draftSummary,null);
    assert.equal(v.totals,null);
    assert.ok((v.reviewBaseline||[]).every(x=>!("amount" in x)));
  }
  const first=s.draft[0],old=s.revision;
  assert.equal((await write('EMEN','assign',{index:0,member:null},s)).status,200);
  assert.equal((await write('EMEN','assign',{index:1,member:null},s)).status,409);
  assert.equal((await write('EMEN','submit')).status,409);
  assert.equal((await write('EMEN','assign',{index:0,member:first.member})).status,200);
  assert.equal((await write('EVAN','assign',{index:0,member:first.member})).status,200);
  assert.equal((await write('EMEN','submit')).status,200);
  assert.equal((await write('EMEN','assign',{index:0,member:first.member})).status,200);
  let pending=await get('EVAN');
  assert.equal((await call('DEDY','/api/availability',{kind:'day',date:'2026-12-02'})).status,201);
  assert.equal((await write('EVAN','approve',{},pending)).status,409);
  assert.equal((await write('EMEN','approve')).status,403);
  assert.equal((await write('EVAN','reject',{note:'Periksa kembali pemerataan.'})).status,200);
  assert.equal((await get()).approvalNote,'Periksa kembali pemerataan.');
  assert.equal((await write('EMEN','submit')).status,200);
  assert.equal((await write('EVAN','approve')).status,200);
  assert.equal((await get()).published,null);assert.equal((await write('YUSIFA','approve_final')).status,200);
  s=await get();const published=structuredClone(s.published);assert.equal(s.history[0].actor,'YUSIFA');assert.equal(s.history[0].action,'approve_final');
  assert.deepEqual((await get("EVAN")).totals,s.totals);
  for(const viewer of ["YUSIFA","DEDY","BOWO"]){
    const v=await get(viewer);
    assert.equal(v.totals,null);
    assert.equal(v.draftSummary,null);
    assert.ok((v.published||[]).every(x=>!("amount" in x)));
    assert.ok((v.reviewBaseline||[]).every(x=>!("amount" in x)));
  }
  const member=await get('DEDY');assert.equal(member.draft,null);assert.equal(member.totals,null);assert.equal(member.candidates,undefined);assert.equal(member.history,undefined);assert.ok(member.published.length>0);assert.ok(member.teammates.some(x=>x.member!=='DEDY'));assert.ok(member.teammates.every(x=>!('amount'in x)));assert.ok(member.published.every(x=>x.member==='DEDY'&&!('amount'in x)));assert.equal(member.ownPK,s.totals.DEDY);assert.equal(Object.keys(member.counts).length,14);
  assert.equal((await call('EMEN','/api/cash',{member:'DEDY',status:'paid'})).status,403);
  assert.equal((await call('BOWO','/api/cash',{member:'DEDY',status:'paid'})).status,200);
  assert.equal((await call('DEDY','/api/state')).body.cash.DEDY,'paid');
  assert.equal((await write('EMEN','revise')).status,409);assert.deepEqual((await get()).draft,published);assert.deepEqual((await get()).published,published);
  assert.equal((await write('EMEN','generate')).status,409);assert.deepEqual((await get()).published,published);
  assert.equal((await get('DEDY')).status,'published');
  // D1 trigger stores before/after snapshots for each successfully committed mutation.
  const history=db.prepare('SELECT * FROM schedule_history WHERE action=?').get('assign');assert.ok(JSON.parse(history.before_json).draft[0].member);assert.equal(JSON.parse(history.after_json).draft[0].member,null);
  db.close();db=new DatabaseSync(path);env.DB=d1(db);
  assert.deepEqual((await get()).published,published);assert.equal((await call('DEDY','/api/state')).body.cash.DEDY,'paid');assert.ok((await get()).revision>old);
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
});

test('generated month rejects availability changes and preserves draft',async()=>{
 const db=new DatabaseSync(':memory:');migrate(db);seed(db,'IntegrationOnly!2026');const call=client({DB:d1(db)});
 try{for(const u of ['EMEN','DEDY'])await call(u,'/api/login',{username:u,password:'IntegrationOnly!2026'});
 const month='2027-01';let s=(await call('EMEN','/api/schedule?month='+month)).body;await call('EMEN','/api/schedule/generate',{month,revision:s.revision,availabilityRevision:s.availabilityRevision});
 s=(await call('EMEN','/api/schedule?month='+month)).body;const date=s.draft.find(x=>x.member==='DEDY').date;assert.equal((await call('DEDY','/api/availability',{kind:'day',date})).status,409);
 s=(await call('EMEN','/api/schedule?month='+month)).body;assert.equal(s.issues.length,0);assert.equal((await call('EMEN','/api/schedule/submit',{month,revision:s.revision,availabilityRevision:s.availabilityRevision})).status,200);
 }finally{db.close()}
});

test("instruction parser recognizes explicit preferences and rejects unclear or contradictory requests",()=>{
 const month="2027-02";
 const p=parseGenerationInstructions("aku mau dijadwalin di MOI aja; DEDY jangan tanggal 7, 14; UTAMAKAN EVAN DI TAMSIR IR 1",month);
 assert.equal(p.availability[0].member,"EMEN");
 assert.deepEqual(parseGenerationInstructions("EMEN hanya ingin di jadwalin di MOI aja",month).availability,p.availability.slice(0,1));
 assert.ok(p.availability[0].services.every(x=>x.location==="MOI"));
 assert.deepEqual(p.availability.slice(1).map(x=>x.day),["2027-02-07","2027-02-14"]);
 assert.equal(p.requests.length,4);
 assert.throws(()=>parseGenerationInstructions("EMEN hanya MOI tapi jangan terlalu sering",month),/belum dipahami/);
 assert.throws(()=>parseGenerationInstructions("EMEN hanya MOI; EMEN hanya Tamsir",month),/bertentangan/);
 assert.throws(()=>parseGenerationInstructions("DEDY jangan tanggal 8",month),/hari Minggu/);
 assert.throws(()=>parseGenerationInstructions("EMEN hanya Tamsir IR 4",month),/sesi tidak tersedia/);
 const r=generateWithInstructions(month,[{member:"EMEN",kind:"day",day:"2027-02-07"}],[],["AGUS"],"EMEN hanya MOI");
 assert.ok(r.slots.some(s=>s.member==="EMEN"));
 assert.ok(r.slots.filter(s=>s.member==="EMEN").every(s=>s.location==="MOI"&&s.date!=="2027-02-07"));
 assert.ok(r.slots.every(s=>s.member!=="AGUS"));
});

test("EMEN previews without writes, saves identical approved preview, and submits only separately",async()=>{
 const db=new DatabaseSync(":memory:");migrate(db);seed(db,"PreviewFixtureOnly!2026");const call=client({DB:d1(db)});
 try{
  for(const u of ["EMEN","EVAN","DEDY"])assert.equal((await call(u,"/api/login",{username:u,password:"PreviewFixtureOnly!2026"})).status,200);
  const month="2027-02",get=async()=> (await call("EMEN","/api/schedule?month="+month)).body;
  const act=async(user,action,data={},state)=>{const s=state||await get();return call(user,"/api/schedule/"+action,{month,revision:s.revision,availabilityRevision:s.availabilityRevision,...data})};
  const start=await get();
  const instructions="EMEN hanya MOI; DEDY jangan tanggal 7";
  assert.equal((await act("EVAN","preview_generate",{instructions})).status,403);
  assert.equal((await act("DEDY","preview_generate",{instructions})).status,403);
  assert.equal((await act("EMEN","preview_generate",{instructions:"EMEN random language"})).status,400);
  const first=await act("EMEN","preview_generate",{instructions});
  assert.equal(first.status,200);
  assert.equal(first.body.summary.missing,0);
  assert.equal(first.body.draft.length,88);
  assert.ok(first.body.draft.filter(s=>s.member==="EMEN").every(s=>s.location==="MOI"));
  assert.ok(first.body.draft.every(s=>s.member!=="DEDY"||s.date!=="2027-02-07"));
  assert.deepEqual(await get(),start);
  assert.equal(db.prepare("SELECT count(*) n FROM schedules WHERE month=?").get(month).n,0);
  assert.equal((await act("EMEN","generate",{instructions})).status,409);
  assert.equal((await act("EMEN","generate",{instructions:"EMEN hanya Tamsir",previewHash:first.body.previewHash})).status,409);
  assert.deepEqual(await get(),start);
  // Preview stale after a real availability update must not replace anything.
  assert.equal((await call("DEDY","/api/availability",{kind:"day",date:"2027-02-14"})).status,201);
  assert.equal((await act("EMEN","generate",{instructions,previewHash:first.body.previewHash},start)).status,409);
  const revised=await act("EMEN","preview_generate",{instructions});
  assert.equal(revised.status,200);
  assert.equal((await act("EMEN","generate",{instructions,previewHash:revised.body.previewHash})).status,200);
  let saved=await get();assert.equal(saved.status,"draft");
  assert.deepEqual(saved.draft,revised.body.draft);
  const again=await act("EMEN","preview_generate",{instructions:"EMEN hanya Tamsir"});
  assert.equal(again.status,200);assert.deepEqual(await get(),saved);
  assert.equal((await act("EMEN","submit")).status,200);
  assert.equal((await get()).status,"pending");
  assert.equal((await act("EMEN","preview_generate",{instructions})).status,409);
 }finally{db.close()}
});
