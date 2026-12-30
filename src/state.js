import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
export function openStore(path) {
  mkdirSync(dirname(path), {recursive:true});
  let data;
  try { data=JSON.parse(readFileSync(path,'utf8')); } catch(e) { if(e.code!=='ENOENT') throw e; data={campaigns:{}}; }
  if(!data?.campaigns || Array.isArray(data.campaigns) || typeof data.campaigns!=='object') throw Error('Arquivo de dados inválido.');
  return { data, save(){writeFileSync(path+'.tmp',JSON.stringify(data,null,2),{mode:0o600});renameSync(path+'.tmp',path);} };
}
export function parseSession(text, now=Date.now()) {
  const m=/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(text);
  if(!m) throw Error('Use DD/MM/AAAA HH:mm (horário de Recife).');
  const [,d,mo,y,h,mi]=m; const date=new Date(`${y}-${mo}-${d}T${h}:${mi}:00-03:00`);
  if(!Number.isFinite(+date)||new Date(+date-10800000).toISOString().slice(0,16)!==`${y}-${mo}-${d}T${h}:${mi}`||+date<=now) throw Error('Informe uma data e hora válidas no futuro.');
  return +date;
}
export function requestStatus(c, userId, memberIds) {
  if(memberIds.includes(userId)) return 'already';
  if(c.pending[userId]) return 'pending';
  if(!c.open) return 'closed';
  if(memberIds.length>=c.capacity) return 'full';
  return 'ok';
}
export function approvalStatus(c, userId, requestId, memberIds) {
  if(c.pending[userId]?.id!==requestId) return 'stale';
  if(memberIds.includes(userId)) return 'already';
  if(!c.open) return 'closed';
  if(memberIds.length>=c.capacity) return 'full';
  return 'ok';
}
export function reminderDue(c, now) {return !!c.session && !c.session.sent && now>=c.session.at-c.session.minutes*60000 && now<c.session.at;}

export function playerIds(members, campaign) {
  return [...members.values()]
    .filter(m => !m.user.bot && m.id !== campaign.masterId && m.roles.cache.has(campaign.roleId))
    .map(m => m.id);
}
