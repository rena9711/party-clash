(function(){
 const edge=20, step=24, extent=376;
 const at=i=>[edge+i%15*step,edge+Math.floor(i/15)*step];
 function guide(){
  return '<div class="gomoku-guide">'+[[1,0,'横向'],[0,1,'纵向'],[1,1,'斜向']].map(([dx,dy,label])=>{
   let grid='',stones='';
   for(let i=0;i<5;i++){
    const p=10+i*10;
    grid+='<path d="M'+p+' 10v40 M10 '+p+'h40"/>';
    stones+='<circle cx="'+(dx?p:30)+'" cy="'+(dy?p:30)+'" r="3.7"/>';
   }
   return '<figure><svg viewBox="0 0 60 60" aria-label="'+label+'"><g stroke="#B895C9">'+grid+'</g><g fill="#ff92d0">'+stones+'</g></svg><figcaption>'+label+'</figcaption></figure>';
  }).join('')+'</div><p>轮流落子 · 五子连线 · 率先获胜</p>';
 }
 function create(root,{move,resign}){
  const panel=document.createElement('section');
  panel.className='gomoku';
  const card=(icon,color)=>'<article><span aria-hidden="true">'+icon+'</span><div><strong></strong><small>'+color+'</small></div><b></b></article>';
  panel.innerHTML='<header><h2>⚫⚪ 五子棋</h2><span class="gomoku-mode"></span></header><div class="gomoku-players">'+card('🦊','⚫ 黑棋')+card('🐰','⚪ 白棋')+'</div><p role="status" class="gomoku-status"></p><canvas aria-label="15×15 五子棋棋盘" tabindex="0"></canvas><div class="gomoku-actions"><button type="button" data-resign>认输</button><button type="button" data-pc-sound>音效</button></div>';
  root.append(panel);
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const cards=[...panel.querySelectorAll('article')], status=panel.querySelector('[role=status]'), surrender=panel.querySelector('[data-resign]');
  const scale=Math.min(2,devicePixelRatio||1), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.width=canvas.height=extent*scale;ctx.scale(scale,scale);
  let state,previousMoves,names,me,clock,frame,lastSecond=-1,animation=-Infinity,keyCell=112,keyboard=false;
  function draw(now=performance.now()){
   ctx.fillStyle='#695475';ctx.fillRect(0,0,extent,extent);ctx.strokeStyle='#B895C9';ctx.lineWidth=1;
   ctx.beginPath();
   for(let i=0;i<15;i++){
    const p=edge+i*step;
    ctx.moveTo(p,edge);ctx.lineTo(p,extent-edge);ctx.moveTo(edge,p);ctx.lineTo(extent-edge,p);
   }
   ctx.stroke();
   state?.board.forEach((color,i)=>{
    if(!color)return;
    const [x,y]=at(i), progress=Math.min(1,(now-animation)/155);
    const r=i===state.last&&!reduced?9.8*(.65+.35*progress):9.8;
    const gradient=ctx.createRadialGradient(x-3,y-4,1,x,y,12);
    gradient.addColorStop(0,color===1?'#49454f':'#fff');gradient.addColorStop(1,color===1?'#0b0910':'#b7a6c1');
    ctx.save();ctx.shadowColor='#26152d';ctx.shadowOffsetY=2;ctx.shadowBlur=3;
    ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.restore();
    ctx.strokeStyle=color===1?'#9986a5':'#fff4ff';ctx.stroke();
    if(i===state.last){ctx.fillStyle='#ff79bf';ctx.beginPath();ctx.arc(x,y,2.8,0,7);ctx.fill();}
   });
   if(state?.line?.length){
    ctx.save();ctx.shadowColor='#ffcc42';ctx.shadowBlur=13;ctx.strokeStyle='#ffe388';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(...at(state.line[0]));ctx.lineTo(...at(state.line.at(-1)));ctx.stroke();ctx.restore();
   }
   if(keyboard){
    const [x,y]=at(keyCell);ctx.strokeStyle='#ffacd8';ctx.lineWidth=2;ctx.strokeRect(x-10,y-10,20,20);
   }
   if(!reduced&&now-animation<155)frame=requestAnimationFrame(draw);
  }
  function play(cell){
   if(state&&!state.result&&state.players[state.turn-1]===me&&!state.board[cell]&&clock()>=state.startsAt&&clock()<state.deadline)move(cell);
  }
  canvas.onclick=event=>{
   const box=canvas.getBoundingClientRect();
   const x=(event.clientX-box.left)*extent/box.width-edge,y=(event.clientY-box.top)*extent/box.height-edge;
   const col=Math.round(x/step),row=Math.round(y/step);
   if(col>=0&&col<15&&row>=0&&row<15&&Math.abs(x-col*step)<=step*.45&&Math.abs(y-row*step)<=step*.45)play(row*15+col);
  };
  canvas.onkeydown=event=>{
   const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
   const shift=shifts[event.key];
   if(!shift&&!['Enter',' '].includes(event.key))return;
   event.preventDefault();keyboard=true;
   if(shift){
    const col=Math.max(0,Math.min(14,keyCell%15+shift[0]));
    const row=Math.max(0,Math.min(14,Math.floor(keyCell/15)+shift[1]));
    keyCell=row*15+col;cancelAnimationFrame(frame);draw();
   }else play(keyCell);
  };
  canvas.onblur=()=>{keyboard=false;cancelAnimationFrame(frame);draw()};
  surrender.onclick=()=>{if(confirm('确认认输？'))resign()};
  function refresh(){
   if(!state)return;
   const now=clock(), waiting=now<state.startsAt, participant=state.players.includes(me);
   const seconds=Math.max(0,Math.ceil((state.deadline-now)/1000));
   cards.forEach((card,i)=>{
    const active=!state.result&&state.turn===i+1;
    card.classList.toggle('active',active);
    card.querySelector('b').textContent=active?(waiting?20:seconds):'—';
   });
   surrender.hidden=!participant||!!state.result;surrender.disabled=waiting;
   let text;
   if(state.result){
    const {winner,reason}=state.result;
    text=winner?names[winner-1]+'获胜 · '+{line:'五子连线',timeout:'超时',resign:'认输'}[reason]:'平局 · 棋盘已满';
   }else{
    text=waiting?'准备开始 · '+Math.ceil((state.startsAt-now)/1000)+' 秒':
     (participant?(state.players[state.turn-1]===me?'轮到你落子':'等待对手落子'):'实时观战')+' · '+(state.turn===1?'黑棋':'白棋');
    if(!waiting&&seconds<=5&&seconds>0&&seconds!==lastSecond)window.PartySound?.play('gomoku-clock');
   }
   if(status.textContent!==text)status.textContent=text;
   lastSecond=seconds;
  }
  const timer=setInterval(refresh,100);
  return {node:panel,update(next,{labels,playerId,computer=false,now,celebrate=true}){
   if(previousMoves!==undefined&&next.moves>previousMoves){animation=performance.now();window.PartySound?.play('gomoku-stone')}
   state=next;previousMoves=next.moves;names=labels;me=playerId;clock=now;
   panel.querySelector('.gomoku-mode').textContent=computer?'电脑对战':'双人对战';
   cards.forEach((card,i)=>{card.querySelector('strong').textContent=names[i]});
   if(celebrate&&next.result?.winner&&!panel.classList.contains('complete')){
    panel.classList.add('complete');window.PartySound?.play('finish');
   }
   refresh();cancelAnimationFrame(frame);draw();
  },dispose(){clearInterval(timer);cancelAnimationFrame(frame);panel.remove()}};
 }
 window.GomokuView={guide,create};
})();
