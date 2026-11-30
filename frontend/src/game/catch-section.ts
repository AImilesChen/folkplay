import {RING} from './types.js';
import type {Vec3,Quat,TargetSpec,MeshData} from './types.js';
import {ringShape} from './play-space.js';
/** A stable ring must enclose an actual cross-section of the prize in its plane. */
export function sectionIsCaught(p:Vec3,q:Quat,v:Vec3,w:Vec3,t:TargetSpec,mesh:MeshData,scale=1,rule:2|3|4=2):boolean{
 const nx=2*(q.x*q.y-q.z*q.w),ny=1-2*(q.x*q.x+q.z*q.z),nz=2*(q.y*q.z+q.x*q.w);
 if((rule===2&&Math.abs(ny)<.70)||Math.hypot(v.x,v.y,v.z)>=.06||Math.hypot(w.x,w.y,w.z)>=.30)return false;
 if(t.kind==='vendor')return false;
 const inner=ringShape(scale).inner;
 if((rule===2?(p.y<t.top+.004||p.y>t.top+t.height-.004):(p.y+inner<t.top+.004||p.y-inner>t.top+t.height-.004))||Math.hypot(p.x-t.x,p.z-t.z)>inner+t.radius)return false;
 const positions=mesh.positions,indices=mesh.indices;let crossings=0,minD=Infinity,maxD=-Infinity;
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]!*3,b=indices[i+1]!*3,c=indices[i+2]!*3;
  for(let edge=0;edge<3;edge++){const u=edge===0?a:edge===1?b:c,j=edge===0?b:edge===1?c:a;
   const ax=positions[u!]!+t.x-p.x,ay=positions[u!+1]!+t.top-p.y,az=positions[u!+2]!+t.z-p.z;
   const bx=positions[j!]!+t.x-p.x,by=positions[j!+1]!+t.top-p.y,bz=positions[j!+2]!+t.z-p.z;
   const da=ax*nx+ay*ny+az*nz,db=bx*nx+by*ny+bz*nz;minD=Math.min(minD,da,db);maxD=Math.max(maxD,da,db);if((da>0)===(db>0)||Math.abs(da-db)<1e-10)continue;
   const mix=da/(da-db),x=ax+(bx-ax)*mix,y=ay+(by-ay)*mix,z=az+(bz-az)*mix;
   if(x*x+y*y+z*z>(inner+.0015)**2)return false;crossings++;
  }
 }
 return crossings>=3&&inner>RING.tube&&(rule===2||(minD<-.003&&maxD>.003));
}

/** A sideways hoop can be hooked around the seat even below the prize base. */
export function seatIsCaught(p:Vec3,q:Quat,v:Vec3,w:Vec3,t:TargetSpec,scale=1):boolean{
 if(t.kind==='vendor'||Math.hypot(v.x,v.y,v.z)>=.06||Math.hypot(w.x,w.y,w.z)>=.30)return false;
 const inner=ringShape(scale).inner,half=(t.stoolSize??.40)/2,depth=t.stoolThickness??.036;
 if(Math.abs(p.y-t.top)>inner+depth||Math.hypot(p.x-t.x,p.z-t.z)>inner+half*Math.SQRT2)return false;
 const n={x:2*(q.x*q.y-q.z*q.w),y:1-2*(q.x*q.x+q.z*q.z),z:2*(q.y*q.z+q.x*q.w)},corners:Vec3[]=[],distances:number[]=[];
 for(const x of [-half,half])for(const y of [-depth,0])for(const z of [-half,half]){const c={x:t.x+x-p.x,y:t.top+y-p.y,z:t.z+z-p.z};corners.push(c);distances.push(c.x*n.x+c.y*n.y+c.z*n.z);}
 if(Math.min(...distances)>=-.003||Math.max(...distances)<=.003)return false;
 let crosses=0;
 for(let a=0;a<8;a++)for(const bit of [1,2,4]){const b=a^bit;if(b<a)continue;const da=distances[a]!,db=distances[b]!;if((da>0)===(db>0))continue;const u=corners[a]!,w=corners[b]!,t=da/(da-db),x=u.x+(w.x-u.x)*t,y=u.y+(w.y-u.y)*t,z=u.z+(w.z-u.z)*t;if(x*x+y*y+z*z>(inner+.003)**2)return false;crosses++;}
 return crosses>=3;
}
