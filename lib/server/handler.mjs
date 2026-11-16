import {act,create,view,GameError} from '../game.mjs';
const TTL=86400000;
const reply=(data,status=200,cookie)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}});
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
async function hash(value){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))}
export function createHandler(getStore,{getIp=(_req)=> String('local'),clock=Date.now}={}){
 return async function POST(req){
  let cookie;
  try{
   const url=new URL(req.url);
   if(req.headers.get('origin')!==url.origin)return reply({error:'Please open the game in its own browser tab.'},403);
   if(Number(req.headers.get('content-length'))>4096)return reply({error:'Request too large.'},413);
   // Enforce the body limit while reading; chunked requests cannot bypass it.
   const reader=req.body?.getReader();let bytes=0,raw='';const decoder=new TextDecoder();
   if(reader){while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>4096){await reader.cancel();return reply({error:'Request too large.'},413)}raw+=decoder.decode(part.value,{stream:true})}raw+=decoder.decode()}
   let b;try{b=JSON.parse(raw)}catch{return reply({error:'Please send a valid game request.'},400)}
   if(!b||typeof b!=='object'||Array.isArray(b)||typeof b.action!=='string')return reply({error:'Invalid game request.'},400);
   if(b.requestId!==undefined&&(typeof b.requestId!=='string'||!/^[a-zA-Z0-9_-]{8,64}$/.test(b.requestId)))return reply({error:'Invalid request identifier.'},400);
   const now=clock();
   let token=req.headers.get('cookie')?.match(/(?:^|;\s*)misprint=([a-f0-9]{64})(?:;|$)/)?.[1];
   if(!token){token=hex(crypto.getRandomValues(new Uint8Array(32)));cookie=`misprint=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400${url.protocol==='https:'?'; Secure':''}`}
   const id=await hash(token),store=await getStore(),ip=await hash(getIp(req));
   const isCreate=b.action==='create',isJoin=b.action==='join';
   const kind=isCreate?'create':isJoin?'join':'req',window=isCreate?3600000:60000;
   // Shared-IP limits protect room enumeration; ordinary gameplay is per-session.
   const rateKey=`${kind}:${isCreate||isJoin?ip:id}:${Math.floor(now/window)}`;
   const limit=isCreate?20:isJoin?90:160;
   if(await store.consume(rateKey,now+window)>limit)return reply({error:'A little too speedy. Please try again shortly.'},429,cookie);
   if(isCreate){
    await store.cleanup(now);
    for(let n=0;n<8;n++){
     const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
     const bytes=b.requestId?new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${id}:${b.requestId}:${n}`))):crypto.getRandomValues(new Uint8Array(6));
     const code=Array.from(bytes.slice(0,6),x=>alphabet[x%alphabet.length]).join('');
     const prior=await store.get(code);
     if(prior&&b.requestId){const g=JSON.parse(prior.data);if(g.host===id&&g.creationKey===b.requestId)return reply(view(g,id,now),200,cookie)}
     const g=create(code,id,b,now);
     if(await store.create(code,JSON.stringify(g),now))return reply(view(g,id,now),200,cookie);
    }
    throw new GameError('Room creation was busy. Please try again.',409);
   }
   const code=String(b.code||'').toUpperCase();
   if(!/^[A-Z2-9]{6}$/.test(code))throw new GameError('Enter the six-character room code.');
   for(let attempt=0;attempt<16;attempt++){
    const row=await store.get(code);
    if(!row||row.updated<now-TTL)return reply({error:'That room has expired or does not exist.'},404,cookie);
    const g=act(JSON.parse(row.data),id,b,now),data=JSON.stringify(g);
    if(data===row.data||await store.cas(code,row.version,data,now))return reply(view(g,id,now),200,cookie);
    await new Promise(r=>setTimeout(r,5+Math.floor(Math.random()*25)));
   }
   return reply({error:'The room is busy. Please try again.'},409,cookie);
  }catch(e){
   if(e instanceof GameError)return reply({error:e.message},e.status,cookie);
   console.error('MISPRINT request failed:',e instanceof Error?e.name:'UnknownError');
   return reply({error:'The game service is temporarily unavailable. Please try again.'},503,cookie);
  }
 }
}
