(function (root, factory) {
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.Gomoku=factory();
})(globalThis,()=>{
  const size=15, turnMs=20000;
  const directions=[[1,0],[0,1],[1,1],[1,-1]];
  const inside=(x,y)=>x>=0&&y>=0&&x<size&&y<size;
  function line(board,cell,color){
    const x=cell%size,y=Math.floor(cell/size);
    for(const [dx,dy] of directions){
      const cells=[cell];
      for(const sign of [-1,1]){
        let a=x+dx*sign,b=y+dy*sign;
        while(inside(a,b)&&board[b*size+a]===color){
          if(sign<0)cells.unshift(b*size+a);else cells.push(b*size+a);
          a+=dx*sign;b+=dy*sign;
        }
      }
      if(cells.length>=5)return cells;
    }
    return [];
  }
  function create(players,startsAt){
    return {players:[...players],board:Array(size*size).fill(0),startsAt,deadline:startsAt+turnMs,turn:1,
      moves:0,last:null,line:[],result:null};
  }
  function finish(game,winner,reason){game.result={winner,reason};return true}
  function tick(game,now){
    return !game.result&&now>=game.deadline&&finish(game,3-game.turn,'timeout');
  }
  function move(game,id,cell,now){
    if(game.result||now<game.startsAt||now>=game.deadline||game.players[game.turn-1]!==id||
        !Number.isInteger(cell)||cell<0||cell>=game.board.length||game.board[cell])return false;
    game.board[cell]=game.turn;
    game.last=cell;
    game.moves++;
    game.line=line(game.board,cell,game.turn);
    if(game.line.length)return finish(game,game.turn,'line');
    if(game.moves===game.board.length)return finish(game,0,'draw');
    game.turn=3-game.turn;
    game.deadline=now+turnMs;
    return true;
  }
  function resign(game,id,now){
    const index=game.players.indexOf(id);
    return !game.result&&index>=0&&now>=game.startsAt&&now<game.deadline&&finish(game,2-index,'resign');
  }
  function choose(board,color,difficulty,random=Math.random){
    const empty=board.flatMap((v,i)=>v?[]:[i]);
    if(!empty.length)return null;
    if(!board.some(Boolean))return 112;
    const opponent=3-color;
    function score(cell,side){
      const x=cell%size,y=Math.floor(cell/size);
      let value=0;
      for(const [dx,dy] of directions){
        let count=1,open=0;
        for(const sign of [-1,1]){
          let a=x+dx*sign,b=y+dy*sign;
          while(inside(a,b)&&board[b*size+a]===side){count++;a+=dx*sign;b+=dy*sign;}
          if(inside(a,b)&&!board[b*size+a])open++;
        }
        if(count>=5)return 100000;
        if(open)value+=Math.pow(5,count)*open*open;
      }
      return value;
    }
    const win=empty.find(cell=>score(cell,color)>=100000);
    if(win!==undefined)return win;
    if(difficulty!=='easy'){
      const block=empty.find(cell=>score(cell,opponent)>=100000);
      if(block!==undefined)return block;
    }
    const ranked=empty.map(cell=>({cell,value:score(cell,color)+(difficulty==='hard'?1.1:.55)*score(cell,opponent)
      -(.1*(Math.abs(cell%size-7)+Math.abs(Math.floor(cell/size)-7)))})).sort((a,b)=>b.value-a.value);
    return ranked[Math.floor(random()*Math.min(ranked.length,difficulty==='easy'?16:difficulty==='normal'?4:1))].cell;
  }
  return {size,turnMs,line,create,tick,move,resign,choose};
});
