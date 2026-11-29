import {mkdir,copyFile} from 'node:fs/promises';
const icons=['home','target-arrow','trophy','gift','receipt','settings','user','coins','circles','arrows-exchange','cloud-check','cloud','brand-google','device-desktop','arrow-right','lock','check','edit','info-circle','circle-check','circle-x','clock','share','rosette','toggle-left','toggle-right','trash','help-circle','stack-2'];
const output=new URL('../public/assets/account-icons/',import.meta.url);await mkdir(output,{recursive:true});
for(const name of icons)await copyFile(new URL('../node_modules/@tabler/icons/icons/outline/'+name+'.svg',import.meta.url),new URL(name+'.svg',output));
await copyFile(new URL('../node_modules/@tabler/icons/icons/filled/player-play.svg',import.meta.url),new URL('player-play-filled.svg',output));
await copyFile(new URL('../node_modules/@tabler/icons/LICENSE',import.meta.url),new URL('LICENSE.txt',output));
console.log('Prepared 31 licensed account icons.');
