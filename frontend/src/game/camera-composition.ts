import * as T from 'three';
/** A fixed near-frontal view keeps the rear prizes readable and the stall full. */
export function composeCompactStall(camera:T.OrthographicCamera,aspect:number,market=false,hudFraction=0,tight=false,dense=false,fiveRows=false,staggered=false):{width:number;height:number;distance:number}{
 const usable=Math.max(.6,1-hudFraction),usableAspect=aspect/usable;
 const originalHeight=Math.max(market?2.75:2.45,(market?6.3:5.4)/usableAspect);
 const height=staggered?Math.max(4.9/aspect,2.13/usable):fiveRows?Math.max(4.75/aspect,1.72/usable):tight?Math.max((dense?5.7:5.2)/aspect,1.72/usable):originalHeight/usable;
 const width=height*aspect;
 // Extend the view downward into the paving, keeping the prizes' pixel scale.
 const pitch=staggered?.36:market?.26:.18;
 const target=new T.Vector3(0,staggered?.69:tight?.54:.77-(height-originalHeight)/(2*Math.cos(pitch)),-.1);
 camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;
 camera.position.set(0,target.y+6*Math.tan(pitch),target.z+6);camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 return {width,height,distance:camera.position.distanceTo(target)};
}

/** Center the stall on screen in both menu states. */
export function composeMarketOverlay(camera:T.OrthographicCamera,aspect:number,portrait:boolean,stallWidth:number,depthPitch:number,mobileLandscape=false){
 const sideAllowance=portrait?0:.05;
 const width=Math.max(stallWidth+sideAllowance,aspect*(mobileLandscape?2.45:2.70));
 const height=width/aspect;
 const target=new T.Vector3(0,portrait?.42:.45,-.1);
 const distance=6;
 camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;
 camera.position.set(target.x,target.y+distance*Math.tan(depthPitch),target.z+distance);
 camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 return {width,height,distance:camera.position.distanceTo(target)};
}

/** Resting prop sits over the foreground paving; launch physics is unchanged. */
export function positionHeldRing(ring:T.Mesh,origin:{x:number;y:number;z:number},market=false,camera?:T.Camera,staggered=false,screen?:{x:number;y:number}):void{
 ring.position.set(origin.x,market?.20:.05,origin.z);ring.rotation.x=-Math.PI/2+.20;ring.scale.setScalar(market?1.25:1);
 if(staggered)ring.scale.setScalar(1.12);
 if(market&&camera){const depth=ring.position.clone().project(camera).z;ring.position.copy(new T.Vector3(screen?.x??0,screen?.y??(staggered?-.90:-.85),depth).unproject(camera));}
}
