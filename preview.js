'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const axios = require('axios');
const {checkedUrl} = require('./hls');

function timeline(playlist) {
  let end = 0;
  const segments = [];
  const pattern = /^#EXTINF:([\d.]+),[^\n]*\n(https:[^\n]+)/gm;
  for (const [,length,value] of playlist.matchAll(pattern)) {
    const url = checkedUrl(value.trim());
    const duration = Math.round(Number(length)*1000);
    if (!url.pathname.endsWith('.ts') || !Number.isSafeInteger(duration) ||
        duration<=0 || duration>600000 || segments.length>=35000) return [];
    end += duration;
    segments.push({end,url:url.href});
  }
  return segments.length===(playlist.match(/^#EXTINF:/gm)||[]).length ? segments : [];
}

const ffmpeg = ['/opt/homebrew/bin/ffmpeg','/usr/local/bin/ffmpeg',
  '/Applications/Stremio.app/Contents/MacOS/ffmpeg'].find(f=>fs.existsSync(f));
const binary = path.join(__dirname,'GooseFilmPreview');

async function partial(url,limit,signal) {
  const checked = checkedUrl(url);
  if (!checked.pathname.endsWith('.ts')) throw Error('segment');
  const {data} = await axios.get(checked.href,{
    responseType:'stream',signal,timeout:2800,maxRedirects:0,decompress:false,
    headers:{Range:'bytes=0-'+(limit-1),'Accept-Encoding':'identity'}
  });
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of data) {
      const take=chunk.subarray(0,limit-size);
      chunks.push(take);
      size += take.length;
      if (size>=limit) break;
    }
  } finally {data.destroy();}
  if (size<188 || signal.aborted) throw Error('no media');
  return Buffer.concat(chunks);
}

// Give FFmpeg only an in-memory sample of a validated segment, never a URL.
function decode(bytes, signal) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const child = spawn(ffmpeg,[
      '-nostdin','-hide_banner','-loglevel','error','-threads','1','-skip_frame','nokey',
      '-protocol_whitelist','pipe','-f','mpegts','-probesize','262144','-analyzeduration','350000',
      '-i','pipe:0','-an','-map','0:v:0','-frames:v','1',
      '-vf','scale=480:270:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1',
      '-c:v','mjpeg','-q:v','4','-threads','1','-f','image2pipe','pipe:1'
    ],{stdio:['pipe','pipe','ignore'],timeout:2500,signal});
    const chunks = [];
    let size=0;
    child.on('error',reject);
    child.stdin.on('error',()=>{});
    child.stdin.end(bytes);
    child.stdout.on('data',buf=>{
      size+=buf.length;
      if (size>400000) { child.kill(); return; }
      chunks.push(buf);
    });
    child.on('close',code=>{
      const jpeg=Buffer.concat(chunks);
      if (code || size>400000 || jpeg.length<64 || jpeg.readUInt16BE(0)!==0xffd8 ||
          jpeg.readUInt16BE(jpeg.length-2)!==0xffd9) return reject(Error('frame unavailable'));
      resolve(jpeg);
    });
  });
}

async function extract(url,signal) {
  const deadline = AbortSignal.timeout(4600);
  const bounded = typeof AbortSignal.any==='function' ? AbortSignal.any([signal,deadline]) : signal;
  for (const limit of [196608,786432]) {
    bounded.throwIfAborted();
    const sample = await partial(url,limit,bounded);
    try { return await decode(sample,bounded); }
    catch(e) { if (sample.length<limit || limit===786432 || bounded.aborted) throw e; }
  }
}

function createPreview({helper=binary,load=extract,run=spawn,decoder=ffmpeg}={}) {
  let session;
  const available = !!decoder && fs.existsSync(helper);
  const counters={requested:0,generated:0,cached:0,failed:0};
  function close() {
    const active=session;
    if (!active) return;
    session=null;
    active.job?.abort();
    active.process.stdin.end();
    if (active.process.exitCode===null) active.process.kill();
  }
  function start(id,playlist) {
    if (!available || fs.existsSync(path.join(__dirname,'.preview-off'))) return;
    if (session?.id===id && session.process.exitCode===null) return;
    const slices=timeline(playlist);
    if (!slices.length) return;
    close();
    const proc=run(helper,[],{stdio:['pipe','pipe','ignore']});
    const current=session={id,process:proc,job:null};
    const cache=new Map();
    proc.on('exit',()=>{ if (session===current) {current.job?.abort(); session=null;} });
    proc.on('error',()=>{ if (session===current) close(); });
    proc.stdin.on('error',()=>{});
    const send=o=>{
      if (session===current && proc.stdin.writable) proc.stdin.write(JSON.stringify(o)+'\n');
    };
    send({ends:slices.map(s=>s.end)});
    proc.stdout.on('error',()=>{if (session===current) close();});
    const lines=createInterface({input:proc.stdout});
    lines.on('error',()=>{if (session===current) close();});
    lines.on('line',async line=>{
      if (session!==current || line.length>100) return;
      let seq,index;
      try {({seq,index}=JSON.parse(line));} catch {return;}
      if (!Number.isSafeInteger(seq) || !Number.isSafeInteger(index)) return;
      current.job?.abort();
      if (index<0 || index>=slices.length) return;
      const job=current.job=new AbortController();
      counters.requested++;
      try {
        let image=cache.get(index);
        if (image) {cache.delete(index); counters.cached++;}
        else {
          image=await load(slices[index].url,job.signal);
          if (job.signal.aborted || current!==session) return;
          counters.generated++;
        }
        if (cache.size>=96) cache.delete(cache.keys().next().value);
        cache.set(index,image);
        send({seq,image:image.toString('base64')});
      } catch {
        if (job.signal.aborted || session!==current) return;
        counters.failed++;
        send({seq,image:''});
      }
    });
  }
  function onPlaylist(req,id,playlist) {
    if (req.method!=='GET' || req.get('sec-fetch-dest')==='document') return;
    const agent=req.get('user-agent') || '';
    if (/^(?:curl|python|wget|PostmanRuntime|VLC|IINA)\b/i.test(agent)) return;
    if (req.get('x-goose-probe')==='1') return;
    try {start(id,playlist);} catch { /* A preview must never block playback. */ }
  }
  return {onPlaylist,close,health:()=>({available,enabled:available && !fs.existsSync(path.join(__dirname,'.preview-off')),active:!!session,...counters})};
}
module.exports={timeline,partial,decode,extract,createPreview};
