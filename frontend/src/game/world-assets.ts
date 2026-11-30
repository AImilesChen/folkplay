import type {CollisionManifest,PhysicsVersion} from './types.js';
import {assetDelivery,gameAssetUrl} from './asset-delivery.js';
import {unpackCollision} from './collision-pack.js';

/** Start network work before the large renderer/physics module finishes loading. */
export class WorldAssets {
 readonly base:string;
 readonly manifest:Promise<CollisionManifest>;
 readonly collision:Promise<ArrayBuffer>;
 private files=new Map<string,Promise<ArrayBuffer>>();
 constructor(readonly version:PhysicsVersion,private origin:string,private request:typeof fetch=fetch.bind(globalThis),concurrency=6){
  this.base=version==='rapier-0.21-v1'?'/assets/game/legacy-v1/':`/assets/game/lineup-${version.match(/v\d+$/)![0]}/`;
  this.collision=this.loadCollision();
  this.manifest=this.request(this.base+'manifest.json').then(async response=>{
   if(!response.ok)throw new Error('Manifest unavailable');
   const manifest=await response.json() as CollisionManifest;
   if(manifest.version!==version)throw new Error('Incompatible physics assets');
   const urls=[...new Set(manifest.targets.filter(t=>t.file).map(t=>this.url(t.file!)))];
   const queue:Array<{url:string;resolve:(value:ArrayBuffer)=>void;reject:(error:unknown)=>void}>=[];
   for(const url of urls){
    const promise=new Promise<ArrayBuffer>((resolve,reject)=>queue.push({url,resolve,reject}));
    // A later decode may consume this promise after a failed network response.
    void promise.catch(()=>{});this.files.set(url,promise);
   }
   const worker=async()=>{for(;;){const item=queue.shift();if(!item)return;try{item.resolve(await this.bytes(item.url));}catch(error){item.reject(error);}}};
   for(let i=0;i<Math.min(Math.max(1,concurrency),urls.length);i++)void worker();
   return manifest;
  });
  void this.manifest.catch(()=>{});void this.collision.catch(()=>{});
 }
 url(file:string):string{return new URL((this.version==='rapier-0.21-v1'?'/assets/game/':this.base)+file,this.origin).href;}
 private async loadCollision():Promise<ArrayBuffer>{
  if(['rapier-0.21-v10','rapier-0.21-v11'].includes(this.version)&&typeof DecompressionStream!=='undefined'){
   const packed=assetDelivery(this.base+'collision.bin')?.packed;
   if(packed)try{return unpackCollision(await this.gzip(packed));}catch{/* Retry the original lossless transport. */}
   try{return await this.gzip(gameAssetUrl(this.base+'collision.bin.gz'));}catch{/* Older deployments and browsers can use the original exact same bytes. */}
  }
  return this.bytes(this.base+'collision.bin');
 }
 private async gzip(url:string):Promise<ArrayBuffer>{const response=await this.request(url);if(!response.ok||!response.body)throw new Error('Compressed game asset unavailable');return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();}
 private async bytes(url:string):Promise<ArrayBuffer>{
  const entry=assetDelivery(new URL(url,this.origin).pathname);
  if(entry?.gzip&&typeof DecompressionStream!=='undefined')try{return await this.gzip(new URL(entry.gzip,this.origin).href);}catch{/* A failed compressed copy must not prevent a raw retry. */}
  const target=entry?new URL(entry.url,this.origin).href:url,response=await this.request(target);if(!response.ok)throw new Error('Game asset unavailable');return response.arrayBuffer();
 }
 async model(url:string):Promise<ArrayBuffer>{await this.manifest;const file=this.files.get(url);if(!file)throw new Error('Model is not in the versioned manifest');return file;}
}
