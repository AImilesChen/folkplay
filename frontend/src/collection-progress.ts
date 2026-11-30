import {CATALOG} from './catalog.js';
import type {Progress} from './model.js';
export const COLLECTION_SERIES=[...new Set(CATALOG.map(p=>p.series))];
export function collectionSeries(s:Progress){return COLLECTION_SERIES.map(name=>{const products=CATALOG.filter(p=>p.series===name);return {name,total:products.length,collected:products.filter(p=>!!s.collection[p.id]).length};});}
export function collectionProducts(s:Progress,filter='all',series='all',sort='catalog'){
 const products=CATALOG.filter(p=>(series==='all'||p.series===series)&&(filter==='all'||(filter==='collected'?!!s.collection[p.id]:!s.collection[p.id])));
 if(sort==='recent')products.sort((a,b)=>(s.collection[b.id]||0)-(s.collection[a.id]||0));
 if(sort==='name')products.sort((a,b)=>a.name.localeCompare(b.name,'en'));
 return products;
}
