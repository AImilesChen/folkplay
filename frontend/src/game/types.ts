export interface Vec3 {x:number;y:number;z:number}
export interface Quat {x:number;y:number;z:number;w:number}
export interface LaunchInput {boothSeed?:number;x:number;power:number;ringScale?:number;showerPattern?:1|2|3;scatterSeed?:number;catchRule?:2|3|4;experience?:2;vendorMotion?:{from:number;to:number;route?:Array<{x:number;z:number}>}}
export type PhysicsVersion='rapier-0.21-v1'|'rapier-0.21-v3'|'rapier-0.21-v4'|'rapier-0.21-v5'|'rapier-0.21-v6'|'rapier-0.21-v7'|'rapier-0.21-v8'|'rapier-0.21-v9'|'rapier-0.21-v10'|'rapier-0.21-v11';
export interface PendingThrow extends LaunchInput {shot:string;step:number;physicsVersion:PhysicsVersion;authoritative?:PhysicalResult}
export interface TargetSpec {id:string;productId?:string;name:string;file:string|null;x:number;z:number;top:number;points:number;scale:number;center:[number,number,number];radius:number;height:number;verticesOffset:number;verticesCount:number;indicesOffset:number;indicesCount:number;kind?:'product'|'vendor';tier?:string;catchMinY?:number;catchMaxY?:number;catchX?:number;catchZ?:number;stoolSize?:number;stoolThickness?:number}
export interface MeshData {positions:Float32Array;indices:Uint32Array}
export interface CollisionManifest {version:string;bytes:number;targets:TargetSpec[]}
export interface CatchResult {product:string|null;instance?:string;points:number;target?:'vendor-head'}
export interface RingOutcome {catches:CatchResult[]}
export interface RingLanding {position:Vec3;rotation:Quat;scale?:number}
export interface PhysicalResult extends CatchResult {catches?:CatchResult[];outcomes?:RingOutcome[];landings?:RingLanding[];reason:'catch'|'miss'|'timeout';steps:number;position:Vec3;rotation:Quat;stableSeconds:number}
export const PHYSICS_VERSION='rapier-0.21-v11' as const;
export const DT=1/120;
export const RING={radius:.172,tube:.014,segments:24,inner:.156};
export const MAX_STEPS=2160;
