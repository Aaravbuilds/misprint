import {redisStore} from './redis-store.mjs';
let instance;
export async function getNodeStore(){
 if(instance)return instance;
 const url=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
 if(url&&token){instance=redisStore(url,token);return instance}
 if(process.env.VERCEL||url||token)throw new Error('Both Upstash Redis REST environment variables are required on Vercel.');
 const {sqliteStore}=await import('./sqlite-store.mjs');
 instance=sqliteStore(process.env.MISPRINT_SQLITE_PATH);return instance;
}
