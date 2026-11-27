import * as T from 'three';

const smooth=(a:number,b:number,v:number)=>T.MathUtils.smoothstep(v,a,b);
/** A small local skeleton. Feet stay planted; head and sleeves have independent poses. */
export class VendorActor {
 readonly bones:T.Bone[]=[];
 private time=0;private reaction=0;private happy=false;private speaking=false;
 private skeleton:T.Skeleton;
 constructor(group:T.Group){
  const root=new T.Bone(),spine=new T.Bone(),head=new T.Bone(),arm=new T.Bone(),hand=new T.Bone(),other=new T.Bone();
  root.name='vendor-root';spine.name='vendor-spine';head.name='vendor-head';arm.name='vendor-waving-sleeve';hand.name='vendor-mitten';other.name='vendor-resting-arm';
  spine.position.set(0,.67,0);head.position.set(0,.54,0);arm.position.set(-.21,.40,0);hand.position.set(-.13,.04,0);other.position.set(.21,.40,0);
  root.add(spine);spine.add(head,arm,other);arm.add(hand);this.bones.push(root,spine,head,arm,hand,other);
  group.updateMatrixWorld(true);const inverse=group.matrixWorld.clone().invert(),meshes:T.Mesh[]=[];group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
  const replacements:T.SkinnedMesh[]=[];
  for(const mesh of meshes){
   const geometry=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));const p=geometry.getAttribute('position'),indices:number[]=[],weights:number[]=[];
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),body=smooth(.64,.90,y),h=smooth(1.17,1.26,y)*(1-smooth(.15,.22,Math.abs(x)));
    const raised=smooth(.18,.31,-x)*smooth(.80,.94,y)*(1-h),mitten=smooth(.30,.39,-x)*smooth(1.00,1.12,y),rest=smooth(.19,.31,x)*smooth(.64,.83,y)*(1-h);
    const candidates=[[0,1-body],[1,body*(1-h)*(1-raised)*(1-rest)],[2,h],[3,raised*(1-mitten)],[4,raised*mitten],[5,rest]].sort((a,b)=>b[1]!-a[1]!).slice(0,4),sum=candidates.reduce((v,a)=>v+a[1]!,0)||1;
    for(const [bone,weight]of candidates){indices.push(bone!);weights.push(weight!/sum);}
   }
   geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
   const skin=new T.SkinnedMesh(geometry,mesh.material);skin.castShadow=skin.receiveShadow=true;skin.frustumCulled=false;replacements.push(skin);mesh.removeFromParent();mesh.geometry.dispose();
  }
  group.add(root,...replacements);group.updateMatrixWorld(true);this.skeleton=new T.Skeleton(this.bones);for(const mesh of replacements)mesh.bind(this.skeleton,mesh.matrixWorld);
 }
 speak(active:boolean):void{this.speaking=active;}
 react(happy:boolean):void{this.reaction=2.3;this.happy=happy;}
 reset():void{for(const bone of this.bones)bone.rotation.set(0,0,0);}
 update(delta:number,flight:boolean,reduced:boolean,paused:boolean):void{
  // Physical contact is evaluated against the authored bind pose, including the head.
  if(flight||reduced){this.reset();return;}if(paused)return;
  this.time+=delta;this.reaction=Math.max(0,this.reaction-delta);const t=this.time,event=Math.sin(Math.min(1,this.reaction/2.3)*Math.PI),talk=this.speaking?1:0,wave=Math.pow(Math.max(0,Math.sin(t*.65)),6);
  const [,spine,head,arm,hand,other]=this.bones;
  spine!.rotation.z=Math.sin(t*.85)*.009+event*(this.happy?-.035:.045);
  spine!.rotation.x=Math.sin(t*1.4)*.006;
  head!.rotation.y=Math.sin(t*.50)*.16;
  head!.rotation.x=Math.sin(t*1.1)*.024+talk*Math.sin(t*6.5)*.038+event*Math.sin(t*7)*.065;
  arm!.rotation.z=Math.sin(t*1.7)*.04+wave*.08+talk*Math.sin(t*3.4)*.09+event*.14;
  hand!.rotation.z=Math.sin(t*1.4)*.06+wave*Math.sin(t*5)*.28+talk*Math.sin(t*5)*.16;
  other!.rotation.x=Math.sin(t*1.1)*.02+event*Math.sin(t*4)*.04;
 }
 get pose():number[]{return this.bones.slice(1).flatMap(b=>[b.rotation.x,b.rotation.y,b.rotation.z]).map(v=>+v.toFixed(4));}
 dispose():void{this.skeleton.dispose();}
}
