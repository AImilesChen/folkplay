import {readFile,writeFile,mkdir} from 'node:fs/promises';
import * as T from 'three';

/** v10 is independent: never change an older round's collision geometry. */
export async function prepareFiveRows(){
 const root=new URL('../public/assets/game/',import.meta.url),out=new URL('lineup-v10/',root);
 const baseline=JSON.parse(await readFile(new URL('lineup-v9/manifest.json',root))),bytes=await readFile(new URL('lineup-v9/collision.bin',root));
 const rows=[
  ['gold-ingot','market-lantern','festival-rattle','tiger-shoe','tanghulu','fortune-dumpling','lucky-pouch','swallow-kite'],
  ['plum-fan','flower-bun','ruyi-persimmon','lotus-pod','market-lantern','festival-rattle','gold-ingot','lucky-pouch'],
  ['fortune-pig','bamboo-panda','jade-rabbit','ruyi-gourd','lotus-frog','zongzi-spirit','cloth-tiger','fortune-deer'],
  ['money-toad','jade-pixiu','celadon-qilin','enamel-luduan','cloud-crane','jade-cabbage','jade-pixiu','money-toad'],
  ['brocade-lion','auspicious-koi','peony-phoenix','jinxiu-dragon','brocade-lion','auspicious-koi','jinxiu-dragon','peony-phoenix']
 ];
 const targets=[],parts=[],counts=new Map();let offset=0;
 const append=(t,positions,indices)=>{const v=Buffer.from(positions.buffer,positions.byteOffset,positions.byteLength),ix=Buffer.from(indices.buffer,indices.byteOffset,indices.byteLength);targets.push({...t,verticesOffset:offset,verticesCount:positions.length,indicesOffset:offset+v.length,indicesCount:indices.length});parts.push(v,ix);offset+=v.length+ix.length;};
 for(let row=0;row<5;row++)for(let col=0;col<8;col++){
  const productId=rows[row][col],source=baseline.targets.find(t=>(t.productId??t.id)===productId),copy=(counts.get(productId)??0)+1;counts.set(productId,copy);
  const positions=new Float32Array(bytes.buffer.slice(bytes.byteOffset+source.verticesOffset,bytes.byteOffset+source.verticesOffset+source.verticesCount*4)),indices=new Uint32Array(bytes.buffer.slice(bytes.byteOffset+source.indicesOffset,bytes.byteOffset+source.indicesOffset+source.indicesCount*4));
  const factor=row<2?1.045:1.05;for(let i=0;i<positions.length;i++)positions[i]*=factor;
  // A central gap keeps the standing vendor's face visible between prize columns.
  const x=(col-3.5)*.46+(col<4?-.08:.08);
  append({...source,id:copy===1?productId:productId+'--copy-'+copy,productId,x,z:[1.10,.52,-.06,-.64,-1.22][row],top:[.10,.19,.29,.40,.51][row],scale:source.scale*factor,height:source.height*factor,radius:source.radius*factor,stoolSize:.28,stoolThickness:.024},positions,indices);
 }
 // A simple, auditable collision proxy follows the sprite silhouette. It is
 // invisible; rendering uses full authored frames, never this mesh's face.
 const height=.86,profile=[[.10,0],[.115,.32],[.145,.37],[.18,.57],[.12,.61],[.065,.65],[.06,.68],[.08,.70],[.08,.77],[.10,.79],[.10,.84],[0,height]];
 const geometry=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),32),positions=Float32Array.from(geometry.getAttribute('position').array),indices=Uint32Array.from(geometry.index.array);
 append({id:'vendor-head',name:'The Stallholder',kind:'vendor',tier:'vendor',points:3,file:null,x:0,z:-.84,top:0,scale:1,center:[0,0,0],radius:.10,height,catchX:0,catchZ:-.84,catchMinY:.58,catchMaxY:.65},positions,indices);geometry.dispose();
 await mkdir(out,{recursive:true});await writeFile(new URL('manifest.json',out),JSON.stringify({version:'rapier-0.21-v10',bytes:offset,targets},null,2));await writeFile(new URL('collision.bin',out),Buffer.concat(parts));
 console.log('Prepared v10: five rows × eight slots, thirty designs, twelve-frame 2.5D vendor.');
}
