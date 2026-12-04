import { before, beforeEach, after, test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp, onSnapshot, writeBatch, deleteField } from "firebase/firestore";

const here = dirname(fileURLToPath(import.meta.url));
const rules = readFileSync(resolve(here, "../../firebase/firestore-beta.rules"), "utf8");
const PROJECT = "demo-famille-rules-tests";
const FAMILY = "famille-test";
const papa = "parent-a";
const maman = "parent-b";
const outsider = "personne-exterieure";

let env;
const db = uid => env.authenticatedContext(uid).firestore();
const task = (uid, category = "family", changes = {}) => ({
  title: "Exemple de tâche", notes: "", category, priority: "normal",
  status: "open", dueDate: "",
  createdBy: uid, updatedBy: uid,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  ...changes
});
const familyTask = (id = "test") => doc(db(papa), "households", FAMILY, "tasks", id);
const privateTask = (uid, id = "test") => doc(db(uid), "users", uid, "tasks", id);
const workTask = (uid, id = "test") => doc(db(uid), "users", uid, "workTasks", id);
async function seed(docPath, data) {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), docPath), data);
  });
}
async function member(uid, active = true) {
  await seed("households/" + FAMILY + "/members/" + uid, { active });
}
async function profile(uid, workEnabled = false) {
  await seed("users/" + uid, { workEnabled });
}
async function createOwnedPrivate(uid, id, category = "personal") {
  const ref = privateTask(uid, id);
  await assertSucceeds(setDoc(ref, task(uid, category)));
  return ref;
}

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || "";
  if (!/^(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(host)) {
    throw new Error("Tests exclusivement sur émulateur local : FIRESTORE_EMULATOR_HOST doit être localhost:port ou 127.0.0.1:port");
  }
  const [emulatorHost, emulatorPort] = host.split(":");
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host: emulatorHost || "127.0.0.1", port: Number(emulatorPort || 8097), rules }
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await member(papa);
  await member(maman);
  await profile(papa, true);
  await profile(maman, false);
});
after(async () => { if (env) await env.cleanup() });

const categoryRef = (uid, id, hid=FAMILY) => doc(db(uid), 'households', hid, 'categories', id);
const categoryData = (uid, changes={}) => ({name:'Factures',color:'#f47d55',replacedBy:'',createdBy:uid,updatedBy:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...changes});
const categoryChange = (uid, changes={}) => ({updatedBy:uid,updatedAt:serverTimestamp(),...changes});
const tag = id => ({household:FAMILY,id});

test('Chaque membre peut créer et renommer une catégorie du foyer', async()=>{
  await assertSucceeds(setDoc(categoryRef(papa,'factures'),categoryData(papa)));
  await assertSucceeds(getDocs(collection(db(maman),'households',FAMILY,'categories')));
  await assertSucceeds(updateDoc(categoryRef(maman,'factures'),categoryChange(maman,{name:'Administration',color:'#26445e'})));
  const saved=await getDoc(categoryRef(papa,'factures'));
  if(saved.data().name!=='Administration'||saved.data().createdBy!==papa)throw new Error('Modification partagée incorrecte');
  await assertFails(deleteDoc(categoryRef(maman,'factures')));
});

test('Les catégories sont interdites aux anonymes, étrangers et membres révoqués',async()=>{
  await setDoc(categoryRef(papa,'famille'),categoryData(papa));
  for(const client of [db(outsider),env.unauthenticatedContext().firestore()]){
    const ref=doc(client,'households',FAMILY,'categories','famille');
    await assertFails(getDoc(ref));await assertFails(getDocs(collection(client,'households',FAMILY,'categories')));
    await assertFails(setDoc(doc(client,'households',FAMILY,'categories','nouveau'),categoryData(outsider)));
    await assertFails(updateDoc(ref,categoryChange(outsider,{name:'Intrusion'})));
  }
  await member(maman,false);
  await assertFails(getDoc(categoryRef(maman,'famille')));
  await assertFails(updateDoc(categoryRef(maman,'famille'),categoryChange(maman,{name:'Intrusion'})));
  await assertFails(setDoc(categoryRef(papa,'autre','autre-foyer'),categoryData(papa)));
});

