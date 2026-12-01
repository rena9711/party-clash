/* Shared solo and multiplayer renderer. All room outcomes come from the server. */
window.PushRoom=(()=>{
 let view=null;
 const safe=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const portraits=new Map(),emoji={fox:'🦊',rabbit:'🐰',panda:'🐼',cat:'🐱',frog:'🐸',bear:'🐻',penguin:'🐧',dog:'🐶',lion:'🦁',pig:'🐷'};
 function portrait(id){if(!portraits.has(id)){const im=new Image();im.src='/race-v3/portraits/'+id+'.webp';portraits.set(id,im)}return portraits.get(id)}
 function leave(){if(view){cancelAnimationFrame(view.frame);view=null}}
 function mount(root,opts){
  leave();root.innerHTML='<section class="push-game"><div class="push-head"><h2>🥊 推推乐</h2><b id="push-time">45s</b><button class="pc-sound-toggle pc-sound-compact" data-pc-sound type="button" aria-label="游戏音效">🔊</button></div><p id="push-count" class="muted">等待游戏开始…</p><canvas id="push-arena" width="640" height="640" aria-label="拖动自己的动物，松手向反方向弹射"></canvas><div class="push-meter"><span>弹射力度</span><b id="push-power">0%</b></div><div class="push-track"><i id="push-fill"></i></div><p id="push-message" role="status">按住自己的动物，往后拉再松手</p><div id="push-ranking"></div>'+(opts.solo?'<button class="btn" id="push-again">开始游戏</button><a class="btn secondary" href="/">返回大厅</a>':'')+'</section>';
  const q=id=>root.querySelector('#'+id),canvas=q('push-arena'),v=view={...opts,root,canvas,ctx:canvas.getContext('2d'),q,drag:null,seen:0,fx:[],last:performance.now(),display:new Map(),pending:0,state:null,received:0,offset:0};
  const point=e=>{const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*320/b.width,y:(e.clientY-b.top)*320/b.height}};
  canvas.onpointerdown=e=>{const st=v.state,me=st?.players.find(p=>p.id===v.myId),now=Date.now()+v.offset;if(view!==v||(v.solo&&!v.game)||e.isPrimary===false||e.button!==0||!me?.alive||st.finished||now<st.start||now>=st.end||now<me.readyAt||performance.now()<v.pending||v.drag)return;const p=point(e),pos=v.display.get(me.id)||me;if(Math.hypot(p.x-pos.x,p.y-pos.y)>34)return;e.preventDefault();v.drag={id:e.pointerId,start:p,point:p};try{canvas.setPointerCapture(e.pointerId)}catch{}};
  canvas.onpointermove=e=>{if(v.drag?.id===e.pointerId)v.drag.point=point(e)};
  canvas.onpointerup=e=>{if(v.drag?.id!==e.pointerId)return;const p=point(e),dx=v.drag.start.x-p.x,dy=v.drag.start.y-p.y,d=Math.hypot(dx,dy);v.drag=null;if(d<5)return;const x=dx/Math.max(85,d),y=dy/Math.max(85,d);v.pending=performance.now()+150;window.PartySound?.play('boost');if(v.solo){PushCore.dash(v.game,v.myId,x,y,Date.now());accept(v,PushCore.snapshot(v.game,Date.now()))}else v.socket.emit('push-dash',{round:v.round,x,y},ack=>{if(view===v&&!ack?.ok)v.pending=0})};
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{v.drag=null};
  if(opts.solo)q('push-again').onclick=()=>startSolo(v);
  v.frame=requestAnimationFrame(t=>paint(v,t));return v;
 }
 function startSolo(v){const now=Date.now();v.game=PushCore.make([{id:v.myId,name:'你',character:'fox'}],now+1000,true);v.seen=0;v.fx=[];v.display.clear();v.drag=null;v.pending=0;accept(v,PushCore.snapshot(v.game,now));v.q('push-again').disabled=true;v.q('push-again').textContent='游戏进行中…';window.PartySound?.play('start')}
 function accept(v,s){if(!s)return;v.state=s;v.received=performance.now();v.offset=s.now-Date.now();for(const e of s.events||[]){if(e.n<=v.seen)continue;v.seen=e.n;if(s.now-e.at>500)continue;v.fx.push({...e,born:performance.now()});if(e.kind==='hit')window.PartySound?.play('stack');if(e.kind==='fall')window.PartySound?.play('fail')}if(v.fx.length>20)v.fx.splice(0,v.fx.length-20);if(!s.players.find(p=>p.id===v.myId)?.alive)v.drag=null}
 function paint(v,t){if(view!==v)return;const dt=Math.min(.05,(t-v.last)/1000);v.last=t;if(v.solo&&v.game&&!v.game.finished){const done=PushCore.tick(v.game,Date.now());accept(v,PushCore.snapshot(v.game,Date.now()));if(done){window.PartySound?.play('finish');v.q('push-again').disabled=false;v.q('push-again').textContent='再玩一次'}}
  const s=v.state,g=v.ctx;g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,320,320);const r=s?.radius||140;
  g.beginPath();g.arc(160,160,140,0,Math.PI*2);g.setLineDash([4,5]);g.strokeStyle='#9b77ad55';g.stroke();g.setLineDash([]);
  const grad=g.createRadialGradient(135,125,4,160,160,r);grad.addColorStop(0,'#674a76');grad.addColorStop(1,'#34253f');g.beginPath();g.arc(160,160,r,0,Math.PI*2);g.fillStyle=grad;g.fill();g.strokeStyle=s&&s.end-(Date.now()+v.offset)<10000&&Math.floor(t/220)%2?'#ff646f':'#d19bd3';g.lineWidth=3;g.stroke();
  if(s){const now=Date.now()+v.offset,me=s.players.find(p=>p.id===v.myId),ranks=s.ranks||[];
   for(const p of s.players){if(!p.alive){v.display.delete(p.id);continue}const extrap=Math.min(.065,(t-v.received)/1000),tx=p.x+p.vx*extrap,ty=p.y+p.vy*extrap,d=v.display.get(p.id)||{x:tx,y:ty};d.x+=(tx-d.x)*Math.min(1,dt*20);d.y+=(ty-d.y)*Math.min(1,dt*20);v.display.set(p.id,d);const x=d.x,y=d.y;
    const speed=Math.hypot(p.vx,p.vy);if(speed>120){g.beginPath();g.moveTo(x,y);g.lineTo(x-p.vx*.055,y-p.vy*.055);g.lineWidth=12;g.strokeStyle=p.color+'66';g.lineCap='round';g.stroke()}
    g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.fillStyle=p.color+'40';g.fill();g.strokeStyle=p.color;g.lineWidth=p.id===v.myId?3:1.5;g.stroke();const im=portrait(p.animal);if(im.complete&&im.naturalWidth){g.drawImage(im,x-21,y-24,42,42)}else{g.font='25px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText(emoji[p.animal]||'🐾',x,y)}
    g.textAlign='center';g.textBaseline='middle';g.font='bold 10px system-ui';g.fillStyle='#fff';g.fillText(p.id===v.myId?'你':p.name.slice(0,7),x,y+25);
   }
   let power=0;if(v.drag&&me?.alive){const d=v.display.get(me.id)||me,dx=v.drag.start.x-v.drag.point.x,dy=v.drag.start.y-v.drag.point.y,len=Math.hypot(dx,dy),a=Math.atan2(dy,dx);power=Math.min(1,len/85);g.beginPath();g.moveTo(d.x,d.y);g.lineTo(d.x-dx/Math.max(1,len)*Math.min(85,len),d.y-dy/Math.max(1,len)*Math.min(85,len));g.strokeStyle='#ffb7da88';g.lineWidth=3;g.stroke();g.save();g.translate(d.x,d.y);g.rotate(a);g.strokeStyle='#ffe18d';g.lineWidth=4;g.beginPath();g.moveTo(18,0);g.lineTo(23+power*75,0);g.lineTo(14+power*75,-7);g.moveTo(23+power*75,0);g.lineTo(14+power*75,7);g.stroke();g.restore()}
   v.fx=v.fx.filter(e=>t-e.born<400);for(const e of v.fx){const age=(t-e.born)/400;if(e.kind==='dash')continue;g.globalAlpha=1-age;g.beginPath();g.arc(e.x,e.y,8+age*30,0,Math.PI*2);g.strokeStyle=e.kind==='fall'?'#ff8ba8':'#ffe3a0';g.lineWidth=3;g.stroke();g.globalAlpha=1}
   const preview=v.solo&&!v.game,wait=!preview&&now<s.start,seconds=Math.max(0,Math.ceil((s.end-now)/1000));v.q('push-time').textContent=preview?'45s':s.finished?'结束':wait?'准备 '+Math.ceil((s.start-now)/1000):seconds+'s';v.q('push-count').textContent='剩余玩家：'+s.players.filter(p=>p.alive).length+' / '+s.players.length;
   v.q('push-fill').style.width=Math.round(power*100)+'%';v.q('push-power').textContent=Math.round(power*100)+'%';
   const text=preview?'按开始游戏，与三位电脑对手竞技':s.finished?'游戏结束 · 第 '+(ranks.indexOf(v.myId)+1)+' 名':wait?'即将开始':!me?.alive?'已淘汰 · 继续观战':v.drag?'松手弹射！':now<me.readyAt?'弹射冷却中…':'按住自己的动物，向后拖拽并松手';if(v.q('push-message').textContent!==text)v.q('push-message').textContent=text;
   if(t>(v.rankAt||0)){v.rankAt=t+180;v.q('push-ranking').innerHTML=ranks.map((id,i)=>{const p=s.players.find(p=>p.id===id);return '<div class="push-rank"><span style="color:'+p.color+'">'+(i+1)+'. '+safe(p.id===v.myId?'你':p.name)+'</span><span>'+ (p.alive?'在场':'已淘汰')+' · '+p.hits+' 次撞击</span></div>'}).join('')}
  }
  v.frame=requestAnimationFrame(t=>paint(v,t));
 }
 function enter({room,myId,socket,root}){if(view?.code===room.code&&view.round===room.round&&view.root===root&&root.contains(view.canvas)){view.myId=myId;return}mount(root,{code:room.code,round:room.round,myId,socket,solo:false})}
 function receive(s){if(view&&!view.solo&&view.round===s?.round)accept(view,s)}
 function solo(root){const v=mount(root,{myId:'solo',solo:true});const g=PushCore.make([{id:'solo',name:'你',character:'fox'}],Date.now()+3600000,true);accept(v,PushCore.snapshot(g,Date.now()));v.q('push-message').textContent='向后拖动自己的动物，松手弹射';}
 return {enter,receive,leave,solo};
})();