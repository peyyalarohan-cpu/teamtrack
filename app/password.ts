// Web Crypto PBKDF2 uses the Workers-supported iteration limit; per-account
// and per-IP database rate limits bound online guesses independently.
const ITERATIONS=100000;
const hex=(v:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(v instanceof Uint8Array?v.buffer as ArrayBuffer:v)).map(b=>b.toString(16).padStart(2,'0')).join('');
export const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value:string){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));}
export function validPassword(value:unknown):value is string{return typeof value==='string'&&value.length>=12&&value.length<=128;}
export function validUsername(value:unknown):value is string{return typeof value==='string'&&/^[a-z0-9][a-z0-9._-]{2,31}$/.test(value);}
async function derive(password:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:ITERATIONS},key,256));}
export async function hashPassword(password:string){const salt=randomToken();return `pbkdf2-sha256:${ITERATIONS}:${salt}:${await derive(password,salt)}`;}
export async function verifyPassword(password:string,encoded:string){const [kind,iterations,salt,expected]=encoded.split(':');if(kind!=='pbkdf2-sha256'||iterations!==String(ITERATIONS)||!salt||!expected)return false;const actual=await derive(password,salt);let different=actual.length^expected.length;for(let i=0;i<actual.length;i++)different|=actual.charCodeAt(i)^expected.charCodeAt(i);return different===0;}
