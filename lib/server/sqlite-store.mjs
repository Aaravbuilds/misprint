import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
/** Persistent local store. WAL + SQL CAS remain safe across multiple Node workers. */
export function sqliteStore(filename=resolve(process.cwd(),'.data','misprint.sqlite')){
 if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true});
 const db=new DatabaseSync(filename);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,data TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);');
 return {
  async get(code){return db.prepare('SELECT data,version,updated FROM rooms WHERE code=?').get(code)},
  async create(code,data,now){return !!db.prepare('INSERT OR IGNORE INTO rooms(code,data,version,updated) VALUES(?,?,0,?)').run(code,data,now).changes},
  async cas(code,version,data,now){return !!db.prepare('UPDATE rooms SET data=?,version=version+1,updated=? WHERE code=? AND version=?').run(data,now,code,version).changes},
  async consume(key,expires){return db.prepare('INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count').get(key,expires).count},
  async cleanup(now){db.prepare('DELETE FROM rooms WHERE updated < ?').run(now-86400000);db.prepare('DELETE FROM limits WHERE expires < ?').run(now)},
  close(){db.close()}
 }
}
