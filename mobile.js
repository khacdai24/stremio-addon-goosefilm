'use strict';
const express=require('express');
const {randomUUID}=require('node:crypto');
const {checkedUrl,filterVod}=require('./hls');

const ttl=6*60*60*1000;
function sanitize(text,source){
  if(typeof text!=='string'||text.length>1300000 || /[\0\r]/.test(text))return;
  const original=checkedUrl(source);
  const directory=new URL('.',original).href;
  const safe=filterVod(text,source,true);
  if(!safe || safe.text!==text || safe.removed || !text.includes('#EXTINF:'))return;
  const lines=text.split('\n');
  // The phone may only return film segments below its issued playlist.
  // No supplied URL is ever fetched on the VPS.
  if(lines.length>65000)return;
  for(const line of lines){
    if(!line)continue;
    if(line.startsWith('#')){
      if(line.startsWith('#EXTINF:')&&!/^#EXTINF:\d{1,3}(\.\d{1,9})?,$/.test(line))return;
      continue;
    }
    if(!line.startsWith(directory)||checkedUrl(line).href!==line || /%2f|%5c/i.test(line))return;
  }
  return text;
}
function mountPhone(app,origin){
  const sessions=new Map(),prepared=new Map();
  let count=0;
  const cleanup=()=>{
    const now=Date.now();
    for(const [id,s] of sessions)if(now>=s.end)sessions.delete(id);
    for(const [id,s] of prepared)if(now>=s.end)prepared.delete(id);
  };
  setInterval(cleanup,300000).unref();
  function add(s,play){
    cleanup();
    const id=randomUUID();
    while(sessions.size>=180)sessions.delete(sessions.keys().next().value);
    const name=s.name.split('\n').slice(1).join(' ')||'Goose Film';
    const url=checkedUrl(s.url).href;
    const subtitle=s.subtitles?.[0]?.url;
    sessions.set(id,{info:{name,title:s.title,url,subtitle},play,end:Date.now()+ttl});
    return {name:'Goose Film · Lọc trên iPhone',title:s.title+'\nMở trình phát Safari',externalUrl:origin+'/watch#'+id};
  }
  function get(id){
    const s=sessions.get(id);
    return s?.end>Date.now()?s:null;
  }
  function known(url){
    const x=prepared.get(url);
    return x?.end>Date.now()?origin+'/ready/'+x.key+'.m3u8':null;
  }
  app.get('/session/:id.json',(req,res)=>{
    const s=get(req.params.id);
    if(!s)return res.sendStatus(404);
    res.json(s.info);
  });
  app.post('/session/:id.json',(req,res,next)=>{
    if(!get(req.params.id))return res.sendStatus(404);
    if(req.get('origin')!==new URL(origin).origin || req.get('x-goose-player')!=='1'||!req.is('application/json'))return res.sendStatus(403);
    next();
  },express.json({limit:1500000,inflate:false}),(req,res)=>{
    const s=get(req.params.id);
    if(!s)return res.sendStatus(404);
    let text;
    try{text=sanitize(req.body?.text,s.info.url);}catch{}
    if(!text)return res.sendStatus(422);
    const url=s.info.url;
    cleanup();
    const key=prepared.get(url)?.key||randomUUID();
    prepared.delete(url);
    while(prepared.size>=32)prepared.delete(prepared.keys().next().value);
    prepared.set(url,{key,text,play:s.play,end:Date.now()+ttl});
    count++;
    res.json({url:known(url)});
  });
  app.get('/ready/:id.m3u8',(req,res)=>{
    const x=Array.from(prepared.values()).find(x=>x.key===req.params.id && x.end>Date.now());
    if(!x)return res.sendStatus(404);
    res.type('application/vnd.apple.mpegurl').send(x.text);
    if(req.method==='GET'&&req.get('x-goose-probe')!=='1')x.play();
  });
  function active(url){return get(url.split('#').pop());}
  function changed(url,streams){
    const info=active(url)?.info;
    const ready=info && known(info.url);
    return ready && !streams.some(s=>s.url===ready);
  }
  return {add,known,active,changed,stats:()=>({prepared:count,cached:prepared.size})};
}
module.exports={sanitize,mountPhone};
