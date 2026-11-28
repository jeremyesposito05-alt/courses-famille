// Test-only configuration boundary. Never accept the known production identifiers.
const forbidden = ['courses-famille-b9169','942002089203','AIzaSyCh8H211C1eWlmvOHfYN15KQJguZHOmvKk','09b3a4d4be183279af9b86'];
export function validateConfig(value, household) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Configuration JSON invalide.');
  const raw=JSON.stringify(value);
  if(forbidden.some(item=>raw.toLowerCase().includes(item.toLowerCase()))) throw new Error('Projet de production interdit. Utilisez un projet de test indépendant.');
  const allowed=['apiKey','authDomain','projectId','appId','storageBucket','messagingSenderId','measurementId'];
  if(Object.keys(value).some(key=>!allowed.includes(key))) throw new Error('Paramètre inconnu : ne fournissez jamais de clé privée ou de compte de service.');
  const {projectId,apiKey,authDomain,appId}=value;
  if(typeof projectId!=='string'||! /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)||!/(^|-)(test|dev|demo|beta)(-|$)/.test(projectId)) throw new Error('Le nom du projet doit contenir un segment test, dev, demo ou beta.');
  if(authDomain!==projectId+'.firebaseapp.com') throw new Error('Le domaine doit correspondre exactement au projet de test.');
  if(typeof apiKey!=='string'||!/^AIza[A-Za-z0-9_-]{20,60}$/.test(apiKey)) throw new Error('Clé publique Firebase invalide.');
  if(typeof appId!=='string'||!/^1:[0-9]+:web:[a-zA-Z0-9]+$/.test(appId)) throw new Error('Identifiant de l’application Firebase invalide.');
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(household)) throw new Error('Identifiant du foyer invalide.');
  return {config:{projectId,apiKey,authDomain,appId},household};
}
export function validDate(value) {
  if(value==='') return true;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date=new Date(value+'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}
export function validateTask(title,notes,due) {
  if(typeof title!=='string'||!title.trim()||title.trim().length>180) throw new Error('Indiquez une priorité de 1 à 180 caractères.');
  if(typeof notes!=='string'||notes.trim().length>1000) throw new Error('Les notes sont limitées à 1 000 caractères.');
  if(!validDate(due)) throw new Error('Échéance invalide.');
  return {title:title.trim(),notes:notes.trim(),dueDate:due};
}
export function collectionPath(uid,household,area,grants) {
  if(!uid) throw new Error('Connexion requise.');
  if(area==='family' && grants.family) return ['households',household,'tasks'];
  if(area==='work' && grants.work) return ['users',uid,'workTasks'];
  if(area==='personal') return ['users',uid,'tasks'];
  throw new Error('Espace non autorisé.');
}
export function filteredTasks(tasks,filter,today) {
  return tasks.filter(t=>filter==='done'?t.status==='done':filter==='urgent'?t.status!=='done'&&t.priority==='high':filter==='today'?t.status!=='done'&&t.dueDate===today:true)
    .toSorted((a,b)=>Number(a.status==='done')-Number(b.status==='done')||Number(b.priority==='high')-Number(a.priority==='high')||(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
}
