import {GAME_SHARE} from './daily-tasks.js';

export function imageShareData(file:File):ShareData{return {...GAME_SHARE,files:[file]};}
export function canShareImage(file:File,device:Pick<Navigator,'share'|'canShare'>=navigator):boolean{
 try{return typeof device.share==='function'&&typeof device.canShare==='function'&&device.canShare({files:[file]});}catch{return false;}
}

/** Export only the live game canvas, with public branding and confirmed score. */
export async function createGameShareImage(frame:HTMLCanvasElement,mode:string,score:number):Promise<File>{
 if(!frame.width||!frame.height)throw new Error('The game view is not ready.');
 const canvas=document.createElement('canvas'),width=Math.min(1600,frame.width),height=Math.round(frame.height*width/frame.width);
 canvas.width=width;canvas.height=height+116;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image export is unavailable.');
 ctx.fillStyle='#142e27';ctx.fillRect(0,0,width,canvas.height);
 ctx.drawImage(frame,0,58,width,height);
 ctx.fillStyle='#f5d48a';ctx.font='bold 25px Georgia, serif';ctx.fillText('FolkPlay · TAOQUAN',22,37);
 ctx.font='16px sans-serif';ctx.fillText(`${mode} · ${score} points`,22,canvas.height-22);
 ctx.textAlign='right';ctx.fillText('folkplay.org',width-22,canvas.height-22);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Screenshot could not be saved.')),'image/png'));
 return new File([blob],'folkplay-taoquan.png',{type:'image/png'});
}
