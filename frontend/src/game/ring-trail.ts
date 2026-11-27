import * as T from 'three';
import {RING} from './types.js';
import {ringShape,outsideFlight} from './play-space.js';
import type {RingLanding} from './types.js';
export const RING_COLORS=[0xe75cff,0x40d8df,0xffcb46,0xff648e,0x61d674,0x6299ff,0xff8b42,0xbe8cff] as const;
export const ringColor=(index:number):number=>RING_COLORS[index%RING_COLORS.length]!;
/** Grow the instanced history without discarding a paid round's earlier throws. */
export class RingTrail{
 readonly mesh:T.InstancedMesh;private capacity=300;private roundId='';private length=-1;
 constructor(){
  const material=new T.MeshStandardMaterial({metalness:.05,roughness:.48});
  material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec2 ringShape;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vec2 radial=normalize(position.xy);vec3 center=vec3(radial*${RING.radius},0.0);
    transformed=center*ringShape.x+(position-center)*ringShape.y;`);
  };
  this.mesh=new T.InstancedMesh(this.geometry(this.capacity),material,this.capacity);this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.castShadow=false;this.mesh.name='retained-round-rings';
 }
 private geometry(capacity:number){const g=new T.TorusGeometry(RING.radius,RING.tube,10,48);g.setAttribute('ringShape',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2));return g;}
 sync(roundId:string,landings:readonly RingLanding[],colorOffset=0):void{
  if(roundId===this.roundId&&landings.length===this.length)return;this.roundId=roundId;this.length=landings.length;
  if(landings.length>this.capacity){this.capacity=Math.max(landings.length,this.capacity*2);this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.geometry=this.geometry(this.capacity);this.mesh.instanceMatrix=new T.InstancedBufferAttribute(new Float32Array(this.capacity*16),16);this.mesh.instanceColor=null;}
  const object=new T.Object3D(),rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2),shapes=this.mesh.geometry.getAttribute('ringShape') as T.InstancedBufferAttribute;this.mesh.count=0;
  landings.forEach((p,i)=>{const scale=p.scale??1;if(outsideFlight(p.position,scale))return;const slot=this.mesh.count++,shape=ringShape(scale);object.position.copy(p.position);object.quaternion.copy(p.rotation).multiply(rotation);object.updateMatrix();this.mesh.setMatrixAt(slot,object.matrix);this.mesh.setColorAt(slot,new T.Color(ringColor(i+colorOffset)));shapes.setXY(slot,scale,shape.tube/RING.tube);});
  shapes.needsUpdate=true;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
 }
 dispose():void{this.mesh.dispose();this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();}
}
