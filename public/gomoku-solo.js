(function(){
 const setup=document.getElementById('setup'),button=document.getElementById('start');
 document.getElementById('guide').innerHTML=GomokuView.guide();
 let game, view, timer, ai, humanBlack;
 const time=()=>performance.now();
 function update(){
  view.update(game,{labels:game.players.map(p=>p==='human'?'你':'电脑'),playerId:'human',computer:true,now:time});
  if(game.result){
   clearInterval(timer);clearTimeout(ai);
   setup.hidden=false;button.textContent='再来一局';
  }else if(game.players[game.turn-1]==='computer'){
   ai=setTimeout(()=>{
    const now=time();
    if(!Gomoku.tick(game,now))Gomoku.move(game,'computer',Gomoku.choose(game.board,game.turn,document.getElementById('difficulty').value),now);
    update();
   },260);
  }
 }
 button.onclick=()=>{
  view?.dispose();clearInterval(timer);clearTimeout(ai);
  humanBlack=humanBlack===undefined?Math.random()<.5:!humanBlack;
  game=Gomoku.create(humanBlack?['human','computer']:['computer','human'],time());
  setup.hidden=true;
  view=GomokuView.create(document.getElementById('board'),{
   move(cell){if(Gomoku.move(game,'human',cell,time()))update()},
   resign(){if(Gomoku.resign(game,'human',time()))update()}
  });
  timer=setInterval(()=>{if(Gomoku.tick(game,time()))update()},100);
  update();
 };
})();
