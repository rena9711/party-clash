const {randomUUID}=require('node:crypto');
const {clean}=require('./public/room-chat-core');

function createRoomChat(){
 const rooms=new WeakMap();
 function state(room){
  if(!rooms.has(room))rooms.set(room,{messages:[],authors:new Map(),last:new Map(),sequence:0});
  return rooms.get(room);
 }
 function author(data,identity){
  if(!data.authors.has(identity))data.authors.set(identity,randomUUID());
  return data.authors.get(identity);
 }
 function snapshot(room,players){
  const data=state(room);
  return {messages:data.messages,authors:players.map(p=>({playerId:p.id,author:author(data,p.session||p.id),name:p.name}))};
 }
 function send(room,player,input,now=Date.now()){
  const kind=input?.kind,text=clean(kind,input?.text);
  if(!text)return {error:'请输入 1–60 个字符，或选择可用的表情。'};
  const data=state(room),id=author(data,player.session||player.id);
  if(now-(data.last.get(id)??-Infinity)<1000)return {error:'请间隔至少 1 秒再发送。'};
  data.last.set(id,now);
  const message={id:++data.sequence,author:id,name:player.name,kind,text,at:now};
  data.messages.push(message);
  if(data.messages.length>50)data.messages.shift();
  return {message};
 }
 return {snapshot,send};
}
module.exports={createRoomChat};
