'use strict';
const {partial}=require('./preview');
const {checkedUrl}=require('./hls');

const {firstVideoTime,verify:verifyRun}=require('./public/filter');
const samples=new Map();
async function sample(url,signal){
  checkedUrl(url);
  const old=samples.get(url);
  if(old && old.until>Date.now())return old.ms;
  const ms=firstVideoTime(await partial(url,8192,signal));
  if(ms!==null){
    while(samples.size>=400)samples.delete(samples.keys().next().value);
    samples.set(url,{ms,until:Date.now()+1200000});
  }
  return ms;
}
const verify=(group,signal,read=sample)=>verifyRun(group,signal,read);
module.exports={firstVideoTime,verify,sample};
