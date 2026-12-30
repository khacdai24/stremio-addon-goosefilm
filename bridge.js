'use strict';
const fs = require('node:fs');
const axios = require('axios');
const { checkedUrl } = require('./hls');

// Keep the full installer URL in a private file, outside the application bundle.
// No Stremio URL, request headers, search text or history is written to a log.
function readManifest(file) {
  const value = fs.readFileSync(file, 'utf8').trim();
  const target = new URL(value);
  if (target.protocol !== 'https:' || target.username || target.password || target.port ||
      target.search || target.hash || !/^\/[a-f0-9]{48}\/manifest\.json$/.test(target.pathname))
    throw Error('Cần tệp manifest HTTPS riêng của Goose Film.');
  return value.slice(0,-'/manifest.json'.length);
}

async function readJson(url,timeout) {
  const response = await axios.get(url, {
    responseType: 'json', maxContentLength: 4 * 1024 * 1024, maxRedirects: 0,
    timeout, signal: AbortSignal.timeout(timeout), headers: { Accept: 'application/json' },
    transitional: {silentJSONParsing:false}
  });
  return response.data;
}

function route(resource,{type,id,extra={}}) {
  if (!['catalog','meta','stream'].includes(resource) || !['movie','series'].includes(type) ||
      typeof id !== 'string' || !id || id.length>512 || id==='.' || id==='..' || /[\/\\?#]/.test(id))
    throw Error('Invalid addon request');
  let path = '/' + resource + '/' + type + '/' + encodeURIComponent(id).replaceAll('%3A',':');
  if (resource==='catalog') {
    const pairs=[];
    for (const key of ['search','skip','genre']) {
      const value = extra?.[key];
      if (value!==undefined && value!==null && value!=='') {
        pairs.push(key+'='+encodeURIComponent(String(value).slice(0,500)));
      }
    }
    if (pairs.length) path += '/' + pairs.join('&');
  }
  return path+'.json';
}

function createBridge(base, read=readJson, now=Date.now) {
  const counts = {vps: {catalog:0,meta:0,stream:0}, mac: {catalog:0,meta:0,stream:0}};
  let retryAfter=0;
  async function get(resource, args) {
    if (now()<retryAfter) return null;
    try {
      const result=await read(base+(resource==='stream'?'/direct':'')+route(resource,args),resource==='stream'?4000:3500);
      retryAfter=0;
      return result;
    } catch {
      // Brief cooldown when the remote service or DNS fails.
      retryAfter=now()+20000;
      return null;
    }
  }
  function wrap(resource,local) {
    return async args=>{
      const data=await get(resource,args);
      const valid=resource==='catalog' ?
        Array.isArray(data?.metas) && data.metas.length>0 && data.metas.every(m=>typeof m?.id==='string') :
        data?.meta && data.meta.id===args.id && typeof data.meta.name==='string';
      if (valid) {
        counts.vps[resource]++;
        return resource==='catalog'?{metas:data.metas}:{meta:data.meta};
      }
      counts.mac[resource]++;
      return local(args);
    };
  }
  async function stream(args,filter,local) {
    const result=await get('stream',args);
    if (Array.isArray(result?.streams) && result.streams.length>0 && result.streams.length<=20) {
      try {
        // Only accept original provider URLs. Never expose the VPS URL, its path
        // or a remotely supplied proxy/header configuration to the player.
        const candidates=result.streams.map(s=>{
          const url=checkedUrl(s.url);
          if (!url.pathname.endsWith('.m3u8') || typeof s.name!=='string' ||
              typeof s.title!=='string' || !s.name.startsWith('Goose Film · Gốc\n'))
            throw Error('Need original stream');
          return {name:s.name.slice('Goose Film · Gốc\n'.length),title:s.title,url:url.href};
        });
        const streams=await Promise.all(candidates.map(filter));
        counts.vps.stream++;
        return {streams};
      } catch { /* Unknown hosts and remote-only HLS playlists use local lookup. */ }
    }
    counts.mac.stream++;
    return local(args);
  }
  return {wrap,stream,health:()=>({mode:'hybrid',cooldown:now()<retryAfter,counts})};
}
module.exports={createBridge,readManifest,route};
