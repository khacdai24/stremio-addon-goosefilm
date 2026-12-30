'use strict';
const express=require('express');

// Stremio transports extras as a final path segment, including escaped & and /.
// Split before decoding so a title containing separators stays one search term.
function extras(url){
  const last=url.split('?')[0].split('/').pop().slice(0,-5);
  const params=new URLSearchParams(last);
  const out={};
  for(const key of ['search','skip','genre'])if(params.has(key))out[key]=params.get(key).slice(0,500);
  return out;
}

function stremioRouter(manifest,handlers){
  const router=express.Router({caseSensitive:true});
  router.get('/manifest.json',(_req,res)=>res.json(manifest));
  const empty={catalog:{metas:[]},meta:{meta:null},stream:{streams:[]},subtitles:{subtitles:[]}};
  for(const resource of Object.keys(empty)){
    const root='/'+resource+'/:type/:id';
    router.get([root+'.json',root+'/:extra.json'],async(req,res)=>{
      const {type,id,extra}=req.params;
      if(!manifest.types.includes(type)||id.length>512||/[\\/?#]/.test(id)||extra?.length>4096)
        return res.status(400).json(empty[resource]);
      const args={type,id,extra:extra===undefined?{}:extras(req.url)};
      try{
        const data=await handlers[resource](args);
        return res.json(data||empty[resource]);
      }catch{
        // Neither the private path nor provider errors belong in responses or logs.
        return res.json(empty[resource]);
      }
    });
  }
  return router;
}
module.exports={stremioRouter,extras};
