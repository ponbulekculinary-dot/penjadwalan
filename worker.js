import {REVIEWERS,MANUAL_ACTIONS,scheduleActorAllowed,scheduleTransition} from './schedule-flow.js';
import {normalizedServices,selectedServices} from './availability.js';
import {saveServiceRules} from './service-rules.js';
import {snapshotDraft} from './schedule-diff.js';
import {assignmentFeedback,planAssignments} from './assignment-plan.js';
import {scheduleView, swapAssignments, rotateAssignments} from './schedule-view.js';
import {summary, validateAssignment, isUnavailable, MEMBER_ROLES} from './scheduler.js';
import {generateWithInstructions} from './generation-instructions.js';

const MEMBERS = new Set(['EMEN','DEDY','AYU','BOWO','ANDRE','BILLY','OWEN','MELVERN','DAUD','EVAN','TIMI','EVELYN','AGUS','DEMAS']);
const SERVICES = {Tamsir: new Set(['IR 1','IR 2','IR 3']), MOI: new Set(['IR 1','IR 2','IR 3','IR 4'])};
const encoder = new TextEncoder();
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers}});
const fail = (status, error) => json({error}, status);
const hex = bytes => [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
const fromHex = string => new Uint8Array(string.match(/.{2}/g).map(x => parseInt(x, 16)));
const now = () => Date.now();
const monthNow = () => {
  const parts = new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit'}).formatToParts(new Date());
  return parts.find(x => x.type === 'year').value + '-' + parts.find(x => x.type === 'month').value;
};
const cookieToken = request => /(?:^|;\s*)session=([^;]+)/.exec(request.headers.get('Cookie') || '')?.[1];

async function sha256(text) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))));
}
async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000}, key, 256);
  return hex(salt) + ':' + hex(new Uint8Array(digest));
}
async function passwordMatches(password, stored) {
  const [salt, digest] = stored.split(':');
  const candidate = await hashPassword(password, fromHex(salt));
  // Both values have the same fixed length; compare all bytes.
  let difference = 0;
  const expected = fromHex(digest), actual = fromHex(candidate.split(':')[1]);
  for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ actual[i];
  return difference === 0;
}
async function memberFromSession(request, env) {
  if(env.authenticatedMember)return env.authenticatedMember;
  const token = cookieToken(request);
  if (!token) return null;
  const row = await env.DB.prepare('SELECT member FROM sessions WHERE token_hash=? AND expires>?').bind(await sha256(token), now()).first();
  return row?.member || null;
}
function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10) === value;
}
function validMonth(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
function blocked(rows, day, location, service) {
  return isUnavailable('CURRENT',{date:day,location,service},rows.map(x=>({...x,member:'CURRENT'})));
}
async function scheduleAvailability(env, month) {
  return (await env.DB.prepare("SELECT * FROM availability WHERE day LIKE ? OR month=?").bind(month+'-%', month).all()).results;
}
function invalidScheduledSlots(slots, availability) {
  const feedback=assignmentFeedback(slots,availability);
  return feedback.hard.length>0||feedback.warnings.some(x=>!x.acknowledged);
}
async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const body = await request.text();
  if (body.length > 16384) return null;
  try { const value = JSON.parse(body); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; }
  catch { return null; }
}

