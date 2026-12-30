import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {playerIds,openStore,parseSession,requestStatus,approvalStatus,reminderDue} from '../src/state.js';
import {createLock} from '../src/rules.js';
const campaign=()=>({open:true,capacity:1,pending:{a:{id:'r1'},b:{id:'r2'}}});
test('solicitação: pendente, aprovado, lotado, fechado e elegível',()=>{const c=campaign();assert.equal(requestStatus(c,'a',[]),'pending');assert.equal(requestStatus(c,'z',['z']),'already');assert.equal(requestStatus(c,'z',['x']),'full');assert.equal(requestStatus(c,'z',[]),'ok');c.open=false;assert.equal(requestStatus(c,'z',[]),'closed');});
test('aprovação revalida vaga, abertura e identidade do pedido',()=>{const c=campaign();assert.equal(approvalStatus(c,'a','old',[]),'stale');assert.equal(approvalStatus(c,'a','r1',[]),'ok');assert.equal(approvalStatus(c,'a','r1',['b']),'full');c.open=false;assert.equal(approvalStatus(c,'a','r1',[]),'closed');});
test('duas aprovações simultâneas não ultrapassam a última vaga',async()=>{const c=campaign(),ids=[],lock=createLock();await Promise.all(['a','b'].map(u=>lock('c',async()=>{if(approvalStatus(c,u,c.pending[u].id,ids)==='ok'){await Promise.resolve();ids.push(u);}})));assert.equal(ids.length,1);});
test('data de Recife, data inexistente, formato e passado',()=>{const ms=parseSession('15/12/2026 19:00',0);assert.equal(new Date(ms).toISOString(),'2026-12-15T22:00:00.000Z');for(const s of ['31/02/2027 19:00','15/12/2026 24:00','2026-12-15'])assert.throws(()=>parseSession(s,0));assert.throws(()=>parseSession('15/12/2026 19:00',ms));});
test('lembrete só na janela e não após envio ou sessão',()=>{const c={session:{at:10000000,minutes:60,sent:false}};assert.equal(reminderDue(c,0),false);assert.equal(reminderDue(c,6400000),true);assert.equal(reminderDue(c,10000000),false);c.session.sent=true;assert.equal(reminderDue(c,9000000),false);});
test('pedidos, sessão e fechamento persistem no disco',()=>{const dir=mkdtempSync(join(tmpdir(),'rpg-'));try{const path=join(dir,'state.json'),s=openStore(path);s.data.campaigns.c={...campaign(),open:false,session:{at:10000000,minutes:60,sent:true}};s.save();assert.deepEqual(openStore(path).data,s.data);}finally{rmSync(dir,{recursive:true,force:true});}});

test('mestre e bots não consomem vagas mesmo com o cargo', () => {
  const members = ['m','j','b'].map(id => ({
    id, user:{bot:id==='b'}, roles:{cache:new Set(['r'])}
  }));
  assert.deepEqual(playerIds(members,{masterId:'m',roleId:'r'}), ['j']);
});
test('recusa lista que perderia campanhas ao serializar', () => {
  const dir=mkdtempSync(join(tmpdir(),'rpg-'));
  try {
    const path=join(dir,'state.json');
    writeFileSync(path,'{"campaigns":[]}');
    assert.throws(()=>openStore(path), /inválido/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
