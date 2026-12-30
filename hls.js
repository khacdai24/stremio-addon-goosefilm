'use strict';

const axios = require('axios');
const { randomUUID } = require('node:crypto');

const {checkedUrl,filterVod,restoreOriginals,prepare:clean}=require('./public/filter');
const prepare=(url,read=fetchPlaylist,check)=>clean(url,read,check);

async function fetchPlaylist(url, signal) {
  const checked = checkedUrl(url);
  if (!checked.pathname.endsWith('.m3u8')) throw Error('Expected HLS playlist');
  const response = await axios.get(checked.href, {
    signal, timeout: 4000, responseType: 'text', maxRedirects: 0,
    maxContentLength: 1024 * 1024, headers: { Accept: 'application/vnd.apple.mpegurl,application/x-mpegURL,*/*' }
  });
  return response.data;
}

// Only serve playlists already prepared from stream results. Never accept a URL
// from the player. Segments still go directly from the provider to the player.
function mountHls(app, origin, read = fetchPlaylist, preview = null, options = {}) {
  const saved = new Map();
  const ttl = 6 * 60 * 60 * 1000;
  // Only import a one-time playlist from the private local upgrade directory.
  if (preview) {
    const file = require('node:path').join(__dirname, '.resume-once.json');
    const fs = require('node:fs');
    try {
      const raw=fs.readFileSync(file,'utf8');
      const items=JSON.parse(raw);
      for(const {id,text,expires} of (Array.isArray(items)?items.slice(0,32):[items])){
      const now=Date.now();
      if (/^[a-f0-9-]{36}$/.test(id) && expires>now && expires<=now+ttl &&
          typeof text==='string' && text.length<=1600000 &&
          filterVod(text, 'https://a.kvp1226.com/index.m3u8', true)?.text===text) {
        saved.set(id,{text,expires});
      }
      }
      fs.unlinkSync(file);
    } catch (e) {
      if (e.code !== 'ENOENT') console.warn('[Goose Film] Không đọc được phiên cũ.');
    }
  }
  const cleanup = () => {
    for (const [id, item] of saved) if (item.expires <= Date.now()) saved.delete(id);
  };
  setInterval(cleanup, 15 * 60 * 1000).unref();
  app.get('/hls/:id.m3u8', (req, res) => {
    const item = saved.get(req.params.id);
    if (!item || item.expires <= Date.now()) return res.sendStatus(404);
    res.set({
      'Content-Type': 'application/vnd.apple.mpegurl',
      'Cache-Control': 'private, no-store',
      'Access-Control-Allow-Origin': '*'
    });
    res.send(item.text);
    if (preview) preview.onPlaylist(req, req.params.id, item.text);
    if (item.onPlay && req.method==='GET' && req.get('x-goose-probe')!=='1' && req.get('sec-fetch-dest')!=='document') item.onPlay();
    return res;
  });
  const localStream=async function localStream(stream) {
    const candidate=checkedUrl(stream.url);
    if(!candidate.pathname.endsWith('.m3u8'))throw Error('Unknown playlist');
    let result,failed=false;
    try {
      result = await prepare(stream.url, read, options.verify);
    } catch {
      failed=true;
      options.onFailure?.();
    }
    if (!result) return { ...stream, name: 'Goose Film · Gốc\n' + stream.name, ...(failed ? {failed:true}:{}) };
    cleanup();
    while (saved.size >= 64) saved.delete(saved.keys().next().value);
    const id = randomUUID();
    saved.set(id, { text: result.text, expires: Date.now() + ttl });
    options.stats?.(result);
    return {
      ...stream,
      name: 'Goose Film · Đã lọc\n' + stream.name,
      url: origin + '/hls/' + id + '.m3u8',
      behaviorHints: { ...stream.behaviorHints, notWebReady: true }
    };
  };
  localStream.getText=url=>{
    if(!url.startsWith(origin+'/hls/'))return null;
    const item=saved.get(url.slice((origin+'/hls/').length,-5));
    return item && item.expires>Date.now()?item.text:null;
  };
  localStream.onPlay=(url,fn)=>{
    if(!url.startsWith(origin+'/hls/'))return false;
    const item=saved.get(url.slice((origin+'/hls/').length,-5));
    if(item)item.onPlay=fn;
    return !!item;
  };
  return localStream;
}

module.exports = { restoreOriginals, checkedUrl, filterVod, prepare, mountHls };
