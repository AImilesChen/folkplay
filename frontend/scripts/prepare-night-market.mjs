import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import * as T from 'three';

/** A new layout version: existing v1/v3/v4 rounds keep their original world. */
export async function prepareNightMarket(unpack){
 const root=new URL('../public/assets/game/',import.meta.url),out=new URL('lineup-v5/',root);
 const baseline=JSON.parse(await readFile(new URL('lineup-v4/manifest.json',root))),bytes=await readFile(new URL('lineup-v4/collision.bin',root));
 const targets=[],buffers=[];let offset=0;
 for(let i=0;i<baseline.targets.length;i++){
  const old=baseline.targets[i],vendor=old.kind==='vendor';
  const newVendor=vendor?unpack(await readFile(new URL('../../assets/models/night-market-v2/vendor.glb',import.meta.url))):null;
  const original=newVendor?Float32Array.from(newVendor.positions):new Float32Array(bytes.buffer.slice(bytes.byteOffset+old.verticesOffset,bytes.byteOffset+old.verticesOffset+old.verticesCount*4));
  let radius=0;for(let j=0;j<original.length;j+=3)radius=Math.max(radius,Math.hypot(original[j],original[j+2]));
  // The broad silhouettes of the higher tiers already fit the original ring.
  // Keep those authored proportions; only the small foreground keepsakes grow.
  const factor=!vendor&&old.tier==='front'?.135/radius:1;
  const positions=Float32Array.from(original,v=>v*factor),indices=newVendor?Buffer.from(new Uint32Array(newVendor.indices).buffer):bytes.subarray(old.indicesOffset,old.indicesOffset+old.indicesCount*4);
  let x,z,top;
  if(vendor){x=2.48;z=-1.45;top=0;}
  else if(i<12){x=(i-5.5)*.40;z=1.30;top=.12;}
  else if(i<20){x=(i-15.5)*.54;z=.43;top=.29;}
  else if(i<26){x=(i-22.5)*.68;z=-.44;top=.46;}
  else{x=(i-27.5)*1.10;z=-1.31;top=.64;}
  const box=new T.Box3().setFromArray(positions),vertices=Buffer.from(positions.buffer),height=box.max.y-box.min.y;
  let baseRadius=0;for(let j=0;j<positions.length;j+=3)if(positions[j+1]<.05)baseRadius=Math.max(baseRadius,Math.hypot(positions[j],positions[j+2]));
  let neckRadius=0,neckX=0,neckZ=0;
  if(vendor){const neck=[];for(let j=0;j<positions.length;j+=3)if(positions[j+1]>height*.81&&positions[j+1]<height*.85)neck.push(positions[j],positions[j+1],positions[j+2]);const neckBox=new T.Box3().setFromArray(neck);neckX=(neckBox.min.x+neckBox.max.x)/2;neckZ=(neckBox.min.z+neckBox.max.z)/2;for(let j=0;j<neck.length;j+=3)neckRadius=Math.max(neckRadius,Math.hypot(neck[j]-neckX,neck[j+2]-neckZ));}
  targets.push({...old,file:vendor?'../environment-v2/vendor.glb':old.file.startsWith('../')?old.file:'../lineup-v4/'+old.file,x,z,top,scale:vendor?1:old.scale*factor,center:vendor?[0,0,0]:old.center,height,radius:vendor?neckRadius:baseRadius,
   ...(vendor?{catchX:x+neckX,catchZ:z+neckZ,catchMinY:height*.71,catchMaxY:height*.84}:{}),
   verticesOffset:offset,verticesCount:positions.length,indicesOffset:offset+vertices.length,indicesCount:indices.length/4});
  buffers.push(vertices,indices);offset+=vertices.length+indices.length;
 }
 await mkdir(out,{recursive:true});await writeFile(new URL('collision.bin',out),Buffer.concat(buffers));
 await writeFile(new URL('manifest.json',out),JSON.stringify({version:'rapier-0.21-v5',bytes:offset,targets},null,2));
 await copyFile(new URL('../../assets/models/night-market-v2/vendor.glb',import.meta.url),new URL('environment-v2/vendor.glb',root));
 // Keep v5 worlds frozen. Narrow tops and matching colliders belong to v6.
 const slim=new URL('lineup-v6/',root);await mkdir(slim,{recursive:true});
 await copyFile(new URL('collision.bin',out),new URL('collision.bin',slim));
 await writeFile(new URL('manifest.json',slim),JSON.stringify({version:'rapier-0.21-v6',bytes:offset,targets:targets.map(t=>t.kind==='vendor'?t:{...t,stoolSize:.32,stoolThickness:.024})},null,2));
 // New character geometry gets its own collision world; existing rounds remain replayable.
 const animated=new URL('lineup-v7/',root);await mkdir(animated,{recursive:true});
 const actorBytes=await readFile(new URL('../../assets/models/vendor-animation-v1/vendor.glb',import.meta.url)),actor=unpack(actorBytes),parts=[],v7=[];let cursor=0;
 for(const t of targets){
  const vendor=t.kind==='vendor',positions=vendor?Float32Array.from(actor.positions):null;
  const vertices=vendor?Buffer.from(positions.buffer):buffers[v7.length*2],indices=vendor?Buffer.from(new Uint32Array(actor.indices).buffer):buffers[v7.length*2+1];
  let extra={stoolSize:.32,stoolThickness:.024};
  if(vendor){const box=new T.Box3().setFromArray(positions),height=box.max.y-box.min.y,neck=[];for(let i=0;i<positions.length;i+=3)if(positions[i+1]>height*.81&&positions[i+1]<height*.85)neck.push(positions[i],positions[i+1],positions[i+2]);const b=new T.Box3().setFromArray(neck),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;let radius=0;for(let i=0;i<neck.length;i+=3)radius=Math.max(radius,Math.hypot(neck[i]-cx,neck[i+2]-cz));extra={file:'../vendor-animation-v1/vendor.glb',height,radius,catchX:t.x+cx,catchZ:t.z+cz,catchMinY:height*.71,catchMaxY:height*.84};}
  v7.push({...t,...extra,verticesOffset:cursor,verticesCount:vertices.length/4,indicesOffset:cursor+vertices.length,indicesCount:indices.length/4});parts.push(vertices,indices);cursor+=vertices.length+indices.length;
 }
 await writeFile(new URL('manifest.json',animated),JSON.stringify({version:'rapier-0.21-v7',bytes:cursor,targets:v7},null,2));await writeFile(new URL('collision.bin',animated),Buffer.concat(parts));
 await mkdir(new URL('vendor-animation-v1/',root),{recursive:true});await writeFile(new URL('vendor-animation-v1/vendor.glb',root),actorBytes);
 // v8: the complete character is smaller, never just the head. Tighten the rows.
 const compact=new URL('lineup-v8/',root);await mkdir(compact,{recursive:true});
 const naturalBytes=await readFile(new URL('../../assets/models/vendor-natural-v1/vendor.glb',import.meta.url)),natural=unpack(naturalBytes),v8=[],compactParts=[];let compactOffset=0;
 for(let i=0;i<v7.length;i++){
  const old=v7[i],vendor=old.kind==='vendor',positions=vendor?Float32Array.from(natural.positions):null,vertices=vendor?Buffer.from(positions.buffer):parts[i*2],indices=vendor?Buffer.from(new Uint32Array(natural.indices).buffer):parts[i*2+1];
  let extra={x:old.x*.80,z:1.3+(old.z-1.3)*.82,stoolSize:.30};
  if(vendor){const box=new T.Box3().setFromArray(positions),height=box.max.y-box.min.y,neck=[];for(let j=0;j<positions.length;j+=3)if(positions[j+1]>height*.80&&positions[j+1]<height*.84)neck.push(positions[j],positions[j+1],positions[j+2]);const b=new T.Box3().setFromArray(neck),cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;let radius=0;for(let j=0;j<neck.length;j+=3)radius=Math.max(radius,Math.hypot(neck[j]-cx,neck[j+2]-cz));extra={file:'../vendor-natural-v1/vendor.glb',x:0,z:-1.05,height,radius,catchX:cx,catchZ:-1.05+cz,catchMinY:height*.70,catchMaxY:height*.84};}
  v8.push({...old,...extra,verticesOffset:compactOffset,verticesCount:vertices.length/4,indicesOffset:compactOffset+vertices.length,indicesCount:indices.length/4});compactParts.push(vertices,indices);compactOffset+=vertices.length+indices.length;
 }
 await writeFile(new URL('manifest.json',compact),JSON.stringify({version:'rapier-0.21-v8',bytes:compactOffset,targets:v8},null,2));await writeFile(new URL('collision.bin',compact),Buffer.concat(compactParts));
 await mkdir(new URL('vendor-natural-v1/',root),{recursive:true});await writeFile(new URL('vendor-natural-v1/vendor.glb',root),naturalBytes);
 // v9: forty positions reuse thirty catalogue designs. Instance IDs stay separate.
 const rows=[
  ['festival-rattle','market-lantern','gold-ingot','tiger-shoe','lucky-pouch','tanghulu','fortune-dumpling','swallow-kite','market-lantern','lucky-pouch','plum-fan','flower-bun','gold-ingot','ruyi-persimmon','lotus-pod','festival-rattle'],
  ['fortune-pig','bamboo-panda','jade-rabbit','ruyi-gourd','fortune-pig','lotus-frog','zongzi-spirit','cloth-tiger','fortune-deer','bamboo-panda','jade-rabbit','lotus-frog'],
  ['money-toad','jade-pixiu','celadon-qilin','enamel-luduan','cloud-crane','jade-cabbage','money-toad','jade-cabbage'],
  ['brocade-lion','auspicious-koi','peony-phoenix','jinxiu-dragon']
 ];
 const forty=new URL('lineup-v9/',root);await mkdir(forty,{recursive:true});const v9=[],fortyParts=[],counts=new Map();let fortyOffset=0;
 for(let row=0;row<rows.length;row++)for(let i=0;i<rows[row].length;i++){
  const productId=rows[row][i],index=v8.findIndex(t=>t.id===productId),source=v8[index],copy=(counts.get(productId)??0)+1;counts.set(productId,copy);
  const vertices=compactParts[index*2],indices=compactParts[index*2+1],x=(i-(rows[row].length-1)/2)*[.335,.44,.60,.88][row],target={...source,id:copy===1?productId:productId+'--copy-'+copy,productId,x,stoolSize:row===0?.29:.30,verticesOffset:fortyOffset,verticesCount:vertices.length/4,indicesOffset:fortyOffset+vertices.length,indicesCount:indices.length/4};
  v9.push(target);fortyParts.push(vertices,indices);fortyOffset+=vertices.length+indices.length;
 }
 const vendor=v8.at(-1),vendorVertices=compactParts.at(-2),vendorIndices=compactParts.at(-1);v9.push({...vendor,verticesOffset:fortyOffset,indicesOffset:fortyOffset+vendorVertices.length});fortyParts.push(vendorVertices,vendorIndices);fortyOffset+=vendorVertices.length+vendorIndices.length;
 await writeFile(new URL('manifest.json',forty),JSON.stringify({version:'rapier-0.21-v9',bytes:fortyOffset,targets:v9},null,2));await writeFile(new URL('collision.bin',forty),Buffer.concat(fortyParts));
 console.log('Prepared compact 12 / 8 / 6 / 4 night-market layout; original model files reused.');
}
