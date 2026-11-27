import * as T from 'three';
import type {TargetSpec} from './types.js';

function instances(scene:T.Scene,geometry:T.BufferGeometry,material:T.Material,poses:Array<{x:number;y:number;z:number;height?:number}>):void{
 if(!poses.length)return;
 const mesh=new T.InstancedMesh(geometry,material,poses.length),object=new T.Object3D();
 poses.forEach((p,i)=>{object.position.set(p.x,p.y,p.z);object.scale.set(1,p.height??1,1);object.updateMatrix();mesh.setMatrixAt(i,object.matrix);});
 mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
}

function stoolTop(size:number,height:number):T.BufferGeometry{
 const half=size/2,r=.024,shape=new T.Shape();shape.moveTo(-half+r,-half);shape.lineTo(half-r,-half);shape.quadraticCurveTo(half,-half,half,-half+r);shape.lineTo(half,half-r);shape.quadraticCurveTo(half,half,half-r,half);shape.lineTo(-half+r,half);shape.quadraticCurveTo(-half,half,-half,half-r);shape.lineTo(-half,-half+r);shape.quadraticCurveTo(-half,-half,-half+r,-half);
 return new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:2,steps:1}).rotateX(-Math.PI/2).translate(0,-height/2,0);
}

/** Artwork is only the empty stall wall. All prizes, stools and rings are live geometry. */
export async function buildEnvironment(scene:T.Scene,targets:TargetSpec[],legacy=false,fiveRows=false,staggered=false,widePaving=false):Promise<void>{
 const loader=new T.TextureLoader();
 const [backdrop,paving]=await Promise.all([
  loader.loadAsync('/assets/game/environment-v2/backdrop.webp'),
  loader.loadAsync('/assets/game/environment-v2/paving.webp')
 ]);
 for(const texture of [backdrop,paving]){texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;}
 const pavingSize=widePaving?24:12;
 // The source artwork includes a narrow black matte outside its red posts.
 // Sample inside that matte so the posts meet the surrounding paving cleanly.
 const edgeInset=12/backdrop.image.width;
 backdrop.offset.x=edgeInset;
 backdrop.repeat.x=1-2*edgeInset;
 backdrop.generateMipmaps=true;paving.wrapS=paving.wrapT=T.RepeatWrapping;paving.repeat.setScalar(pavingSize/4.8);
 scene.background=new T.Color('#251714');scene.fog=null;
 scene.add(new T.HemisphereLight(0xfff2e2,0x8c6e64,1.7));
 const key=new T.DirectionalLight(0xffeed6,2.0);key.position.set(-1.5,5,3.8);key.target.position.set(0,.3,0);scene.add(key.target);key.castShadow=true;
 key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-3.5;key.shadow.camera.right=3.5;key.shadow.camera.top=3.5;key.shadow.camera.bottom=-3.5;key.shadow.normalBias=.007;key.shadow.bias=-.00015;key.shadow.radius=3;scene.add(key);
 const warm=new T.PointLight(0xffb463,3,8,2);warm.position.set(0,2,-.5);scene.add(warm);
 const fill=new T.DirectionalLight(0xfff7ec,.8);fill.position.set(3,2.5,2);scene.add(fill);

 const floor=new T.Mesh(new T.BoxGeometry(pavingSize,.10,pavingSize),new T.MeshStandardMaterial({map:paving,roughness:1,color:0xb9b5b4}));floor.position.y=-.06;floor.receiveShadow=true;scene.add(floor);
 const wallWidth=fiveRows?5.0:6.1;
 const wall=new T.Mesh(new T.PlaneGeometry(wallWidth,wallWidth/(2098/749)),new T.MeshBasicMaterial({map:backdrop,toneMapped:false}));wall.position.set(0,staggered?.16:fiveRows?.27:.42,-2.65);wall.name='night-market-backdrop';scene.add(wall);

 // A fine woven surface and narrow edging, rather than a large gold-bordered stage.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#bf221e';ctx.fillRect(0,0,512,512);
 for(let i=0;i<18000;i++){ctx.fillStyle=i%2?'#c62925':'#b51e1e';ctx.fillRect((i*137.17)%512,(i*83.31)%512,1,.6);}
 ctx.strokeStyle='#dc733d';ctx.lineWidth=1;ctx.strokeRect(4,4,504,504);
 const weave=new T.CanvasTexture(canvas);weave.colorSpace=T.SRGBColorSpace;weave.anisotropy=4;
 const carpet=new T.Mesh(new T.BoxGeometry(fiveRows?4.70:5.8,.012,fiveRows?3.60:4.15),new T.MeshStandardMaterial({map:weave,roughness:1}));carpet.position.set(0,-.004,fiveRows?-.45:-.575);carpet.receiveShadow=true;scene.add(carpet);

 // Width and thickness come from the same versioned values as the colliders.
 for(const color of [0xcb3026,0xe6b83e,0x3e9259]){
  const selected=targets.filter((t,i)=>t.kind!=='vendor'&&[0xcb3026,0xe6b83e,0x3e9259][i%3]===color);
  if(!selected.length)continue;
  const size=selected[0]!.stoolSize??(legacy?.42:.40),thickness=selected[0]!.stoolThickness??(legacy?.03:.036),slim=size<.4;
  const material=new T.MeshStandardMaterial({color,roughness:.52});
  instances(scene,stoolTop(size,thickness),material,selected.map(t=>({x:t.x,y:t.top-thickness/2,z:t.z})));
  const legWidth=slim?.023:.035,legOffset=slim?.115:.15;
  const legs=slim?new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(.55),roughness:.85}):material;
  instances(scene,new T.BoxGeometry(legWidth,1,legWidth),legs,selected.flatMap(t=>[-legOffset,legOffset].flatMap(x=>[-legOffset,legOffset].map(z=>({x:t.x+x,y:(t.top-thickness)/2,z:t.z+z,height:t.top-thickness})))));
 }
}
