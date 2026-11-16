/** Upstash REST store: each Lua script is a single atomic Redis operation. */
export const CAS_SCRIPT="local v=redis.call('GET',KEYS[1]); if not v then return 0 end; local row=cjson.decode(v); if row.version~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2],'EX',86400); return 1";
export const LIMIT_SCRIPT="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIREAT',KEYS[1],ARGV[1]) end; return n";
export function redisStore(url,token,{fetchImpl=fetch,prefix='misprint:v1:'}={}){
 if(!url||!token||!url.startsWith('https://'))throw new Error('Configure a secure Upstash REST URL and token.');
 async function command(args){const r=await fetchImpl(url.replace(/\/$/,''),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000),cache:'no-store'});if(!r.ok)throw new Error('Redis request failed');const data=await r.json();if(data.error)throw new Error('Redis operation failed');return data.result}
 return {
  async get(code){const v=await command(['GET',`${prefix}room:${code}`]);return v?JSON.parse(v):null},
  async create(code,data,now){return await command(['SET',`${prefix}room:${code}`,JSON.stringify({data,version:0,updated:now}),'NX','EX',86400])==='OK'},
  async cas(code,version,data,now){return await command(['EVAL',CAS_SCRIPT,1,`${prefix}room:${code}`,String(version),JSON.stringify({data,version:version+1,updated:now})])===1},
  async consume(key,expires){return command(['EVAL',LIMIT_SCRIPT,1,`${prefix}limit:${key}`,String(Math.ceil(expires/1000))])},
  async cleanup(){/* Redis TTL automatically removes expired rooms and limits. */}
 }
}
