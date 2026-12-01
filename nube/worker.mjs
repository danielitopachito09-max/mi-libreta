const origin = 'https://danielitopachito09-max.github.io';
const limit = 8 * 1024 * 1024;
const segment = 64000;
const headers = {
  'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Cache-Control': 'no-store',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, If-None-Match, X-Activacion',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Expose-Headers': 'ETag, Last-Modified',
  'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json',
};
const reply = (status, body = null, extra = {}) =>
  new Response(body, {status, headers: {...headers, ...extra}});
async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
function b64(value,length) {
  return typeof value === 'string' && value.length === length && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}
function sealed(text) {
  try {
    const {format,payload,recovery} = JSON.parse(text);
    if (!/^mi-libreta\/cifrada\/[1-4]$/.test(format) || !b64(recovery.salt,24) ||
        !b64(recovery.iv,16) || !b64(recovery.data,64) || !b64(payload.iv,16) ||
        typeof payload.data !== 'string' || payload.data.length < 24 || payload.data.length % 4 ||
        !b64(payload.data,payload.data.length)) return null;
    // Store only the encrypted envelope fields, including for future non-browser clients.
    return JSON.stringify({format,recovery:{salt:recovery.salt,iv:recovery.iv,data:recovery.data},
      payload:{iv:payload.iv,data:payload.data}});
  } catch {return null;}
}
async function readBounded(request) {
  if (Number(request.headers.get('Content-Length')) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let length = 0, text = '';
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {await reader.cancel(); return null;}
    text += decoder.decode(value,{stream:true});
  }
  return text + decoder.decode();
}
export class BackupStore {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.activationHash = env.HUELLA_DE_ACTIVACION;
    this.sql.exec('CREATE TABLE IF NOT EXISTS estado (id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, version TEXT NOT NULL, updated TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS partes (pos INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  }
  state() {return this.sql.exec('SELECT owner,version,updated FROM estado WHERE id=1').toArray()[0];}
  async fetch(request) {
    const auth = request.headers.get('Authorization') || '';
    if (!/^Bearer [a-f0-9]{64}$/.test(auth)) return reply(401);
    const owner = await digest(auth);
    const existing = this.state();
    if (existing && existing.owner !== owner) return reply(404);
    if (request.method === 'GET') {
      if (!existing) return reply(404);
      const data = this.sql.exec('SELECT data FROM partes ORDER BY pos').toArray().map(r=>r.data).join('');
      return reply(200,data,{ETag:existing.version,'Last-Modified':existing.updated});
    }
    if (!existing) {
      const activation = request.headers.get('X-Activacion') || '';
      if (!this.activationHash || !activation || await digest(activation) !== this.activationHash) return reply(428);
    }
    const matches = row => row
      ? row.owner === owner && request.headers.get('If-Match') === row.version
      : request.headers.get('If-None-Match') === '*';
    if (!matches(existing)) return reply(412);
    const text = await readBounded(request);
    if (text === null) return reply(413);
    const data = sealed(text);
    if (!data) return reply(400);
    const version = '"' + crypto.randomUUID() + '"', updated = new Date().toUTCString();
    const stored = this.storage.transactionSync(()=>{
      if (!matches(this.state())) return false;
      this.sql.exec('DELETE FROM partes');
      for (let i=0;i<data.length;i+=segment)
        this.sql.exec('INSERT INTO partes(pos,data) VALUES(?,?)',i/segment,data.slice(i,i+segment));
      this.sql.exec('INSERT OR REPLACE INTO estado(id,owner,version,updated) VALUES(1,?,?,?)',owner,version,updated);
      return true;
    });
    return stored ? reply(200,'{"ok":true}',{ETag:version,'Last-Modified':updated}) : reply(412);
  }
}
export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    if (path==='/estado' && request.method==='GET') return reply(200,'{"servicio":"copia-daniel","version":1}');
    if (path !== '/copia') return reply(404);
    const requestOrigin = request.headers.get('Origin');
    if (requestOrigin && requestOrigin !== origin) return reply(403);
    if (request.method === 'OPTIONS') return reply(204);
    if (!['GET','PUT'].includes(request.method)) return reply(405);
    if (!/^Bearer [a-f0-9]{64}$/.test(request.headers.get('Authorization') || '')) return reply(401);
    return env.COPIAS.get(env.COPIAS.idFromName('libreta-personal')).fetch(request);
  }
};