async function needsEmenReview(env, record, month) {
  if(record?.status!=='pending')return false;
  if(record.evan_revision_pending)return true;
  // Pending proposals edited by Evan before this workflow was deployed also need Emen's check.
  return !!(await env.DB.prepare("SELECT revision FROM schedule_history WHERE month=? AND actor='EVAN' AND action IN ('assign','plan','swap','rotate') AND revision>COALESCE((SELECT MAX(revision) FROM schedule_history WHERE month=? AND actor='EMEN' AND action IN ('submit','accept_revision')),0) LIMIT 1").bind(month,month).first());
}
async function handleApi(request, env) {
  const path = new URL(request.url).pathname;
  const actor=await memberFromSession(request,env);
  if(actor==='YUSIFA'&&!['/api/schedule','/api/schedule-overview','/api/schedule/approve_final','/api/schedule/reject_final','/api/password','/api/logout'].includes(path))return fail(403,'Akun Yusifa hanya memiliki akses final approval.');
  if (request.method === 'GET' && path === '/api/health') {
    try {
      const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','sessions','availability','requests','cash','schedules','schedule_history','app_meta','schedule_month_locks','exchange_requests')").all();
      const account = tables.results.length === 10 && await env.DB.prepare('SELECT name FROM users LIMIT 1').first();
      const columns=account?await env.DB.prepare('PRAGMA table_info(availability)').all():{results:[]};
      if (!account||!columns.results.some(x=>x.name==='services_json')) return fail(503, 'Layanan login belum siap. Coba hubungkan lagi nanti.');
      return json({service: 'frame-kamera', ready: true});
    } catch {
      return fail(503, 'Layanan login belum siap. Coba hubungkan lagi nanti.');
    }
  }
  if (request.method === 'GET' && path === '/api/schedule') {
    const member = await memberFromSession(request, env);
    if (!member) return fail(401, 'Silakan login.');
    const month = new URL(request.url).searchParams.get('month') || monthNow();
    if (!validMonth(month)) return fail(400, 'Bulan tidak valid.');
    const record = await env.DB.prepare('SELECT * FROM schedules WHERE month=?').bind(month).first();
    const manager = REVIEWERS.includes(member);
    const [availability,requests,history,epoch,baseline,activeMembers] = manager ? await Promise.all([
      scheduleAvailability(env,month),
      env.DB.prepare('SELECT * FROM requests WHERE day LIKE ?').bind(month+'-%').all(),
      env.DB.prepare('SELECT revision,actor,action,created,before_json,after_json FROM schedule_history WHERE month=? ORDER BY revision DESC LIMIT 50').bind(month).all(),
      env.DB.prepare("SELECT value FROM app_meta WHERE key='availability_revision'").first(),
      env.DB.prepare("SELECT after_json FROM schedule_history WHERE month=? AND action='generate' ORDER BY revision DESC LIMIT 1").bind(month).first(),
      env.DB.prepare("SELECT name FROM users WHERE schedule_active=1").all()
    ]) : [[],{results:[]},{results:[]},{value:0},null,{results:[]}];
    return json({month,...scheduleView(record?{draft:record.draft_json?JSON.parse(record.draft_json):null,reviewBaseline:baseline?snapshotDraft(baseline.after_json):[],published:record.published_json?JSON.parse(record.published_json):null,status:record.status,revision:record.revision,approvalNote:record.approval_note,publishedAt:record.published_at,requiresEmenReview:await needsEmenReview(env,record,month)}:null,member,availability,requests.results,history.results,epoch.value,activeMembers.results.map(x=>x.name))});
  }

  if(request.method==='GET'&&path==='/api/schedule-overview'){
    const member=await memberFromSession(request,env);
    if(!REVIEWERS.includes(member))return fail(member?403:401,'Hanya reviewer yang dapat melihat status seluruh jadwal.');
    const records=await env.DB.prepare(`SELECT s.month,s.status,s.revision,s.updated_by,s.action,s.approval_note,s.generated_at,s.published_at,s.approved_by,
      (SELECT MAX(created) FROM schedule_history h WHERE h.month=s.month) AS updated_at,
      (SELECT MAX(created) FROM schedule_history h WHERE h.month=s.month AND h.action='submit') AS submitted_at
      FROM schedules s ORDER BY s.month DESC`).all();
    const final=await env.DB.prepare("SELECT month FROM schedules WHERE status='published' AND published_json IS NOT NULL ORDER BY month DESC LIMIT 1").first();
    return json({records:records.results,latestFinalMonth:final?.month||null});
  }
  if(request.method==='GET'&&path==='/api/generation-members'){
    const member=await memberFromSession(request,env);if(member!=='EMEN')return fail(member?403:401,'Hanya Emen yang dapat mengelola anggota penjadwalan.');
    return json({members:(await env.DB.prepare("SELECT name,schedule_active FROM users WHERE name<>'YUSIFA' ORDER BY name").all()).results});
  }
  if(request.method==='GET'&&path==='/api/availability-locks'){
    const member=await memberFromSession(request,env);if(!member)return fail(401,'Silakan login.');
    const locks=await env.DB.prepare('SELECT month FROM schedule_month_locks ORDER BY month').all();
    return json({lockedMonths:locks.results.map(x=>x.month)});
  }
  if(request.method==='GET'&&path==='/api/exchanges'){
    const member=await memberFromSession(request,env);if(!member)return fail(401,'Silakan login.');
    const records=['EMEN','EVAN'].includes(member)?await env.DB.prepare('SELECT * FROM exchange_requests ORDER BY created DESC').all():await env.DB.prepare('SELECT * FROM exchange_requests WHERE member=? ORDER BY created DESC').bind(member).all();
    const locks=await env.DB.prepare('SELECT month FROM schedule_month_locks ORDER BY month').all();
    return json({records:records.results,lockedMonths:locks.results.map(x=>x.month)});
  }
  if (request.method === 'GET' && path === '/api/dues') {
    const member = await memberFromSession(request, env);
    if (!member) return fail(401, 'Silakan login.');
    const records = member === 'BOWO'
      ? await env.DB.prepare('SELECT member,month,status,updated_at FROM cash ORDER BY month').all()
      : await env.DB.prepare('SELECT member,month,status,updated_at FROM cash WHERE member=? ORDER BY month').bind(member).all();
    const users = await env.DB.prepare("SELECT name FROM users WHERE name<>'YUSIFA' AND (name=? OR ?='BOWO') ORDER BY name").bind(member,member).all();
    return json({members:users.results.map(x=>x.name),records:records.results});
  }
  if (request.method === 'GET' && path === '/api/state') {
    const member = await memberFromSession(request, env);
    if (!member) return fail(401, 'Silakan login.');
    const [leaves, requests, cash] = await Promise.all([
      env.DB.prepare('SELECT * FROM availability WHERE member=? ORDER BY created DESC').bind(member).all(),
      env.DB.prepare('SELECT * FROM requests WHERE member=? ORDER BY created DESC').bind(member).all(),
      member === 'BOWO'
        ? env.DB.prepare('SELECT member,status FROM cash WHERE month=?').bind(monthNow()).all()
        : env.DB.prepare('SELECT member,status FROM cash WHERE month=? AND member=?').bind(monthNow(), member).all()
    ]);
    return json({user: member, leaves: leaves.results, requests: requests.results, cash: Object.fromEntries(cash.results.map(x => [x.member, x.status])), month: monthNow()});
  }
  if (request.method !== 'POST') return fail(404, 'Endpoint tidak ditemukan.');
  const data = await readBody(request);
  if (!data) return fail(400, 'Data permintaan tidak valid.');
  if (path === '/api/login') {
    const name = String(data.username || '').trim().toUpperCase();
    const password = String(data.password || '');
    if (!MEMBERS.has(name)&&name!=='YUSIFA') return fail(401, 'Username atau password belum sesuai.');
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE name=?').bind(name).first();
    const matches = row?.password_hash && password !== 'Password123' && await passwordMatches(password, row.password_hash);
    if (!matches) {
      return fail(401, 'Username atau password belum sesuai.');
    }

    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await sha256(token), name, now() + 7*24*60*60*1000).run();
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return json({user: name}, 200, {'Set-Cookie': `session=${token}; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=604800`});
  }
  const member = await memberFromSession(request, env);
  if (!member) return fail(401, 'Silakan login.');
  if (path === '/api/logout') {
    const token = cookieToken(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(token)).run();
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return json({ok: true}, 200, {'Set-Cookie': `session=; HttpOnly${secure}; SameSite=Strict; Path=/; Max-Age=0`});
  }
  if (path === '/api/password') {
    const current = String(data.current || ''), next = String(data.next || '');
    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE name=?').bind(member).first();
    const matches = row?.password_hash && await passwordMatches(current, row.password_hash);
    if (!matches) return fail(400, 'Password saat ini tidak sesuai.');
    if (next.length < 8 || next === current || next === 'Password123') return fail(400, 'Password baru harus berbeda dan minimal 8 karakter.');
    await env.DB.prepare('UPDATE users SET password_hash=? WHERE name=?').bind(await hashPassword(next), member).run();
    return json({ok: true});
  }
  if (path === '/api/dues') {
    if (member !== 'BOWO') return fail(403,'Hanya Bowo yang dapat mengubah kas.');
    const user = MEMBERS.has(data.member) && await env.DB.prepare('SELECT name FROM users WHERE name=?').bind(data.member).first();
    if (!user || !Array.isArray(data.periods) || data.periods.length>120 || data.periods.some(x=>typeof x!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(x)) || new Set(data.periods).size!==data.periods.length) return fail(400,'Anggota atau periode tidak valid.');
    const statements=[env.DB.prepare("UPDATE cash SET status='paid',updated_by=?,updated_at=? WHERE member=? AND status='unpaid'").bind(member,now(),data.member),...data.periods.map(period=>env.DB.prepare("INSERT INTO cash(month,member,status,updated_by,updated_at) VALUES (?,?,'unpaid',?,?) ON CONFLICT(month,member) DO UPDATE SET status='unpaid',updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(period,data.member,member,now()))];
    await env.DB.batch(statements);
    return json({ok:true});
  }
  if (path === '/api/cash') {
    if (member !== 'BOWO') return fail(403, 'Hanya Bowo yang bisa mengubah status kas.');
    if (!MEMBERS.has(data.member) || !['paid','unpaid'].includes(data.status)) return fail(400, 'Status kas tidak valid.');
    await env.DB.prepare('INSERT INTO cash(month,member,status,updated_by) VALUES (?,?,?,?) ON CONFLICT(month,member) DO UPDATE SET status=excluded.status,updated_by=excluded.updated_by').bind(monthNow(), data.member, data.status, member).run();
    return json({ok: true});
  }
  if (path.startsWith('/api/schedule/')) {
    const action=path.split('/').pop(), month=data.month;
    const manual=MANUAL_ACTIONS.includes(action);
    if(!scheduleActorAllowed(member,action))return fail(403,'Akun ini tidak boleh melakukan tindakan jadwal tersebut.');
    if (!validMonth(month)||!Number.isInteger(data.revision)||!Number.isInteger(data.availabilityRevision)) return fail(400,'Muat ulang jadwal sebelum menyimpan.');
    const record=await env.DB.prepare('SELECT * FROM schedules WHERE month=?').bind(month).first();
    if(record)record.evan_revision_pending=await needsEmenReview(env,record,month)?1:0;
    if(record?.status==='published'&&record?.published_json)return json({error:'Jadwal bulan ini sudah final dan dikunci. Buat jadwal untuk bulan berikutnya.',code:'SCHEDULE_FINAL_LOCKED',month},409);
    if(action==='generate'||action==='preview_generate'){const final=await env.DB.prepare("SELECT month FROM schedules WHERE status='published' AND published_json IS NOT NULL ORDER BY month DESC LIMIT 1").first();if(final&&month<=final.month)return fail(409,'Bulan ini sudah ditutup. Generate hanya untuk bulan setelah '+final.month+'.');}
    if ((record?.revision||0)!==data.revision) return fail(409,'Jadwal telah berubah. Muat ulang dan review versi terbaru.');
    const epoch=await env.DB.prepare("SELECT value FROM app_meta WHERE key='availability_revision'").first();
    if (epoch.value!==data.availabilityRevision) return fail(409,'Ketersediaan tim berubah. Muat ulang dan review kembali.');
    let slots=record?.draft_json?JSON.parse(record.draft_json):null, status=record?.status, approvalNote=record?.approval_note||null;
    let nextStatus;try{nextStatus=scheduleTransition(member,action,status,!!record?.evan_revision_pending)}catch(error){return fail(409,error.message)}
    let requiresEmen=record?.evan_revision_pending||0;
    if(manual&&member==='EVAN')requiresEmen=1;
    if(['submit','approve','reject','reject_final','accept_revision','decline_revision','approve_final','generate'].includes(action))requiresEmen=0;
    const availability=await scheduleAvailability(env,month);
    if (action==='revise') {
      if(status!=='published'||!record.published_json)return fail(409,'Revisi hanya dapat dibuat dari jadwal yang sudah terbit.');
      slots=JSON.parse(record.published_json);status='draft';
    } else if (action==='generate'||action==='preview_generate') {
      const requests=await env.DB.prepare('SELECT * FROM requests WHERE day LIKE ?').bind(month+'-%').all();
      const inactive=await env.DB.prepare('SELECT name FROM users WHERE schedule_active=0').all();
      const instructions=data.instructions===undefined?'':data.instructions;
      let generated;try{generated=generateWithInstructions(month,availability,requests.results,inactive.results.map(x=>x.name),instructions)}catch(error){return fail(400,error.message);}
      slots=generated.slots;status='draft';
      const previewHash=await sha256(JSON.stringify({month,revision:data.revision,availabilityRevision:data.availabilityRevision,instructions,slots}));
      if(action==='preview_generate')return json({status:'preview',month,revision:data.revision,availabilityRevision:data.availabilityRevision,draft:slots,summary:generated.summary,notes:generated.notes,previewHash});
      if((instructions.trim()||data.previewHash!==undefined)&&data.previewHash!==previewHash)return fail(409,'Preview belum dikonfirmasi atau jadwal/ketersediaan berubah. Buat preview baru sebelum menyimpan.');
    } else {
      if (!slots) return fail(404,'Buat draft jadwal dulu.');

      if(action==='plan'){try{slots=planAssignments(slots,data.changes,availability,{acknowledgeTravel:data.acknowledgeTravel===true,note:data.note,actor:member,scope:data.scope})}catch(error){return fail(409,error.message)}}
      if (action==='assign') {
        if (!Number.isInteger(data.index)||data.member!==null&&!MEMBERS.has(data.member)) return fail(400,'Pilihan slot tidak valid.');
        try { validateAssignment(slots,data.index,data.member,availability); } catch(error) {return fail(409,error.message);}
        slots[data.index].member=data.member;
      }
      if(action==='rotate'){try{slots=rotateAssignments(slots,data.indices,availability)}catch(error){return fail(409,error.message)}}
      if (action==='swap') {
        try { slots=swapAssignments(slots,data.index,data.targetIndex,availability); } catch(error) {return fail(409,error.message);}
      }
      if (['submit','approve','accept_revision','approve_final'].includes(action)) {
        if (invalidScheduledSlots(slots,availability)) return fail(409,'Lengkapi slot kosong dan perbaiki konflik sebelum mengirim atau menyetujui.');
        approvalNote=null;
      }
      if (['reject','reject_final','send_revision','decline_revision'].includes(action)) {
        approvalNote=String(data.note||'').trim();if(!approvalNote||approvalNote.length>500)return fail(400,'Isi catatan revisi maksimal 500 karakter.');
        status='draft';
      }
    }
    status=nextStatus;
    const published=action==='approve_final'?JSON.stringify(slots):record?.published_json||null;
    // One conditional write and audit triggers execute atomically. Availability changes also invalidate stale approval.
    const result=await env.DB.prepare(`INSERT INTO schedules(month,draft_json,published_json,status,revision,updated_by,action,approval_note,generated_at,published_at,approved_by,evan_revision_pending)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT value FROM app_meta WHERE key='availability_revision')=?
      ON CONFLICT(month) DO UPDATE SET draft_json=excluded.draft_json,published_json=excluded.published_json,status=excluded.status,
      revision=excluded.revision,updated_by=excluded.updated_by,action=excluded.action,approval_note=excluded.approval_note,
      generated_at=excluded.generated_at,published_at=excluded.published_at,approved_by=excluded.approved_by,evan_revision_pending=excluded.evan_revision_pending
      WHERE schedules.revision=?`)
      .bind(month,JSON.stringify(slots),published,status,data.revision+1,member,action,approvalNote,
        action==='generate'?now():record?.generated_at||null,action==='approve_final'?now():record?.published_at||null,
        action==='approve_final'?member:record?.approved_by||null,requiresEmen,data.availabilityRevision,data.revision).run();
    if(!result.meta.changes)return fail(409,'Jadwal atau ketersediaan berubah. Muat ulang sebelum melanjutkan.');
    return json({status,revision:data.revision+1});
  }
  if(path==='/api/service-rules')return saveServiceRules(data,member,env.DB);
  if(path==='/api/leave-dates'){
    if(!Array.isArray(data.dates)||!data.dates.length||data.dates.length>31||data.dates.some(x=>!validDay(x))||new Set(data.dates).size!==data.dates.length)return fail(400,'Pilih 1–31 tanggal berbeda yang valid.');
    const blocked=[];for(const date of data.dates)if(await env.DB.prepare('SELECT month FROM schedule_month_locks WHERE month=?').bind(date.slice(0,7)).first())blocked.push(date);
    if(blocked.length)return json({code:'SCHEDULE_MONTH_LOCKED',month:blocked[0].slice(0,7),blockedDates:blocked,error:'Tanggal dikunci: '+blocked.join(', ')},409);
    for(const date of data.dates)if(await env.DB.prepare("SELECT id FROM requests WHERE member=? AND day=?").bind(member,date).first())return fail(409,'Hapus preferensi yang bertentangan pada '+date+' terlebih dahulu.');
    for(const date of data.dates)if(await env.DB.prepare("SELECT id FROM availability WHERE member=? AND kind='day' AND day=?").bind(member,date).first())return fail(409,'Izin sudah tercatat: '+date);
    await env.DB.batch(data.dates.map(date=>env.DB.prepare("INSERT INTO availability(member,kind,day,month,location,note,created,services_json) VALUES (?,'day',?,'','',?,?, '[]')").bind(member,date,String(data.note||'').slice(0,500),now())));
    return json({ok:true},201);
  }
  if(path==='/api/generation-members'){
    if(member!=='EMEN')return fail(403,'Hanya Emen yang dapat mengelola anggota penjadwalan.');
    if(typeof data.active!=='boolean'||!MEMBERS.has(data.member))return fail(400,'Pilihan anggota tidak valid.');
    const result=await env.DB.prepare('UPDATE users SET schedule_active=? WHERE name=?').bind(data.active?1:0,data.member).run();
    if(!result.meta.changes)return fail(404,'Anggota tidak ditemukan.');return json({ok:true});
  }
  if(path==='/api/exchanges')return fail(410,'Pengajuan tukar jadwal dinonaktifkan. Hubungi Emen untuk penyesuaian manual.');
  if(['/api/availability','/api/request','/api/delete'].includes(path)){
    let months=[];
    if(path==='/api/delete'&&['availability','request'].includes(data.kind)&&Number.isInteger(data.id)){
      const table=data.kind==='availability'?'availability':'requests';
      const row=await env.DB.prepare(`SELECT * FROM ${table} WHERE id=? AND member=?`).bind(data.id,member).first();
      if(row)months.push(row.month||row.day?.slice(0,7));
    }else{
      months.push(data.kind&&data.kind!=='day'?data.month:data.date?.slice(0,7));
      if(path==='/api/availability'&&Number.isInteger(data.id)){const row=await env.DB.prepare('SELECT * FROM availability WHERE id=? AND member=?').bind(data.id,member).first();if(row)months.push(row.month||row.day?.slice(0,7));}
    }
    for(const month of months.filter(validMonth)){if(await env.DB.prepare('SELECT month FROM schedule_month_locks WHERE month=?').bind(month).first())return json({error:'Jadwal Sudah Dibuat',code:'SCHEDULE_MONTH_LOCKED',month},409);}
  }
  if (path === '/api/availability') {
    let {kind} = data; const day = data.date || '', month = data.month || '', location = data.location || '';
    if (!['day','month_off','month_morning','month_services'].includes(kind) || kind === 'day' && !validDay(day) || kind !== 'day' && !validMonth(month) || kind === 'month_morning' && !['Kedua lokasi','Tamsir','MOI'].includes(location)) return fail(400, 'Ketersediaan tidak valid.');
    if(kind==='month_morning'){data.services=selectedServices({kind,location});kind='month_services';}
    if(data.id!==undefined&&!Number.isInteger(data.id))return fail(400,'Pengajuan tidak valid.');
    const entry = {kind, day: kind === 'day' ? day : '', month: kind === 'day' ? '' : month, location: kind === 'month_morning' ? location : '',services_json:'[]'};
    if(kind==='month_services'){try{entry.services_json=JSON.stringify(normalizedServices(data.services));}catch(error){return fail(400,error.message)}}
    const [availability, requests] = await Promise.all([
      env.DB.prepare('SELECT * FROM availability WHERE member=?').bind(member).all(),
      env.DB.prepare('SELECT * FROM requests WHERE member=?').bind(member).all()
    ]);
    const existing=data.id===undefined?null:availability.results.find(x=>x.id===data.id);
    if(data.id!==undefined&&!existing)return fail(404,'Pengajuan tidak ditemukan.');
    if(existing&&(existing.kind!=='month_services'||kind!=='month_services'||existing.month!==month))return fail(400,'Ubah pilihan ibadah pada bulan yang sama. Untuk bulan lain, buat pengajuan baru.');
    if(kind==='month_services'&&availability.results.some(x=>x.id!==data.id&&x.month===month&&x.kind==='month_off'))return fail(409,'Bulan ini sudah OFF. Hapus aturan OFF terlebih dahulu.');
    if (availability.results.some(x => x.id!==data.id && x.kind === kind && (kind === 'day' ? x.day === day : x.month === month && x.location === entry.location))) return fail(409, 'Aturan ini sudah dicatat.');
    if (requests.results.some(x => blocked([entry], x.day, x.location, x.service))) return fail(409, 'Ada special request yang bertentangan. Hapus request itu terlebih dahulu.');
    const affectedMonth = kind === 'day' ? day.slice(0,7) : month;
    const published = await env.DB.prepare('SELECT published_json,revision FROM schedules WHERE month=?').bind(affectedMonth).first();
    if (published?.published_json && JSON.parse(published.published_json).some(slot => slot.member === member && isUnavailable(member, slot, [{member, ...entry}]))) {
      return fail(409, 'Jadwal tanggal ini sudah terbit. Hubungi Emen untuk perubahan tugas.');
    }
    let saved;
    if(existing){
      saved=await env.DB.prepare("UPDATE availability SET services_json=?,note=? WHERE id=? AND member=? AND services_json=? AND COALESCE((SELECT revision FROM schedules WHERE month=?),0)=?")
        .bind(entry.services_json,String(data.note||'').slice(0,500),existing.id,member,existing.services_json,affectedMonth,published?.revision||0).run();
    }else{
      saved=await env.DB.prepare(`INSERT INTO availability(member,kind,day,month,location,note,created,services_json)
        SELECT ?,?,?,?,?,?,?,? WHERE COALESCE((SELECT revision FROM schedules WHERE month=?),0)=?
        AND NOT EXISTS(SELECT 1 FROM availability WHERE member=? AND kind=? AND day=? AND month=? AND location=?)`)
        .bind(member,kind,entry.day,entry.month,entry.location,String(data.note||'').slice(0,500),now(),entry.services_json,affectedMonth,published?.revision||0,member,kind,entry.day,entry.month,entry.location).run();
    }
    if(!saved.meta.changes)return fail(409,'Jadwal atau pengajuan berubah / sudah tercatat. Muat ulang sebelum menyimpan.');
    return json({ok: true}, 201);
  }
  if (path === '/api/request') {
    const day = data.date, {location, service} = data;
    if (!validDay(day) || !SERVICES[location]?.has(service)) return fail(400, 'Tanggal atau ibadah tidak valid.');
    const [availability, existing] = await Promise.all([
      env.DB.prepare('SELECT * FROM availability WHERE member=?').bind(member).all(),
      env.DB.prepare('SELECT id FROM requests WHERE member=? AND day=? AND location=? AND service=?').bind(member, day, location, service).first()
    ]);
    if (blocked(availability.results, day, location, service)) return fail(409, 'Pilihan ini bertentangan dengan ketersediaan yang kamu catat.');
    if (existing) return fail(409, 'Request yang sama sudah diajukan.');
    await env.DB.prepare('INSERT INTO requests(member,day,location,service,note,created) VALUES (?,?,?,?,?,?)').bind(member, day, location, service, String(data.note || '').slice(0,500), now()).run();
    return json({ok: true}, 201);
  }
  if (path === '/api/delete') {
    if (!['availability','request'].includes(data.kind) || !Number.isInteger(data.id)) return fail(400, 'Data hapus tidak valid.');
    const table = data.kind === 'availability' ? 'availability' : 'requests';
    const result = await env.DB.prepare(`DELETE FROM ${table} WHERE id=? AND member=?`).bind(data.id, member).run();
    return result.meta.changes ? json({ok: true}) : fail(404, 'Data tidak ditemukan.');
  }
  return fail(404, 'Endpoint tidak ditemukan.');
}

export default {
  async fetch(request, env) {
    try {
      if (new URL(request.url).pathname.startsWith('/api/')) return await handleApi(request, env);
      return env.ASSETS.fetch(request);
    } catch (error) {
      if(String(error.message).includes('SCHEDULE_MONTH_LOCKED'))return json({error:'Jadwal Sudah Dibuat. Muat ulang dan ajukan permintaan tukar kepada Emen.',code:'SCHEDULE_MONTH_LOCKED'},409);
      console.error('Request failed:', error);
      return fail(500, 'Terjadi masalah di server.');
    }
  }
};
