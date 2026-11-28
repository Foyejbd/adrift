import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
export type Animal = 'fox' | 'wolf' | 'deer';
const loader = new GLTFLoader();
const models = new Map<string, Awaited<ReturnType<GLTFLoader['loadAsync']>>>();
export async function preloadSurvival() {
  const files: Record<string,string> = {fox:'wildlife/Fox.gltf',wolf:'wildlife/Wolf.gltf',deer:'wildlife/Deer.gltf',axe:'survival/Axe.glb',campfire:'survival/Bonfire.glb',shelter:'survival/Tent.glb',signal:'building/Fire Pit 3.glb',foundation:'building/Wood Base 1.glb',wall:'building/Wood Base 2.glb',door:'building/Wood Doorway 1.glb',wood:'survival/Wood Log.glb',cloth:'survival/Backpack.glb',raft:'ocean-expansion/wooden_raft_-_low_poly.glb',fpshands:'ocean-expansion/fps_arms.glb',rod:'ocean-expansion/fishing_rod.glb',greenfish:'ocean-expansion/green_fish.glb',fish1:'ocean-expansion/lowpoly_fish_pack.glb',fish2:'ocean-expansion/lowpoly_fish_pack.glb',fish3:'ocean-expansion/lowpoly_fish_pack.glb',newlog:'expansion/logs/scene.gltf',bow:'expansion/bow/scene.gltf',lantern:'expansion/tavern/scene.gltf'};
  await Promise.all(Object.entries(files).map(async ([key,file])=>{try {models.set(key,await loader.loadAsync(import.meta.env.BASE_URL+'assets/'+file));} catch(e){console.warn('Asset unavailable',file,e);}}));
}
export function model(key:string,height:number) {
  const asset=models.get(key); if(!asset)return null;
  const root=new THREE.Group(); let mesh:THREE.Object3D=clone(asset.scene);
  const partName=key==='newlog'?'SM_WoodLogs_v1':key==='lantern'?'lantern_01':/^fish[123]$/.test(key)?'fish_'+key.slice(-1):null;
  if(partName){mesh.updateMatrixWorld(true);const part=mesh.getObjectByName(partName);if(!part)return null;const isolated=part.clone(true);part.matrixWorld.decompose(isolated.position,isolated.quaternion,isolated.scale);mesh=isolated;}
  const remove:THREE.Object3D[]=[];mesh.traverse(o=>{if(o instanceof THREE.Light || o instanceof THREE.Camera)remove.push(o);if(key==='bow' && /^Arrow/.test(o.name))o.visible=false;});remove.forEach(o=>o.removeFromParent());root.add(mesh);
  const bounds=new THREE.Box3().setFromObject(mesh); const size=bounds.getSize(new THREE.Vector3()); const center=bounds.getCenter(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<0.001)return null;
  mesh.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z)); root.scale.setScalar(height/size.y);
  const isMobileDevice = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=!isMobileDevice;o.receiveShadow=!isMobileDevice;}});
  return {root,clips:asset.animations};
}
const shell=new THREE.MeshStandardMaterial({color:0xa83e24,roughness:.48});
const joint=new THREE.MeshStandardMaterial({color:0x713524,roughness:.68});
const eye=new THREE.MeshStandardMaterial({color:0x121212});
const sphere=new THREE.SphereGeometry(1,12,8);
function oval(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){const m=new THREE.Mesh(sphere,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;}
export function crabModel(){const root=new THREE.Group();oval(root,shell,0,.16,0,.26,.12,.19); const legs:THREE.Group[]=[];
for(const side of [-1,1]){for(let i=0;i<4;i++){const pivot=new THREE.Group();pivot.position.set(side*.17,.13,.12-i*.08);root.add(pivot);legs.push(pivot);const upper=oval(pivot,joint,side*.09,-.015,0,.12,.028,.028);upper.rotation.z=side*-.25;const lower=oval(pivot,shell,side*.19,-.065,0,.095,.025,.025);lower.rotation.z=side*-.65;}
oval(root,joint,side*.09,.25,.13,.025,.07,.025);oval(root,eye,side*.09,.3,.15,.035,.035,.035);const claw=new THREE.Group();claw.position.set(side*.25,.16,.19);root.add(claw);oval(claw,shell,0,0,.04,.09,.065,.12);for(const p of [-1,1]){const finger=oval(claw,shell,p*.047,0,.14,.035,.035,.09);finger.rotation.y=p*-.3;}}
root.userData.legs=legs;return root;}
export function animateCrab(root:THREE.Group,t:number){const legs=root.userData.legs as THREE.Group[]|undefined;legs?.forEach((l,i)=>{l.rotation.y=Math.sin(t*13+i*Math.PI*.8)*.3;});}
