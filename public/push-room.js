/* Shared solo and multiplayer renderer. All room outcomes come from the server. */
window.PushRoom=(()=>{
 let view=null;
 const safe=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const portraits=new Map(),emoji={fox:'🦊',rabbit:'🐰',panda:'🐼',cat:'🐱',frog:'🐸',bear:'🐻',penguin:'🐧',dog:'🐶',lion:'🦁',pig:'🐷'};
 function portrait(id){if(!portraits.has(id)){const im=new Image();im.src='/race-v3/portraits/'+id+'.webp';portraits.set(id,im)}return portraits.get(id)}
 function guide(){
  const players=[
   {animal:'rabbit',x:84,y:74,color:'#a1e0be',label:'玩家3'},
   {animal:'panda',x:212,y:65,color:'#96c6ff',label:'玩家2'},
   {animal:'cat',x:224,y:168,color:'#ffdb96',label:'玩家4'},
   {animal:'fox',x:121,y:151,color:'#ff9dce',label:'你'},
  ];
  return `<figure class="push-guide">
   <svg viewBox="0 0 320 238" role="img" aria-label="粉色虚线表示向后拖拽，黄色箭头表示反方向弹射">
    <defs>
     <radialGradient id="push-guide-ring">
      <stop offset="0" stop-color="#583a61"/><stop offset="1" stop-color="#362541"/>
     </radialGradient>
    </defs>
    <circle cx="160" cy="119" r="113" fill="url(#push-guide-ring)" stroke="#ce95da" stroke-width="2.5"/>
    <circle cx="160" cy="119" r="79" fill="none" stroke="#ddbae0" stroke-opacity=".33" stroke-dasharray="4 5"/>
    <path d="M104 171l-30 34" fill="none" stroke="#ff9dce" stroke-width="3" stroke-dasharray="5 5"/>
    <circle cx="74" cy="205" r="11" fill="#52324f" fill-opacity=".8" stroke="#ff9dce" stroke-dasharray="2 3"/>
    <path d="M142 130l46-43m-15 2 15-2-2 15" fill="none" stroke="#ffdf8f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${players.map(({animal,x,y,color,label})=>`<g transform="translate(${x} ${y})">
     <circle r="22" fill="#28182f" stroke="${color}" stroke-width="${label==='你'?2.7:1.9}"/>
     <image href="/race-v3/portraits/${animal}.webp" x="-19" y="-20" width="38" height="38"/>
     <text y="35" text-anchor="middle" fill="#fff" font-size="11">${label}</text>
    </g>`).join('')}
    <path transform="translate(63 203)" d="M6 21 1 14c-1-2 1-4 3-3l3 3V3a2 2 0 0 1 4 0v9-2a2 2 0 0 1 4 0v2-1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v5l-3 7H9z" fill="#ffcf74" stroke="#6e421d" stroke-width="1.2" stroke-linejoin="round"/>
   </svg>
   <div class="push-guide-meter" role="img" aria-label="示例弹射力度 85%">
    <div><span>弹射力度</span><b>85%</b></div>
    <div class="push-guide-track"><i></i></div>
   </div>
   <figcaption>向后拖拽 · 瞄准对手 · 松手弹射</figcaption>
  </figure>`;
 }
 function leave(){if(view){cancelAnimationFrame(view.frame);view=null}}
 function mount(root,opts){
  leave();root.innerHTML='<section class="push-game"><div class="push-head"><h2>🥊 推推乐</h2><b id="push-time">45s</b><button class="pc-sound-toggle pc-sound-compact" data-pc-sound type="button" aria-label="游戏音效">🔊</button></div>'+(opts.solo?'<div id="push-instructions">'+guide()+'</div>':'')+'<div id="push-round"'+(opts.solo?' hidden':'')+'><p id="push-count" class="muted">等待游戏开始…</p><canvas id="push-arena" width="640" height="640" aria-label="拖动自己的动物，松手向反方向弹射"></canvas><div class="push-meter"><span>弹射力度</span><b id="push-power">0%</b></div><div class="push-track"><i id="push-fill"></i></div><p id="push-message" role="status">按住自己的动物，往后拉再松手</p><div id="push-ranking"></div></div>'+(opts.solo?'<button class="btn" id="push-again">开始游戏</button><a class="btn secondary" href="/">返回大厅</a>':'')+'</section>';
  const elements=new Map([...root.querySelectorAll('[id]')].map(el=>[el.id,el]));
  const q=id=>elements.get(id),canvas=q('push-arena'),v=view={...opts,root,canvas,ctx:canvas.getContext('2d'),q,drag:null,seen:0,fx:[],last:performance.now(),display:new Map(),pending:0,state:null,received:0,offset:0,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches};
  const point=e=>{const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*320/b.width,y:(e.clientY-b.top)*320/b.height}};
  canvas.onpointerdown=e=>{const st=v.state,me=st?.players.find(p=>p.id===v.myId),now=Date.now()+v.offset;if(view!==v||(v.solo&&!v.game)||(!v.solo&&(!v.socket.connected||performance.now()-v.received>1200))||e.isPrimary===false||e.button!==0||!me?.alive||st.finished||now<st.start||now>=st.end||now<me.readyAt||performance.now()<v.pending||v.drag)return;const p=point(e),pos=v.display.get(me.id)||me;if(Math.hypot(p.x-pos.x,p.y-pos.y)>34)return;e.preventDefault();v.drag={id:e.pointerId,start:p,point:p};try{canvas.setPointerCapture(e.pointerId)}catch{}};
  canvas.onpointermove=e=>{if(v.drag?.id===e.pointerId)v.drag.point=point(e)};
  canvas.onpointerup=e=>{
   if(v.drag?.id!==e.pointerId)return;
   const p=point(e),{x,y,power}=PushCore.aim(v.drag.start.x-p.x,v.drag.start.y-p.y);
   v.drag=null;
   if(power<.06||(!v.solo&&!v.socket.connected))return;
   if(v.solo){
    if(PushCore.dash(v.game,v.myId,x,y,Date.now()))window.PartySound?.play('boost');
    accept(v,PushCore.snapshot(v.game,Date.now()));
    return;
   }
   const me=v.state.players.find(player=>player.id===v.myId),pos=v.display.get(me.id)||me;
   const prediction={x:pos.x,y:pos.y,vx:x*PushCore.MAX_SPEED,vy:y*PushCore.MAX_SPEED,at:performance.now(),readyAt:me.readyAt};
   v.prediction=prediction;
   v.pending=prediction.at+PushCore.COOLDOWN;
   window.PartySound?.play('boost');
   v.socket.timeout(900).emit('push-dash',{round:v.round,x,y},(error,ack)=>{
    if(view===v&&v.prediction===prediction&&(error||!ack?.ok)){v.prediction=null;v.pending=0}
   });
  };
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{v.drag=null};
  if(opts.solo)q('push-again').onclick=()=>startSolo(v);
  v.frame=requestAnimationFrame(t=>paint(v,t));return v;
 }
 function startSolo(v){const now=Date.now();v.game=PushCore.make([{id:v.myId,name:'你',character:'fox'}],now+1000,true);v.seen=0;v.fx=[];v.display.clear();v.drag=null;v.pending=0;v.q('push-instructions').hidden=true;v.q('push-round').hidden=false;accept(v,PushCore.snapshot(v.game,now));v.q('push-again').disabled=true;v.q('push-again').textContent='游戏进行中…';window.PartySound?.play('start')}
 function accept(v,s){
  if(!s)return;
  const received=performance.now();
  v.state=s;v.received=received;v.offset=s.now-Date.now();
  const me=s.players.find(p=>p.id===v.myId);
  if(!me?.alive||s.finished){v.drag=null;v.prediction=null}
  if(v.prediction&&me.readyAt!==v.prediction.readyAt)v.prediction=null;
  for(const e of s.events||[]){
   if(e.n<=v.seen)continue;
   v.seen=e.n;
   if(s.now-e.at>500||e.kind==='dash')continue;
   v.fx.push({...e,born:received});
   if(e.kind==='hit'){v.hitAt=received;window.PartySound?.play('stack')}
   if(e.kind==='fall')window.PartySound?.play('tumble');
  }
  if(v.fx.length>20)v.fx.splice(0,v.fx.length-20);
 }
 function paint(v,t){if(view!==v)return;const dt=Math.min(.05,(t-v.last)/1000);v.last=t;if(v.solo&&v.game&&!v.game.finished){const done=PushCore.tick(v.game,Date.now());accept(v,PushCore.snapshot(v.game,Date.now()));if(done){window.PartySound?.play('finish');v.q('push-again').disabled=false;v.q('push-again').textContent='再玩一次'}}
  const s=v.state,g=v.ctx;g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,320,320);const r=s?.radius||140;
  const shake=t-(v.hitAt??-Infinity);
  if(!v.reducedMotion&&shake>=0&&shake<150)g.translate(Math.sin(shake*.14)*2.2*(1-shake/150),0);
  g.beginPath();g.arc(160,160,140,0,Math.PI*2);g.setLineDash([4,5]);g.strokeStyle='#9b77ad55';g.stroke();g.setLineDash([]);
  const grad=g.createRadialGradient(135,125,4,160,160,r);grad.addColorStop(0,'#674a76');grad.addColorStop(1,'#34253f');g.beginPath();g.arc(160,160,r,0,Math.PI*2);g.fillStyle=grad;g.fill();
  const warning=s&&s.end-(Date.now()+v.offset)<=10000&&!s.finished;
  g.strokeStyle=warning?'#ff646f':'#d19bd3';g.lineWidth=warning?4:3;
  if(warning){g.shadowColor='#ff334f';g.shadowBlur=v.reducedMotion?8:8+5*Math.sin(t/180)}
  g.stroke();g.shadowBlur=0;
  if(s){const now=Date.now()+v.offset,me=s.players.find(p=>p.id===v.myId),ranks=s.ranks||[];
   for(const p of s.players){
    if(!p.alive){v.display.delete(p.id);continue}
    const own=p.id===v.myId,prediction=own?v.prediction:null;
    const offset=prediction?(1-Math.exp(-PushCore.DRAG*Math.min(.20,Math.max(0,(t-prediction.at)/1000))))/PushCore.DRAG:Math.min(.065,Math.max(0,(t-v.received)/1000));
    const source=prediction||p,tx=source.x+source.vx*offset,ty=source.y+source.vy*offset,d=v.display.get(p.id)||{x:tx,y:ty};
    const follow=prediction?1:Math.min(1,dt*20);
    d.x+=(tx-d.x)*follow;d.y+=(ty-d.y)*follow;v.display.set(p.id,d);const x=d.x,y=d.y;
    const color=own?'#ff90c4':p.color,speed=Math.hypot(source.vx,source.vy);
    if(speed>120){g.beginPath();g.moveTo(x,y);g.lineTo(x-source.vx*.055,y-source.vy*.055);g.lineWidth=12;g.strokeStyle=color+'66';g.lineCap='round';g.stroke()}
    g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.fillStyle=color+'40';g.fill();g.strokeStyle=color;g.lineWidth=own?3:1.5;
    if(own){g.shadowColor='#ff76ba';g.shadowBlur=v.drag?16:8}
    g.stroke();g.shadowBlur=0;
    drawAnimal(g,p,x,y);
    g.textAlign='center';g.textBaseline='middle';g.font='bold 10px system-ui';g.fillStyle='#fff';g.fillText(p.id===v.myId?'你':p.name.slice(0,7),x,y+25);
   }
   let power=0;if(v.drag&&me?.alive){const d=v.display.get(me.id)||me,dx=v.drag.start.x-v.drag.point.x,dy=v.drag.start.y-v.drag.point.y,len=Math.hypot(dx,dy),a=Math.atan2(dy,dx);power=Math.min(1,len/85);g.beginPath();g.moveTo(d.x,d.y);g.lineTo(d.x-dx/Math.max(1,len)*Math.min(85,len),d.y-dy/Math.max(1,len)*Math.min(85,len));g.strokeStyle='#ffb7da88';g.lineWidth=3;g.stroke();g.save();g.translate(d.x,d.y);g.rotate(a);g.strokeStyle='#ffe18d';g.lineWidth=4;g.beginPath();g.moveTo(18,0);g.lineTo(23+power*75,0);g.lineTo(14+power*75,-7);g.moveTo(23+power*75,0);g.lineTo(14+power*75,7);g.stroke();g.restore()}
   v.fx=v.fx.filter(e=>t-e.born<(e.kind==='fall'?600:400));for(const e of v.fx){
    const age=Math.max(0,(t-e.born)/(e.kind==='fall'?600:400));
    g.globalAlpha=1-age;g.beginPath();g.arc(e.x,e.y,8+age*30,0,Math.PI*2);g.strokeStyle=e.kind==='fall'?'#ff8ba8':'#ffe3a0';g.lineWidth=3;g.stroke();
    const p=e.kind==='fall'&&s.players.find(p=>p.id===e.id);
    if(p&&!v.reducedMotion){
     g.save();g.translate(e.x+(e.x-160)*age*.27,e.y+(e.y-160)*age*.27);g.rotate(age*5);
     g.scale(1-age*.65,1-age*.65);drawAnimal(g,p,0,0);g.restore();
    }
    g.globalAlpha=1;
   }
   const preview=v.solo&&!v.game,wait=!preview&&now<s.start,seconds=Math.max(0,Math.ceil((s.end-now)/1000));
   setText(v.q('push-time'),preview?'45s':s.finished?'结束':wait?'准备 '+Math.ceil((s.start-now)/1000):seconds+'s');
   setText(v.q('push-count'),'剩余玩家：'+s.players.filter(p=>p.alive).length+' / '+s.players.length);
   const percent=Math.round(power*100)+'%';
   if(v.q('push-fill').style.width!==percent)v.q('push-fill').style.width=percent;
   setText(v.q('push-power'),percent);
   const result=ranks[0]===v.myId?'你获胜了':s.loser===v.myId?'本局失败':'第 '+(ranks.indexOf(v.myId)+1)+' 名';
   const text=preview?'按开始游戏，与三位电脑对手竞技':!v.solo&&(!v.socket.connected||t-v.received>1200)?'连接中，等待同步…':s.finished?'游戏结束 · '+result:wait?'即将开始':!me?.alive?'已淘汰 · 继续观战':v.drag?'松手弹射！':now<me.readyAt||t<v.pending?'弹射冷却中…':'按住自己的动物，向后拖拽并松手';
   setText(v.q('push-message'),text);
   if(t>(v.rankAt||0)){v.rankAt=t+160;updateRanks(v,s,ranks)}
  }
  v.frame=requestAnimationFrame(t=>paint(v,t));
 }
 function setText(el,text){if(el.textContent!==text)el.textContent=text}
 function drawAnimal(g,p,x,y){
  const im=portrait(p.animal);
  if(im.complete&&im.naturalWidth){g.drawImage(im,x-21,y-24,42,42);return}
  g.font='25px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText(emoji[p.animal]||'🐾',x,y);
 }
 function updateRanks(v,s,ranks){
  const row=ranks.map(id=>s.players.find(p=>p.id===id));
  const key=JSON.stringify([v.myId,row.map(p=>[p.id,p.hits,p.alive])]);
  if(key===v.rankKey)return;
  v.rankKey=key;
  v.q('push-ranking').innerHTML=row.map((p,i)=>'<div class="push-rank"><span style="color:'+p.color+'">'+(i+1)+'. '+safe(p.id===v.myId?'你':p.name)+'</span><span>'+(p.alive?'在场':'已淘汰')+' · '+p.hits+' 次撞击</span></div>').join('');
 }
 function enter({room,myId,socket,root}){
  if(view?.code===room.code&&view.round===room.round&&view.root===root&&root.contains(view.canvas)){
   if(view.myId!==myId){view.myId=myId;view.pending=0;view.prediction=null;view.drag=null}
   return;
  }
  mount(root,{code:room.code,round:room.round,myId,socket,solo:false});
 }
 function receive(s){if(view&&!view.solo&&view.round===s?.round&&view.code===s.code)accept(view,s)}
 function solo(root){const v=mount(root,{myId:'solo',solo:true});const g=PushCore.make([{id:'solo',name:'你',character:'fox'}],Date.now()+3600000,true);accept(v,PushCore.snapshot(g,Date.now()));v.q('push-message').textContent='向后拖动自己的动物，松手弹射';}
 return {enter,receive,leave,solo,guide};
})();
