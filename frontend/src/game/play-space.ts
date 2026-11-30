import {validBoothSeed} from './booth-layout.js';
import {walkPose} from './vendor-path.js';
import {RING,DT} from './types.js';
import type {LaunchInput,Vec3} from './types.js';

// Matches the live carpet, independently of the camera or the menu state.
export const PLAY_SPACE={halfWidth:2.35,back:-2.25,front:1.35};
export function ringShape(scale=1,thin=true){
 const radius=RING.radius*scale,tube=RING.tube*(thin?Math.max(.95,Math.min(1.14,scale**.12)):scale);
 return {radius,tube,inner:radius-tube-.002};
}
export function retainedInPlay(p:Vec3,radius=RING.radius+RING.tube):boolean{
 return p.y>=-.04&&Math.abs(p.x)+radius<=PLAY_SPACE.halfWidth&&p.z-radius>=PLAY_SPACE.back&&p.z+radius<=PLAY_SPACE.front;
}
export function outsideFlight(p:Vec3,scale=1):boolean{
 const r=ringShape(scale).radius+ringShape(scale).tube;
 return p.y<-.25||Math.abs(p.x)+r>2.46||p.z-r< -2.55||p.z+r>3.15;
}
/** Saved endpoints give the visible actor and the kinematic collider one clock. */
export function vendorOffset(input:LaunchInput,step:number):number{
 const path=input.vendorMotion;if(!path)return 0;
 if(path.route)return walkPose(path.route,step*DT).x;
 const t=step*DT,blend=(1-Math.cos(t*Math.PI/4.5))/2;
 return path.from+(path.to-path.from)*blend;
}
export function vendorDepth(input:LaunchInput,step:number):number{return input.vendorMotion?.route?walkPose(input.vendorMotion.route,step*DT).z:0;}
export function validExperience(input:LaunchInput):boolean{
 if(input.boothSeed!==undefined&&!validBoothSeed(input.boothSeed))return false;
 if(input.catchRule!==undefined&&![2,3,4].includes(input.catchRule))return false;if(input.scatterSeed!==undefined&&(!Number.isInteger(input.scatterSeed)||input.scatterSeed<0||input.scatterSeed>4294967295))return false;
 const p=input.vendorMotion;if(input.experience!==undefined&&input.experience!==2)return false;if(!p)return true;
 if(input.experience!==2||!Number.isFinite(p.from)||!Number.isFinite(p.to))return false;
 if(!p.route)return Math.abs(p.from)<=.42&&Math.abs(p.to)<=.42;
 return p.route.length>=2&&p.route.length<=20&&p.route.every(v=>v&&Number.isFinite(v.x)&&Number.isFinite(v.z)&&Math.abs(v.x)<=2.16&&v.z>=-1.05&&v.z<=2.5)&&Math.abs(p.from-p.route[0]!.x)<.001&&Math.abs(p.to-p.route.at(-1)!.x)<.001;
}
