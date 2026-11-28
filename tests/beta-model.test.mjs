import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig,validateTask,collectionPath,filteredTasks} from '../beta/model.js';
const config={apiKey:'AIza'+'x'.repeat(35),projectId:'famille-test-2026',authDomain:'famille-test-2026.firebaseapp.com',appId:'1:123456789:web:abcd1234'};
test('only a consistent test project configuration is accepted',()=>{
 assert.deepEqual(validateConfig(config,'foyer-demo'),{config,household:'foyer-demo'});
 for(const changed of [{projectId:'courses-famille-b9169'},{apiKey:'AIzaSyCh8H211C1eWlmvOHfYN15KQJguZHOmvKk'},{appId:'1:942002089203:web:09b3a4d4be183279af9b86'},{authDomain:'elsewhere.firebaseapp.com'},{projectId:'famille-vraie'},{private_key:'secret'},{apiKey:''}]) assert.throws(()=>validateConfig({...config,...changed},'foyer-demo'));
 assert.throws(()=>validateConfig(config,'../foyer'));
});
test('personal, family and professional paths enforce distinct access grants',()=>{
 assert.deepEqual(collectionPath('a','foyer','personal',{}),['users','a','tasks']);
 assert.deepEqual(collectionPath('a','foyer','family',{family:true}),['households','foyer','tasks']);
 assert.deepEqual(collectionPath('a','foyer','work',{work:true}),['users','a','workTasks']);
 assert.throws(()=>collectionPath('a','foyer','work',{family:true}));
 assert.throws(()=>collectionPath('a','foyer','family',{work:true}));
 assert.throws(()=>collectionPath('','foyer','personal',{}));
});
test('titles, notes and actual calendar dates are validated',()=>{
 assert.deepEqual(validateTask(' Test ',' Note ','2028-02-29'),{title:'Test',notes:'Note',dueDate:'2028-02-29'});
 for(const date of ['2026-02-29','2026-13-01','not-a-date']) assert.throws(()=>validateTask('Test','',date));
 assert.throws(()=>validateTask(' ','',''));
 assert.throws(()=>validateTask('x'.repeat(181),'',''));
 assert.throws(()=>validateTask('Test','x'.repeat(1001),''));
});
test('filters distinguish today, urgent, completed and all priorities',()=>{
 const tasks=[{id:1,status:'open',priority:'high',dueDate:'2026-11-28'},{id:2,status:'done',priority:'high',dueDate:'2026-11-28'},{id:3,status:'open',priority:'normal',dueDate:'2026-11-27'}];
 assert.equal(filteredTasks(tasks,'all','2026-11-28').length,3);
 assert.deepEqual(filteredTasks(tasks,'today','2026-11-28').map(t=>t.id),[1]);
 assert.deepEqual(filteredTasks(tasks,'urgent','2026-11-28').map(t=>t.id),[1]);
 assert.deepEqual(filteredTasks(tasks,'done','2026-11-28').map(t=>t.id),[2]);
});
