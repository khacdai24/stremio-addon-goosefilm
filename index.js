'use strict';
const express=require('express');
const path=require('node:path');
const fs=require('node:fs');
const {stremioRouter}=require('./protocol');
const {mountHls,checkedUrl}=require('./hls');
const {verify}=require('./verify-video');
const {createCombined,catalogId,valid}=require('./combined');
const {createBridge,readManifest}=require('./bridge');
const {mountPhone}=require('./mobile');
const {version}=require('./package.json');

function configuration(env){
  const vps=env.PUBLIC_BASE_URL!==undefined;
  const port=Number(env.PORT||(vps?17001:17000));
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Cổng không hợp lệ');
  const prefix=vps?env.PUBLIC_BASE_URL:'http://127.0.0.1:'+port;
  if(vps&&!/^https:\/\/[a-z0-9.-]+\/[a-f0-9]{48}$/.test(prefix))
    throw Error('PUBLIC_BASE_URL cần HTTPS và một mã riêng dài 48 ký tự hex');
  const file=env.GOOSE_MANIFEST || path.join(__dirname,'manifest.txt');
  const bridge=!vps && (env.GOOSE_MANIFEST||fs.existsSync(file))?createBridge(readManifest(file)):null;
  const mode=vps?'vps':bridge?'mac':'local';
  const id=env.GOOSE_ADDON_ID || 'com.khacdai24.goosefilm.'+mode;
  if(!/^[A-Za-z0-9.-]{1,120}$/.test(id))throw Error('Mã addon không hợp lệ');
  const extended=env.VIETSTREAM!=='0' && !fs.existsSync(path.join(__dirname,'.vietstream-off'));
  return {port,origin:prefix,mode,id,bridge,extended};
}

function makeManifest({origin,mode,id,extended},genres,selected='movie,series'){
  const keys=new Set(selected.split(','));
  const catalogs=[];
  function add(type,id,name,search=true){
    const extra=search?[{name:'search'},{name:'skip'}]:[{name:'skip'}];
    catalogs.push({type,id,name:'Goose Film · '+name,extra});
  }
  if(keys.has('movie'))add('movie','kkphim-movie','Phim lẻ');
  if(keys.has('series')){
    add('series','kkphim-series','Phim bộ');
    if(extended)add('series',catalogId,'Hoạt hình 3D');
  }
  for(const key of keys)if(Object.hasOwn(genres,key))add('movie','genre-'+key,genres[key],false);
  return {id,version,name:mode==='mac'?'Goose Film · Mac':'Goose Film',
    description:extended?'Phim lẻ, phim bộ và hoạt hình 3D. Lọc đoạn chèn đã nhận diện và tìm phụ đề Việt.':'Phim lẻ và phim bộ. Lọc đoạn chèn đã nhận diện.',
    logo:origin+'/logo.svg',types:['movie','series'],catalogs,
    resources:['catalog',{name:'meta',types:['movie','series'],idPrefixes:['kkphim:','kk2:']},'stream','subtitles'],
    idPrefixes:['kkphim:','kk2:','tt','tmdb:','kitsu:'],behaviorHints:{configurable:true}};
}

