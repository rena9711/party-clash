(function(){
 const edge=20, step=24, extent=376, stoneRadius=11.25;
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
  const card=(icon,color)=>'<article><span class="gomoku-avatar" aria-hidden="true">'+icon+'</span><div><strong></strong><small>'+color+'</small></div></article>';
  panel.innerHTML='<header><h2>⚫⚪ 五子棋</h2><span class="gomoku-mode"></span></header><div class="gomoku-players">'+card('🦊','⚫ 黑棋')+card('🐰','⚪ 白棋')+'</div><p role="status" class="gomoku-status"></p><div class="gomoku-stage"><canvas aria-label="15×15 五子棋棋盘" tabindex="0"></canvas><div class="gomoku-surrender" role="status" hidden></div></div><div class="gomoku-actions"><button type="button" data-resign>认输</button><button type="button" data-pc-sound>音效</button></div>';
  root.append(panel);
  const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
  const cards=[...panel.querySelectorAll('article')], status=panel.querySelector('[role=status]'), surrender=panel.querySelector('[data-resign]');
  const scene=panel.querySelector('.gomoku-surrender'),stage=panel.querySelector('.gomoku-stage');
  const mascot=document.createElement('span'),animal=document.createElement('span');
  const flag=document.createElement('span'),face=document.createElement('span'),line=document.createElement('strong');
  mascot.className='gomoku-mascot';flag.className='gomoku-flag';face.className='gomoku-pout';
  flag.textContent='🏳️';face.textContent='🥺';mascot.append(animal,flag,face);scene.append(mascot,line);
  const reactions=new Map();
  let surrenderEffect,soundTimer,overlayTimer,revealTimer,suppressClick=false;
  const scale=Math.min(2,devicePixelRatio||1), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.width=canvas.height=extent*scale;ctx.scale(scale,scale);
  let state,previousMoves,names,me,frame,preview=null,pending=false,animation=-Infinity,keyCell=112,keyboard=false;
  function draw(now=performance.now()){
   ctx.fillStyle='#695475';ctx.fillRect(0,0,extent,extent);ctx.strokeStyle='#B895C9';ctx.lineWidth=1;
   ctx.beginPath();
   for(let i=0;i<15;i++){
    const p=edge+i*step;
    ctx.moveTo(p,edge);ctx.lineTo(p,extent-edge);ctx.moveTo(edge,p);ctx.lineTo(extent-edge,p);
   }
   ctx.stroke();
   const scatter=surrenderEffect&&!reduced?Math.max(0,Math.min(1,(now-surrenderEffect.start)/690)):0;
   state?.board.forEach((color,i)=>{
    if(!color)return;
    const [cx,cy]=at(i), turn=i*2.39996;
    const x=cx+Math.cos(turn)*scatter*76,y=cy+Math.sin(turn)*scatter*38+scatter*scatter*82;
    const progress=Math.min(1,(now-animation)/155);
    const r=i===state.last&&!reduced?stoneRadius*(.65+.35*progress):stoneRadius;
    const gradient=ctx.createRadialGradient(x-3,y-4,1,x,y,13.5);
    gradient.addColorStop(0,color===1?'#49454f':'#fff');gradient.addColorStop(1,color===1?'#0b0910':'#b7a6c1');
    ctx.save();ctx.shadowColor='#26152d';ctx.shadowOffsetY=2;ctx.shadowBlur=3;
    ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.restore();
    ctx.strokeStyle=color===1?'#9986a5':'#fff4ff';ctx.stroke();
    if(i===state.last){ctx.fillStyle='#ff79bf';ctx.beginPath();ctx.arc(x,y,3.2,0,7);ctx.fill();}
   });
   if(state?.line?.length){
    ctx.save();ctx.shadowColor='#ffcc42';ctx.shadowBlur=13;ctx.strokeStyle='#ffe388';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(...at(state.line[0]));ctx.lineTo(...at(state.line.at(-1)));ctx.stroke();ctx.restore();
   }
   if(preview!==null){
    const [x,y]=at(preview);
    ctx.save();ctx.setLineDash([3,2]);ctx.strokeStyle='#ff9ed5';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y,stoneRadius-1,0,Math.PI*2);ctx.stroke();ctx.restore();
   }
   if(keyboard){
    const [x,y]=at(keyCell);ctx.strokeStyle='#ffacd8';ctx.lineWidth=2;ctx.strokeRect(x-10,y-10,20,20);
   }
   if(!reduced&&(now-animation<155||surrenderEffect&&now<surrenderEffect.start+700))frame=requestAnimationFrame(draw);
  }
  const ownTurn=()=>state&&!state.result&&state.players[state.turn-1]===me;
  function redraw(){cancelAnimationFrame(frame);draw()}
  async function play(cell){
   if(!ownTurn()||pending||state.board[cell])return;
   if(preview!==cell){preview=cell;redraw();return}
   preview=null;pending=true;redraw();
   try {await move(cell)} catch {} finally {pending=false}
  }
  canvas.onpointerdown=event=>{
   suppressClick=!!document.activeElement?.closest('.party-chat form');
   if(suppressClick){event.preventDefault();document.activeElement.blur()}
  };
  canvas.onclick=event=>{
   if(suppressClick){suppressClick=false;return}
   const box=canvas.getBoundingClientRect();
   const x=(event.clientX-box.left)*extent/box.width-edge,y=(event.clientY-box.top)*extent/box.height-edge;
   const col=Math.round(x/step),row=Math.round(y/step);
   if(col>=0&&col<15&&row>=0&&row<15&&Math.abs(x-col*step)<=step*.45&&Math.abs(y-row*step)<=step*.45)play(row*15+col);
  };
  canvas.onkeydown=event=>{
   const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
   const shift=shifts[event.key];
   if(!shift&&!['Enter',' '].includes(event.key))return;
   event.preventDefault();if(event.repeat)return;keyboard=true;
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
   const participant=state.players.includes(me);
   cards.forEach((card,i)=>card.classList.toggle('active',!state.result&&state.turn===i+1));
   surrender.hidden=!participant||!!state.result;
   let text;
   if(state.result){
    const {winner,reason}=state.result;
    text=winner?names[winner-1]+'获胜 · '+{line:'五子连线',resign:'认输'}[reason]:'平局 · 棋盘已满';
   }else{
    text=participant?(ownTurn()?'轮到你了':'等待对手落子'):'实时观战';
   }
   if(status.textContent!==text)status.textContent=text;
  }
  function react(message,remaining,color){
   if(message.clear){
    for(const [slot,item] of reactions)if(item.author===message.author){
     clearTimeout(item.timer);item.node.remove();reactions.delete(slot);
    }
    return true;
   }
   if(!cards[color])return false;
   const previous=reactions.get(color);
   if(previous){clearTimeout(previous.timer);previous.node.remove()}
   const bubble=document.createElement('span');
   bubble.className='gomoku-bubble';bubble.textContent=message.text;
   cards[color].append(bubble);
   const timer=setTimeout(()=>{bubble.remove();reactions.delete(color)},remaining);
   reactions.set(color,{author:message.author,node:bubble,timer});
   return true;
  }
  function surrenderAnimation(effect,avatar){
   if(!effect||surrenderEffect||effect.end<=performance.now())return;
   surrenderEffect=effect;
   const now=performance.now();
   animal.textContent=avatar;line.textContent=effect.line;
   overlayTimer=setTimeout(()=>{stage.classList.add('gomoku-shake');redraw()},Math.max(0,effect.start-now));
   revealTimer=setTimeout(()=>{
    scene.hidden=false;
    if(effect.end-performance.now()>350)window.PartySound?.play('gomoku-surrender');
   },Math.max(0,effect.start+460-now));
   soundTimer=setTimeout(()=>{
    scene.hidden=true;stage.classList.remove('gomoku-shake');surrenderEffect=null;redraw();
   },Math.max(0,effect.end-now));
  }
  return {node:panel,react,surrenderAnimation,update(next,{labels,avatars,playerId,computer=false,celebrate=true}){
   if(previousMoves!==undefined&&next.moves>previousMoves){animation=performance.now();window.PartySound?.play('gomoku-stone')}
   state=next;previousMoves=next.moves;names=labels;me=playerId;
   if(!ownTurn()||state.board[preview])preview=null;
   panel.querySelector('.gomoku-mode').textContent=computer?'电脑对战':'双人对战';
   cards.forEach((card,i)=>{card.querySelector('strong').textContent=names[i];if(avatars?.[i])card.querySelector('.gomoku-avatar').textContent=avatars[i]});
   if(celebrate&&next.result?.winner&&!panel.classList.contains('complete')){
    panel.classList.add('complete');window.PartySound?.play('finish');
   }
   refresh();cancelAnimationFrame(frame);draw();
  },dispose(){cancelAnimationFrame(frame);for(const timer of [soundTimer,overlayTimer,revealTimer])clearTimeout(timer);for(const item of reactions.values())clearTimeout(item.timer);panel.remove()}};
 }
 window.GomokuView={guide,create};
})();
