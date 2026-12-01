/* Shared authoritative 2D physics for 推推乐. Coordinates use a 320-unit arena. */
(function(root){
'use strict';
const C=160, BODY=13, STEP=25, DURATION=45000, COOLDOWN=750, MAX_SPEED=590, DRAG=3.1;
const colors=['#ff90c4','#89b9ff','#9ce2b7','#ffda87','#b59aff','#ff9c80','#6cddd9','#f4a3a3','#c4dd83','#f0b8ff'];
const animals=['fox','rabbit','panda','cat','frog','bear','penguin','dog','lion','pig'];
function make(input,start,bots=false){
 const entries=input.map(p=>({...p}));if(bots&&entries.length===1)for(let i=1;i<4;i++)entries.push({id:'bot-'+i,name:['','电脑兔子','电脑熊猫','电脑猫咪'][i],bot:true});
 const freeAnimals=animals.filter(animal=>!entries.some(p=>p.character===animal));
 const players=entries.map((p,i)=>{const a=i*Math.PI*2/entries.length-Math.PI/2;const animal=animals.includes(p.character)?p.character:freeAnimals.shift();return {id:p.id,name:p.name,animal,color:colors[i],bot:!!p.bot,x:C+88*Math.cos(a),y:C+88*Math.sin(a),vx:0,vy:0,alive:true,hits:0,readyAt:start,nextBot:start+650+i*230,fallAt:null}});
 return {start,end:start+DURATION,now:start,radius:140,players,eliminated:[],finished:false,events:[],eventId:0};
}
function event(g,kind,p,x=p.x,y=p.y){g.events.push({n:++g.eventId,kind,id:p.id,x,y,at:g.now});if(g.events.length>24)g.events.shift()}
function aim(dx,dy){
 const distance=Math.hypot(dx,dy),scale=Math.max(85,distance);
 return {x:dx/scale,y:dy/scale,power:Math.min(1,distance/85)};
}
function dash(g,id,x,y,now){const p=g.players.find(p=>p.id===id);if(g.finished||now<g.start||now>=g.end||!p?.alive||now<p.readyAt||!Number.isFinite(x)||!Number.isFinite(y))return false;
 const d=Math.hypot(x,y);if(d<.06||d>1+1e-6)return false;const speed=Math.min(1,d)*MAX_SPEED;p.vx=x/d*speed;p.vy=y/d*speed;p.readyAt=now+COOLDOWN;event(g,'dash',p);return true;
}
function fall(g,p){if(!p.alive)return;p.alive=false;p.fallAt=g.now;g.eliminated.push(p.id);event(g,'fall',p)}
function step(g){g.now+=STEP;const dt=STEP/1000;g.radius=Math.max(66,140-Math.max(0,g.now-g.start-8000)*74/37000);
 for(const p of g.players){if(!p.alive)continue;
  if(p.bot&&g.now>=p.nextBot&&g.now>=p.readyAt){p.nextBot=g.now+750+Math.random()*850;const others=g.players.filter(q=>q!==p&&q.alive);if(others.length){const target=others.reduce((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)<Math.hypot(b.x-p.x,b.y-p.y)?a:b);const inward=Math.hypot(p.x-C,p.y-C)>g.radius*.62;const angle=Math.atan2((inward?C:target.y)-p.y,(inward?C:target.x)-p.x)+(Math.random()-.5)*.42;const power=inward?.29:.25+Math.random()*.45;dash(g,p.id,Math.cos(angle)*power,Math.sin(angle)*power,g.now)}}
  p.x+=p.vx*dt;p.y+=p.vy*dt;const drag=Math.exp(-DRAG*dt);p.vx*=drag;p.vy*=drag;
 }
 for(let i=0;i<g.players.length;i++)for(let j=i+1;j<g.players.length;j++){const a=g.players[i],b=g.players[j];if(!a.alive||!b.alive)continue;let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=BODY*2)continue;if(d<.001){dx=1;dy=0;d=1}const nx=dx/d,ny=dy/d,overlap=(BODY*2-d)/2;
 a.x-=nx*overlap;a.y-=ny*overlap;b.x+=nx*overlap;b.y+=ny*overlap;const approach=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
 if(approach>0){const impulse=approach*.98,impactX=(a.x+b.x)/2,impactY=(a.y+b.y)/2;
  // A glancing player's sideways speed does not count toward the hit.
  const thrustA=a.vx*nx+a.vy*ny,thrustB=-b.vx*nx-b.vy*ny;
  a.vx-=nx*impulse;a.vy-=ny*impulse;b.vx+=nx*impulse;b.vy+=ny*impulse;
  if(approach>55){
   if(thrustA>0&&thrustA>=thrustB-1e-6)a.hits++;
   if(thrustB>0&&thrustB>=thrustA-1e-6)b.hits++;
   event(g,'hit',thrustA>=thrustB?a:b,impactX,impactY);
  }
 }}
 const falling=g.players.filter(p=>p.alive&&Math.hypot(p.x-C,p.y-C)>g.radius+3).sort((a,b)=>Math.hypot(b.x-C,b.y-C)-Math.hypot(a.x-C,a.y-C));for(const p of falling)fall(g,p);
 if(g.players.filter(p=>p.alive).length<=1||g.now>=g.end)g.finished=true;
}
function tick(g,now){if(g.finished||now<g.start)return g.finished;let n=0;while(!g.finished&&g.now+STEP<=Math.min(now,g.end)&&n++<2000)step(g);return g.finished}
function standings(g){
 return g.players.slice().sort((a,b)=>{
  if(a.alive!==b.alive)return Number(b.alive)-Number(a.alive);
  if(!a.alive)return g.eliminated.indexOf(b.id)-g.eliminated.indexOf(a.id);
  const hits=b.hits-a.hits;
  if(hits||!g.finished)return hits;
  return Math.hypot(a.x-C,a.y-C)-Math.hypot(b.x-C,b.y-C);
 });
}
function outcome(g){
 const ordered=standings(g);
 return {ordered,loser:g.eliminated[0]??ordered.at(-1)?.id};
}
function snapshot(g,now){
 const {ordered,loser}=outcome(g);
 return {start:g.start,end:g.end,now,radius:g.radius,finished:g.finished,players:g.players.map(({nextBot,...player})=>player),events:g.events.filter(e=>now-e.at<=650),ranks:ordered.map(p=>p.id),loser:g.finished?loser:undefined};
}
function rename(g,old,id){const p=g.players.find(p=>p.id===old);if(p)p.id=id;g.eliminated=g.eliminated.map(x=>x===old?id:x)}
const api={make,aim,dash,tick,standings,outcome,snapshot,rename,fall,DURATION,COOLDOWN,MAX_SPEED,DRAG};if(typeof module==='object'&&module.exports)module.exports=api;else root.PushCore=api;
})(globalThis);
