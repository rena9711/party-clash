(function(){
 let view,key, lastCelebration;
 function enter({room,myId,socket,root}){
  if(!room.gomoku){root.textContent='正在同步棋局…';return}
  const round=room.code+'-'+room.round;
  if(!view||!view.node.isConnected||key!==round){
   leave();key=round;
   root.replaceChildren();
   view=GomokuView.create(root,{
    move(cell){return socket.timeout(3000).emitWithAck('gomoku-move',{round:room.round,moves:view.moves,cell})},
    resign(){socket.emit('gomoku-resign',{round:room.round})}
   });
  }
  view.moves=room.gomoku.moves;
  view.update(room.gomoku,{labels:room.gomoku.players.map(id=>room.players.find(p=>p.id===id)?.name||'玩家'),
   playerId:myId,celebrate:lastCelebration!==round});
  if(room.gomoku.result?.winner)lastCelebration=round;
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
 function leave(){view?.dispose();view=null;key=null}
 window.GomokuRoom={enter,selection,leave};
})();