function createServer(cfg,library=require('./library')){
  const {origin,mode,bridge,extended}=cfg;
  const gateway=express(),app=express();
  for(const server of [app,gateway]){
    server.disable('x-powered-by');
    server.disable('etag');
    server.enable('case sensitive routing');
  }
  const remote=mode==='vps';
  const preview=mode==='mac'?require('./preview').createPreview():{close(){},onPlaylist(){},health:()=>({available:false})};
  const mount=remote?new URL(origin).pathname:'/';
  gateway.use((req,res,next)=>{
    if(!remote && !['localhost','127.0.0.1'].includes(req.headers.host?.split(':')[0]?.toLowerCase()))return res.sendStatus(403);
    if(remote&&!req.url.startsWith(mount+'/'))return res.sendStatus(404);
    res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'X-Robots-Tag':'noindex, nofollow, noarchive','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: https:; connect-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    next();
  });
  app.enable('strict routing');
  gateway.use(mount,app);
  gateway.use((_req,res)=>res.sendStatus(404));
  gateway.use((err,_req,res,_next)=>res.sendStatus(err.status===413?413:400));
  app.use((req,res,next)=>{
    if(!req.path.startsWith('/session/')){
      res.set({'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers':'Range, Content-Type, Accept, X-Goose-Probe','Access-Control-Expose-Headers':'Content-Range, Content-Length'});
      if(req.method==='OPTIONS')return res.sendStatus(204);
    }
    next();
  });
  const phone=remote?mountPhone(app,origin):null;
  let failures=0;
  const local=mountHls(app,origin,undefined,mode==='mac'?preview:null,{
    verify,stats:r=>combined.stats(r),onFailure:()=>failures++
  });
  const {catalog,meta,detail,seriesData,genres}=library;
  async function direct(args){
    if(!valid(args.type,args.id)||args.id.startsWith('kitsu:'))return {streams:[]};
    const result=await library.primary(args).catch(()=>null);
    return {streams:(result?.streams||[]).filter(s=>{
      try{return checkedUrl(s.url).pathname.endsWith('.m3u8')}catch{return false}
    }).slice(0,12)};
  }
  if(remote)app.get('/direct/stream/:type/:id.json',async(req,res)=>{
    const {streams}=await direct(req.params);
    res.json({streams:streams.map(s=>({...s,name:'Goose Film · Gốc\n'+s.name}))});
  });
  async function first(args){
    const {streams}=await direct(args);
    return {streams:await Promise.all(streams.map(local))};
  }
  const combined=createCombined({app,origin,preview,local,detail,seriesData,enabled:extended,phone,
    primary:args=>bridge?bridge.stream(args,local,first):first(args)});
  const list=bridge?bridge.wrap('catalog',catalog):catalog;
  const details=bridge?bridge.wrap('meta',meta):meta;
  const router=stremioRouter(makeManifest(cfg,genres),{
    catalog:args=>combined.catalog(args,list),
    meta:args=>combined.meta(args,details),
    stream:args=>combined.resolve(args),
    subtitles:args=>combined.subtitles(args)
  });
  const assets=path.join(__dirname,'public');
  const asset=file=>(_req,res)=>res.sendFile(file,{root:assets,cacheControl:false});
  for(const file of ['configure.js','logo.svg','watch.js','filter.js']){
    if(fs.existsSync(path.join(assets,file)))app.get('/'+file,asset(file));
  }
  app.get('/configure/',(_req,res)=>res.redirect(origin+'/configure'));
  app.get('/configure',asset('configure.html'));
  if(remote)app.get('/watch',asset('watch.html'));
  app.get('/options.json',(_req,res)=>res.json({genres,extended,mode}));
  app.get('/health',(_req,res)=>res.json({version,mode,...bridge?.health(),preview:preview.health(),
    combined:combined.health(),phone:phone?.stats(),unavailable:failures}));
  app.get('/config/:selected/manifest.json',(req,res)=>{
    const custom=makeManifest(cfg,genres,req.params.selected);
    if(!custom.catalogs.length)return res.sendStatus(400);
    res.json(custom);
  });
  app.get('/config/:selected/configure',(req,res)=>res.redirect(origin+'/configure?selected='+encodeURIComponent(req.params.selected)));
  app.get('/',(_req,res)=>res.redirect(origin+'/configure'));
  app.use('/config/:selected',router);
  app.use('/',router);
  return gateway;
}
if(require.main===module){
  const cfg=configuration(process.env);
  createServer(cfg).listen(cfg.port,'127.0.0.1',()=>console.log('Goose Film '+version+' · '+cfg.mode+' · port '+cfg.port));
}
module.exports={createServer,configuration,makeManifest};
