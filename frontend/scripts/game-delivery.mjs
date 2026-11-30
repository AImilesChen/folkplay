import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
export function packCollision(bytes,targets){
 const chunks=[],segments=[],unique=new Map();let offset=0,written=0;
 for(const t of targets){
  const end=t.indicesOffset+t.indicesCount*4,part=bytes.subarray(t.verticesOffset,end);
  if(t.verticesOffset!==written||part.length<1||end>bytes.length)throw new Error('Collider layout is not contiguous');
  const key=createHash('sha256').update(part).digest('hex');
  if(!unique.has(key)){unique.set(key,offset);chunks.push(part);offset+=part.length;}
  segments.push({offset:t.verticesOffset,source:unique.get(key),length:part.length});written=end;
 }
 if(written!==bytes.length)throw new Error('Collider bytes are not covered');
 const json=Buffer.from(JSON.stringify({bytes:bytes.length,segments})),prefix=Buffer.alloc(8);prefix.write('FPC1');prefix.writeUInt32LE(json.length,4);
 return Buffer.concat([prefix,json,...chunks]);
}
export async function prepareGameDelivery(app,dist){
 const assets={},written=new Set(),stats={modelsRaw:0,modelsGzip:0,collisionRaw:0,collisionGzip:0,collisionPackedGzip:0};
 await mkdir(path.join(dist,'assets/game/cache'),{recursive:true});
 const emit=async(bytes,extension)=>{
  const file='/assets/game/cache/'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+extension;
  if(!written.has(file)){await writeFile(path.join(dist,file),bytes);written.add(file);}return file;
 };
 const add=async(file)=>{
  if(assets[file])return assets[file];const bytes=await readFile(path.join(dist,file)),entry={url:await emit(bytes,path.extname(file))};
  if(file.endsWith('.glb')){const gzip=gzipSync(bytes,{level:9});entry.gzip=await emit(gzip,'.glb.gz');stats.modelsRaw+=bytes.length;stats.modelsGzip+=gzip.length;}
  assets[file]=entry;return entry;
 };
 for(const version of ['v10','v11']){
  const base='/assets/game/lineup-'+version+'/',manifest=JSON.parse(await readFile(path.join(dist,base,'manifest.json'),'utf8'));
  for(const target of manifest.targets)if(target.file)await add(path.posix.resolve(base,target.file));
  const file=base+'collision.bin',bytes=await readFile(path.join(dist,file)),entry=await add(file),packed=gzipSync(packCollision(bytes,manifest.targets),{level:9});
  entry.packed=await emit(packed,'.pack.gz');await add(file+'.gz');
  if(version==='v11'){stats.collisionRaw=bytes.length;stats.collisionGzip=gzipSync(bytes,{level:9}).length;stats.collisionPackedGzip=packed.length;}
 }
 for(const file of ['/assets/game/environment-v2/backdrop.webp','/assets/game/environment-v2/paving.webp','/assets/game/environment-v3/night-market.webp','/assets/game/vendor-sprite-v1/greeting.webp','/assets/game/vendor-sprite-v2/performance.webp','/assets/game/vendor-sprite-v3/reactions.webp'])await add(file);
 const root=path.join(app,'node_modules/@dimforge/rapier3d-compat'),pkg=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
 if(pkg.version!=='0.21.0')throw new Error('Review browser WASM delivery before upgrading Rapier');
 const wasm=await readFile(path.join(root,'dist/rapier_wasm3d_bg.wasm')),wasmUrl=await emit(wasm,'.wasm');
 const source=await readFile(path.join(root,'dist/rapier.mjs'),'utf8'),start=source.indexOf('function FC(){'),end=source.indexOf('function GC(){',start);
 if(start<0||end-start<4000000||!source.slice(start,end).includes('module_or_path:oC.toByteArray('))throw new Error('Unexpected pinned Rapier browser initializer');
 const rapier='// @dimforge/rapier3d-compat 0.21.0, Apache-2.0. Original WASM bytes.\n'+source.slice(0,start)+'async function FC(){await EI({module_or_path:'+JSON.stringify(wasmUrl)+'});}'+source.slice(end).replace(/\/\/# sourceMappingURL=.*$/m,'');
 await writeFile(path.join(dist,'assets/game/cache/RAPIER-LICENSE.txt'),await readFile(path.join(root,'LICENSE')));
 return {assets,wasmUrl,stats,plugin:{name:'game-delivery',setup(build){
  build.onLoad({filter:/[\\/]game[\\/]asset-delivery\.ts$/},()=>({contents:'export const GAME_ASSETS='+JSON.stringify(assets)+';export function assetDelivery(path){return GAME_ASSETS[path];}export function gameAssetUrl(path){return GAME_ASSETS[path]?.url??path;}',loader:'js'}));
  build.onLoad({filter:/[\\/]rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/},()=>({contents:rapier,loader:'js',resolveDir:root}));
 }}};
}
