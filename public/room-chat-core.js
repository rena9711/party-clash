(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.PartyChatRules=factory();
})(globalThis,()=>{
 const emojis=Object.freeze(['😂','😏','😱','😭','😎','🤡','😡','🥺','👏','🤝','💀','🔥']);
 const quick=Object.freeze(['😏 你确定？','😂 就这？','😎 一切尽在掌握','😱 完了完了','🥺 手下留情','🤔 让我想想','🔥 你已经输了','🤝 下局再战']);
 const surrender=Object.freeze(['我认怂了！','大侠饶命！','这局让你的！','今天风水不好！','小丑竟是我自己！','脑子已下线，请求投降！']);
 const blocked=/操你妈|草泥马|傻逼|去死|杀了你|nigger|faggot|killyourself/giu;
 function clean(kind,value){
  if(typeof value!=='string'||value.length>240)return null;
  if(kind==='emoji')return emojis.includes(value)?value:null;
  if(kind==='quick')return quick.includes(value)?value:null;
  if(kind!=='text')return null;
  const text=value.normalize('NFKC').replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu,' ').trim();
  if(!text||Array.from(text).length>60||/[<>]/.test(text))return null;
  return text.replace(blocked,word=>'＊'.repeat(Array.from(word).length));
 }
 return {emojis,quick,surrender,clean};
});
