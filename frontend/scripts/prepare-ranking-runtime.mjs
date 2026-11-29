import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.join(app,'node_modules/@dimforge/rapier3d-compat');
const pkg=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
if(pkg.version!=='0.21.0')throw new Error('Review the worker WASM adapter before changing Rapier version');
const source=await readFile(path.join(root,'dist/rapier.mjs'),'utf8');
const start=source.indexOf('function FC(){'),end=source.indexOf('function GC(){',start);
if(start<0||end-start<4000000||!source.slice(start,end).includes('module_or_path:oC.toByteArray('))throw new Error('Unexpected pinned Rapier initializer');
const generated=path.join(app,'worker/generated');await mkdir(generated,{recursive:true});
// Only the pinned package initializer changes: Workers imports a precompiled
// WASM module instead of compiling base64 bytes at request time. Physics is identical.
const patched='// Generated from @dimforge/rapier3d-compat 0.21.0 (Apache-2.0).\nimport workerWasm from "./rapier.wasm";\n'+source.slice(0,start)+'async function FC(){await EI({module_or_path:workerWasm});}'+source.slice(end).replace(/\/\/# sourceMappingURL=.*$/m,'');
await writeFile(path.join(generated,'rapier-worker.mjs'),patched);
await copyFile(path.join(root,'dist/rapier_wasm3d_bg.wasm'),path.join(generated,'rapier.wasm'));
await copyFile(path.join(root,'LICENSE'),path.join(generated,'RAPIER-LICENSE'));
console.log('Prepared pinned Worker-compatible Rapier WASM initializer.');

const flagPackage=path.join(app,'node_modules/flag-icons');
const flagTarget=path.join(app,'public/assets/flags');await mkdir(flagTarget,{recursive:true});
const countrySource=await readFile(path.join(app,'src/ranking.ts'),'utf8');
const codes=countrySource.match(/COUNTRY_CODES='([^']+)'/)[1].split(' ');
for(const code of codes)await copyFile(path.join(flagPackage,'flags/4x3',code.toLowerCase()+'.svg'),path.join(flagTarget,code.toLowerCase()+'.svg'));
await copyFile(path.join(flagPackage,'LICENSE'),path.join(flagTarget,'LICENSE'));
console.log('Prepared '+codes.length+' local country flags (flag-icons, MIT).');
