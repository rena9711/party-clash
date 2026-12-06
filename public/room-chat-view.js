(function(){
 function create({send,onReaction,clock=()=>Date.now()}){
  const node=document.createElement('section');
  node.className='party-chat';
  node.innerHTML='<div class="party-reactions" aria-label="发送表情"></div><div class="party-reaction-feed" aria-live="polite"></div><details><summary>房间聊天</summary><div class="party-chat-actions"><button type="button" data-mute aria-pressed="false">静音聊天</button><select aria-label="屏蔽玩家"><option value="">管理屏蔽</option></select><button type="button" data-block>切换屏蔽</button></div><div class="party-chat-log" role="log" aria-label="最近聊天"></div><div class="party-quick" aria-label="快捷台词"></div><form><input type="text" aria-label="聊天内容" placeholder="输入聊天内容，最多60字" maxlength="240" autocomplete="off" enterkeyhint="send"><button type="submit">发送</button></form></details><p class="party-chat-status" role="status"></p>';
  const log=node.querySelector('[role=log]'),form=node.querySelector('form'),input=form.querySelector('input');
  const mute=node.querySelector('[data-mute]'),select=node.querySelector('select'),status=node.querySelector('[role=status]');
  const feed=node.querySelector('.party-reaction-feed'),blocked=new Set();
  const messages=new Map(), authors=new Map();
  let muted=false,busy=false,lastSent=-Infinity,disposed=false,composing=false,feedTimer;
  function render(){
   const atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<25;
   log.replaceChildren();
   for(const message of messages.values()){
    if(blocked.has(message.author))continue;
    const row=document.createElement('div'),name=document.createElement('strong'),text=document.createElement('span');
    name.textContent=message.name; text.textContent=message.text;
    row.append(name,'：',text);log.append(row);
   }
   if(atBottom)log.scrollTop=log.scrollHeight;
  }
  function updateAuthors(){
   const selected=select.value;
   select.replaceChildren(new Option('管理屏蔽',''));
   for(const [id,name] of authors)select.add(new Option(name+(blocked.has(id)?'（已屏蔽）':''),id));
   select.value=selected;
  }
  function add(message,live){
   if(messages.has(message.id))return;
   messages.set(message.id,message);
   if(!authors.has(message.author)){authors.set(message.author,message.name);updateAuthors()}
   if(messages.size>50)messages.delete(messages.keys().next().value);
   if(!live||blocked.has(message.author))return;
   if(!muted)window.PartySound?.play('chat-pop');
   if(message.kind==='emoji'){
    const remaining=Math.min(3000,3000-(clock()-message.at));
    if(remaining>0&&!onReaction?.(message,remaining)){
     feed.textContent=message.name+' '+message.text;
     clearTimeout(feedTimer);feedTimer=setTimeout(()=>feed.textContent='',remaining);
    }
   }
  }
  async function submit(kind,text){
   if(disposed||busy||performance.now()-lastSent<1000){
    status.textContent='请间隔至少 1 秒再发送。';return false;
   }
   busy=true;
   try{
    const result=await send({kind,text});
    if(!disposed)status.textContent=result?.ok?'':result?.error||'发送失败，请重试。';
    if(result?.ok)lastSent=performance.now();
    return !!result?.ok;
   }catch{if(!disposed)status.textContent='连接不可用，请稍后重试。';return false}
   finally{busy=false}
  }
  function buttons(container,kind,items){
   for(const item of items){
    const button=document.createElement('button');
    button.type='button';button.textContent=item;button.onclick=()=>submit(kind,item);
    node.querySelector(container).append(button);
   }
  }
  buttons('.party-reactions','emoji',PartyChatRules.emojis);
  buttons('.party-quick','quick',PartyChatRules.quick);
  input.oncompositionstart=()=>{composing=true};
  input.oncompositionend=()=>{composing=false};
  form.onsubmit=async event=>{
   event.preventDefault();
   if(composing)return;
   const draft=input.value;
   if(await submit('text',draft)&&input.value===draft)input.value='';
  };
  mute.onclick=()=>{
   muted=!muted;mute.setAttribute('aria-pressed',String(muted));mute.textContent=muted?'取消静音':'静音聊天';
  };
  node.querySelector('[data-block]').onclick=()=>{
   const id=select.value;if(!id)return;
   if(blocked.has(id))blocked.delete(id);else {
    blocked.add(id);feed.textContent='';onReaction?.({author:id,clear:true},0);
   }
   updateAuthors();render();
  };
  return {node,submit,receive(message){add(message,true);render()},history(items,people){
   for(const p of people)authors.set(p.author,p.name);
   const combined=[...new Map([...items,...messages.values()].map(m=>[m.id,m])).values()].sort((a,b)=>a.id-b.id).slice(-50);
   messages.clear();for(const m of combined)add(m,false);
   updateAuthors();render();
  },dispose(){disposed=true;clearTimeout(feedTimer);node.remove()}};
 }
 window.PartyChatView={create};
})();
