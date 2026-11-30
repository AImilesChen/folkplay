import {readFile,writeFile,mkdir,cp,readdir,stat,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {renderPage} from '../.compiled/components.js';
import {newProgress} from '../.compiled/model.js';
import config from '../.compiled/runtime-config.js';
import {build as bundle} from 'esbuild';
import {buildProfile,isPublicRoute,isIndexableRoute} from './build-profile.mjs';
import {prepareGameDelivery} from './game-delivery.mjs';
const profile=buildProfile(config,process.argv.slice(2));
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dist=path.join(app,profile.directory);
const origin=config.siteOrigin.replace(/\/$/,'');
// Only remove this script's explicit generated output, after checking its absolute parent.
if(path.dirname(dist)!==app||!['dist','dist-release','dist-production'].includes(path.basename(dist)))throw new Error('Unsafe build output path');
await rm(dist,{recursive:true,force:true});
await mkdir(dist,{recursive:true});
await cp(path.join(app,'public'),dist,{recursive:true});
// Transport compression only: decompression restores the original versioned collider bytes.
for(const version of ['v10','v11']){
 const file=path.join(dist,'assets/game/lineup-'+version+'/collision.bin');
 await writeFile(file+'.gz',gzipSync(await readFile(file),{level:9}));
}
if(!profile.publicBuild)await cp(path.join(app,'.compiled'),path.join(dist,'js'),{recursive:true,filter:source=>!source.endsWith('.d.ts')});
const delivery=await prepareGameDelivery(app,dist);
const bundled=await bundle({entryPoints:[path.join(app,'src/app.ts')],bundle:true,splitting:true,format:'esm',platform:'browser',target:'es2022',outdir:path.join(dist,'js'),entryNames:'app',chunkNames:'chunks/[name]-[hash]',minify:true,metafile:true,legalComments:'external',plugins:[delivery.plugin,{name:'build-runtime-config',setup(build){build.onLoad({filter:/runtime-config\.ts$/},()=>({contents:'export default '+JSON.stringify(profile.runtime)+';',loader:'ts'}));}}]});
const engineFile=Object.keys(bundled.metafile.outputs).find(file=>/three-engine-[^/]+\.js$/.test(file.replaceAll('\\','/')));
if(!engineFile)throw new Error('Game engine chunk missing');
const gamePreloads=`<link rel="modulepreload" href="/js/chunks/${path.basename(engineFile)}"><link rel="preload" as="fetch" type="application/wasm" crossorigin href="${delivery.wasmUrl}">`;
const routes=[
 {url:'/account/',file:'account/index.html',title:'My Account | FolkPlay',description:'Your private FolkPlay account: saved rings, scores, rankings, collectibles and membership.',canonical:'/account/'},
 {url:'/leaderboard/',file:'leaderboard/index.html',title:'TAOQUAN Leaderboards: Total, Daily & Weekly | FolkPlay',description:'See verified TAOQUAN total points, daily and weekly challenges. Browse worldwide rankings or filter by country and region.',canonical:'/leaderboard/'},
 {url:'/daily-challenge/',file:'daily-challenge/index.html',title:'TAOQUAN Daily Challenge: 20 Rings | FolkPlay',description:'One free formal TAOQUAN ring-toss challenge per UTC day. Twenty rings, equal conditions and server-verified points for daily and weekly leaderboards.',canonical:'/daily-challenge/'},
 {url:'/',file:'index.html',title:'TAOQUAN — Chinese Night-Market Ring Toss | FolkPlay',description:'Play TAOQUAN, a Chinese night-market ring-toss game. Discover four modes, learn what counts as a catch and collect virtual figurines in your browser.',canonical:'/'},
 {url:'/games/ring-toss/',file:'games/ring-toss/index.html',title:'TAOQUAN · FolkPlay',description:'The TAOQUAN game page on FolkPlay. A Chinese night-market ring-toss game with finite ring packs and virtual collectibles.',canonical:'/'},
 {url:'/how-to-play/',file:'how-to-play/index.html',title:'How to Play TAOQUAN: Controls, Catches and Scoring | FolkPlay',description:'Learn TAOQUAN with illustrated controls and catch examples. Understand points, streak bonuses, four game modes, daily coins and saving your progress.',canonical:'/how-to-play/'},
 {url:'/pricing/',file:'pricing/index.html',title:'Plus Membership & Coin Packs | FolkPlay',description:'Compare FolkPlay Plus monthly membership and one-time TAOQUAN coin packs. Understand daily coins, subscriptions, purchases and free play.',canonical:'/pricing/'},
 {url:'/collection/',file:'collection/index.html',title:'My TAOQUAN Collection · FolkPlay',description:'View and filter your virtual TAOQUAN keepsakes. Play as a guest or log in with Google to save your account collection across devices.',canonical:'/collection/'},
 {url:'/privacy',file:'privacy.html',title:'Privacy Notice · FolkPlay',description:'Learn how FolkPlay handles browser progress, privacy choices, website delivery and support requests.',canonical:'/privacy'},
 {url:'/terms',file:'terms.html',title:'Terms of Use · FolkPlay',description:'Rules for adult-only TAOQUAN play, virtual resources and local progress on FolkPlay.',canonical:'/terms'},
 {url:'/contact',file:'contact.html',title:'Contact · FolkPlay',description:'FolkPlay operator information: mileschen, an individual operator in mainland China. Contact support@folkplay.org for game and privacy questions.',canonical:'/contact'},
 {url:'/404.html',file:'404.html',title:'Page Not Found · FolkPlay',description:'This FolkPlay page could not be found. Return to TAOQUAN or the game guide.',canonical:null},
 {url:'/__dev/ui/',file:'__dev/ui/index.html',title:'Internal Frontend UI Test Lab · FolkPlay',description:'Internal manual frontend test fixtures. Not a public game, ranking, payment or 3D-physics demonstration.',canonical:null}
 ,{url:'/__dev/game/',file:'__dev/game/index.html',title:'Internal Real Game Diagnostics · FolkPlay',description:'Isolated real-engine tests. No forced outcomes or public rankings.',canonical:null}
 ,{url:'/__dev/game/v8/',file:'__dev/game/v8/index.html',title:'Compact Stall Preview · FolkPlay',description:'Separate v8 local test progress; previous saved rounds remain untouched.',canonical:null}
 ,{url:'/__dev/game/v9/',file:'__dev/game/v9/index.html',title:'Forty Prize Stall Preview · FolkPlay',description:'Separate forty-position test progress; previous saved rounds remain untouched.',canonical:null}
];
routes.push({url:'/__dev/game/v10/',file:'__dev/game/v10/index.html',title:'Five-Row Stall & Sprite Vendor · FolkPlay',description:'Independent five-row gameplay and authored character animation test.',canonical:null});
routes.push({url:'/__dev/game/v11/',file:'__dev/game/v11/index.html',title:'Staggered Stall Preview · FolkPlay',description:'Independent staggered stall, game modes and ring exchange preview.',canonical:null});
routes.push({url:'/__dev/game/special/',file:'__dev/game/special/index.html',title:'Special Modes Playtest · FolkPlay',description:'Isolated real-physics special-mode acceptance testing.',canonical:null});
const initial=newProgress(Date.UTC(2026,10,25));
const selectedRoutes=profile.publicBuild?routes.filter(r=>isPublicRoute(r.url)):routes;
for(const r of selectedRoutes){
 const structured={ '@context':'https://schema.org','@type':r.url==='/'?'WebSite':'WebPage',name:r.title,...(r.canonical?{url:origin+r.canonical}:{}),inLanguage:'en' };
 const criticalGame=['/','/games/ring-toss/','/daily-challenge/'].includes(r.url)||r.url.startsWith('/__dev/game/');
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="${profile.indexable&&isIndexableRoute(r.url)?'index,follow':(profile.indexable?'noindex,follow':'noindex,nofollow')}"><title>${r.title}</title><meta name="description" content="${r.description}">${r.canonical?`<link rel="canonical" href="${origin}${r.canonical}">`:''}<meta property="og:type" content="website"><meta property="og:site_name" content="FolkPlay"><meta property="og:title" content="${r.title}"><meta property="og:description" content="${r.description}"><meta property="og:image" content="${origin}/assets/brand/og-1200x630.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">${r.canonical?`<meta property="og:url" content="${origin}${r.canonical}">`:''}<meta name="theme-color" content="#29180f"><link rel="icon" href="/assets/brand/folkplay-favicon.ico"><link rel="icon" type="image/png" sizes="32x32" href="/assets/brand/folkplay-icon-32.png"><link rel="apple-touch-icon" href="/assets/brand/folkplay-apple-touch-icon.png">${criticalGame?gamePreloads:''}<link rel="stylesheet" href="/styles/ui.css"><link rel="stylesheet" href="/styles/closure.css"><link rel="stylesheet" href="/styles/app.css"><link rel="stylesheet" href="/styles/editorial.css"><link rel="stylesheet" href="/styles/pricing.css"><link rel="stylesheet" href="/styles/leaderboard.css">${r.url==='/account/'?'<link rel="stylesheet" href="/styles/account.css">':''}<script type="application/ld+json">${JSON.stringify(structured)}</script><script type="module" src="/js/app.js"></script></head><body data-route="${r.url}"><a class="skip-link" href="#site">Skip to content</a><main id="site">${renderPage(r.url,initial)}</main><dialog id="app-dialog" class="live-dialog" aria-modal="true"></dialog><div id="announcer" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></div><div id="toast" class="toast" hidden></div><noscript><div class="notice">JavaScript is needed to play the game. The game guide and policies remain readable.</div></noscript></body></html>`;
 const file=path.join(dist,r.file);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,html);
}
// The current artifact is explicitly a non-indexable frontend preview.
await bundle({entryPoints:[path.join(app,'src/vendor-preview.ts')],bundle:true,format:'esm',target:'es2022',outfile:path.join(dist,'js/vendor-preview.js'),minify:true});
if(!profile.publicBuild){
await mkdir(path.join(dist,'__dev/vendor'),{recursive:true});
await writeFile(path.join(dist,'__dev/vendor/index.html'),`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>摊主动作测试 · FolkPlay</title>
<meta name="description" content="FolkPlay 摊主口型、走动与招呼动作预览">
<link rel="stylesheet" href="/styles/vendor-preview.css"><script type="module" src="/js/vendor-preview.js"></script></head>
<body><main><nav><a href="/__dev/game/v11/">进入五行摊位测试</a></nav>
<h1>摊主动作测试</h1>
<div class="compare">
 <section class="card"><h2>静态人物</h2><div class="figure"><img src="/assets/game/vendor-sprite-v1/still.png" alt="站立的东北花棉袄摊主"></div></section>
 <section class="card"><h2>口型与走动</h2>
 <canvas id="vendor-motion" width="500" height="384" role="img" aria-label="摊主走动、说话和招呼的动画预览"></canvas>
 <p id="motion-status" class="frame-status" role="status">正在加载人物</p>
 <div class="controls"><button id="motion-walk">往返走动</button><button id="motion-greet">抬手招呼</button></div>
 <div class="controls"><label for="voice-line">配音台词</label><select id="voice-line">
  <option value="welcome-1">来，玩两把。相中哪个了？</option>
  <option value="catch-1">中了！这把准。</option>
  <option value="head-1">哎？你咋冲我来了？</option>
 </select><button id="motion-speak">播放配音与口型</button></div>
 <div class="controls"><button id="motion-toggle">暂停动作</button><button id="motion-replay">重新播放</button></div>
 <audio id="voice-sample" preload="none"></audio></section>
</div></main></body></html>`);
}
await writeFile(path.join(dist,'robots.txt'),profile.indexable?`User-agent: *\nAllow: /\nDisallow: /__dev/\nSitemap: ${origin}/sitemap.xml\n`:'User-agent: *\nDisallow: /\n');
await writeFile(path.join(dist,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${profile.indexable?selectedRoutes.filter(r=>isIndexableRoute(r.url)).map(r=>`<url><loc>${origin}${r.url}</loc></url>`).join(''):''}</urlset>\n`);
await writeFile(path.join(dist,'_headers'),`/*\n${profile.indexable?'':'  X-Robots-Tag: noindex, nofollow\n'}  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'\n/assets/game/cache/*\n  Cache-Control: public, max-age=31536000, immutable\n/js/chunks/*\n  Cache-Control: public, max-age=31536000, immutable\n/js/app.js\n  Cache-Control: public, max-age=0, must-revalidate\n${profile.indexable?['/account/*','/collection/*','/privacy','/terms','/contact','/404.html','/__dev/*'].map(p=>`${p}\n  X-Robots-Tag: noindex, follow\n`).join(''):''}`);
await mkdir(path.join(app,'evidence'),{recursive:true});
const files=[];
async function walk(dir){for(const entry of await readdir(dir)){const full=path.join(dir,entry);if((await stat(full)).isDirectory())await walk(full);else{const bytes=await readFile(full);files.push({file:path.relative(dist,full).replaceAll('\\','/'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}}}
await walk(dist);
await writeFile(path.join(app,'evidence/game-delivery-'+profile.name+'.json'),JSON.stringify({wasm:delivery.wasmUrl,assets:delivery.assets,stats:delivery.stats},null,2));
await writeFile(path.join(app,profile.publicBuild?'evidence/build-'+profile.name+'.json':'evidence/build.json'),JSON.stringify({environment:profile.runtime.stage,builtAt:new Date().toISOString(),domain:'folkplay.org',deploymentPerformed:false,gitCommit:null,routes:[...selectedRoutes.map(r=>r.url),...(!profile.publicBuild?['/__dev/vendor/']:[])],files},null,2));
if(!profile.publicBuild)await writeFile(path.join(app,'evidence/seo-route-plan.json'),JSON.stringify({preview:'all noindex; robots blocks all; empty sitemap',productionNotEnabled:true,plannedIndexable:['/','/how-to-play/'],duplicateGameCanonical:'/',localProgressNoindex:['/collection/'],draftPagesAwaitingPublicationReview:['/privacy','/terms','/contact'],excluded:['/__dev/','/daily-challenge/','/leaderboard/','VIP','design/','asset-lab/'],gsc:'needs_configuration',bing:'needs_configuration',ga4Code:'implemented-disabled',ga4Id:'not supplied; user asked to reserve interface',ga4Platform:'not configured or verified'},null,2));
console.log(`Built ${selectedRoutes.length+(!profile.publicBuild?1:0)} routes and ${files.length} files in ${profile.directory}. Profile: ${profile.name}. No deployment.`);