test('Le schéma des catégories est contrôlé à la création et à la modification',async()=>{
  const invalid=[{name:''},{name:'x'.repeat(41)},{name:4},{color:'red'},{color:'url(https://example.com)'},{extra:true},{createdBy:maman},{updatedBy:maman},{createdAt:new Date(0)},{updatedAt:new Date(0)}];
  for(const change of invalid)await assertFails(setDoc(categoryRef(papa,'invalid'),categoryData(papa,change)));
  await setDoc(categoryRef(papa,'valid'),categoryData(papa));
  for(const change of [...invalid,{name:deleteField()},{color:deleteField()},{createdBy:'x'.repeat(129)}])await assertFails(updateDoc(categoryRef(papa,'valid'),categoryChange(papa,change)));
  await assertFails(setDoc(categoryRef(papa,'x'.repeat(81)),categoryData(papa)));
});

test('Le remplacement conserve les tâches et permet une chaîne sans cycle',async()=>{
  for(const id of ['a','b','c'])await setDoc(categoryRef(papa,id),categoryData(papa,{name:id}));
  await setDoc(familyTask('tagged'),task(papa,'family',{tag:tag('a')}));
  await assertSucceeds(updateDoc(categoryRef(maman,'a'),categoryChange(maman,{replacedBy:'b'})));
  await assertSucceeds(updateDoc(categoryRef(papa,'b'),categoryChange(papa,{replacedBy:'c'})));
  await assertSucceeds(updateDoc(familyTask('tagged'),{status:'done',updatedBy:papa,updatedAt:serverTimestamp()}));
  const saved=await getDoc(familyTask('tagged'));
  if(saved.data().tag.id!=='a'||saved.data().category!=='family')throw new Error('Priorité altérée par le regroupement');
  await assertFails(updateDoc(categoryRef(papa,'a'),categoryChange(papa,{replacedBy:''})));
  await assertFails(updateDoc(categoryRef(papa,'c'),categoryChange(papa,{replacedBy:'a'})));
});

test('Les remplacements invalides et les cycles atomiques sont refusés',async()=>{
  for(const id of ['a','b'])await setDoc(categoryRef(papa,id),categoryData(papa));
  for(const id of ['a','absent','../other'])await assertFails(updateDoc(categoryRef(papa,'a'),categoryChange(papa,{replacedBy:id})));
  await assertFails(setDoc(categoryRef(papa,'new'),categoryData(papa,{replacedBy:'a'})));
  const client=db(papa),batch=writeBatch(client);
  batch.update(doc(client,'households',FAMILY,'categories','a'),categoryChange(papa,{replacedBy:'b'}));
  batch.update(doc(client,'households',FAMILY,'categories','b'),categoryChange(papa,{replacedBy:'a'}));
  await assertFails(batch.commit());
});

test('Les étiquettes sont facultatives, valides et limitées au bon foyer',async()=>{
  await setDoc(categoryRef(papa,'a'),categoryData(papa));
  await assertSucceeds(setDoc(familyTask('legacy'),task(papa)));
  await assertSucceeds(updateDoc(familyTask('legacy'),{tag:tag('a'),updatedBy:papa,updatedAt:serverTimestamp()}));
  for(const value of [{household:FAMILY,id:'absent'},{household:'autre-foyer',id:'a'},{household:FAMILY,id:'../a'},'a',{...tag('a'),extra:true}]){
    await assertFails(setDoc(familyTask('invalid-tag'),task(papa,'family',{tag:value})));
    await assertFails(updateDoc(familyTask('legacy'),{tag:value,updatedBy:papa,updatedAt:serverTimestamp()}));
  }
  await assertSucceeds(updateDoc(familyTask('legacy'),{tag:null,updatedBy:papa,updatedAt:serverTimestamp()}));
});

test('Partager une catégorie ne révèle aucune tâche personnelle ou Pro',async()=>{
  await setDoc(categoryRef(papa,'a'),categoryData(papa));
  await assertSucceeds(setDoc(privateTask(papa,'tagged'),task(papa,'personal',{tag:tag('a')})));
  await assertSucceeds(setDoc(workTask(papa,'tagged'),task(papa,'work',{tag:tag('a')})));
  await assertFails(getDoc(doc(db(maman),'users',papa,'tasks','tagged')));
  await assertFails(getDoc(doc(db(maman),'users',papa,'workTasks','tagged')));
  await assertFails(setDoc(workTask(maman,'tagged'),task(maman,'work',{tag:tag('a')})));
  await member(papa,false);
  await assertSucceeds(updateDoc(privateTask(papa,'tagged'),{status:'done',updatedBy:papa,updatedAt:serverTimestamp()}));
  await assertFails(setDoc(privateTask(papa,'new'),task(papa,'personal',{tag:tag('a')})));
});

