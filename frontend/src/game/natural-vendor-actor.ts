import * as T from 'three';
const smooth=(a:number,b:number,v:number)=>T.MathUtils.smoothstep(v,a,b);
const pulse=(t:number,start:number,end:number)=>smooth(start,start+.4,t)*(1-smooth(end-.4,end,t));

/** Proportional rig for the uncompressed character. The face is one rigid head. */
export class NaturalVendorActor {
 readonly bones:T.Bone[]=[];
 private skeleton:T.Skeleton;private time=0;private reaction=0;private happy=false;private speaking=false;
 constructor(group:T.Group,height:number){
  const root=new T.Bone(),spine=new T.Bone(),head=new T.Bone(),arm=new T.Bone(),hand=new T.Bone(),other=new T.Bone();
  [root.name,spine.name,head.name,arm.name,hand.name,other.name]=['root','spine','rigid-head','greeting-arm','mitten','resting-arm'];
  spine.position.set(0,height*.44,0);head.position.set(0,height*.34,0);arm.position.set(-height*.14,height*.27,0);hand.position.set(-height*.10,height*.01,height*.065);other.position.set(height*.14,height*.27,0);
  root.add(spine);spine.add(head,arm,other);arm.add(hand);this.bones.push(root,spine,head,arm,hand,other);
  group.updateMatrixWorld(true);const inverse=group.matrixWorld.clone().invert(),original:T.Mesh[]=[];group.traverse(o=>{if(o instanceof T.Mesh)original.push(o);});const skins:T.SkinnedMesh[]=[];
  for(const mesh of original){
   const geometry=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)),position=geometry.getAttribute('position'),indices:number[]=[],weights:number[]=[];
   for(let i=0;i<position.count;i++){
    const x=position.getX(i)/height,y=position.getY(i)/height,body=smooth(.42,.61,y);
    // Blend only across the neck. Eyes, nose, cheeks, mouth and hat never shear.
    const headWeight=y>=.80?1:smooth(.758,.795,y)*(1-smooth(.17,.21,Math.abs(x)));
    const left=smooth(.14,.215,-x)*smooth(.55,.67,y)*(1-headWeight),mitten=smooth(.225,.265,-x)*smooth(.66,.72,y),right=smooth(.14,.22,x)*smooth(.48,.57,y)*(1-headWeight);
    const influences=[[0,1-body],[1,body*(1-headWeight)*(1-left)*(1-right)],[2,headWeight],[3,left*(1-mitten)],[4,left*mitten],[5,right]].sort((a,b)=>b[1]!-a[1]!).slice(0,4),sum=influences.reduce((v,p)=>v+p[1]!,0)||1;
    for(const [bone,weight]of influences){indices.push(bone!);weights.push(weight!/sum);}
   }
   geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));const skin=new T.SkinnedMesh(geometry,mesh.material);skin.castShadow=skin.receiveShadow=true;skin.frustumCulled=false;skins.push(skin);mesh.removeFromParent();mesh.geometry.dispose();
  }
  group.add(root,...skins);group.updateMatrixWorld(true);this.skeleton=new T.Skeleton(this.bones);for(const mesh of skins)mesh.bind(this.skeleton,mesh.matrixWorld);
 }
 speak(active:boolean):void{this.speaking=active;}
 react(happy:boolean):void{this.reaction=2.5;this.happy=happy;}
 reset():void{for(const b of this.bones)b.rotation.set(0,0,0);}
 update(delta:number,flight:boolean,reduced:boolean,paused:boolean):void{
  if(flight||reduced){this.reset();return;}if(paused)return;this.time+=delta;this.reaction=Math.max(0,this.reaction-delta);
  const t=this.time,phase=t%9,wave=pulse(phase,.2,2.4),look=pulse(phase,3.0,5.5),talk=this.speaking?1:0,event=Math.sin(Math.PI*this.reaction/2.5),[,spine,head,arm,hand,other]=this.bones;
  spine!.rotation.x=Math.sin(t*1.3)*.004+event*(this.happy?.025:-.018);spine!.rotation.y=look*.035;spine!.rotation.z=event*(this.happy?-.025:.025);
  head!.rotation.y=look*-.14+Math.sin(t*.4)*.035;head!.rotation.x=talk*Math.sin(t*5.5)*.022+event*Math.sin(t*6)*.035;head!.rotation.z=this.happy?0:event*.04;
  arm!.rotation.z=wave*.055+talk*Math.sin(t*2.5)*.035+event*.05;hand!.rotation.z=wave*Math.sin(t*6)*.19+talk*Math.sin(t*4)*.08;
  other!.rotation.x=Math.sin(t)*.012+event*Math.sin(t*3)*.025;
 }
 get pose():number[]{return this.bones.slice(1).flatMap(b=>[b.rotation.x,b.rotation.y,b.rotation.z]).map(v=>+v.toFixed(4));}
 dispose():void{this.skeleton.dispose();}
}
