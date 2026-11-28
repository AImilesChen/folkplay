import type {Material,Mesh} from 'three';

/** UI-held rings must share the transparent pass with fading scenery, then draw last. */
export function setRingOverlay(ring:Mesh,overlay:boolean):void{
 const material=ring.material as Material;
 material.transparent=overlay;
 material.depthTest=material.depthWrite=!overlay;
 ring.renderOrder=overlay?10:0;
 ring.castShadow=!overlay;
}
