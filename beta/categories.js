import {defaultCategories,categoryColors,validateCategory,resolveCategory,categoryTextColor} from './category-model.js';
const $=s=>document.querySelector(s);
export class CategoryManager {
  constructor(sdk,db,household,onChange,onError) {
    Object.assign(this,{sdk,db,household,onChange,onError});
    this.items=[];this.ready=false;this.uid='';this.generation=0;this.busy=false;this.editing='';
    $('#categoryOptions').addEventListener('click',()=>{$('#categoryPanel').hidden=!$('#categoryPanel').hidden;$('#categoryOptions').setAttribute('aria-expanded',String(!$('#categoryPanel').hidden));});
    $('#newCategory').addEventListener('click',()=>this.edit());
    $('#cancelCategory').addEventListener('click',()=>{$('#categoryForm').hidden=true;this.editing='';});
    $('#categoryForm').addEventListener('submit',event=>{event.preventDefault();this.save();});
    $('#replaceCategory').addEventListener('click',()=>this.replace());
    $('#categoryFilter').addEventListener('change',()=>this.onChange());
    for(const [name,color] of categoryColors){
      const button=document.createElement('button');button.type='button';button.className='color-choice';button.style.backgroundColor=color;button.setAttribute('aria-label',name);
      button.addEventListener('click',()=>{$('#categoryColor').value=color;this.preview();});$('#categoryColors').append(button);
    }
    $('#categoryColor').addEventListener('input',()=>this.preview());
    $('#categoryName').addEventListener('input',()=>this.preview());
  }
  ref(id){return this.sdk.doc(this.db,'households',this.household,'categories',id);}
  stop(){
    this.generation++;this.unsubscribe?.();this.unsubscribe=null;this.uid='';this.ready=false;this.items=[];this.editing='';this.busy=false;
    $('#categoryPanel').hidden=true;$('#categoryForm').hidden=true;$('#categoryOptions').setAttribute('aria-expanded','false');
    this.render();
  }
  start(uid){
    if(this.uid===uid)return;
    this.stop();this.uid=uid;const generation=this.generation;
    this.unsubscribe=this.sdk.onSnapshot(this.sdk.collection(this.db,'households',this.household,'categories'),{includeMetadataChanges:true},snapshot=>{
      if(generation!==this.generation)return;
      this.ready=!snapshot.metadata.fromCache;this.items=this.ready?snapshot.docs.map(d=>({id:d.id,...d.data()})):[];
      this.render();this.onChange();
    },error=>{if(generation!==this.generation)return;this.ready=false;this.items=[];this.render();this.onChange();this.onError(error);});
    this.sdk.runTransaction(this.db,async transaction=>{
      const refs=defaultCategories.map(c=>this.ref(c.id));const snapshots=await Promise.all(refs.map(ref=>transaction.get(ref)));
      snapshots.forEach((snapshot,i)=>{if(!snapshot.exists()){
        const {name,color}=defaultCategories[i];transaction.set(refs[i],{name,color,replacedBy:'',createdBy:uid,updatedBy:uid,createdAt:this.sdk.serverTimestamp(),updatedAt:this.sdk.serverTimestamp()});
      }});
    }).catch(error=>{if(generation===this.generation)this.onError(error);});
  }
  active(){return this.items.filter(c=>!c.replacedBy).toSorted((a,b)=>a.name.localeCompare(b.name,'fr'));}
  category(tag){return this.ready&&tag?.household===this.household?resolveCategory(this.items,tag.id):null;}
  badge(category){const badge=document.createElement('span');badge.className='category-badge';badge.textContent=category.name;badge.style.backgroundColor=category.color;badge.style.color=categoryTextColor(category.color);return badge;}
  selectionOptions(select,empty,selected){
    select.replaceChildren(new Option(empty,''));
    for(const item of this.active())select.add(new Option(item.name,item.id));
    select.value=resolveCategory(this.items,selected)?.id||'';
  }
  render(){
    const enabled=!!this.uid&&this.ready&&navigator.onLine;
    $('#categoryTools').hidden=!this.uid;$('#categoryOptions').disabled=!enabled;
    $('#categoryFilterField').hidden=!this.uid;
    this.selectionOptions($('#taskCategory'),'Sans catégorie',$('#taskCategory').value);
    this.selectionOptions($('#categoryFilter'),'Toutes les catégories',$('#categoryFilter').value);
    $('#taskCategory').disabled=!enabled;$('#categoryFilter').disabled=!enabled;
    $('#categoryAvailability').textContent=!this.uid?'Les catégories partagées seront disponibles après ton rattachement au foyer.':!this.ready?'Chargement des catégories du foyer…':'Le nom et la couleur des catégories sont partagés avec le foyer.';
    const list=$('#categoryList');list.replaceChildren();
    for(const item of this.active()){
      const row=document.createElement('div');row.className='category-row';row.append(this.badge(item));
      const edit=document.createElement('button');edit.type='button';edit.textContent='Modifier';edit.setAttribute('aria-label','Modifier la catégorie '+item.name);edit.disabled=!enabled||this.busy;edit.addEventListener('click',()=>this.edit(item));row.append(edit);list.append(row);
    }
    for(const id of ['newCategory','saveCategory','replaceCategory'])$('#'+id).disabled=!enabled||this.busy;
    if(this.editing&&this.items.find(c=>c.id===this.editing)?.replacedBy){$('#categoryForm').hidden=true;this.editing='';}
  }
  preview(){const badge=$('#categoryPreview');badge.textContent=$('#categoryName').value.trim()||'Ma catégorie';badge.style.backgroundColor=$('#categoryColor').value;badge.style.color=categoryTextColor($('#categoryColor').value);}
  edit(item){
    this.editing=item?.id||'';$('#categoryForm').reset();$('#categoryName').value=item?.name||'';$('#categoryColor').value=item?.color||'#32bba4';
    $('#categoryEditorTitle').textContent=item?'Modifier « '+item.name+' »':'Nouvelle catégorie';
    $('#replacementArea').hidden=!item;$('#categoryReplacement').replaceChildren(new Option('Choisir une autre catégorie',''));
    for(const target of this.active().filter(c=>c.id!==item?.id))$('#categoryReplacement').add(new Option(target.name,target.id));
    $('#categoryMessage').textContent='';$('#categoryForm').hidden=false;this.preview();$('#categoryName').focus();
  }
  async save(){
    if(!this.uid||!this.ready||this.busy||!navigator.onLine)return;
    const generation=this.generation,author=this.uid,editing=this.editing;
    try{
      const data=validateCategory($('#categoryName').value,$('#categoryColor').value);
      if(this.active().some(c=>c.id!==editing&&c.name.toLocaleLowerCase('fr')===data.name.toLocaleLowerCase('fr')))throw new Error('Ce nom existe déjà. Choisis un autre nom.');
      this.busy=true;this.render();
      if(editing)await this.sdk.updateDoc(this.ref(editing),{...data,updatedBy:author,updatedAt:this.sdk.serverTimestamp()});
      else await this.sdk.addDoc(this.sdk.collection(this.db,'households',this.household,'categories'),{...data,replacedBy:'',createdBy:author,updatedBy:author,createdAt:this.sdk.serverTimestamp(),updatedAt:this.sdk.serverTimestamp()});
      if(generation===this.generation){$('#categoryForm').hidden=true;this.editing='';$('#categoryMessage').textContent='Catégorie enregistrée pour le foyer.';}
    }catch(error){if(generation===this.generation)$('#categoryMessage').textContent=error.code==='permission-denied'?'Modification refusée. Vérifie ton accès au foyer.':error.message;}
    finally{if(generation===this.generation){this.busy=false;this.render();}}
  }
  async replace(){
    if(!this.uid||!this.ready||this.busy||!navigator.onLine)return;
    const source=this.items.find(c=>c.id===this.editing),target=this.items.find(c=>c.id===$('#categoryReplacement').value);
    if(!source||!target||source.id===target.id||target.replacedBy){$('#categoryMessage').textContent='Choisis une autre catégorie active.';return;}
    if(!confirm('Remplacer « '+source.name+' » par « '+target.name+' » pour tout le foyer ? Les priorités sont conservées. Ce regroupement ne peut pas être annulé.'))return;
    const generation=this.generation,author=this.uid;
    try{
      this.busy=true;this.render();
      await this.sdk.runTransaction(this.db,async transaction=>{
        const sourceDoc=await transaction.get(this.ref(source.id)),targetDoc=await transaction.get(this.ref(target.id));
        if(!sourceDoc.exists()||sourceDoc.data().replacedBy||!targetDoc.exists()||targetDoc.data().replacedBy)throw new Error('Ces catégories ont changé. Ferme ce formulaire et réessaie.');
        transaction.update(this.ref(source.id),{replacedBy:target.id,updatedBy:author,updatedAt:this.sdk.serverTimestamp()});
      });
      if(generation===this.generation){$('#categoryForm').hidden=true;this.editing='';$('#categoryMessage').textContent='Catégorie remplacée. Les priorités sont conservées.';}
    }catch(error){if(generation===this.generation)$('#categoryMessage').textContent=error.message;}
    finally{if(generation===this.generation){this.busy=false;this.render();}}
  }
  taskTag(){
    const id=$('#taskCategory').value;
    if(!id)return null;
    if(!this.uid||!this.ready||!this.active().some(c=>c.id===id))throw new Error('Cette catégorie a changé. Choisis-la à nouveau.');
    return {household:this.household,id};
  }
  matches(task){const selected=$('#categoryFilter').value;return !selected||this.category(task.tag)?.id===selected;}
}
