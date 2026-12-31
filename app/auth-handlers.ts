import {db,audit,SESSION_COOKIE,sessionToken} from './server';
import {digest,hashPassword,randomToken,validPassword,validUsername,verifyPassword} from './password';
const json=(value:unknown,status=200,cookie?:string)=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
const cookie=(token:string,seconds=28800)=>`${SESSION_COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;
async function limit(key:string,max:number){const now=Date.now();const r:any=await db().prepare('INSERT INTO login_limits(key,attempts,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,reset_at=CASE WHEN reset_at<=? THEN excluded.reset_at ELSE reset_at END RETURNING attempts').bind(key,now+10*60*1000,now,now).first();return r.attempts<=max;}
async function newSession(userId:string,extra:any[]=[]){const token=randomToken();await db().batch([...extra,db().prepare('DELETE FROM sessions WHERE expires_at<=?').bind(Date.now()),db().prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(token),userId,Date.now()+28800000)]);return cookie(token);}
export async function authAction(path:string,req:Request,me:any,settings:any):Promise<Response|null>{
 if(path==='auth/logout'){const token=sessionToken(req);if(token)await db().prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();return json({ok:true},200,cookie('',0));}
 if(path==='auth/login'){
  const body:any=await req.json();const username=typeof body.username==='string'?body.username.trim().toLowerCase():'';
  if(!validUsername(username)||typeof body.password!=='string'||body.password.length>128)return json({error:'Invalid username or password.'},401);
  const ip=req.headers.get('cf-connecting-ip')||'unknown';
  if(!await limit('ip:'+await digest(ip),200)||!await limit('user:'+username,8))return json({error:'Too many attempts. Try again in 10 minutes.'},429);
  const row:any=await db().prepare('SELECT c.*,u.role FROM credentials c JOIN users u ON u.id=c.user_id WHERE c.username=?').bind(username).first();
  const dummy='pbkdf2-sha256:100000:'+'0'.repeat(64)+':'+'0'.repeat(64);
  const valid=await verifyPassword(body.password,row?.password_hash||dummy);
  if(!row||!valid)return json({error:'Invalid username or password.'},401);
  if(!settings.enabled&&row.role!=='admin')return json({maintenance:true,message:settings.message},503);
  const value=await newSession(row.user_id,[db().prepare('DELETE FROM login_limits WHERE key=?').bind('user:'+username)]);
  return json({ok:true,mustChange:!!row.must_change,role:row.role},200,value);
 }
 if(path==='auth/password'){
  if(!me||me.auth!=='password')return json({error:'Sign in with your username first.'},401);
  if(!settings.enabled&&me.role!=='admin')return json({maintenance:true,message:settings.message},503);
  if(!await limit('change:'+me.id,8))return json({error:'Too many attempts. Try again in 10 minutes.'},429);
  const body:any=await req.json();if(!validPassword(body.password)||body.password===body.currentPassword)return json({error:'Choose a different password of 12–128 characters.'},400);
  const row:any=await db().prepare('SELECT password_hash FROM credentials WHERE user_id=?').bind(me.id).first();
  if(typeof body.currentPassword!=='string'||body.currentPassword.length>128||!row||!await verifyPassword(body.currentPassword,row.password_hash))return json({error:'Current password is incorrect.'},400);
  const value=await newSession(me.id,[db().prepare('UPDATE credentials SET password_hash=?,must_change=0 WHERE user_id=?').bind(await hashPassword(body.password),me.id),db().prepare('DELETE FROM sessions WHERE user_id=?').bind(me.id),audit(me.actor,'Changed password')]);return json({ok:true},200,value);
 }
 return null;
}
export async function provisionUser(body:any,actor:string){
 const username=typeof body.username==='string'?body.username.trim().toLowerCase():'';
 if(!validUsername(username)||!validPassword(body.password)||typeof body.name!=='string'||!body.name.trim()||body.name.length>100)return json({error:'Enter a name, a 3–32 character username (letters, numbers, dots, underscores or hyphens), and a 12–128 character password.'},400);
 if(await db().prepare('SELECT user_id FROM credentials WHERE username=?').bind(username).first())return json({error:'This username is already in use.'},409);
 const existing=body.userId?await db().prepare('SELECT id FROM users WHERE id=?').bind(body.userId).first():null;
 if(body.userId&&!existing)return json({error:'User not found.'},404);
 if(existing&&await db().prepare('SELECT user_id FROM credentials WHERE user_id=?').bind(body.userId).first())return json({error:'This user already has a username. Use Reset password.'},409);
 const id=existing?body.userId:crypto.randomUUID();const hash=await hashPassword(body.password);
 // Keep the legacy email column intact for existing records. New local accounts
 // use a unique internal identifier there; no email is collected or required.
 const commands=existing?[]:[db().prepare('INSERT INTO users VALUES(?,?,?,?)').bind(id,'local:'+id,body.name.trim(),body.role==='admin'?'admin':'member')];
 await db().batch([...commands,db().prepare('INSERT INTO credentials VALUES(?,?,?,1)').bind(id,username,hash),audit(actor,`Created username ${username}${existing?' for existing user':''}`)]);return json({ok:true});
}
export async function resetPassword(body:any,actor:string){
 if(!validPassword(body.password))return json({error:'Use a temporary password of 12–128 characters.'},400);
 const user:any=await db().prepare('SELECT username FROM credentials WHERE user_id=?').bind(body.userId||'').first();if(!user)return json({error:'Username account not found.'},404);
 await db().batch([db().prepare('UPDATE credentials SET password_hash=?,must_change=1 WHERE user_id=?').bind(await hashPassword(body.password),body.userId),db().prepare('DELETE FROM sessions WHERE user_id=?').bind(body.userId),audit(actor,`Reset password for ${user.username}; revoked sessions`)]);return json({ok:true});
}
