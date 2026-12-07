(function(){
 let view,key,lastCelebration,chat,chatCode,chatSocket,listener,chatPlayers,clockOffset=0;
 let authors=new Map();
 function attachChat(room,socket){
  if(chatCode!==room.code){
   leaveChat();
   chatCode=room.code;chatSocket=socket;
   chat=PartyChatView.create({
    clock:()=>performance.now()+clockOffset,
    send:input=>socket.timeout(3500).emitWithAck('room-chat-send',{...input,code:room.code}),
    onReaction(message,duration){
     return view?.react(message,duration,view.players.findIndex(id=>authors.get(id)===message.author));
    }
   });
   listener=event=>{if(event.code===chatCode)chat.receive(event.message)};
   socket.on('room-chat-message',listener);
  }
  if(chat.node.parentNode!==view.node)view.node.append(chat.node);
  const signature=room.players.map(p=>p.id).join(',');
  if(signature!==chatPlayers){
   chatPlayers=signature;
   const session=chat;
   socket.timeout(3500).emitWithAck('room-chat-history',{code:room.code}).then(data=>{
    if(chat!==session||data.error)return;
    authors=new Map(data.authors.map(p=>[p.playerId,p.author]));
    chat.history(data.messages,data.authors);
   }).catch(()=>{if(chat===session)chatPlayers=null});
  }
 }
 function leaveChat(){
  if(listener)chatSocket.off('room-chat-message',listener);
  chat?.dispose();chat=null;chatCode=null;chatPlayers=null;listener=null;authors=new Map();
 }
 function enter({room,myId,socket,root}){
  if(!room.gomoku){root.textContent='正在同步棋局…';return}
  const round=room.code+'-'+room.round;
  if(!view||!view.node.isConnected||key!==round){
   view?.dispose();key=round;
   root.replaceChildren();
   view=GomokuView.create(root,{
    move(cell){return socket.timeout(3000).emitWithAck('gomoku-move',{round:room.round,moves:view.moves,cell})},
    resign(){socket.emit('gomoku-resign',{round:room.round})}
   });
  }
  clockOffset=room.serverNow-performance.now();
  view.moves=room.gomoku.moves;
  view.players=room.gomoku.players;
  const avatars=view.players.map((id,i)=>{
   const animal=room.players.find(p=>p.id===id)?.character;
   return window.PartyIdentity?.animals.find(a=>a[0]===animal)?.[1]||(i?'🐰':'🦊');
  });
  const effect=room.gomokuSurrender;
  if(effect&&room.phase==='playing'){
   const offset=performance.now()-room.serverNow;
   view.surrenderAnimation({...effect,start:effect.start+offset,end:effect.end+offset},avatars[room.gomoku.result.winner===1?1:0]);
  }
  view.update(room.gomoku,{labels:room.gomoku.players.map(id=>room.players.find(p=>p.id===id)?.name||'玩家'),
   playerId:myId,avatars,celebrate:lastCelebration!==round&&(!effect||room.phase==='results')});
  if(room.phase==='results'&&room.gomoku.result?.winner)lastCelebration=round;
  attachChat(room,socket);
 }
 function selection(room,host,socket,anchor){
  if(!host||room.selectedGame!=='gomoku'||!anchor)return;
  const players=room.players.filter(p=>p.online!==false);
  if(players.length<=2)return;
  const box=document.createElement('div');
  box.className='gomoku-select';
  const menus=[0,1].map(i=>{
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent='对战玩家 '+(i+1);label.append(select);box.append(label);
   select.add(new Option('请选择',''));
   for(const p of players)select.add(new Option(p.name,p.id));
   select.value=room.gomokuSelection[i]||'';
   return select;
  });
  for(const select of menus)select.onchange=()=>{
   const [a,b]=menus.map(menu=>menu.value);
   anchor.disabled=!a||!b||a===b;
   if(!anchor.disabled)socket.emit('gomoku-select',[a,b]);
  };
  anchor.before(box);
 }
 function leave(keepRoom){view?.dispose();view=null;key=null;if(chatCode!==keepRoom)leaveChat()}
 window.GomokuRoom={enter,selection,leave};
})();
