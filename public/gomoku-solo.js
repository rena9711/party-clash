(function(){
 const setup=document.getElementById('setup'),button=document.getElementById('start');
 document.getElementById('guide').innerHTML=GomokuView.guide();
 let game,view,ai,humanBlack,chat,finishTimer,sequence=0;
 function showResult(){setup.hidden=false;button.textContent='再来一局'}
 function update(){
  view.update(game,{labels:game.players.map(p=>p==='human'?'你':'电脑'),playerId:'human',computer:true,celebrate:game.result?.reason!=='resign'});
  if(game.result){
   clearTimeout(ai);
   if(game.result.reason==='resign'){
    const start=performance.now()+80;
    const lines=PartyChatRules.surrender;
    view.surrenderAnimation({start,end:start+2400,line:lines[Math.floor(Math.random()*lines.length)]},humanBlack?'🦊':'🐰');
    finishTimer=setTimeout(showResult,2480);
   }else showResult();
  }else if(game.players[game.turn-1]==='computer'){
   ai=setTimeout(()=>{
    Gomoku.move(game,'computer',Gomoku.choose(game.board,game.turn,document.getElementById('difficulty').value));
    update();
   },260);
  }
 }
 button.onclick=()=>{
  chat?.dispose();view?.dispose();clearTimeout(ai);clearTimeout(finishTimer);
  humanBlack=humanBlack===undefined?Math.random()<.5:!humanBlack;
  game=Gomoku.create(humanBlack?['human','computer']:['computer','human']);
  setup.hidden=true;
  view=GomokuView.create(document.getElementById('board'),{
   move(cell){if(Gomoku.move(game,'human',cell))update()},
   resign(){if(Gomoku.resign(game,'human'))update()}
  });
  chat=PartyChatView.create({
   send(input){
    const text=PartyChatRules.clean(input.kind,input.text);
    if(!text)return {error:'请输入 1–60 个字符。'};
    chat.receive({id:++sequence,author:'human',name:'你',kind:input.kind,text,at:Date.now()});
    chat.receive({id:++sequence,author:'computer',name:'电脑',kind:'quick',text:'🤝 下局再战',at:Date.now()});
    return {ok:true};
   },
   onReaction(message,duration){return view.react(message,duration,game.players.indexOf(message.author))}
  });
  view.node.append(chat.node);
  update();
 };
})();
