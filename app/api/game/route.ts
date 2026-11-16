import {createHandler} from '../../../lib/server/handler.mjs';
import {getNodeStore} from '../../../lib/server/node-store.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
export const POST=createHandler(getNodeStore,{getIp:(req:Request)=>process.env.VERCEL?(req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()||'unknown'):'local'});
