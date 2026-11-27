import type {LaunchInput,Vec3} from './types.js';
export const launchPosition:Vec3={x:0,y:.43,z:2.2};
export const launchVelocity=(input:LaunchInput):Vec3=>({x:input.x*4.8,y:2.7+3.7*input.power,z:-(1.3+3*input.power)});
export function dragAim(dx:number,dy:number,width:number,height:number){return {x:Math.max(-1,Math.min(1,dx/width)),power:Math.max(0,Math.min(1,dy/height*1.35))};}
