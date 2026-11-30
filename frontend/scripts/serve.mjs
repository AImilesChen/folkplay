import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const candidate=process.argv.includes('--candidate');
export const root=path.join(app,candidate?'dist-release':'dist');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon','.xml':'application/xml','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.glb':'model/gltf-binary','.bin':'application/octet-stream','.wasm':'application/wasm','.wav':'audio/wav'};
const headers={'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",'Cache-Control':'no-cache'};
export function createPreviewServer(directory=candidate?'dist-release':'dist'){
 if(!['dist','dist-release','dist-production'].includes(directory))throw new Error('Unknown preview directory');
 const serverRoot=path.join(app,directory);
 return http.createServer(async(req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,headers);res.end();return;}
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname.includes('\\')||pathname.includes('\0')||pathname.split('/').some(p=>p.startsWith('.'))||['/_headers','/_redirects'].includes(pathname)){res.writeHead(404,headers);res.end();return;}
  let rel=pathname.replace(/^\//,'');let target=path.resolve(serverRoot,rel);let status=200;
  if(!target.startsWith(serverRoot+path.sep)&&target!==serverRoot){res.writeHead(403,headers);res.end();return;}
  try{
   let info;try{info=await stat(target);}catch{if(!path.extname(target)){target+='.html';info=await stat(target);}else throw new Error('missing');}
   if(info.isDirectory()){
    if(!pathname.endsWith('/')){res.writeHead(307,{...headers,Location:pathname+'/'});res.end();return;}target=path.join(target,'index.html');
   }else if(pathname.endsWith('.html')&&!['/404.html'].includes(pathname)){
    res.writeHead(307,{...headers,Location:pathname.replace(/\/index\.html$/,'/').replace(/\.html$/,'')});res.end();return;
   }
   await stat(target);
  }catch{target=path.join(serverRoot,'404.html');status=404;}
  const bytes=await readFile(target);res.writeHead(status,{...headers,'Content-Type':mime[path.extname(target)]||'application/octet-stream','Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
 }catch{res.writeHead(500,headers);res.end('Preview server error');}
 });}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||(candidate?8789:8788));createPreviewServer().listen(port,'127.0.0.1',()=>console.log(`FolkPlay frontend preview: http://127.0.0.1:${port}/`));
}
