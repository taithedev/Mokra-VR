import { json, query, verifyOrigin, rateLimit } from '@/lib/server';
import { developerUser, storageReady, validBuild, uploadTicket, finishUpload, downloadTicket } from '@/lib/developer';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function GET() {
  try {
    const user = await developerUser();
    if (!user) return json({error:'Developer access required.'},403);
    const builds = await query('SELECT id,version,notes,filename,bytes,uploader_name,published_at FROM mokra_apk_builds WHERE published_at IS NOT NULL ORDER BY published_at DESC,id DESC LIMIT 100');
    const team = user.role === 'owner' ? await query('SELECT a.id,a.username,a.display_name,d.role FROM mokra_developers d JOIN mokra_accounts a ON a.id=d.account_id ORDER BY d.role DESC,a.username') : [];
    return json({user:{username:user.username,displayName:user.display_name,role:user.role},builds,team,storageReady:storageReady()});
  } catch (e) {
    console.error('Mokra developer GET:',e.name);
    return json({error:'Developer service unavailable.'},503);
  }
}

export async function POST(req) {
  try {
    if (!req.headers.get('origin') || !verifyOrigin(req)) return json({error:'Invalid request origin.'},403);
    const user = await developerUser();
    if (!user) return json({error:'Developer access required.'},403);
    if (!(await rateLimit('developer-'+user.id,60,60))) return json({error:'Too many requests.'},429);
    let b;
    try { b = await req.json(); } catch { return json({error:'Invalid request.'},400); }
    if (!b || typeof b !== 'object') return json({error:'Invalid request.'},400);
    if (b.action === 'grant' || b.action === 'revoke') {
      if (user.role !== 'owner') return json({error:'Owner access required.'},403);
      const name = String(b.username || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(name)) return json({error:'Enter an existing username.'},400);
      const rows = b.action === 'grant'
        ? await query("INSERT INTO mokra_developers(account_id,role) SELECT id,'developer' FROM mokra_accounts WHERE lower(username)=$1 AND EXISTS (SELECT 1 FROM mokra_developers WHERE account_id=$2 AND role='owner') ON CONFLICT(account_id) DO NOTHING RETURNING account_id",[name,user.id])
        : await query("DELETE FROM mokra_developers d USING mokra_accounts a WHERE a.id=d.account_id AND lower(a.username)=$1 AND d.role='developer' AND EXISTS (SELECT 1 FROM mokra_developers WHERE account_id=$2 AND role='owner') RETURNING d.account_id",[name,user.id]);
      if (!rows.length) return json({error:'Account not found, already assigned, or protected.'},409);
      return json({ok:true});
    }
    if (!storageReady()) return json({error:'Private APK storage has not been connected.'},503);
    if (b.action === 'begin') {
      if (!validBuild(b)) return json({error:'Enter a valid version, APK filename, notes and file size up to 1 GB.'},400);
      if (!(await rateLimit('apk-upload-'+user.id,5,3600))) return json({error:'Upload limit reached. Try again later.'},429);
      const [build] = await query('INSERT INTO mokra_apk_builds(uploader_id,uploader_name,version,notes,filename,bytes) SELECT $1,$2,$3,$4,$5,$6 WHERE EXISTS (SELECT 1 FROM mokra_developers WHERE account_id=$1) RETURNING id',[user.id,user.username,b.version,b.notes,b.filename,b.bytes]);
      if (!build) return json({error:'Access revoked.'},403);
      return json({id:build.id,...await uploadTicket(build.id,b.bytes)});
    }
    if (!uuid(b.id)) return json({error:'Invalid build ID.'},400);
    if (b.action === 'publish') {
      const [build] = await query("SELECT * FROM mokra_apk_builds WHERE id=$1 AND uploader_id=$2 AND published_at IS NULL AND created_at>now()-interval '2 hours'",[b.id,user.id]);
      if (!build) return json({error:'Upload not found or expired.'},404);
      await finishUpload(build);
      return json({ok:true});
    }
    if (b.action === 'download') {
      const [build] = await query('SELECT object_key,filename FROM mokra_apk_builds WHERE id=$1 AND published_at IS NOT NULL',[b.id]);
      if (!build) return json({error:'Build not found.'},404);
      return json({url:await downloadTicket(build)});
    }
    return json({error:'Unknown action.'},400);
  } catch(e) {
    console.error('Mokra developer POST:',e.name);
    return json({error:'Could not complete request. Check storage or retry.'},503);
  }
}
