(function(){
 const setup=document.getElementById('setup'),button=document.getElementById('start');
 document.getElementById('guide').innerHTML=GomokuView.guide();
 let game, view, ai, humanBlack;
 function update(){
  view.update(game,{labels:game.players.map(p=>p==='human'?'你':'电脑'),playerId:'human',computer:true});
  if(game.result){
   clearTimeout(ai);
   setup.hidden=false;button.textContent='再来一局';
  }else if(game.players[game.turn-1]==='computer'){
   ai=setTimeout(()=>{
    Gomoku.move(game,'computer',Gomoku.choose(game.board,game.turn,document.getElementById('difficulty').value));
    update();
   },260);
  }
 }
 button.onclick=()=>{
  view?.dispose();clearTimeout(ai);
  humanBlack=humanBlack===undefined?Math.random()<.5:!humanBlack;
  game=Gomoku.create(humanBlack?['human','computer']:['computer','human']);
  setup.hidden=true;
  view=GomokuView.create(document.getElementById('board'),{
   move(cell){if(Gomoku.move(game,'human',cell))update()},
   resign(){if(Gomoku.resign(game,'human'))update()}
  });
  update();
 };
})();
