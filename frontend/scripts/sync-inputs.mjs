import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const handoff=path.resolve(app,'../design/handoff-v1');
await mkdir(path.join(app,'src'),{recursive:true});
const rules=JSON.parse(await readFile(path.join(handoff,'rules.json'),'utf8'));
await writeFile(path.join(app,'src/runtime-rules.ts'),`// Generated from design/handoff-v1/rules.json.\nexport default ${JSON.stringify(rules,null,2)} as const;\n`);
const config=JSON.parse(await readFile(path.join(app,'site.config.json'),'utf8'));
const voiceLines=JSON.parse(await readFile(path.join(app,'vendor-lines.json'),'utf8'));
await writeFile(path.join(app,'src/runtime-voice-lines.ts'),`// Generated original event dialogue.\nexport default ${JSON.stringify(voiceLines,null,2)} as const;\n`);
await writeFile(path.join(app,'src/runtime-config.ts'),`// Generated public configuration; never put secrets here.\nconst config = ${JSON.stringify(config,null,2)} as const;\nexport default config as Omit<typeof config,'stage'> & {readonly stage:'frontend-preview'|'release-candidate'|'production'};\n`);
for(const name of ['tokens.css','ui.css','closure.css']){
 await mkdir(path.join(app,'public/styles'),{recursive:true});
 await copyFile(path.join(handoff,name),path.join(app,'public/styles',name));
}
console.log('Synced accepted rules and design styles.');