test("Deux membres du foyer peuvent lire les mêmes tâches familiales", async () => {
  await assertSucceeds(setDoc(familyTask("shopping"), task(papa)));
  await assertSucceeds(getDoc(doc(db(maman), "households", FAMILY, "tasks", "shopping")));
  await assertSucceeds(getDocs(collection(db(maman), "households", FAMILY, "tasks")));
});

test("Un membre peut cocher une tâche familiale sans modifier son auteur", async () => {
  await assertSucceeds(setDoc(familyTask("rendezvous"), task(papa)));
  await assertSucceeds(updateDoc(doc(db(maman), "households", FAMILY, "tasks", "rendezvous"), {
    status: "done", updatedBy: maman, updatedAt: serverTimestamp()
  }));
  const saved = await assertSucceeds(getDoc(familyTask("rendezvous")));
  if (saved.data().status !== "done" || saved.data().createdBy !== papa) {
    throw new Error("La tâche n'est pas cochée correctement ou l'auteur a changé");
  }
});

test("Une personne extérieure ne peut pas accéder aux tâches du foyer", async () => {
  await assertSucceeds(setDoc(familyTask("private-family"), task(papa)));
  const outsiderDb = db(outsider);
  await assertFails(getDoc(doc(outsiderDb, "households", FAMILY, "tasks", "private-family")));
  await assertFails(getDocs(collection(outsiderDb, "households", FAMILY, "tasks")));
  await assertFails(addDoc(collection(outsiderDb, "households", FAMILY, "tasks"), task(outsider)));
  await assertFails(deleteDoc(doc(outsiderDb, "households", FAMILY, "tasks", "private-family")));
});

test("Un membre désactivé perd ses autorisations", async () => {
  await assertSucceeds(setDoc(familyTask("before"), task(papa)));
  await member(maman, false);
  await assertFails(getDoc(doc(db(maman), "households", FAMILY, "tasks", "before")));
  await assertFails(addDoc(collection(db(maman), "households", FAMILY, "tasks"), task(maman)));
});

test("Les tâches personnelles sont strictement privées, dans les deux sens", async () => {
  await createOwnedPrivate(papa, "personnel");
  await createOwnedPrivate(maman, "personnel");
  await assertFails(getDoc(doc(db(maman), "users", papa, "tasks", "personnel")));
  await assertFails(getDoc(doc(db(papa), "users", maman, "tasks", "personnel")));
  await assertFails(getDocs(collection(db(maman), "users", papa, "tasks")));
  await assertFails(updateDoc(doc(db(maman), "users", papa, "tasks", "personnel"), {
    status: "done", updatedAt: serverTimestamp(), updatedBy: maman
  }));
});

test("Un utilisateur ne peut pas créer ni modifier les permissions de membre", async () => {
  await assertFails(setDoc(doc(db(papa), "households", FAMILY, "members", outsider), { active: true }));
  await assertFails(updateDoc(doc(db(papa), "households", FAMILY, "members", maman), { active: false }));
  await assertFails(deleteDoc(doc(db(papa), "households", FAMILY, "members", maman)));
  await assertFails(getDoc(doc(db(papa), "households", FAMILY, "members", maman)));
  await assertFails(getDocs(collection(db(papa), "households", FAMILY, "members")));
  await assertSucceeds(getDoc(doc(db(papa), "households", FAMILY, "members", papa)));
});

test("Catégorie, champs et dates mal formés sont rejetés", async () => {
  const ref = familyTask("invalid");
  await assertFails(setDoc(ref, task(papa, "work")));
  await assertFails(setDoc(ref, task(papa, "family", { unexpected: "surprise" })));
  await assertFails(setDoc(ref, task(papa, "family", { title: "" })));
  await assertFails(setDoc(ref, task(papa, "family", { title: "a".repeat(181) })));
  await assertFails(setDoc(ref, task(papa, "family", { dueDate: "demain" })));
  await assertFails(setDoc(ref, task(papa, "family", { priority: "urgent" })));
  await assertFails(setDoc(privateTask(papa, "family-wrong"), task(papa, "family")));
});

