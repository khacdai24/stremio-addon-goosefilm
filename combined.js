'use strict';
const {randomUUID}=require('node:crypto');
const {createSources,site,sound,publicPlaylist,get,direct,kkPattern,memo}=require('./sources');
const {checkedUrl}=require('./hls');
const catalogId='kkphim-donghua';
const waitFor=(work,ms,empty)=>{
  let stop;
  const limit=new Promise(ok=>{stop=setTimeout(()=>ok(empty),ms)});
  return Promise.race([Promise.resolve(work).catch(()=>empty),limit]).finally(()=>clearTimeout(stop));
};
function store(limit,ttl){
  const items=new Map();
  function save(value,id=randomUUID()){
    items.delete(id);
    while(items.size>=limit)items.delete(items.keys().next().value);
    items.set(id,{value,end:Date.now()+ttl});
    return id;
  }
  function take(id){
    const item=items.get(id);
    if(item?.end>Date.now())return item.value;
    items.delete(id);
  }
  return {save,take};
}
function valid(type,id){
  if(typeof id!=='string'||!['movie','series'].includes(type))return false;
  const k=kkPattern.exec(id);
  return k?(type==='movie'?k[2]===undefined:k[2]!==undefined):!!direct(type,id);
}
function playback(req){
  return req.method==='GET' && req.get('x-goose-probe')!=='1' && req.get('sec-fetch-dest')!=='document';
}
function label(primary){
  return {...primary,behaviorHints:{...primary.behaviorHints,notWebReady:true,bingeGroup:'goose-main-'+sound(primary.title)}};
}
function createCombined({app,origin,preview,local,primary,detail,seriesData,phone,enabled=true,read=get,sources=createSources({read,detail,seriesData,enabled})}){
  const tracks=store(48,6*3600000), links=store(400,6*3600000);
  const inspected=store(12,90000);
  const saved=store(32,45000),warm=store(8,3600000),pending=new Map();
  const data=memo(40,150000),recent=store(20,300000);
  const details=memo(48,300000);
  const counts={prefetch:0,ready:0,used:0,failover:0,playlistFailures:0,removed:0,restored:0};
  const stats=r=>{counts.removed+=r.removed||0;counts.restored+=r.restored||0};
  async function catalog(args,fallback){
    if(args.id!==catalogId)return fallback(args);
    if(!enabled || args.type!=='series')return {metas:[]};
    const params=[];
    const skip=Number(args.extra?.skip);
    if(skip>0 && skip<20000 && Number.isInteger(skip))params.push('skip='+skip);
    const q=String(args.extra?.search||'').trim().slice(0,150);
    if(q)params.push('search='+encodeURIComponent(q));
    const route='/catalog/series/donghua-moi-v3'+(params.length?'/'+params.join('&'):'')+'.json';
    try{
      const res=await data(route,()=>read(site+route,6500));
      return {metas:(res?.metas||[]).filter(x=>x?.type==='series' && /^(tt\d{5,12}|tmdb:\d{1,12})$/.test(x.id)&&typeof x.name==='string').slice(0,60).map(x=>({
        type:'series',id:'kk2:'+x.id,name:x.name.slice(0,150),poster:image(x.poster),background:image(x.background),
        description:String(x.description||'').slice(0,2048),releaseInfo:String(x.releaseInfo||'').slice(0,18)
      }))};
    }catch{return {metas:[]}}
  }
  function image(s){return typeof s==='string' && /^https:\/\/image\.tmdb\.org\//.test(s)?s:undefined}
  async function meta(args,fallback){
    if(!args.id.startsWith('kk2:'))return fallback(args);
    const id=args.id.slice(4);
    if(!enabled || args.type!=='series' || !/^(tt\d{5,12}|tmdb:\d{1,12})$/.test(id))return {meta:null};
    try{
      const route='/meta/series/'+id+'.json';
      const x=(await data(route,()=>read(site+route,9800))).meta;
      if(x?.id!==id || !Array.isArray(x.videos))return {meta:null};
      const videos=x.videos.filter(v=>v.available!==false && direct('series',v.id) &&
        v.id===id+':'+v.season+':'+v.episode).map(v=>({
          id:'kk2:'+v.id,title:'Tập '+v.episode,season:Number(v.season),episode:Number(v.episode),
          thumbnail:image(v.thumbnail),released:v.released
        })).sort((a,b)=>a.season-b.season||a.episode-b.episode);
      return {meta:{type:'series',id:args.id,name:String(x.name||'').slice(0,150),poster:image(x.poster),background:image(x.background),
        description:String(x.description||'').slice(0,3000),releaseInfo:String(x.releaseInfo||'').slice(0,18),videos}};
    }catch{return {meta:null}}
  }
  async function subtitles({type,id}){
    id=id.replace(/^kk2:/,'');
    if(!valid(type,id))return {subtitles:[]};
    const subs=await sources.subtitles(type,id).catch(()=>[]);
    return {subtitles:subs.map(x=>{
      tracks.save(x.body,x.id);
      return {id:'goose-vie-'+x.id,lang:'vie',url:origin+'/viet/'+x.id+'.srt'};
    })};
  }
  app.get('/viet/:id.srt',(req,res)=>{
    const body=tracks.take(req.params.id);
    if(!body)return res.sendStatus(404);
    res.set({'Content-Type':'application/x-subrip; charset=utf-8','Cache-Control':'private, no-store','Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'}).send(body);
  });
  async function prefetch(id){
    if(!id || recent.take(id) || !valid('series',id))return;
    recent.save(true,id);counts.prefetch++;
    try{
      const result=await resolve({type:'series',id},true);
      if(result.streams.length){
        warm.save(result,'series/'+id);
        counts.ready++;
      }
    }catch{}
  }
  async function remotePlaylist(source,budget){
    const txt=await read(source.url,budget,'text');
    return publicPlaylist(txt,source.url);
  }
  app.get('/raw/:id.m3u8',(req,res)=>{
    const link=links.take(req.params.id);
    if(!link?.raw)return res.sendStatus(404);
    if(playback(req)){preview.close();link.play()}
    return res.set({'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}).redirect(302,link.raw);
  });
  app.get('/alt/:id.m3u8',async(req,res)=>{
    const link=links.take(req.params.id);
    if(!link?.choice)return res.sendStatus(404);
    const {choice,choices,play}=link;
    const variants=[choice,...choices.filter(x=>x!==choice && x.audio===choice.audio && !x.archive)];
    const start=Date.now();
    let body;
    for(const other of variants.slice(0,3)){
      try{
        const budget=11000-(Date.now()-start);
        if(budget<=0)break;
        body=inspected.take(other.url) || await remotePlaylist(other,Math.min(6200,budget));
        if(other!==choice)counts.failover++;
        break;
      }catch{counts.playlistFailures++}
    }
    if(!body && link.backup){
      try{
        const address=link.backup;
        if(address.startsWith(origin+'/hls/')) {
          body=local.getText(address);
        }else{
          const url=checkedUrl(address);
          if(url.pathname.endsWith('.m3u8')){
            counts.failover++;if(playback(req)){preview.close();play()}
            return res.redirect(302,url.href);
          }
        }
        if(body)counts.failover++;
      }catch{}
    }
    if(!body)return res.status(502).send('Nguồn tạm lỗi. Hãy chọn nguồn khác trong Stremio.');
    res.set({'Content-Type':'application/vnd.apple.mpegurl','Cache-Control':'private, no-store','Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'}).send(body);
    if(playback(req)){
      if(link.backup && body===local.getText(link.backup))preview.onPlaylist(req,req.params.id,body);
      else preview.close();
      play();
    }
  });
  async function build(args){
    const {type,id}=args;
    const extra=sources.streams(type,id).catch(()=>null);
    // Also serve the same track inline to clients with an older cached manifest.
    const captions=enabled && sources.subtitles ? subtitles(args).catch(()=>null):null;
    const main=await waitFor(Promise.resolve().then(()=>primary(args)),id.startsWith('kitsu:')?10:9500,{streams:[]});
    let first=(main?.streams||[]).filter(x=>x?.url);
    const next=direct(type,id)?.next;
    const enough=first.some(x=>!x.failed);
    const plus=await waitFor(extra,enough?3400:12200,null);
    if(plus?.missing?.length){
      const extraKk=plus.missing.filter(x=>!first.some(y=>sound(y.title)===sound(x.title)));
      if(extraKk.length)first.push(...await waitFor(Promise.all(extraKk.map(x=>local(x))),first.length?2300:6800,[]));
    }
    let more=plus?.streams||[];
    // Verify the first alternatives before advertising them to mobile clients.

    if(phone){
      const bad=new Set();
      await Promise.all(more.slice(0,4).filter(x=>!x.archive).map(async choice=>{
        try{
          const text=await remotePlaylist(choice,3200);
          inspected.save(text,choice.url);
        }catch{bad.add(choice.url);counts.playlistFailures++}
      }));
      more=more.filter(x=>!bad.has(x.url));
    }
    let target=next||plus?.next;
    const play=()=>{
      if(type!=='series')return;
      if(target)return void prefetch(target);
      const m=kkPattern.exec(id);
      if(!m)return;
      details(m[1],()=>detail(m[1])).then(info=>{
        if(seriesData(info.movie,info.episodes,+m[2]).hasNext){
          target='kkphim:'+m[1]+':'+(+m[2]+1);
          return prefetch(target);
        }
      }).catch(()=>{});
    };
    const kk=first.map(({failed,...s})=>{
      local.onPlay(s.url,play);
      return label(s);
    });
    const streams=more.map(choice=>{
      const {provider,audio,archive,...result}=choice;
      if(!archive){
        const backup=kk.find((x,i)=>!first[i].failed && sound(x.title)===audio)?.url;
        const token=links.save({choice,choices:more,play,backup});
        result.url=origin+'/alt/'+token+'.m3u8';
      }
      return result;
    });
    const onDevice=phone?kk.filter(s=>!s.url.startsWith(origin+'/hls/')).map(s=>({...s})):[];
    const ready=kk.filter((x,i)=>!first[i].failed);
    for(const item of ready){
      if(!item.url.startsWith(origin+'/hls/')){
        const url=checkedUrl(item.url);
        if(!url.pathname.endsWith('.m3u8'))continue;
        const token=links.save({raw:url.href,play});
        item.url=origin+'/raw/'+token+'.m3u8';
      }
    }
    const failed=kk.filter((x,i)=>first[i].failed);
    if(failed.length && streams.length)counts.failover++;
    const usable=failed.filter(x=>!more.some(y=>y.audio===sound(x.title)));
    const out=phone?[...ready.filter(x=>x.url.startsWith(origin+'/hls/')),...streams,...ready.filter(x=>!x.url.startsWith(origin+'/hls/')),...failed]:[...ready,...streams,...usable];
    const tracksFound=captions && out.length ? (await waitFor(captions,300,null))?.subtitles:null;
    if(tracksFound?.length)for(const item of out)item.subtitles=tracksFound;
    if(phone){
      // Keep the untouched fallback available and explicitly labelled.
      const mobile=[];
      for(const s of onDevice){
        if(tracksFound?.length)s.subtitles=tracksFound;
        const readyUrl=phone.known(s.url);
        if(readyUrl)mobile.push({...s,name:'Goose Film · Bản từ iPhone',url:readyUrl});
        mobile.push(phone.add(s,play));
      }
      for(const stream of out)if(stream.behaviorHints)stream.behaviorHints={...stream.behaviorHints,notWebReady:false};
      for(const s of mobile)delete s.behaviorHints?.notWebReady;
      const at=out.filter(x=>x.url.startsWith(origin+'/hls/')).length;
      const reuse=mobile.filter(x=>x.url);
      const safari=mobile.filter(x=>x.externalUrl);
      out.splice(at+streams.length,0,...safari);
      out.splice(at,0,...reuse);
    }
    return {streams:out};
  }
  async function resolve({type,id},background=false){
    if(typeof id!=='string')return {streams:[]};
    id=id.replace(/^kk2:/,'');
    if(!valid(type,id))return {streams:[]};
    const k=type+'/'+id;
    const prefetched=warm.take(k);
    let result=prefetched||saved.take(k);
    if(result?.streams.some(x=>x.externalUrl ? !phone?.active(x.externalUrl) : x.url.startsWith(origin+'/hls/') && !local.getText(x.url)
       || (x.url.startsWith(origin+'/alt/') || x.url.startsWith(origin+'/raw/')) && !links.take(x.url.slice((origin+'/alt/').length,-5))
       || x.subtitles?.some(t=>!tracks.take(t.url.split('/').pop().slice(0,-4)))))result=null;
    if(result && phone && result.streams.some(s=>s.externalUrl && phone.changed(s.externalUrl,result.streams)))result=null;
    if(result){
      if(prefetched&&!background)counts.used++;
      return result;
    }
    if(pending.has(k))return pending.get(k);
    const job=build({type,id}).then(r=>{
      if(r.streams.length)saved.save(r,k);
      return r;
    }).catch(()=>({streams:[]})).finally(()=>pending.delete(k));
    pending.set(k,job);
    return job;
  }
  return {resolve,subtitles,meta,catalog,stats,health:()=>({...counts,...sources.health()})};
}
module.exports={createCombined,catalogId,valid,waitFor};
