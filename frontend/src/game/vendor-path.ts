export interface WalkPoint{x:number;z:number}
// Cross-aisles between the five prize rows, rear lane, and front/side lanes.
export const WALK_NODES:readonly WalkPoint[]=[
 {x:0,z:-1.04},{x:-2.15,z:-1.04},{x:2.15,z:-1.04},
 {x:0,z:.41},{x:-2.15,z:.41},{x:2.15,z:.41},
 {x:0,z:1.04},{x:-2.15,z:1.04},{x:2.15,z:1.04},
 {x:-2.15,z:2.49},{x:0,z:2.49},{x:2.15,z:2.49},
 {x:0,z:0}
];
const edges:readonly [number,number][]=[[0,1],[0,2],[0,12],[12,3],[3,4],[3,5],[3,6],[6,7],[6,8],[1,4],[4,7],[7,9],[9,10],[10,11],[11,8],[8,5],[5,2]];
export function walkRoute(from:WalkPoint,random:()=>number=Math.random):WalkPoint[]{
 let start=0;for(let i=1;i<WALK_NODES.length;i++)if(Math.hypot(from.x-WALK_NODES[i]!.x,from.z-WALK_NODES[i]!.z)<Math.hypot(from.x-WALK_NODES[start]!.x,from.z-WALK_NODES[start]!.z))start=i;
 let goal=Math.floor(random()*12);if(goal===start)goal=(goal+4)%12;
 const queue=[[start]],seen=new Set([start]);let path=[start];
 while(queue.length){const candidate=queue.shift()!,at=candidate.at(-1)!;if(at===goal){path=candidate;break;}for(const [a,b] of edges){const next=a===at?b:b===at?a:-1;if(next>=0&&!seen.has(next)){seen.add(next);queue.push([...candidate,next]);}}}
 return [{...from},...path.map(i=>({...WALK_NODES[i]!}))];
}
export function walkPose(route:readonly WalkPoint[],seconds:number){
 let remaining=Math.max(0,seconds);for(let i=1;i<route.length;i++){
  const a=route[i-1]!,b=route[i]!,duration=Math.hypot(b.x-a.x,b.z-a.z)/.42;
  if(remaining<duration){const t=remaining/duration;return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,moving:true,done:false};}remaining-=duration;
  if(remaining<1.3&&i<route.length-1)return {...b,moving:false,done:false};if(i<route.length-1)remaining-=1.3;
 }
 return {...route.at(-1)!,moving:false,done:true};
}
