// Shared labels never determine the visibility of a task.
export const defaultCategories = [
  {id:'famille',name:'Famille',color:'#32bba4'},
  {id:'factures',name:'Factures',color:'#f47d55'},
  {id:'lana',name:'Lana',color:'#b68be2'},
  {id:'logan',name:'Logan',color:'#5989ec'},
  {id:'maman',name:'Maman',color:'#e75c91'},
  {id:'papa',name:'Papa',color:'#d6a12d'}
];
export const categoryColors = [
  ['Turquoise','#32bba4'],['Corail','#f47d55'],['Violet','#b68be2'],
  ['Bleu','#5989ec'],['Rose','#e75c91'],['Moutarde','#d6a12d'],
  ['Vert','#3e9b63'],['Ardoise','#26445e']
];
export function validateCategory(name,color) {
  if(typeof name!=='string'||!name.trim()||name.trim().length>40)throw new Error('Choisis un nom de 1 à 40 caractères.');
  if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw new Error('Choisis une couleur valide.');
  return {name:name.trim(),color:color.toLowerCase()};
}
export function resolveCategory(categories,id) {
  const visited=new Set();
  while(id&&!visited.has(id)) {
    visited.add(id);const item=categories.find(c=>c.id===id);
    if(!item)return null;
    if(!item.replacedBy)return item;
    id=item.replacedBy;
  }
  return null;
}
export function categoryTextColor(hex) {
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#000000':'#ffffff';
}