test("Les dates d'origine et l'auteur ne peuvent pas être falsifiés", async () => {
  const ref = familyTask("immutable");
  await assertSucceeds(setDoc(ref, task(papa)));
  await assertFails(updateDoc(ref, { createdBy: maman, updatedBy: papa, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { createdAt: new Date(2000, 0, 1), updatedBy: papa, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { updatedBy: maman, updatedAt: serverTimestamp() }));
});

test("Les anciennes collections ne sont pas accessibles dans la bêta", async () => {
  await seed("familles/ancien-code/config/app", { dummy: true });
  await assertFails(getDoc(doc(db(papa), "familles", "ancien-code", "config", "app")));
  await assertFails(setDoc(doc(db(papa), "familles", "ancien-code", "config", "app"), { attempt: true }));
});

test("Un compte non authentifié ne peut pas consulter les données", async () => {
  await assertSucceeds(setDoc(familyTask("no-auth"), task(papa)));
  const anonymous = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anonymous, "households", FAMILY, "tasks", "no-auth")));
  await assertFails(getDocs(collection(anonymous, "households", FAMILY, "tasks")));
});

test("Un utilisateur ne peut pas modifier l'horodatage de mise à jour", async () => {
  const ref = privateTask(papa, "tracking");
  await assertSucceeds(setDoc(ref, task(papa, "personal")));
  await assertFails(updateDoc(ref, { notes: "changé", updatedBy: papa, updatedAt: new Date(2000, 0, 1) }));
});

