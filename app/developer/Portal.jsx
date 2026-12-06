'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, UploadCloud, ShieldCheck, Package, Users, RefreshCw } from 'lucide-react';
import s from './portal.module.css';

const max = 1000000000;
const size = n => Number(n) >= 1000000000 ? (Number(n)/1000000000).toFixed(2)+' GB' : (Number(n)/1000000).toFixed(1)+' MB';
const date = v => new Date(v).toLocaleString();

async function call(body) {
  const r = await fetch('/api/developer',body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'} : {cache:'no-store'});
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}

function sendFile(ticket,file,progress) {
  return new Promise((resolve,reject)=>{
    const form=new FormData();
    Object.entries(ticket.fields).forEach(([k,v])=>form.append(k,v));
    form.append('file',file);
    const xhr=new XMLHttpRequest();
    xhr.open('POST',ticket.url);
    xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.round(e.loaded/e.total*100));};
    xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error('Storage rejected the upload.'));
    xhr.onerror=()=>reject(new Error('Upload failed. Check your connection or storage CORS.'));
    xhr.onabort=()=>reject(new Error('Upload cancelled.'));
    xhr.send(form);
  });
}

export default function Portal() {
  const [data,setData]=useState(null),[error,setError]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null);
  const [version,setVersion]=useState(''),[notes,setNotes]=useState(''),[file,setFile]=useState(null),[username,setUsername]=useState('');
  const input=useRef(null);
  async function load(){try{setData(await call());setError('');}catch(e){setData(null);setError(e.message);}}
  useEffect(()=>{load();},[]);
  async function run(fn){setBusy(true);setError('');setMsg('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function publish(e){e.preventDefault();if(!file||!file.name.toLowerCase().endsWith('.apk')||file.size<1||file.size>max){setError('Choose an APK no larger than 1 GB.');return;}
    await run(async()=>{setProgress(0);try{const t=await call({action:'begin',version:version.trim(),notes,filename:file.name,bytes:file.size});await sendFile(t,file,setProgress);await call({action:'publish',id:t.id});setVersion('');setNotes('');setFile(null);if(input.current)input.current.value='';await load();setMsg('Build published.');}finally{setProgress(null);}});
  }
  async function download(id){await run(async()=>{const {url}=await call({action:'download',id});const a=document.createElement('a');a.href=url;a.rel='noreferrer';document.body.appendChild(a);a.click();a.remove();});}
  async function role(action,name){await run(async()=>{await call({action,username:name});setUsername('');await load();setMsg(action==='grant'?'Developer access granted.':'Developer access revoked.');});}
  const latest=data?.builds[0];
  return <main className={s.shell}><div className={s.frame}>
    <header className={s.top}><Link href="/" className={s.logo}>MOKRA <span>✳</span></Link><span className={s.eyebrow}>DEVELOPER / INTERNAL</span><Link href="/account">Account ↗</Link></header>
    <section className={s.hero}><div><span className={s.eyebrow}>PRIVATE BUILD DISTRIBUTION</span><h1>Developer.</h1><p>Publish, download and manage Mokra development builds.</p></div>{data&&<div className={s.identity}><ShieldCheck size={18}/><div>{data.user.displayName}<small>{data.user.role.toUpperCase()}</small></div></div>}</section>
    {error&&<div role="alert" className={s.error}>{error}</div>}{msg&&<div role="status" className={s.notice}>{msg}</div>}
    {!data?<section className={s.panel}><p>{error?'Developer access could not be loaded.':'Loading developer workspace…'}</p><button onClick={load}>Retry</button></section>:<>
    {!data.storageReady&&<div className={s.notice}>Private APK storage is not configured. Team management is available.</div>}
    <div className={s.grid}>
      <section className={s.panel}><span className={s.eyebrow}><Package size={14}/> LATEST RELEASE</span><h2>{latest?latest.version:'No builds yet'}</h2><p>{latest?latest.filename:'Publish the first internal APK.'}</p>{latest&&<><div className={s.meta}>{size(latest.bytes)} · {date(latest.published_at)} · {latest.uploader_name}</div><button className={s.primary} disabled={busy||!data.storageReady} onClick={()=>download(latest.id)}><Download size={16}/> Download latest APK</button></>}</section>
      <section className={s.panel}><span className={s.eyebrow}><UploadCloud size={14}/> PUBLISH BUILD</span><form onSubmit={publish}><label>Version<input required value={version} maxLength={64} onChange={e=>setVersion(e.target.value)} placeholder="1.0.0"/></label><label>Release notes<textarea value={notes} maxLength={4000} onChange={e=>setNotes(e.target.value)} placeholder="What changed?"/></label><label className={s.file}>APK file · max 1 GB<input ref={input} required type="file" accept=".apk,application/vnd.android.package-archive" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<small>{file.name} · {size(file.size)}</small>}</label>{progress!==null&&<div><progress max="100" value={progress}/><small>{progress===100?'Finalizing release…':progress+'% uploaded'}</small></div>}<button className={s.primary} disabled={busy||!data.storageReady||!file}>Publish APK</button></form></section>
    </div>
    <section className={s.panel}><div className={s.heading}><h2>Build history</h2><button disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button></div>{!data.builds.length&&<p>No published APKs.</p>}{data.builds.map(b=><article className={s.release} key={b.id}><div><strong>{b.version}</strong><p>{b.filename} · {size(b.bytes)}</p><small>{date(b.published_at)} · {b.uploader_name}</small>{b.notes&&<p className={s.notes}>{b.notes}</p>}</div><button disabled={busy||!data.storageReady} onClick={()=>download(b.id)}><Download size={15}/> Download</button></article>)}</section>
    {data.user.role==='owner'&&<section className={s.panel}><span className={s.eyebrow}><Users size={14}/> OWNER CONTROLS</span><h2>Developer team</h2><p>Grant access by existing Mokra username.</p><form className={s.add} onSubmit={e=>{e.preventDefault();role('grant',username);}}><input aria-label="Mokra username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder="username"/><button className={s.primary} disabled={busy}>Grant access</button></form>{data.team.map(t=><article key={t.id} className={s.release}><div><strong>{t.display_name}</strong><p>@{t.username} · {t.role}</p></div>{t.role!=='owner'&&<button disabled={busy} onClick={()=>{if(window.confirm('Revoke developer access for '+t.username+'?'))role('revoke',t.username);}}>Revoke</button>}</article>)}</section>}
    </>}
    <footer className={s.footer}>MOKRA INTERNAL · Authorized developers only</footer>
  </div></main>;
}
