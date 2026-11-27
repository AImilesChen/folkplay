import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import * as T from 'three';
import {prepareNightMarket} from './prepare-night-market.mjs';
import {prepareFiveRows} from './prepare-five-rows.mjs';
import {prepareStaggeredStall} from './prepare-staggered-stall.mjs';
const lineup=JSON.parse(await readFile(new URL('../game-lineup.json',import.meta.url)));
const refinements=JSON.parse(await readFile(new URL('../model-refinements.json',import.meta.url)));
const source=new URL('../../assets/models/lineup-v3/',import.meta.url),out=new URL('../public/assets/game/lineup-v4/',import.meta.url);
await mkdir(out,{recursive:true});
function unpack(buffer){const view=new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength);if(view.getUint32(0,true)!==0x46546c67)throw new Error('Invalid GLB');const length=view.getUint32(12,true),gltf=JSON.parse(buffer.subarray(20,20+length).toString()),bin=buffer.subarray(28+length),sizes={5121:1,5123:2,5125:4,5126:4},types={SCALAR:1,VEC3:3},getters={5121:'getUint8',5123:'getUint16',5125:'getUint32',5126:'getFloat32'};
 const accessor=id=>{const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView],n=types[a.type],size=sizes[a.componentType],dv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength),result=[];for(let i=0;i<a.count;i++)for(let j=0;j<n;j++)result.push(dv[getters[a.componentType]]((v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??n*size)+j*size,true));return result;};
 const positions=[],indices=[];const visit=(id,parent)=>{const n=gltf.nodes[id],local=new T.Matrix4();if(n.matrix)local.fromArray(n.matrix);else local.compose(new T.Vector3(...(n.translation??[0,0,0])),new T.Quaternion(...(n.rotation??[0,0,0,1])),new T.Vector3(...(n.scale??[1,1,1])));const matrix=parent.clone().multiply(local);if(n.mesh!==undefined)for(const p of gltf.meshes[n.mesh].primitives){const v=accessor(p.attributes.POSITION),ix=p.indices===undefined?Array.from({length:v.length/3},(_,i)=>i):accessor(p.indices),offset=positions.length/3;for(let i=0;i<v.length;i+=3){const point=new T.Vector3(v[i],v[i+1],v[i+2]).applyMatrix4(matrix);positions.push(point.x,point.y,point.z);}indices.push(...ix.map(i=>i+offset));}for(const child of n.children??[])visit(child,matrix);};for(const id of gltf.scenes[gltf.scene??0].nodes)visit(id,new T.Matrix4());return{positions,indices};}
const targets=[],buffers=[];let offset=0;
for(let i=0;i<=lineup.products.length;i++){
 const vendor=i===30,p=vendor?{id:'vendor-head',name:'The Stallholder',tier:'vendor',points:3}:lineup.products[i],originalFile=vendor?'vendor.glb':p.id+'.glb',override=refinements.overrides[p.id],file=override?originalFile:'../lineup-v3/'+originalFile;
 const input=override?new URL('../../'+override.source,import.meta.url):new URL(originalFile,source);
 const data=unpack(await readFile(input)),box=new T.Box3().setFromArray(data.positions),center=[(box.min.x+box.max.x)/2,box.min.y,(box.min.z+box.max.z)/2];let rad=0;for(let j=0;j<data.positions.length;j+=3)rad=Math.max(rad,Math.hypot(data.positions[j]-center[0],data.positions[j+2]-center[2]));
 const wanted={front:.11,middle:.125,back:.139,far:.143,featured:.145},extent=p.id==='jade-pixiu'?.126:p.id==='jinxiu-dragon'?.132:wanted[p.tier],scale=vendor?1:extent/rad;
 const positions=data.positions.map((v,j)=>(v-center[j%3])*scale),height=(box.max.y-box.min.y)*scale;
 let x,z,top;if(vendor){x=1.94;z=-1.35;top=0;}else if(i<12){const row=Math.floor(i/6);x=(i%6-2.5)*.55+(row?.07:0);z=1.35-row*.56;top=.11+row*.07;}else if(i<20){const n=i-12,row=Math.floor(n/4);x=(n%4-1.5)*(row?.76:.66);z=.18-row*.58;top=.26+row*.09;}else if(i<26){x=(i-22.5)*.55;z=-1.01;top=.44;}else if(i<29){x=(i-27)*1.0;z=-1.63;top=.59;}else{x=0;z=-2.22;top=.79;}
 let radius=0;for(let j=0;j<positions.length;j+=3)if(positions[j+1]<.05)radius=Math.max(radius,Math.hypot(positions[j],positions[j+2]));
 const v=Buffer.from(new Float32Array(positions).buffer),ix=Buffer.from(new Uint32Array(data.indices).buffer);
 let headRegion={};if(vendor){const neck=[];for(let j=0;j<positions.length;j+=3)if(positions[j+1]>height*.81&&positions[j+1]<height*.85)neck.push(positions[j],positions[j+1],positions[j+2]);const neckBox=new T.Box3().setFromArray(neck),cx=(neckBox.min.x+neckBox.max.x)/2,cz=(neckBox.min.z+neckBox.max.z)/2;radius=0;for(let j=0;j<neck.length;j+=3)radius=Math.max(radius,Math.hypot(neck[j]-cx,neck[j+2]-cz));headRegion={catchMinY:height*.71,catchMaxY:height*.84,catchX:x+cx,catchZ:z+cz};}
 targets.push({...p,file,x,z,top,scale,center,radius,height,kind:vendor?'vendor':'product',...headRegion,verticesOffset:offset,verticesCount:positions.length,indicesOffset:offset+v.length,indicesCount:data.indices.length});buffers.push(v,ix);offset+=v.length+ix.length;if(override)await copyFile(input,new URL(file,out));
}
await writeFile(new URL('collision.bin',out),Buffer.concat(buffers));await writeFile(new URL('manifest.json',out),JSON.stringify({version:refinements.version,bytes:offset,targets},null,2));
const series={front:'Market keepsakes',middle:'Folk companions',back:'Treasures of China',far:'Festival legends',featured:'Festival legends'};
const catalog=lineup.products.map(p=>({...p,series:series[p.tier],image:refinements.overrides[p.id]?.image??'/assets/game/products/'+p.id+'.webp',note:'Actual reconstructed 3D model render'}));
await writeFile(new URL('../src/catalog.ts',import.meta.url),'// Generated from game-lineup.json. 30 distinct real meshes.\nexport interface Product {id:string;name:string;zh:string;tier:string;points:number;series:string;image:string;note:string}\nexport const CATALOG:readonly Product[]='+JSON.stringify(catalog,null,2)+';\nexport const productById=(id:string)=>CATALOG.find(p=>p.id===id);\n');
console.log('Prepared 30 unique products and independent vendor mesh;',offset,'collision bytes');
await prepareNightMarket(unpack);
await prepareFiveRows();
await prepareStaggeredStall();

const specialManifest=JSON.parse(await readFile(new URL('../public/assets/game/lineup-v11/manifest.json',import.meta.url),'utf8'));
const specialTargets=specialManifest.targets.filter(t=>t.kind!=='vendor').map(t=>({id:t.id,product:t.productId??t.id,points:t.points}));
await writeFile(new URL('../src/special-targets.ts',import.meta.url),'// Generated from the current forty-position collision manifest.\nexport const SPECIAL_TARGETS='+JSON.stringify(specialTargets)+' as const;\n');
