import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,createLock} from '../src/rules.js';
test('inscrição, duplicidade, lotação e saída',()=>{
  assert.equal(decide('join',false,4,5).change,'add');
  assert.equal(decide('join',false,5,5).change,null);
  assert.equal(decide('join',true,4,5).change,null);
  assert.equal(decide('leave',true,5,5).change,'remove');
  assert.equal(decide('leave',false,5,5).change,null);
});
test('cliques simultâneos disputam apenas a última vaga',async()=>{
  const lock=createLock(); let count=4;
  const join=()=>lock('cargo',async()=>{const result=decide('join',false,count,5); await new Promise(r=>setTimeout(r,5)); if(result.change)count++; return result.change;});
  assert.deepEqual(await Promise.all([join(),join()]),['add',null]);
  assert.equal(count,5);
});
test('fila continua depois de erro',async()=>{
  const lock=createLock(); await assert.rejects(lock('cargo',async()=>{throw Error('falhou')})); assert.equal(await lock('cargo',async()=>42),42);
});
