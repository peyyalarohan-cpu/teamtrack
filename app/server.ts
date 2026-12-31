import {env} from 'cloudflare:workers';
import {getChatGPTUser} from './chatgpt-auth';
import {digest} from './password';
export const DEFAULT='The issue tracker is temporarily unavailable. Please contact your administrator.';
export const db=()=>{if(!env.DB)throw new Error('Database unavailable');return env.DB;};
export const ownerEmail=()=>String((env as unknown as Record<string,unknown>).TEAMTRACK_OWNER_EMAIL||'').toLowerCase();
export async function state(){return await db().prepare('SELECT * FROM settings WHERE id=1').first() || {enabled:1,message:DEFAULT};}
export const SESSION_COOKIE='__Host-teamtrack-session';
export function sessionToken(req:Request){const value=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1);return value&&/^[a-f0-9]{64}$/.test(value)?value:null;}
export async function identity(req:Request){
 const token=sessionToken(req);
 if(token){const row:any=await db().prepare('SELECT u.id,u.name,u.role,c.username,c.must_change FROM sessions s JOIN users u ON u.id=s.user_id JOIN credentials c ON c.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?').bind(await digest(token),Date.now()).first();if(row)return {...row,actor:row.username,auth:'password'};}
 // Preserve existing administrator recovery through platform-verified identity.
 const u=await getChatGPTUser();if(!u)return null;
 const row:any=await db().prepare("SELECT id,name,role,email FROM users WHERE email=? AND role='admin'").bind(u.email.toLowerCase()).first();return row?{id:row.id,name:row.name,role:row.role,actor:row.email,auth:'chatgpt',must_change:0}:null;
}
export const stamp=()=>new Date().toISOString();
export const audit=(actor:string,action:string)=>db().prepare('INSERT INTO history VALUES (?,?,?,?)').bind(crypto.randomUUID(),actor,action,stamp());
