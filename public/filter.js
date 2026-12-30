'use strict';
// One implementation runs in Node and Safari. No browser APIs during import.
(function () {
// Matched on separate films and episodes. A discontinuity alone is NOT an ad.
const insertPath = '/v9/d3b54219ece57fa7c8af6d2076384ce0/';
const durationsMs = [5833, 2733, 4167, 4700, 4700, 2000, 5200, 3367, 2000];
const boundary = '#EXT-X-DISCONTINUITY';
const allowedHost = /^(?:[a-z0-9-]+\.)*(?:kvp[0-9]+\.com|kkphimplayer[0-9]+\.com|phim1280\.tv)$/i;

function checkedUrl(path, base) {
  const url = new URL(path, base);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !allowedHost.test(url.hostname)) throw Error('Unknown media origin');
  return url;
}

function matchInsert(lines, i, source) {
  // Only accept a complete, isolated interstitial between two actual segments.
  if (lines[i] !== boundary || !i || !lines[i-1] || lines[i-1].startsWith('#')) return 0;
  let j = i + 1;
  if (lines[j] === '#EXT-X-KEY:METHOD=NONE') j++;
  for (const [index, expected] of durationsMs.entries()) {
    const time = /^#EXTINF:([0-9.]+),/.exec(lines[j++]);
    if (!time || Math.round(Number(time[1]) * 1000) !== expected) return 0;
    const segment = lines[j++];
    if (!segment || segment.startsWith('#')) return 0;
    const url = checkedUrl(segment, source);
    const filename = 'segment_' + String(index + 1).padStart(4,'0') + '.ts';
    if (url.pathname !== insertPath + filename) return 0;
  }
  if (lines[j] !== boundary || !lines[j+1]?.startsWith('#EXTINF:') ||
      !lines[j+2] || lines[j+2].startsWith('#')) return 0;
  return j + 1;
}

// A different CDN or a discontinuity alone is never enough to remove footage.
// Require both a distinct ad namespace and a bounded, isolated, numbered sequence.
function matchCampaign(lines,i,source) {
  if(lines[i]!==boundary || !i || !lines[i-1] || lines[i-1].startsWith('#'))return 0;
  let j=i+1,total=0,count=0,directory='';
  if(lines[j]==='#EXT-X-KEY:METHOD=NONE')j++;
  while(count<30 && lines[j]!==boundary){
    const d=/^#EXTINF:(\d+(?:\.\d+)?),/.exec(lines[j++]);
    if(!d || !(+d[1]>0 && +d[1]<=12)) return 0;
    const raw=lines[j++];
    if(!raw || raw.startsWith('#'))return 0;
    const u=new URL(raw,source);
    if(u.protocol!=='https:' || u.username || u.password || u.port)return 0;
    const adDomain=/^(?:[a-z0-9-]+\.)*i999\.ai$/i.test(u.hostname);
    const numbered=/\/segment_(\d{4,6})\.ts$/i.exec(u.pathname);
    const marked=/\/(?:i999(?:\.ai)?|quangcao|adjump|ads)\/(?:[a-z0-9_-]+\/)*segment_/i.test(u.pathname);
    if(!adDomain && !(allowedHost.test(u.hostname)&&marked))return 0;
    if(!numbered || +numbered[1]!==count+1)return 0;
    const dir=new URL('.',u).href;
    if(directory && directory!==dir)return 0;
    directory=dir;
    count++;total+=Number(d[1]);
  }
  if(count<2 || total>90 || lines[j]!==boundary || !lines[j+1]?.startsWith('#EXTINF:') || !lines[j+2] || lines[j+2].startsWith('#'))return 0;
  if(new URL('.',checkedUrl(lines[i-1],source)).href!==new URL('.',checkedUrl(lines[j+2],source)).href)return 0;
  return j+1;
}

function splitPlaylist(text) {
  return text.replace(/^\uFEFF/,'').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

// Return null to keep the original URL, including all playlist state and tracks.
function filterVod(text, source, allowClean = false) {
  try {
    checkedUrl(source);
    const lines = splitPlaylist(text);
    if (lines[0] !== '#EXTM3U' || lines.at(-1) !== '#EXT-X-ENDLIST') return null;
    const safeTag = /^#(?:EXTM3U$|EXT-X-(?:VERSION:\d+|TARGETDURATION:\d+|MEDIA-SEQUENCE:\d+|PLAYLIST-TYPE:VOD|DISCONTINUITY|ENDLIST|INDEPENDENT-SEGMENTS|KEY:METHOD=NONE)$|EXTINF:\d+(?:\.\d+)?,)/i;
    if (lines.some(s => s.startsWith('#') && !safeTag.test(s))) return null;
    const output = [];
    let removed = 0;
    for (let i = 0; i < lines.length;) {
      const end = matchCampaign(lines, i, source) || matchInsert(lines, i, source);
      if (end) {
        removed++;
        i = end;
        continue;
      }
      const s = lines[i++];
      if (s.startsWith('#')) {
        if (s.startsWith('#EXTINF:') && (!lines[i] || lines[i].startsWith('#'))) return null;
        output.push(s);
      } else {
        if (!lines[i-2]?.startsWith('#EXTINF:')) return null;
        const segment = checkedUrl(s, source);
        if (!segment.pathname.endsWith('.ts')) return null;
        output.push(segment.href);
      }
    }
    return removed || allowClean ? { text: output.join('\n') + '\n', removed } : null;
  } catch {
    return null;
  }
}

// Verify each original separately. Keep every EXTINF and every film segment.
async function restoreOriginals(result, check, signal) {
  if(!result || !check || !/\/convertv[79]\//.test(result.text))return result;
  const lines=result.text.split('\n'), list=[];
  for(let i=0;i<lines.length;i++){
    if(!lines[i].startsWith('https://'))continue;
    const url=checkedUrl(lines[i]);
    const original=/\/convertv[79]\/[\w.-]+\.ts$/.test(url.pathname);
    if(original) url.pathname=url.pathname.replace(/\/convertv[79]\//,'/');
    const duration=Number(/^#EXTINF:([0-9.]+),/.exec(lines[i-1]||'')?.[1])*1000;
    list.push({i,url:url.href,original,duration});
  }
  // Consecutive banners have independent timestamps. Only restore a whole
  // run when every replacement matches both neighbours on the original clock.
  let restored=0,remaining=24;
  for(let i=0;i<list.length && !signal.aborted;){
    if(!list[i].original){i++;continue}
    const start=i;
    while(i<list.length && list[i].original)i++;
    const run=list.slice(start,i);
    if(!start || i===list.length || run.length>remaining)continue;
    remaining-=run.length;
    const left=list[start-1],right=list[i];
    const cuts=[];
    let valid=true;
    for(let n=left.i+1;n<right.i;n++){
      if(lines[n]===boundary || lines[n]==='#EXT-X-KEY:METHOD=NONE')cuts.push(n);
      else if(lines[n].startsWith('#') && !lines[n].startsWith('#EXTINF:'))valid=false;
    }
    if(!valid)continue;
    try{
      const verified=await check([left,...run,right],signal);
      if(verified && !signal.aborted){
        for(const seg of run)lines[seg.i]=seg.url;
        for(const n of cuts)lines[n]='';
        restored+=run.length;
      }
    }catch{}
  }
  return {...result,text:lines.filter(Boolean).join('\n')+'\n',restored};
}

async function prepare(url, read, check) {
  const signal = AbortSignal.timeout(9500);
  let source = checkedUrl(url).href;
  let text = await read(source, signal);
  const lines = splitPlaylist(text);
  if (lines.some(s => s.startsWith('#EXT-X-STREAM-INF:'))) {
    // Avoid flattening multitrack or adaptive masters.
    const targets = lines.filter(s => !s.startsWith('#'));
    if (lines[0] !== '#EXTM3U' || targets.length !== 1 ||
        lines.filter(s => s.startsWith('#EXT-X-STREAM-INF:')).length !== 1 ||
        lines.some(s => s.startsWith('#') && !/^#(?:EXTM3U$|EXT-X-(?:VERSION:\d+$|STREAM-INF:|INDEPENDENT-SEGMENTS$))/.test(s)))
      return null;
    source = checkedUrl(targets[0], source).href;
    text = await read(source, signal);
  }
  const result=filterVod(text,source,Boolean(check && /\/convertv[79]\//.test(text)));
  if(!result)return null;
  const checked=await restoreOriginals(result,check,(AbortSignal.any?.([signal,AbortSignal.timeout(4800)]) || signal));
  return checked.removed || checked.restored ? checked : null;
}

// First video PES timestamp in an MPEG transport stream, in milliseconds.
// Read only a short prefix, never pass network addresses to a decoder.
function firstVideoTime(buf) {
  if (buf.length < 188*3 || buf[0]!==71 || buf[188]!==71 || buf[376]!==71) return null;
  for(let i=0;i+188<=buf.length;i+=188){
    if(buf[i]!==71) return null;
    if((buf[i+1]&0xc0)!==0x40 || !(buf[i+3]&16))continue;
    const p=i+4+((buf[i+3]&32)?1+buf[i+4]:0);
    if(p+14>i+188 || buf[p]!==0 || buf[p+1]!==0 || buf[p+2]!==1 || (buf[p+3]&240)!==224 ||
       !(buf[p+7]&128) || buf[p+8]<5)continue;
    const t=p+9;
    if(!(buf[t]&buf[t+2]&buf[t+4]&1))continue;
    return ((buf[t]&14)*536870912 + buf[t+1]*4194304 + (buf[t+2]>>1)*32768 +
        buf[t+3]*128 + (buf[t+4]>>1))/90;
  }
  return null;
}

async function verify(group,signal,read) {
  if(group.length<3 || group.length>26)return false;
  const times=[];
  let n=0;
  async function worker(){
    while(n<group.length && !signal.aborted){
      const index=n++;
      times[index]=await read(group[index].url,signal);
    }
  }
  await Promise.all(Array.from({length:5},worker));
  if(signal.aborted || times.length!==group.length || times.some(t=>!Number.isFinite(t)))return false;
  const reference=times[0];
  let elapsed=0;
  for(let i=1;i<times.length;i++){
    const d=group[i-1].duration;
    if(!(d>0 && d<=60000))return false;
    elapsed+=d;
    if(Math.abs(times[i]-times[i-1]-d)>110 || Math.abs(times[i]-reference-elapsed)>140)return false;
  }
  return true;
}

async function readPart(url,signal,bytes) {
  const path=checkedUrl(url);
  if(!path.pathname.endsWith(bytes?'.ts':'.m3u8'))throw Error('Unsupported media');
  const response=await fetch(path.href,{signal,referrerPolicy:'no-referrer',redirect:'error',
    credentials:'omit',headers:bytes?{Range:'bytes=0-8191'}:{}});
  if(!response.ok || !response.body)throw Error('Media unavailable');
  const reader=response.body.getReader();
  const max=bytes?8192:1048576;
  let n=0;
  const buf=new Uint8Array(max);
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(n+value.length>max&&!bytes)throw Error('Playlist too large');
      const take=value.subarray(0,max-n);
      buf.set(take,n);n+=take.length;
      if(n===max&&bytes)break;
    }
  } finally {reader.cancel().catch(()=>{});}
  const data=buf.subarray(0,n);
  return bytes?firstVideoTime(data):new TextDecoder().decode(data);
}
if(typeof module==='object' && module.exports){
  module.exports={checkedUrl,restoreOriginals,filterVod,prepare,firstVideoTime,verify};
}else{
  window.GooseFilter=Object.freeze({prepare:url=>prepare(url,readPart,
    (group,signal)=>verify(group,signal,(u,s)=>readPart(u,s,true)))});
}
})();
