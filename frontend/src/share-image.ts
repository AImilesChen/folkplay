import {GAME_SHARE} from './daily-tasks.js';

export function imageShareData(file:File):ShareData{return {...GAME_SHARE,files:[file]};}
export function canShareImage(file:File,device:Pick<Navigator,'share'|'canShare'>=navigator):boolean{
 try{return typeof device.share==='function'&&typeof device.canShare==='function'&&device.canShare({files:[file]});}catch{return false;}
}

export type SharePlatform='facebook'|'x';
export function platformShareUrl(platform:SharePlatform,cardUrl:string):string{
 const card=new URL(cardUrl);
 if(!/^\/share\/[a-f0-9]{32}\/$/.test(card.pathname)||card.search||card.hash||!['https:','http:'].includes(card.protocol))throw new Error('Invalid game card link.');
 const target=new URL(platform==='facebook'?'https://www.facebook.com/sharer/sharer.php':'https://x.com/intent/post');
 target.searchParams.set(platform==='facebook'?'u':'url',card.href);
 if(platform==='x')target.searchParams.set('text','My TAOQUAN night-market game. Can you beat my score?');
 return target.href;
}

/** Re-encode the game-only PNG for a small public card. Download keeps the original PNG. */
export async function publicShareImage(file:File):Promise<Blob>{
 const bitmap=await createImageBitmap(file);
 try{
  const scale=Math.min(1,1200/bitmap.width,1400/bitmap.height),canvas=document.createElement('canvas');
  canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Screenshot export is unavailable.');
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.82,.68,.5]){
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Screenshot export failed.')),'image/jpeg',quality));
   if(blob.size<=250000)return blob;
  }
  throw new Error('The screenshot is too large. Save the original image instead.');
 }finally{bitmap.close();}
}

export async function publishShareCard(file:File,mode:string,score:number):Promise<string>{
 const image=await publicShareImage(file);
 const response=await fetch(`/api/share-cards?mode=${encodeURIComponent(mode)}&score=${score}`,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:image,signal:AbortSignal.timeout(20000)});
 const result=await response.json().catch(()=>({error:'Sharing is temporarily unavailable.'})) as {url?:string;error?:string};
 if(!response.ok||!result.url)throw new Error(result.error||'The game card could not be prepared.');
 const url=new URL(result.url);if(url.origin!==location.origin)throw new Error('Invalid game card link.');
 platformShareUrl('x',url.href);return url.href;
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
