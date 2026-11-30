import * as T from 'three';
/** Static scene geometry keeps its existing shadow map. Moving rings and crowns
 * still invalidate it on every changed pose, including during pause/resume. */
export class ShadowCache {
 private states=new Map<number,{matrix:Float64Array;shape:string}>();
 clear():void{this.states.clear();}
 changed(scene:T.Scene):boolean{
  scene.updateMatrixWorld();const seen=new Set<number>();let changed=false;
  scene.traverseVisible(object=>{
   if(!(object instanceof T.Mesh)||!object.castShadow)return;
   const materials=Array.isArray(object.material)?object.material:[object.material];
   if(!materials.some(m=>m.visible))return;
   seen.add(object.id);
   const shape=object.geometry.uuid+':'+materials.map(m=>m.uuid+':'+m.visible).join(','),state=this.states.get(object.id),matrix=object.matrixWorld.elements;
   if(!state){this.states.set(object.id,{matrix:new Float64Array(matrix),shape});changed=true;return;}
   if(state.shape!==shape||matrix.some((n,i)=>n!==state.matrix[i])){state.matrix.set(matrix);state.shape=shape;changed=true;}
  });
  for(const id of this.states.keys())if(!seen.has(id)){this.states.delete(id);changed=true;}
  return changed;
 }
}
