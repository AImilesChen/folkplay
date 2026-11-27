import * as T from 'three';
import type {TargetSpec} from './types.js';
const GOLD=0xe6b65b,RED=0xb7221e,WOOD=0x4f241b;
const canvasTexture=(width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void)=>{const c=document.createElement('canvas');c.width=width;c.height=height;paint(c.getContext('2d')!);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;};
function roundedBox(w:number,h:number,d:number,r=.015):T.BufferGeometry {const s=new T.Shape(),x=-w/2,y=-d/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+d-r);s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);s.lineTo(x+r,y+d);s.quadraticCurveTo(x,y+d,x,y+d-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:1,steps:1}).rotateX(-Math.PI/2).translate(0,-h/2,0);}
function instances(scene:T.Scene,g:T.BufferGeometry,m:T.Material,poses:Array<{x:number;y:number;z:number;sx?:number;sy?:number;sz?:number;rz?:number}>):void{if(!poses.length)return;const mesh=new T.InstancedMesh(g,m,poses.length),o=new T.Object3D();poses.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.set(0,0,p.rz??0);o.scale.set(p.sx??1,p.sy??1,p.sz??1);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);}
export function buildEnvironment(scene:T.Scene,targets:TargetSpec[],legacy=false):void {
 const mat=(color:number,roughness=.72)=>new T.MeshStandardMaterial({color,roughness});
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>{const a=new T.Mesh(new T.BoxGeometry(w,h,d),m);a.position.set(x,y,z);a.castShadow=a.receiveShadow=true;scene.add(a);return a;};
 scene.background=new T.Color('#100e1b');scene.fog=new T.Fog('#100e1b',11,27);
 scene.add(new T.HemisphereLight(0xffe5c4,0x5b5371,1.8));
 const key=new T.DirectionalLight(0xffe9cd,2.8);key.position.set(-3,5,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-4;key.shadow.camera.right=4;key.shadow.camera.top=4;key.shadow.camera.bottom=-5;key.shadow.normalBias=.012;key.shadow.bias=-.0002;scene.add(key);
 const fill=new T.PointLight(0xffb75f,8,8,2);fill.position.set(2,2.2,1);scene.add(fill);
 const pavement=canvasTexture(512,512,ctx=>{ctx.fillStyle='#727276';ctx.fillRect(0,0,512,512);for(let i=0;i<24000;i++){const x=(i*173.13)%512,y=(i*91.73)%512;ctx.fillStyle=i%2?'#828185':'#626166';ctx.fillRect(x,y,1.4,1.1);}ctx.strokeStyle='#48474b';ctx.lineWidth=3;for(let r=0;r<4;r++){const shift=r%2?128:0;for(let c=-1;c<3;c++)ctx.strokeRect(c*256+shift,r*128,256,128);}});pavement.wrapS=pavement.wrapT=T.RepeatWrapping;pavement.repeat.set(4,5);
 box(0,-.06,0,10,.1,10,new T.MeshStandardMaterial({map:pavement,roughness:1}));
 const carpet=canvasTexture(1024,1024,ctx=>{ctx.fillStyle='#b91e21';ctx.fillRect(0,0,1024,1024);for(let i=0;i<6500;i++){ctx.fillStyle=i%2?'#c92827':'#a51c20';ctx.fillRect((i*97.31)%1024,(i*61.7)%1024,1.8,1.4);}ctx.strokeStyle='#c69750';ctx.lineWidth=3;ctx.strokeRect(18,18,988,988);ctx.strokeRect(28,28,968,968);for(let y=52;y<1000;y+=64){ctx.beginPath();ctx.arc(24,y,7,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(1000,y,7,0,Math.PI*2);ctx.stroke();}});
 box(0,-.004,-.65,4.5,.012,4.4,new T.MeshStandardMaterial({map:carpet,roughness:1}));
 // Warm city windows sit behind the play area. Shared instances keep draw calls modest.
 const windows:Array<{x:number;y:number;z:number}>=[];
 for(let i=0;i<12;i++){const x=(i-5.5)*1.15,h=2.4+(i%4)*.45;box(x,h/2,-5.8-(i%2)*.5,1.05,h,.5,mat(i%2?0x302a35:0x282633));for(let r=0;r<5;r++)for(let c=0;c<3;c++)if((r+c+i)%3)windows.push({x:x+(c-1)*.25,y:.5+r*.35,z:-5.51-(i%2)*.5});}
 instances(scene,new T.BoxGeometry(.1,.14,.01),new T.MeshBasicMaterial({color:0xe0a565}),windows);
 const cloth=canvasTexture(256,256,ctx=>{ctx.fillStyle='#a52022';ctx.fillRect(0,0,256,256);ctx.strokeStyle='#bc3130';ctx.lineWidth=1;for(let y=0;y<256;y+=5){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke();}});cloth.wrapS=cloth.wrapT=T.RepeatWrapping;cloth.repeat.set(5,2);
 const redCloth=new T.MeshStandardMaterial({map:cloth,roughness:1}),darkWood=mat(WOOD),brass=mat(GOLD,.4);
 box(0,1.04,-2.73,4.9,2.08,.035,redCloth);
 // Rear canopy keeps the foreground and the vendor visible at portrait camera angles.
 for(let i=0;i<12;i++){const panel=box((i-5.5)*.42,2.17,-1.85,.42,.055,1.8,mat(i%3===0?0xc79657:0xc42d27));panel.rotation.x=-.045;}
 box(0,1.79,-.92,5.1,.12,.06,redCloth);box(0,1.85,-.88,5.12,.025,.04,brass);box(0,1.73,-.88,5.12,.025,.04,brass);
 instances(scene,new T.CylinderGeometry(.035,.042,2.15,10),darkWood,[-2.38,2.38].flatMap(x=>[-2.57,-1.0].map(z=>({x,y:1.06,z}))));
 const sign=canvasTexture(1536,300,ctx=>{ctx.fillStyle='#991b1d';ctx.fillRect(0,0,1536,300);ctx.strokeStyle='#edc678';ctx.lineWidth=5;ctx.strokeRect(12,12,1512,276);ctx.fillStyle='#ffe1a1';ctx.textAlign='center';ctx.font='900 140px Arial';ctx.fillText('TAOQUAN',768,156);ctx.font='600 45px Arial';ctx.fillText('20 COINS · 20 RINGS     |     60 COINS · 100 RINGS',768,238);});
 const banner=new T.Mesh(new T.PlaneGeometry(3.15,.40),new T.MeshStandardMaterial({map:sign,roughness:1}));banner.position.set(-.20,1.56,-.82);scene.add(banner);
 const paper=canvasTexture(512,768,ctx=>{ctx.fillStyle='#f8dcb1';ctx.fillRect(0,0,512,768);ctx.strokeStyle='#bc2625';ctx.lineWidth=13;ctx.strokeRect(12,12,488,744);ctx.strokeRect(38,38,436,692);ctx.fillStyle='#b62122';ctx.textAlign='center';ctx.font='bold 210px serif';ctx.fillText('福',256,325);for(let j=0;j<3;j++){const cy=470+j*92;for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.ellipse(256+40*Math.cos(a),cy+35*Math.sin(a),25,13,a,0,Math.PI*2);ctx.fill();}ctx.beginPath();ctx.arc(256,cy,15,0,Math.PI*2);ctx.fill();}});
 const paperMat=new T.MeshStandardMaterial({map:paper,roughness:1});for(const x of [-1.95,1.95]){const panel=new T.Mesh(new T.PlaneGeometry(.65,1.24),paperMat);panel.position.set(x,1.29,-2.695);scene.add(panel);}
 const fu=canvasTexture(256,256,ctx=>{ctx.fillStyle='#b92022';ctx.fillRect(0,0,256,256);ctx.strokeStyle='#f3bf65';ctx.lineWidth=8;ctx.strokeRect(10,10,236,236);ctx.fillStyle='#ffe2a1';ctx.font='bold 170px serif';ctx.textAlign='center';ctx.fillText('福',128,185);});
 for(const x of [-2.25,2.25]){const diamond=new T.Mesh(new T.PlaneGeometry(.32,.32),new T.MeshStandardMaterial({map:fu}));diamond.position.set(x,1.22,-.88);diamond.rotation.z=Math.PI/4;scene.add(diamond);}
 const lanterns=[-2.17,-1.77,1.77,2.17].map(x=>({x,y:1.70,z:-.91}));
 instances(scene,new T.SphereGeometry(.13,16,12),new T.MeshStandardMaterial({color:0xd52924,emissive:0x721b0e,emissiveIntensity:.45,roughness:.65}),lanterns.map(p=>({...p,sy:1.18})));
 instances(scene,new T.CylinderGeometry(.07,.07,.025,12),brass,lanterns.flatMap(p=>[{...p,y:p.y-.145},{...p,y:p.y+.145}]));
 instances(scene,new T.CylinderGeometry(.008,.012,.17,8),mat(RED),lanterns.map(p=>({...p,y:p.y-.24})));
 const bulbs=Array.from({length:21},(_,i)=>({x:(i-10)*.22,y:1.98-Math.sin(i/20*Math.PI)*.06,z:-.90}));instances(scene,new T.SphereGeometry(.025,8,6),new T.MeshBasicMaterial({color:0xffdc8c}),bulbs);
 // The same dimensions are used by the physical stool tops and legs.
 for(const color of [0xbd3028,0xc8a245,0x3e7657]){
  const selected=targets.filter((t,i)=>t.kind!=='vendor'&&[0xbd3028,0xc8a245,0x3e7657][i%3]===color),m=mat(color),top=roundedBox(legacy?.42:.40,legacy?.03:.036,legacy?.42:.40);
  instances(scene,top,m,selected.map(t=>({x:t.x,y:t.top-(legacy?.015:.018),z:t.z})));
  instances(scene,new T.BoxGeometry(.035,1,.035),m,selected.flatMap(t=>[-.15,.15].flatMap(dx=>[-.15,.15].map(dz=>({x:t.x+dx,y:(t.top-.036)/2,z:t.z+dz,sy:t.top-.036})))));
 }
}
