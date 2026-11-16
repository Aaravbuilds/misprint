/** Pure server-authoritative rules. No persistence, transport or UI dependencies. */
export class GameError extends Error { constructor(message, status=400){super(message);this.status=status;} }
const check=(condition,message,status=400)=>{if(!condition)throw new GameError(message,status)};
export const cleanName=n=>{check(typeof n==='string'&&n.trim().length>0&&n.trim().length<=20,'Choose a nickname of 1–20 characters.');return n.trim()};
export function shuffle(values){const a=[...values];for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
export function player(id,name,avatar,now){return {id,name:cleanName(name),avatar:Number.isInteger(avatar)&&avatar>=0&&avatar<8?avatar:0,seen:now,score:0,correct:0,fooled:0,left:false}}
function options(b){check(['classic','friends'].includes(b.mode),'Choose Classic or Friends.');check(Number.isInteger(b.capacity)&&b.capacity>=3&&b.capacity<=12,'Room capacity must be 3–12 players.');check([20,30,45,60,90].includes(b.timer),'Choose a voting timer from the available options.');return {mode:b.mode,capacity:b.capacity,timer:b.timer}}
export function create(code,id,b,now){return {code,host:id,...options(b),phase:'lobby',players:[player(id,b.name,b.avatar,now)],stories:{},votes:{},order:[],round:0,deadline:0,updated:now,matchId:crypto.randomUUID(),receipts:[],creationKey:b.requestId||null}}
function beginWriting(g,now){g.phase='writing';g.votes={};g.result=null;g.deadline=now+180000}
function beginVote(g,now){g.phase='voting';g.votes={};g.result=null;g.deadline=now+g.timer*1000}
function skip(g,now){g.result={skipped:true,counts:[0,0,0],lie:null};g.phase='reveal';g.deadline=now+1000}
function resolve(g,now){
 if(g.phase!=='voting')return;
 const author=g.order[g.round],story=g.stories[author],counts=[0,0,0];
 for(const [id,choice] of Object.entries(g.votes)){
  if(id===author)continue;
  counts[choice]++;
  const voter=g.players.find(p=>p.id===id),writer=g.players.find(p=>p.id===author);
  if(choice===story.lie){voter.score+=100;voter.correct++}else{writer.score+=100;writer.fooled++}
 }
 g.result={lie:story.lie,counts,skipped:false};g.phase='reveal';g.deadline=now+5000;
}
export function tick(g,now){
 if(g.phase==='voting'&&now>=g.deadline)resolve(g,now);
 if(g.phase==='writing'&&g.mode==='classic'&&now>=g.deadline)skip(g,now);
 const host=g.players.find(p=>p.id===g.host);
 if(!host||host.left||now-host.seen>45000){const next=g.players.find(p=>!p.left&&now-p.seen<15000);if(next)g.host=next.id}
}
export function act(g,id,b,now){
 tick(g,now);
 let p=g.players.find(p=>p.id===id);
 if(b.action==='join'&&(!p||p.left)){
  check(g.phase==='lobby','This match has started. Join the next one.');
  check(g.players.filter(p=>!p.left).length<g.capacity,'This room is full.');
  const name=cleanName(b.name);
  check(!g.players.some(x=>!x.left&&x.id!==id&&x.name.toLowerCase()===name.toLowerCase()),'That nickname is taken. Add a little twist.');
  if(p){Object.assign(p,player(id,name,b.avatar,now))}else{p=player(id,name,b.avatar,now);g.players.push(p)}
 }
 check(p,'Your session expired. Join this room again.',401);
 // A timed-out response may be retried using its original request ID.
 const receipt=b.requestId?`${id}:${b.requestId}`:null;
 if(receipt&&g.receipts?.includes(receipt))return g;
 check(!p.left,'You left this match. Join again when it ends.',401);
 if(now-p.seen>=5000||b.action!=='poll'){p.seen=now;g.updated=now}
 const host=()=>check(id===g.host,'Only the host can do that.',403);
 if(!['poll','join','leave'].includes(b.action)){
  if(b.matchId!==undefined)check(b.matchId===g.matchId,'The match changed. Please try again with the current screen.',409);
  if(['story','vote','skip','next'].includes(b.action)&&b.expectedRound!==undefined)check(b.expectedRound===g.round,'The round changed. Please try again with the current screen.',409);
 }
 switch(b.action){
  case 'poll':case 'join':break;
  case 'configure':host();check(g.phase==='lobby','Change settings in the lobby.');options(b);check(b.capacity>=g.players.filter(p=>!p.left).length,'Room size cannot be smaller than the joined group.');Object.assign(g,options(b));break;
  case 'mode':host();check(g.phase==='lobby','Change modes in the lobby.');check(['classic','friends'].includes(b.mode),'Invalid mode.');g.mode=b.mode;break;
  case 'start':{
   host();check(g.phase==='lobby','Match already started.');
   const connected=g.players.filter(p=>!p.left&&now-p.seen<15000);
   check(connected.length>=3,'Gather at least 3 connected players.');
   g.players=connected;g.order=shuffle(connected.map(p=>p.id));g.stories={};g.votes={};g.round=0;g.result=null;g.matchId=crypto.randomUUID();
   g.players.forEach(p=>{p.score=0;p.correct=0;p.fooled=0});beginWriting(g,now);break;
  }
  case 'story':
   check(g.phase==='writing','Writing has closed.');check(g.mode==='friends'||g.order[g.round]===id,'Wait for your storytelling turn.');check(!g.stories[id],'Your story is already sealed.');
   check(Array.isArray(b.texts)&&b.texts.length===3&&b.texts.every(t=>typeof t==='string'&&t.trim().length>=2&&t.trim().length<=180),'Write three statements of 2–180 characters.');
   check(new Set(b.texts.map(t=>t.trim().toLowerCase())).size===3,'Make each statement different.');check([0,1,2].includes(b.lie),'Mark exactly one statement as the lie.');
   g.stories[id]={texts:b.texts.map(t=>t.trim()),lie:b.lie};
   if(g.mode==='classic'||g.order.every(id=>g.stories[id])){if(g.mode==='friends')g.order=shuffle(g.order);beginVote(g,now)}break;
  case 'vote':
   check(g.phase==='voting','Voting has closed.');check([0,1,2].includes(b.choice),'Select a statement first.');check(g.votes[id]===undefined,'Your answer is already locked.');check(g.mode==='friends'||id!==g.order[g.round],'The storyteller cannot vote.');
   g.votes[id]=b.choice;
   if(g.order.filter(x=>x!==g.order[g.round]).every(x=>g.votes[x]!==undefined))resolve(g,now);break;
  case 'skip':check(['writing','voting'].includes(g.phase),'There is no active story to skip.');check(!(g.phase==='writing'&&g.mode==='friends'),'Return to the lobby to regroup.');if(g.phase==='writing')host();skip(g,now);break;
  case 'next':
   host();check(g.phase==='reveal','Wait for the reveal.');check(now>=g.deadline,'Give everyone a moment to see the reveal.');g.round++;
   if(g.round===g.order.length)g.phase='finished';else if(g.mode==='friends')beginVote(g,now);else beginWriting(g,now);break;
  case 'lobby':
   host();check(['finished','writing','reveal','voting'].includes(g.phase),'Already in the lobby.');g.phase='lobby';g.stories={};g.order=[];g.votes={};g.result=null;g.matchId=crypto.randomUUID();g.round=0;g.deadline=0;
   g.players=g.players.filter(p=>!p.left);g.players.forEach(p=>{p.score=0;p.correct=0;p.fooled=0});break;
  case 'leave':p.left=true;tick(g,now);break;
  default:throw new GameError('Unknown action.');
 }
 if(receipt&&b.action!=='poll'){g.receipts=[...(g.receipts||[]),receipt].slice(-128)}
 return g;
}
/** Allowlist projection. Secrets never enter Friends-mode client responses. */
export function view(g,id,now){
 const author=g.order[g.round],story=g.stories[author],me=g.players.find(p=>p.id===id);
 const publicPlayer=p=>({id:p.id,name:p.name,avatar:p.avatar,connected:!p.left&&now-p.seen<15000,...(g.mode==='classic'||g.phase==='finished'?{score:p.score,correct:p.correct,fooled:p.fooled}:{})});
 return {code:g.code,mode:g.mode,capacity:g.capacity,timer:g.timer,phase:g.phase,host:g.host,me:id,matchId:g.matchId,players:g.players.filter(p=>!p.left||g.phase!=='lobby').map(publicPlayer),round:g.round,total:g.order.length,eligibleCount:Math.max(0,g.order.length-1),deadline:g.deadline,now,submitted:!!g.stories[id],submissionCount:Object.keys(g.stories).length,voted:g.votes[id]!==undefined,choice:g.votes[id]??null,
 ...(g.mode==='classic'?{author,canWrite:author===id,authorName:g.players.find(p=>p.id===author)?.name}:{}),
 ...(['voting','reveal'].includes(g.phase)?{texts:story?.texts??[],voteCount:Object.keys(g.votes).filter(x=>x!==author).length}:{}),
 ...(g.phase==='reveal'?{result:g.result,...(g.mode==='classic'?{votes:g.votes}:{})}:{}),
 ownScore:g.mode==='classic'||g.phase==='finished'?me?.score??0:null};
}
