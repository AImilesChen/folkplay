import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';

/** New placement is versioned because coordinates also drive Rapier collision. */
export async function prepareStaggeredStall(){
 const game=new URL('../public/assets/game/',import.meta.url);
 const base=new URL('lineup-v10/',game);
 const output=new URL('lineup-v11/',game);
 const manifest=JSON.parse(await readFile(new URL('manifest.json',base)));
 const xByRow=[
  [-1.85,-1.40,-.94,-.46,.02,.49,.96,1.43,1.89],
  [-1.62,-1.15,-.69,-.22,.27,.76,1.24],
  [-1.88,-1.37,-.94,-.49,.49,.94,1.37,1.88],
  [-1.65,-1.19,-.75,-.375,.32,.75,1.19,1.65],
  [-1.91,-1.42,-.99,-.48,.48,.94,1.42,1.91],
 ];
 const depth=[1.12,.50,-.10,-.72,-1.36];
 const height=[.10,.19,.30,.41,.55];
 const depthOffsets=[-.022,.025,-.036,.016,0,.031,-.018,.026,-.027,.012];
 const heightOffsets=[0,.008,-.007,.012,-.008,.003,.009,-.006,.004,-.005];
 const landingClearance={
  'enamel-luduan':{top:.415},
  'peony-phoenix':{z:-1.3,top:.568},
 };
 let index=0;
 for(let row=0;row<xByRow.length;row++){
  for(const [column,x] of xByRow[row].entries()){
   const target=manifest.targets[index++];
   const variation=(column+row*3)%depthOffsets.length;
   target.x=x;
   target.z=depth[row]+depthOffsets[variation];
   target.top=height[row]+heightOffsets[variation];
   Object.assign(target,landingClearance[target.id]);
  }
 }
 await mkdir(output,{recursive:true});
 await copyFile(new URL('collision.bin',base),new URL('collision.bin',output));
 await writeFile(new URL('manifest.json',output),JSON.stringify({...manifest,version:'rapier-0.21-v11'},null,2));
 console.log('Prepared v11: forty prizes staggered across five rows.');
}
