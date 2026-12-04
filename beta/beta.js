/* Independent test backend; no import of the production application or local demo data. */
import {validateConfig,validateTask,collectionPath,filteredTasks} from './model.js';
import {testConfig,testHousehold} from './config.js';
import {CategoryManager} from './categories.js';
const $=s=>document.querySelector(s);
const status=(message,error=false)=>{$('#status').textContent=message;$('#status').classList.toggle('error',error);};
let sdk,app,auth,db,household='',uid='',area='personal',filter='all';
let grants={family:false,work:false},tasks=[],epoch=0,watchEpoch=0,stops=[],stopTasks=null,stopAuth=null,serverReady=false,loadingConfig=false;
let authMode='login',authBusy=false,familyState='checking';
const authMessage=(message='',error=false)=>{const el=$('#authMessage');el.textContent=message;el.classList.toggle('error',error);el.hidden=!message;};
let catalog,editingTask=null;
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const authErrors={
  'auth/weak-password':'Choisis un mot de passe de 8 caractères minimum.',
  'auth/email-already-in-use':'Cette adresse possède déjà un compte. Utilise « J’ai un compte ».',
  'auth/invalid-email':'Indique une adresse e-mail valide.',
  'auth/operation-not-allowed':'La connexion par e-mail n’est pas encore activée pour cet essai.',
  'auth/too-many-requests':'Trop de tentatives. Patiente quelques minutes avant de réessayer.',
  'auth/network-request-failed':'Connexion interrompue. Vérifie ta connexion Internet puis réessaie.'
};
const fail=err=>status(authErrors[err?.code]||(err?.code==='permission-denied'?'Accès refusé par les règles du projet de test.':err?.code?.startsWith('auth/')?'Connexion impossible. Vérifie le compte de test et le mot de passe.':err?.message||'Connexion au projet de test interrompue.'),true);
function clearTasks(){watchEpoch++;if(stopTasks)stopTasks();stopTasks=null;tasks=[];editingTask=null;serverReady=false;$('#tasks').replaceChildren();$('#taskCounts').textContent='';$('#taskForm').hidden=true;$('#newTask').setAttribute('aria-expanded','false');$('#newTask').disabled=true;}
function clearSession(){epoch++;stops.forEach(stop=>stop());stops=[];catalog?.stop();clearTasks();uid='';grants={family:false,work:false};familyState='checking';authMessage();$('#taskPanel').hidden=true;$('#signed').hidden=true;$('#profile').textContent='';$('#loginForm').hidden=false;$('#authModes').hidden=false;$('#password').value='';$('#confirmPassword').value='';$('#work').hidden=true;$('#membershipInfo').hidden=true;}
const collectionRef=()=>sdk.collection(db,...collectionPath(uid,household,area,grants));
function controls(){
  $('#family').disabled=!grants.family;$('#work').hidden=!grants.work;
  const info=$('#membershipInfo');
  const familyMessage=familyState==='checking'?'Vérification de l’accès au foyer de test…':familyState==='pending'?'Ton compte est prêt pour Général. Demande à l’administrateur du foyer de t’accorder l’accès Famille.':familyState==='unavailable'?'Impossible de confirmer l’accès Famille. Vérifie la connexion puis recharge la page.':'';
  info.hidden=!uid||!familyMessage;
  if(info.textContent!==familyMessage)info.textContent=familyMessage;
  for(const id of ['family','personal','work']) $('#'+id).setAttribute('aria-pressed',String(area===id));
  document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(filter===el.dataset.filter)));
  $('#accessInfo').textContent=area==='family'?'Priorités du foyer de test.':area==='work'?'Espace Pro : accès accordé à ce compte par l’administrateur.':'Priorités personnelles du compte connecté.';
  $('#newTask').disabled=!serverReady||!navigator.onLine;
}
function render(){
  const container=$('#tasks');container.replaceChildren();controls();
  const active=tasks.filter(t=>t.status!=='done');
  $('#taskCounts').textContent=active.length+' en attente · '+active.filter(t=>t.priority==='high').length+' urgentes · '+(tasks.length-active.length)+' terminées';
  const shown=filteredTasks(tasks,filter,today()).filter(task=>!catalog||catalog.matches(task));
  if(!shown.length){const p=document.createElement('p');p.textContent=serverReady?'Aucune priorité pour ce filtre.':'Vérification des accès auprès du serveur…';container.append(p);}
  for(const task of shown){
    const row=document.createElement('div');row.className='item'+(task.status==='done'?' done':'');
    const check=document.createElement('input');check.type='checkbox';check.checked=task.status==='done';check.disabled=!serverReady||!navigator.onLine;
    check.setAttribute('aria-label',(check.checked?'Réouvrir : ':'Terminer : ')+task.title);
    const body=document.createElement('div');body.className='body';const title=document.createElement('strong');title.textContent=task.title;
    const meta=document.createElement('small');meta.textContent=[task.priority==='high'?'Urgente':'Normale',task.dueDate||'Sans échéance',task.notes].filter(Boolean).join(' · ');body.append(title,meta);
    const label=catalog?.category(task.tag);if(label)body.append(catalog.badge(label));
    const actions=document.createElement('div');actions.className='task-actions';
    const edit=document.createElement('button');edit.type='button';edit.textContent='Modifier';edit.setAttribute('aria-label','Modifier : '+task.title);edit.disabled=!serverReady||!navigator.onLine;edit.addEventListener('click',()=>openTaskEditor(task));
    const remove=document.createElement('button');remove.type='button';remove.textContent='Supprimer';remove.setAttribute('aria-label','Supprimer : '+task.title);remove.disabled=!serverReady||!navigator.onLine;
    const ref=sdk.doc(collectionRef(),task.id),session=epoch,author=uid;
    check.addEventListener('change',async()=>{check.disabled=true;try{await sdk.updateDoc(ref,{status:check.checked?'done':'open',updatedBy:author,updatedAt:sdk.serverTimestamp()});}catch(err){if(session===epoch){check.checked=!check.checked;fail(err);}}finally{if(session===epoch)check.disabled=!serverReady;}});
    remove.addEventListener('click',async()=>{if(!confirm('Supprimer cette priorité de test ?'))return;remove.disabled=true;try{await sdk.deleteDoc(ref);}catch(err){if(session===epoch){fail(err);remove.disabled=false;}}});
    actions.append(edit,remove);row.append(check,body,actions);container.append(row);
  }
}
function watch(){
  clearTasks();controls();if(!uid)return;
  const session=epoch,subscription=watchEpoch;
  try{stopTasks=sdk.onSnapshot(collectionRef(),{includeMetadataChanges:true},snap=>{
    if(session!==epoch||subscription!==watchEpoch)return;
    // Do not expose cached private records before server authorization.
    if(snap.metadata.fromCache){serverReady=false;tasks=[];render();status('Connexion au serveur requise pour afficher les priorités.');return;}
    serverReady=true;tasks=snap.docs.map(d=>({...d.data(),id:d.id}));render();status('Synchronisé avec le projet de test.');
  },err=>{if(session!==epoch||subscription!==watchEpoch)return;clearTasks();render();fail(err);});}catch(err){fail(err);}
}
function choose(next){if(next==='family'&&!grants.family||next==='work'&&!grants.work)return;area=next;filter='all';watch();}
function signedIn(user){
  clearSession();if(!user){status('Connectez-vous avec un compte de test.');return;}
  uid=user.uid;const session=epoch;area='personal';$('#profile').textContent=user.email||uid;
  $('#signed').hidden=false;$('#loginForm').hidden=true;$('#authModes').hidden=true;$('#taskPanel').hidden=false;
  $('#authHint').textContent='Chaque espace est lié à ton compte de test.';
  const grant=(kind,value)=>{if(session!==epoch)return;grants[kind]=value;if(kind==='family'){if(value)catalog.start(uid);else{catalog.stop();render();}}if(area===kind&&!value){choose('personal');status('Droit retiré : cet espace est maintenant fermé.',true);}controls();};
  stops.push(sdk.onSnapshot(sdk.doc(db,'users',uid),{includeMetadataChanges:true},snap=>grant('work',!snap.metadata.fromCache&&snap.exists()&&snap.data().workEnabled===true),()=>grant('work',false)));
  stops.push(sdk.onSnapshot(sdk.doc(db,'households',household,'members',uid),{includeMetadataChanges:true},snap=>{
    if(session!==epoch)return;
    const allowed=!snap.metadata.fromCache&&snap.exists()&&snap.data().active===true;
    familyState=snap.metadata.fromCache?'checking':allowed?'ready':'pending';
    grant('family',allowed);
  },()=>{if(session!==epoch)return;familyState='unavailable';grant('family',false);}));
  watch();
}
async function loadTestProject(){
  if(app||loadingConfig)return;
  let checked;
  try{
    // Validate before importing Firebase or making any network connection.
    checked=validateConfig(testConfig,testHousehold);
    if(checked.config.projectId!=='courses-famille-beta')throw new Error('Projet de test inattendu. Connexion annulée.');
  }catch(err){fail(err);return;}
  loadingConfig=true;$('#retryConnection').hidden=true;status('Connexion au projet de test en cours…');
  try{
    const parts=await Promise.all([import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')]);
    sdk=Object.assign({},...parts);app=sdk.initializeApp(checked.config,'famille-secure-beta');auth=sdk.getAuth(app);
    await sdk.setPersistence(auth,sdk.browserSessionPersistence);
    db=sdk.initializeFirestore(app,{localCache:sdk.memoryLocalCache()});household=checked.household;
    catalog=new CategoryManager(sdk,db,household,()=>{if(uid)render();},fail);
    $('#authPanel').hidden=false;stopAuth=sdk.onAuthStateChanged(auth,signedIn,fail);
  }catch(err){if(app)await sdk.deleteApp(app).catch(()=>{});app=null;auth=null;db=null;$('#retryConnection').hidden=false;fail(new Error('Impossible de charger la connexion. Vérifie Internet puis réessaie.'));}finally{loadingConfig=false;}
}
function setAuthMode(mode){
  if(authBusy)return;
  authMode=mode;authMessage();const signup=mode==='signup';
  $('#loginMode').setAttribute('aria-pressed',String(!signup));$('#signupMode').setAttribute('aria-pressed',String(signup));
  $('#authHint').textContent=signup?'Crée ton compte personnel. L’accès au foyer et à Pro sera accordé séparément.':'Connecte-toi pour retrouver tes priorités personnelles.';
  $('#submitAuth').textContent=signup?'Créer mon compte':'Se connecter';
  $('#confirmPasswordField').hidden=!signup;$('#confirmPassword').required=signup;
  $('#password').autocomplete=signup?'new-password':'current-password';
  if(signup)$('#password').minLength=8;else $('#password').removeAttribute('minlength');
  $('#password').value='';$('#confirmPassword').value='';$('#reset').hidden=signup;
}
function setAuthBusy(busy){
  authBusy=busy;
  for(const id of ['submitAuth','reset','loginMode','signupMode'])$('#'+id).disabled=busy;
}
$('#loginMode').addEventListener('click',()=>setAuthMode('login'));
$('#signupMode').addEventListener('click',()=>setAuthMode('signup'));
$('#retryConnection').addEventListener('click',loadTestProject);
$('#loginForm').addEventListener('submit',async event=>{
  event.preventDefault();if(!auth||authBusy)return;
  const signup=authMode==='signup',email=$('#email').value.trim(),password=$('#password').value;
  if(signup&&password.length<8){authMessage('Choisis un mot de passe de 8 caractères minimum.',true);return;}
  if(signup&&password!==$('#confirmPassword').value){authMessage('Les deux mots de passe doivent être identiques.',true);$('#confirmPassword').focus();return;}
  setAuthBusy(true);authMessage(signup?'Création de ton compte personnel…':'Connexion en cours…');
  try{
    if(signup)await sdk.createUserWithEmailAndPassword(auth,email,password);
    else await sdk.signInWithEmailAndPassword(auth,email,password);
    // Never create profiles or household membership from this client.
  }catch(err){authMessage(authErrors[err?.code]||'Connexion impossible. Vérifie le compte de test et le mot de passe.',true);}
  finally{$('#password').value='';$('#confirmPassword').value='';setAuthBusy(false);}
});
$('#logout').addEventListener('click',async()=>{clearSession();setAuthMode('login');try{await sdk.signOut(auth);status('Déconnecté.');}catch(err){status('Vue privée fermée. Déconnexion serveur non confirmée : fermez cet onglet.',true);}});
$('#reset').addEventListener('click',async()=>{
  if(!auth||authBusy)return;
  const email=$('#email').value.trim();if(!email||!$('#email').checkValidity()){authMessage('Indique ton adresse e-mail de test.',true);return;}
  setAuthBusy(true);
  try{await sdk.sendPasswordResetEmail(auth,email);authMessage('Si le compte existe, un e-mail de réinitialisation sera envoyé.');}
  catch(err){authMessage(authErrors[err?.code]||'La réinitialisation n’a pas abouti. Réessaie dans un instant.',true);}
  finally{setAuthBusy(false);}
});
for(const id of ['family','personal','work'])$('#'+id).addEventListener('click',()=>choose(id));
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;render();}));
function openTaskEditor(task=null){
  if(!serverReady)return;editingTask=task;$('#taskForm').reset();
  $('#taskTitle').value=task?.title||'';$('#taskNotes').value=task?.notes||'';$('#dueDate').value=task?.dueDate||'';$('#priority').value=task?.priority||'normal';
  $('#taskCategory').value=catalog?.category(task?.tag)?.id||'';
  $('#addTask').textContent=task?'Enregistrer les modifications':'Enregistrer';
  $('#taskForm').hidden=false;$('#newTask').setAttribute('aria-expanded','true');$('#taskTitle').focus();
}
$('#newTask').addEventListener('click',()=>openTaskEditor());
$('#cancelTask').addEventListener('click',()=>{editingTask=null;$('#taskForm').hidden=true;$('#newTask').setAttribute('aria-expanded','false');$('#newTask').focus();});
$('#taskForm').addEventListener('submit',async event=>{
  event.preventDefault();if(!uid||!serverReady||!navigator.onLine)return;
  const button=$('#addTask');const session=epoch,subscription=watchEpoch;
  try{const data=validateTask($('#taskTitle').value,$('#taskNotes').value,$('#dueDate').value);button.disabled=true;
    const tag=editingTask&&!catalog?.ready?editingTask.tag||null:catalog?.taskTag()||null;
    const values={...data,tag,priority:$('#priority').value==='high'?'high':'normal',updatedBy:uid,updatedAt:sdk.serverTimestamp()};
    if(editingTask)await sdk.updateDoc(sdk.doc(collectionRef(),editingTask.id),values);
    else await sdk.addDoc(collectionRef(),{...values,category:area==='family'?'family':area==='work'?'work':'personal',status:'open',createdBy:uid,createdAt:sdk.serverTimestamp()});
    if(session===epoch&&subscription===watchEpoch){editingTask=null;event.target.reset();event.target.hidden=true;$('#newTask').setAttribute('aria-expanded','false');status('Priorité enregistrée dans le projet de test.');}
  }catch(err){if(session===epoch)fail(err);}finally{button.disabled=false;}
});
window.addEventListener('offline',()=>{catalog?.stop();clearTasks();render();status('Hors ligne : reconnectez-vous pour consulter les priorités.',true);});
window.addEventListener('online',()=>{if(auth?.currentUser)signedIn(auth.currentUser);});
window.addEventListener('pagehide',()=>{clearSession();if(stopAuth)stopAuth();stopAuth=null;});
window.addEventListener('pageshow',event=>{if(event.persisted&&auth)stopAuth=sdk.onAuthStateChanged(auth,signedIn,fail);});
loadTestProject();
