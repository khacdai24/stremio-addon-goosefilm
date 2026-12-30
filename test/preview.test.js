'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter,once}=require('node:events');
const {PassThrough}=require('node:stream');
const {timeline,createPreview}=require('../preview');
const {mountHls}=require('../hls');
const express=require('express');
const base='https://a.kvp1226.com/video/';
const fragment=(duration,name)=>'#EXTINF:'+duration+',\n'+base+name+'.ts\n';
const ad=['#EXT-X-DISCONTINUITY',...[5.833,2.733,4.167,4.7,4.7,2,5.2,3.367,2].map((d,i)=>
  '#EXTINF:'+d+',\n/v9/d3b54219ece57fa7c8af6d2076384ce0/segment_000'+(i+1)+'.ts'),'#EXT-X-DISCONTINUITY'].join('\n')+'\n';
const first=fragment(2.118,'first'),last=fragment(1.007,'last');
const vod='#EXTM3U\n'+first+last+'#EXT-X-ENDLIST\n';
const req={method:'GET',get:key=>key==='user-agent'?'Lavf/61.7.100':null};
function harness(load){
  const children=[];
  const run=()=>{
    const p=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null,packets:[]});
    p.stdin.on('data',d=>p.packets.push(JSON.parse(d)));
    p.ask=(seq,index)=>p.stdout.write(JSON.stringify({seq,index})+'\n');
    p.kill=()=>{p.exitCode=0;p.stdout.end();p.emit('exit');};
    children.push(p);
    return p;
  };
  return {children,preview:createPreview({helper:__filename,load,run,decoder:true})};
}
test('exact cumulative milliseconds and validation',()=>{
  assert.deepEqual(timeline(vod).map(s=>s.end),[2118,3125]);
  assert.deepEqual(timeline(vod.replace('2.118','0')),[]);
  assert.throws(()=>timeline(vod.replace('a.kvp1226.com','example.invalid')));
  assert.deepEqual(timeline(vod.replace('first.ts','first.exe')),[]);
});
test('only player fetches start a helper and seeking does not restart it',()=>{
  const {children,preview}=harness();
  preview.onPlaylist({...req,method:'HEAD'},'initial',vod);
  preview.onPlaylist({...req,get:()=> 'curl/8'},'initial',vod);
  assert.equal(children.length,0);
  preview.onPlaylist(req,'first',vod);
  preview.onPlaylist(req,'first',vod);
  assert.equal(children.length,1);
  assert.deepEqual(children[0].packets,[{ends:[2118,3125]}]);
  preview.onPlaylist(req,'second',vod);
  assert.equal(children[0].exitCode,0);
  assert.equal(children.length,2);
  preview.close();
  assert.equal(preview.health().active,false);
});
test('rapid changes discard late results and reuse current video frames',async()=>{
  let release,signal0,loads=0;
  const {children,preview}=harness(async(url,signal)=>{
    loads++;
    if(url.endsWith('/first.ts')){signal0=signal; await new Promise(r=>release=r);}
    return Buffer.from(url.endsWith('/last.ts')?'new':'old');
  });
  preview.onPlaylist(req,'one',vod);
  const p=children[0];
  p.ask(1,0);p.ask(2,-1);p.ask(3,1);
  assert(signal0.aborted);release();
  await new Promise(setImmediate);
  p.ask(4,1);
  await new Promise(setImmediate);
  assert.deepEqual(p.packets.slice(1),[3,4].map(seq=>({seq,image:Buffer.from('new').toString('base64')})));
  assert.equal(loads,2);
  assert.equal(preview.health().cached,1);
  preview.close();
});
test('frame errors have no effect on playback or later hovers',async()=>{
  const {children,preview}=harness(async url=>{if(url.endsWith('/first.ts'))throw Error();return Buffer.from('ok');});
  preview.onPlaylist(req,'one',vod);
  const p=children[0]; p.ask(1,0);await new Promise(setImmediate);
  p.ask(2,1);await new Promise(setImmediate);
  assert.equal(p.packets[1].image,'');
  assert(p.packets[2].image);
  assert.equal(preview.health().failed,1);
  preview.close();
});
test('HTTP route passes the exact playlist after removal to the preview',async t=>{
  const app=express(),server=app.listen(0,'127.0.0.1');
  await once(server,'listening'); t.after(()=>server.close());
  const {children,preview}=harness();
  const local=mountHls(app,'http://127.0.0.1:'+server.address().port,async()=>vod.replace(first,first+ad),preview);
  const s=await local({url:base+'index.m3u8',name:'test'});
  assert.equal(children.length,0);
  const headers={'User-Agent':'Lavf/61.7.100'};
  const res=await fetch(s.url,{headers});
  assert.equal(await res.text(),vod);
  assert.deepEqual(children[0].packets,[{ends:[2118,3125]}]);
  preview.close();
});
