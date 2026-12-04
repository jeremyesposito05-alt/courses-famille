import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig,validateTask,collectionPath,filteredTasks} from '../beta/model.js';
import {validateCategory,resolveCategory,categoryTextColor} from '../beta/category-model.js';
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
test('shared category replacement follows renames and chains without changing task privacy',()=>{
 const categories=[{id:'a',name:'Ancien',replacedBy:'b'},{id:'b',name:'Intermédiaire',replacedBy:'c'},{id:'c',name:'Factures',color:'#f47d55',replacedBy:''}];
 const task={category:'work',tag:{household:'foyer-demo',id:'a'}};
 assert.equal(resolveCategory(categories,task.tag.id).name,'Factures');
 categories[2].name='Administration';assert.equal(resolveCategory(categories,'a').name,'Administration');
 assert.equal(task.category,'work');assert.equal(task.tag.id,'a');
 assert.equal(resolveCategory(categories,'missing'),null);
 assert.equal(resolveCategory([{id:'a',replacedBy:'b'},{id:'b',replacedBy:'a'}],'a'),null);
});
test('category input rejects oversized names and non-color CSS',()=>{
 assert.deepEqual(validateCategory(' Lana ','#B68BE2'),{name:'Lana',color:'#b68be2'});
 for(const name of ['', ' ', 'x'.repeat(41)])assert.throws(()=>validateCategory(name,'#32bba4'));
 for(const color of ['red','url(https://example.com)','var(--color)','#fff'])assert.throws(()=>validateCategory('Test',color));
 assert.equal(categoryTextColor('#ffffff'),'#000000');assert.equal(categoryTextColor('#000000'),'#ffffff');
});