test("Le propriétaire autorisé peut créer, lire, lister, cocher et supprimer ses tâches Pro", async () => {
  const ref = workTask(papa, "reunion");
  await assertSucceeds(setDoc(ref, task(papa, "work")));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(getDocs(collection(db(papa), "users", papa, "workTasks")));
  await assertSucceeds(updateDoc(ref, { status: "done", updatedBy: papa, updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(ref));
});

test("Maman et une personne extérieure ne peuvent ni lire ni écrire dans l'espace Pro de Papa", async () => {
  await assertSucceeds(setDoc(workTask(papa, "confidentiel"), task(papa, "work")));
  for (const intruder of [maman, outsider]) {
    const target = doc(db(intruder), "users", papa, "workTasks", "confidentiel");
    await assertFails(getDoc(target));
    await assertFails(getDocs(collection(db(intruder), "users", papa, "workTasks")));
    await assertFails(setDoc(doc(db(intruder), "users", papa, "workTasks", "intrusion"), task(intruder, "work")));
    await assertFails(updateDoc(target, { status: "done", updatedBy: intruder, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(target));
  }
});

test("Un propriétaire sans droit Pro ne peut pas utiliser sa propre collection professionnelle", async () => {
  const target = workTask(maman, "interdit");
  await assertFails(setDoc(target, task(maman, "work")));
  await assertFails(getDoc(target));
  await assertFails(getDocs(collection(db(maman), "users", maman, "workTasks")));
  await assertFails(deleteDoc(target));
  // Un profil absent ou un faux booléen ne doit pas accorder ce droit.
  await assertFails(setDoc(workTask(outsider), task(outsider, "work")));
  await profile(outsider, "true");
  await assertFails(setDoc(workTask(outsider), task(outsider, "work")));
});

test("Aucun client, y compris Papa, ne peut s'attribuer ou modifier workEnabled", async () => {
  for (const caller of [papa, maman, outsider]) {
    const callerDb = db(caller);
    await assertFails(setDoc(doc(callerDb, "users", caller), { workEnabled: true }));
    await assertFails(updateDoc(doc(callerDb, "users", papa), { workEnabled: true }));
    await assertFails(deleteDoc(doc(callerDb, "users", papa)));
    await assertFails(getDocs(collection(callerDb, "users")));
  }
  await assertSucceeds(getDoc(doc(db(papa), "users", papa)));
  await assertSucceeds(getDoc(doc(db(maman), "users", maman)));
  await assertFails(getDoc(doc(db(maman), "users", papa)));
  await assertFails(getDoc(doc(db(papa), "users", maman)));
});

test("La révocation administrative de workEnabled bloque toutes les opérations Pro", async () => {
  const ref = workTask(papa, "avant-revocation");
  await assertSucceeds(setDoc(ref, task(papa, "work")));
  await profile(papa, false);
  await assertFails(getDoc(ref));
  await assertFails(getDocs(collection(db(papa), "users", papa, "workTasks")));
  await assertFails(setDoc(workTask(papa, "apres-revocation"), task(papa, "work")));
  await assertFails(updateDoc(ref, { status: "done", updatedBy: papa, updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(ref));
  // Cette révocation n'enlève pas les droits personnels ni familiaux.
  await assertSucceeds(setDoc(privateTask(papa), task(papa, "personal")));
  await assertSucceeds(setDoc(familyTask(), task(papa, "family")));
});

test("Les catégories Pro et personnelles ne peuvent pas être déplacées dans la mauvaise collection", async () => {
  await assertFails(setDoc(privateTask(papa, "pro-cache"), task(papa, "work")));
  await assertFails(setDoc(workTask(papa, "perso-cache"), task(papa, "personal")));
  const ref = workTask(papa, "categorie");
  await assertSucceeds(setDoc(ref, task(papa, "work")));
  await assertFails(updateDoc(ref, { category: "personal", updatedBy: papa, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(familyTask("pro-partage"), task(papa, "work")));
});

test("Les profils, tâches personnelles et professionnelles restent interdits sans authentification", async () => {
  await assertSucceeds(setDoc(workTask(papa, "anonyme"), task(papa, "work")));
  await createOwnedPrivate(papa, "anonyme");
  const anonymous = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anonymous, "users", papa)));
  for (const name of ["tasks", "workTasks"]) {
    const target = doc(anonymous, "users", papa, name, "anonyme");
    await assertFails(getDoc(target));
    await assertFails(getDocs(collection(anonymous, "users", papa, name)));
    await assertFails(setDoc(target, task(papa, name === "tasks" ? "personal" : "work")));
    await assertFails(deleteDoc(target));
  }
});

test("Les tâches personnelles ne peuvent pas être créées ou supprimées par l'autre parent", async () => {
  for (const [ownerUid, intruder] of [[papa, maman], [maman, papa]]) {
    await createOwnedPrivate(ownerUid, "personnel");
    await assertFails(setDoc(doc(db(intruder), "users", ownerUid, "tasks", "nouveau"), task(intruder, "personal")));
    await assertFails(deleteDoc(doc(db(intruder), "users", ownerUid, "tasks", "personnel")));
    await assertFails(getDocs(collection(db(intruder), "users", ownerUid, "tasks")));
  }
});

test("La révocation de membre bloque aussi mise à jour et suppression familiales", async () => {
  await assertSucceeds(setDoc(familyTask("revoked"), task(papa)));
  await member(maman, false);
  const target = doc(db(maman), "households", FAMILY, "tasks", "revoked");
  await assertFails(getDocs(collection(db(maman), "households", FAMILY, "tasks")));
  await assertFails(updateDoc(target, { status: "done", updatedBy: maman, updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(target));
});

test("Une modification familiale est reçue en temps réel par l'autre compte", async () => {
  await assertSucceeds(setDoc(familyTask("live"), task(papa)));
  const observed = doc(db(maman), "households", FAMILY, "tasks", "live");
  let unsubscribe = () => {};
  let timeout;
  const delivered = new Promise((resolve, reject) => {
    timeout = setTimeout(() => reject(new Error("La modification n'a pas été reçue en temps réel")), 10000);
    unsubscribe = onSnapshot(observed, snapshot => {
      if (snapshot.exists() && snapshot.data().status === "done" && !snapshot.metadata.fromCache) resolve(snapshot.data());
    }, reject);
  });
  try {
    await assertSucceeds(updateDoc(familyTask("live"), { status: "done", updatedBy: papa, updatedAt: serverTimestamp() }));
    const value = await delivered;
    if (value.updatedBy !== papa) throw new Error("Auteur de la modification incorrect");
  } finally { clearTimeout(timeout); unsubscribe(); }
});
