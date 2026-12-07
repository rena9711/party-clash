const {test}=require('node:test');
const assert=require('node:assert/strict');
const {clean}=require('../public/room-chat-core');
const {createRoomChat}=require('../room-chat');

test('rejects markup and excess Unicode, filters known abusive terms, and validates presets',()=>{
 assert.equal(clean('text',' <img src=x> '),null);
 assert.equal(clean('text','＜script＞'),null);
 assert.equal(clean('text','😂'.repeat(61)),null);
 assert.equal(clean('text','😂'.repeat(60)),'😂'.repeat(60));
 assert.equal(clean('text','Hi 傻逼！'),'Hi ＊＊!');
 assert.equal(clean('emoji','🤝'),'🤝');
 assert.equal(clean('emoji','fake'),null);
 assert.equal(clean('quick','😏 你确定？'),'😏 你确定？');
});
test('rate limit survives reconnect and history is isolated and capped at 50',()=>{
 const service=createRoomChat(),room={},other={};
 const player={id:'socket',session:'stable',name:'对手'};
 const original=service.send(room,player,{kind:'emoji',text:'🔥'},1000).message;
 player.id='replacement';
 assert.ok(service.send(room,player,{kind:'text',text:'hello'},1999).error);
 for(let i=0;i<53;i++)assert.equal(service.send(room,player,{kind:'text',text:'hello'},2000+i*1000).message.author,original.author);
 const history=service.snapshot(room,[player]);
 assert.equal(history.messages.length,50);
 assert.equal(history.authors[0].playerId,'replacement');
 assert.equal(history.authors[0].author,original.author);
 assert.equal(service.snapshot(other,[]).messages.length,0);
});
