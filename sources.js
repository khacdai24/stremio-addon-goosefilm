'use strict';
const http=require('axios');
const {randomUUID}=require('node:crypto');
const {checkedUrl}=require('./hls');
const site='https://vietstream-adclean.vietstream-adclean.workers.dev';
const providers=/^(?:Phim4K|YanHH3D(?: Sv2)?|HHDragon|HoatHinh3D|Tram3D|HHTQ(?:\.net)?|HHHTQ(?: Archive)?)$/i;
const idPattern=/^(tt\d{5,12}|tmdb:\d{1,12}|kitsu:\d{1,12})(?::([1-9]\d{0,3}):([1-9]\d{0,4}))?$/;
const kkPattern=/^kkphim:([a-zA-Z0-9_-]{1,200})(?::(\d{1,5}))?$/;
function direct(type,id){
  const m=idPattern.exec(id);
  if(!m || (type==='series'?!m[3]:type!=='movie'||m[3]))return null;
  return {id,next:m[3]?m[1]+':'+m[2]+':'+(+m[3]+1):null};
}
function urlOf(raw){
  if(typeof raw!=='string' || raw.length>5000)throw Error('URL');
  const u=new URL(raw);
  if(u.protocol!=='https:' || u.port || u.username || u.password || u.hash)throw Error('HTTPS');
  return u;
}
function text(s){return String(s||'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120).trim()}
function sound(s){return /thuyết minh|lồng tiếng/i.test(s)?'tm':/vietsub|việt sub/i.test(s)?'vs':'other'}
function slug(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-')}
function fromDetail(type,id,data,seriesData){
  const m=kkPattern.exec(id);
  const movie=data?.movie;
  if(!m || !movie || movie.slug!==m[1])return null;
  if(type==='movie' && (m[2]!==undefined || movie.tmdb?.type==='tv'))return null;
  const imdb=movie.imdb?.id || movie.imdb_id;
  const tmdb=movie.tmdb?.id;
  const key=/^tt\d{5,12}$/.test(imdb)?imdb:/^\d{1,12}$/.test(tmdb)?'tmdb:'+tmdb:null;
  if(!key)return null;
  if(type==='movie')return direct(type,key);
  if(type!=='series'||m[2]===undefined||movie.tmdb?.type==='movie')return null;
  const {season,episode,hasNext}=seriesData(movie,data.episodes,+m[2]);
  if(!Number.isInteger(episode) || !Number.isInteger(season))return null;
  const mapped=direct(type,key+':'+season+':'+episode);
  if(mapped)mapped.next=hasNext?'kkphim:'+m[1]+':'+(+m[2]+1):null;
  return mapped;
}
function memo(limit,ttl){
  const values=new Map();
  return function read(key,load){
    const entry=values.get(key);
    if(entry && entry.expires>Date.now())return entry.value;
    const value=Promise.resolve().then(load);
    const clear=()=>{if(values.get(key)?.value===value)values.delete(key)};
    value.then(v=>{if(!v || Array.isArray(v)&&!v.length)clear()},clear);
    while(values.size>=limit)values.delete(values.keys().next().value);
    values.set(key,{expires:Date.now()+ttl,value});
    return value;
  };
}
async function get(url,timeout=10000,kind='json'){
  if(urlOf(url).origin!==site)throw Error('Worker');
  const r=await http.get(url,{timeout,signal:AbortSignal.timeout(timeout),maxRedirects:0,
    maxContentLength:kind==='text'?2100000:4000000,responseType:kind,headers:{Accept:kind==='json'?'application/json':'*/*'}});
  return r.data;
}
function normalize(x){
  try{
    if(!x || x.infoHash || x.externalUrl || x.ytId || typeof x.name!=='string')return;
    const [provider,fmt='']=x.name.split('\n').map(text);
    if(!providers.test(provider)||/torrent|magnet|trailer|preview/i.test(fmt))return;
    const u=urlOf(x.url);
    const archive=provider.startsWith('HHHTQ') && /(^|\.)archive\.org$/.test(u.hostname) && /\.mp4$/i.test(u.pathname);
    if(!archive && (u.origin!==site || !/^\/(?:clean|yan|hh3d|hhdragon|hhd)\.m3u8$/.test(u.pathname)))return;
    const audio=sound(fmt);
    const quality=fmt.match(/\b(4K|2K|FHD|HD|2160p|1080p|720p|480p)\b/i)?.[1]||'';
    const label=[quality,audio==='vs'?'Vietsub':audio==='tm'?'Thuyết Minh':''].filter(Boolean).join(' · ');
    const desc=text((x.description||x.title||'').split('\n')[0]);
    return {name:'Goose Film · '+provider+(label?'\n'+label:''),title:desc,provider,audio,
      url:u.href,archive,behaviorHints:{notWebReady:true,bingeGroup:'goose-'+slug(provider)+'-'+audio+'-'+quality.toLowerCase()}};
  }catch{return}
}
function parseStreams(data){
  const seen=new Set(),streams=[],missing=[];
  if(!Array.isArray(data?.streams))return {streams,missing};
  for(const s of data.streams.slice(0,65)){
    if(/^KKphim\n/i.test(s?.name||'')&&!s.infoHash){
      try{
        const outer=urlOf(s.url);
        if(outer.origin!==site || outer.pathname!=='/clean.m3u8')continue;
        const target=checkedUrl(outer.searchParams.get('url'));
        if(!target.pathname.endsWith('.m3u8') || seen.has(target.href))continue;
        seen.add(target.href);
        missing.push({url:target.href,name:text((s.description||'').split('\n')[0])||'Goose Film',title:'Goose Film • '+text(s.name.split('\n')[1])});
      }catch{}
    }else{
      const a=normalize(s);
      if(!a || seen.has(a.url))continue;
      seen.add(a.url);streams.push(a);
    }
  }
  return {streams:streams.slice(0,16),missing:missing.slice(0,3)};
}
function publicPlaylist(body,base){
  if(typeof body!=='string'|| !body.trimStart().startsWith('#EXTM3U') || !/^#EXT(?:INF:|-X-STREAM-INF:)/m.test(body))throw Error('Bad HLS');
  // Resolve relative references against the trusted Worker, never against localhost.
  const resolve=raw=>{
    const u=urlOf(new URL(raw,base).href);
    const host=u.hostname;
    if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)||/(?:^|\.)(?:localhost|local|internal|invalid|home|arpa)$/i.test(host))throw Error('HLS host');
    return u.href;
  };
  return body.trim().split(/\r?\n/).map(s=>{
    const line=s.trim();
    if(!line)return '';
    if(line.startsWith('#'))return line.replace(/URI="([^"]*)"/gi,(_,v)=>'URI="'+resolve(v)+'"');
    return resolve(line);
  }).join('\n')+'\n';
}
function createSources({read=get,detail,seriesData,enabled=true}){
  const map=memo(160,900000),lookup=memo(80,180000),srt=memo(16,600000);
  const stats={enabled,lookups:0,alternatives:0,tracks:0,errors:0};
  async function identity(type,id){
    if(!enabled)return null;
    if(!kkPattern.test(id))return direct(type,id);
    const [,key]=kkPattern.exec(id);
    try{
      const data=await map(key,()=>detail(key));
      return fromDetail(type,id,data,seriesData);
    }catch{return null}
  }
  async function streams(type,id){
    const mapped=await identity(type,id);
    if(!mapped)return {streams:[],missing:[]};
    try{
      const key=type+'/'+mapped.id;
      const res=await lookup(key,async()=>{
        stats.lookups++;
        const data=parseStreams(await read(site+'/stream/'+key+'.json',11800));
        if(!data.streams.length&&!data.missing.length)return null;
        stats.alternatives+=data.streams.length;
        return data;
      });
      return {...(res||{streams:[],missing:[]}),next:mapped.next};
    }catch{stats.errors++;return {streams:[],missing:[],next:mapped.next}}
  }
  async function subtitles(type,id){
    const mapped=await identity(type,id);
    if(!mapped)return [];
    const key=type+'/'+mapped.id;
    try{
      return await srt(key,async()=>{
        const data=await read(site+'/subtitles/'+key+'.json',2400);
        for(const s of (data?.subtitles||[]).slice(0,4)){
          if(!['vie','vi','vietnamese'].includes(String(s.lang).toLowerCase()))continue;
          const u=urlOf(s.url);
          if(u.origin!==site || decodeURIComponent(u.pathname)!=='/subtitles/auto/'+key+'.srt')continue;
          const body=await read(u.href,4200,'text');
          if(typeof body!=='string' || body.length>1900000 || body.includes('\0') || !/\d\d:\d\d:\d\d[,.]\d{3}\s+-->\s+\d\d:\d\d:\d\d[,.]\d{3}/.test(body))continue;
          stats.tracks++;
          return [{body,id:randomUUID()}];
        }
        return [];
      });
    }catch{stats.errors++;return []}
  }
  return {streams,identity,subtitles,health:()=>({...stats})};
}
module.exports={createSources,parseStreams,direct,fromDetail,sound,publicPlaylist,get,site,memo,kkPattern};
