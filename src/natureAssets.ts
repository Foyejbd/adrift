import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface NatureAssets {
  textures: Record<string, THREE.Texture>;
  models: Record<string, THREE.Group>;
  materials: {
    palmTrunk: THREE.MeshStandardMaterial;
    palmLeaves: THREE.MeshStandardMaterial;
    normalBark: THREE.MeshStandardMaterial;
    normalLeaves: THREE.MeshStandardMaterial;
    birchBark: THREE.MeshStandardMaterial;
    birchLeaves: THREE.MeshStandardMaterial;
    pineBark: THREE.MeshStandardMaterial;
    pineLeaves: THREE.MeshStandardMaterial;
    mapleBark: THREE.MeshStandardMaterial;
    mapleLeaves: THREE.MeshStandardMaterial;
    bushLeaves: THREE.MeshStandardMaterial;
    flowers: THREE.MeshStandardMaterial;
    grass: THREE.MeshStandardMaterial;
    rock: THREE.MeshStandardMaterial;
  };
}

const TEXTURE_MANIFEST: Array<{ key: string; file: string; isNormal?: boolean; repeat?: number }> = [
  { key: 'PalmTree_Trunk', file: 'PalmTree_Trunk.png' },
  { key: 'PalmTree_Trunk_Normal', file: 'PalmTree_Trunk_Normal.png', isNormal: true },
  { key: 'PalmTree_Leaves', file: 'PalmTree_Leaves.png' },
  { key: 'NormalTree_Bark', file: 'NormalTree_Bark.png' },
  { key: 'NormalTree_Bark_Normal', file: 'NormalTree_Bark_Normal.png', isNormal: true },
  { key: 'NormalTree_Leaves', file: 'NormalTree_Leaves.png' },
  { key: 'BirchTree_Bark', file: 'BirchTree_Bark.png' },
  { key: 'BirchTree_Bark_Normal', file: 'BirchTree_Bark_Normal.png', isNormal: true },
  { key: 'BirchTree_Leaves', file: 'BirchTree_Leaves.png' },
  { key: 'PineTree_Bark', file: 'PineTree_Bark.png' },
  { key: 'PineTree_Bark_Normal', file: 'PineTree_Bark_Normal.png', isNormal: true },
  { key: 'PineTree_Leaves', file: 'PineTree_Leaves.png' },
  { key: 'MapleTree_Bark', file: 'MapleTree_Bark.png' },
  { key: 'MapleTree_Bark_Normal', file: 'MapleTree_Bark_Normal.png', isNormal: true },
  { key: 'MapleTree_Leaves', file: 'MapleTree_Leaves.png' },
  { key: 'Bush_Leaves', file: 'Bush_Leaves.png' },
  { key: 'Flowers', file: 'Flowers.png' },
  { key: 'Grass', file: 'Grass.png' },
  { key: 'Rocks', file: 'Rocks.png' },
];

const MODEL_MANIFEST: Array<{ key: string; file: string; category: string; targetHeight: number }> = [
  { key: 'PalmTree_1', file: 'PalmTree_1.fbx', category: 'palm', targetHeight: 7.2 },
  { key: 'PalmTree_2', file: 'PalmTree_2.fbx', category: 'palm', targetHeight: 6.8 },
  { key: 'PalmTree_3', file: 'PalmTree_3.fbx', category: 'palm', targetHeight: 7.6 },
  { key: 'PalmTree_4', file: 'PalmTree_4.fbx', category: 'palm', targetHeight: 6.4 },
  { key: 'PalmTree_5', file: 'PalmTree_5.fbx', category: 'palm', targetHeight: 7.0 },
  { key: 'NormalTree_1', file: 'NormalTree_1.fbx', category: 'normal', targetHeight: 7.5 },
  { key: 'NormalTree_2', file: 'NormalTree_2.fbx', category: 'normal', targetHeight: 7.0 },
  { key: 'BirchTree_1', file: 'BirchTree_1.fbx', category: 'birch', targetHeight: 7.2 },
  { key: 'BirchTree_2', file: 'BirchTree_2.fbx', category: 'birch', targetHeight: 6.8 },
  { key: 'PineTree_1', file: 'PineTree_1.fbx', category: 'pine', targetHeight: 8.2 },
  { key: 'PineTree_2', file: 'PineTree_2.fbx', category: 'pine', targetHeight: 7.6 },
  { key: 'MapleTree_1', file: 'MapleTree_1.fbx', category: 'maple', targetHeight: 7.2 },
  { key: 'MapleTree_2', file: 'MapleTree_2.fbx', category: 'maple', targetHeight: 6.8 },
  { key: 'DeadTree_1', file: 'DeadTree_1.fbx', category: 'dead', targetHeight: 5.8 },
  { key: 'DeadTree_2', file: 'DeadTree_2.fbx', category: 'dead', targetHeight: 5.4 },
  { key: 'DeadTree_3', file: 'DeadTree_3.fbx', category: 'dead', targetHeight: 6.0 },
  { key: 'Bush', file: 'Bush.fbx', category: 'bush', targetHeight: 1.35 },
  { key: 'Bush_Flowers', file: 'Bush_Flowers.fbx', category: 'bush_flowers', targetHeight: 1.4 },
  { key: 'Bush_Large', file: 'Bush_Large.fbx', category: 'bush', targetHeight: 1.75 },
  { key: 'Bush_Large_Flowers', file: 'Bush_Large_Flowers.fbx', category: 'bush_flowers', targetHeight: 1.8 },
  { key: 'Bush_Small', file: 'Bush_Small.fbx', category: 'bush', targetHeight: 0.95 },
  { key: 'Flower_1_Clump', file: 'Flower_1_Clump.fbx', category: 'flower', targetHeight: 0.75 },
  { key: 'Flower_2_Clump', file: 'Flower_2_Clump.fbx', category: 'flower', targetHeight: 0.75 },
  { key: 'Grass_Large', file: 'Grass_Large.fbx', category: 'grass', targetHeight: 0.7 },
  { key: 'Grass_Small', file: 'Grass_Small.fbx', category: 'grass', targetHeight: 0.5 },
  { key: 'Plant_1', file: 'Plant_1.fbx', category: 'grass', targetHeight: 0.85 },
  { key: 'Plant_Flowers', file: 'Plant_Flowers.fbx', category: 'flower', targetHeight: 0.9 },
  { key: 'Rock_1', file: 'Rock_1.fbx', category: 'rock', targetHeight: 1.6 },
  { key: 'Rock_2', file: 'Rock_2.fbx', category: 'rock', targetHeight: 1.45 },
  { key: 'Rock_3', file: 'Rock_3.fbx', category: 'rock', targetHeight: 1.8 },
  { key: 'Rock_4', file: 'Rock_4.fbx', category: 'rock', targetHeight: 1.35 },
  { key: 'Rock_5', file: 'Rock_5.fbx', category: 'rock', targetHeight: 1.7 },
];

export function setupStudioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();
}

export async function loadNatureAssetPack(
  renderer: THREE.WebGLRenderer,
  onProgress?: (loaded: number, total: number, label: string) => void
): Promise<NatureAssets> {
  const isMobileDevice = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileDevice ? 2 : 8);
  const texLoader = new THREE.TextureLoader();
  const fbxLoader = new FBXLoader();

  const textures: Record<string, THREE.Texture> = {};
  const models: Record<string, THREE.Group> = {};
  const totalItems = TEXTURE_MANIFEST.length + MODEL_MANIFEST.length;
  let loadedCount = 0;

  await Promise.all(
    TEXTURE_MANIFEST.map(
      (item) =>
        new Promise<void>((resolve) => {
          texLoader.load(
            `${import.meta.env.BASE_URL}assets/nature/textures/${item.file}`,
            (tex) => {
              tex.colorSpace = item.isNormal ? THREE.NoColorSpace : THREE.SRGBColorSpace;
              tex.anisotropy = maxAnisotropy;
              tex.wrapS = THREE.RepeatWrapping;
              tex.wrapT = THREE.RepeatWrapping;
              textures[item.key] = tex;
              loadedCount++;
              onProgress?.(loadedCount, totalItems, item.file);
              resolve();
            },
            undefined,
            () => {
              loadedCount++;
              onProgress?.(loadedCount, totalItems, item.file);
              resolve();
            }
          );
        })
    )
  );

  const materials = {
    palmTrunk: new THREE.MeshStandardMaterial({
      map: textures['PalmTree_Trunk'] || null,
      normalMap: textures['PalmTree_Trunk_Normal'] || null,
      roughness: 0.86,
      metalness: 0.04,
    }),
    palmLeaves: new THREE.MeshStandardMaterial({
      map: textures['PalmTree_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.65,
      metalness: 0.02,
    }),
    normalBark: new THREE.MeshStandardMaterial({
      map: textures['NormalTree_Bark'] || null,
      normalMap: textures['NormalTree_Bark_Normal'] || null,
      roughness: 0.88,
      metalness: 0.03,
    }),
    normalLeaves: new THREE.MeshStandardMaterial({
      map: textures['NormalTree_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.02,
    }),
    birchBark: new THREE.MeshStandardMaterial({
      map: textures['BirchTree_Bark'] || null,
      normalMap: textures['BirchTree_Bark_Normal'] || null,
      roughness: 0.82,
      metalness: 0.03,
    }),
    birchLeaves: new THREE.MeshStandardMaterial({
      map: textures['BirchTree_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.65,
      metalness: 0.02,
    }),
    pineBark: new THREE.MeshStandardMaterial({
      map: textures['PineTree_Bark'] || null,
      normalMap: textures['PineTree_Bark_Normal'] || null,
      roughness: 0.88,
      metalness: 0.03,
    }),
    pineLeaves: new THREE.MeshStandardMaterial({
      map: textures['PineTree_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.02,
    }),
    mapleBark: new THREE.MeshStandardMaterial({
      map: textures['MapleTree_Bark'] || null,
      normalMap: textures['MapleTree_Bark_Normal'] || null,
      roughness: 0.86,
      metalness: 0.03,
    }),
    mapleLeaves: new THREE.MeshStandardMaterial({
      map: textures['MapleTree_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.65,
      metalness: 0.02,
    }),
    bushLeaves: new THREE.MeshStandardMaterial({
      map: textures['Bush_Leaves'] || null,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.02,
    }),
    flowers: new THREE.MeshStandardMaterial({
      map: textures['Flowers'] || null,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.6,
      metalness: 0.02,
    }),
    grass: new THREE.MeshStandardMaterial({
      map: textures['Grass'] || null,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: textures['Rocks'] || null,
      roughness: 0.88,
      metalness: 0.06,
    }),
  };

  function applyCategoryMaterials(root: THREE.Group, category: string) {
    root.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      mesh.castShadow = !isMobileDevice;
      mesh.receiveShadow = !isMobileDevice;

      const assignMat = (matName: string): THREE.Material => {
        const lower = (matName || mesh.name || '').toLowerCase();
        if (category === 'palm') {
          if (lower.includes('leaf') || lower.includes('leaves') || lower.includes('frond')) return materials.palmLeaves;
          if (lower.includes('coconut')) return new THREE.MeshStandardMaterial({ color: 0x582f0e, roughness: 0.75 });
          return materials.palmTrunk;
        }
        if (category === 'normal') {
          return lower.includes('leaf') || lower.includes('leaves') ? materials.normalLeaves : materials.normalBark;
        }
        if (category === 'birch') {
          return lower.includes('leaf') || lower.includes('leaves') ? materials.birchLeaves : materials.birchBark;
        }
        if (category === 'pine') {
          return lower.includes('leaf') || lower.includes('leaves') || lower.includes('needle') ? materials.pineLeaves : materials.pineBark;
        }
        if (category === 'maple') {
          return lower.includes('leaf') || lower.includes('leaves') ? materials.mapleLeaves : materials.mapleBark;
        }
        if (category === 'dead') {
          return materials.normalBark;
        }
        if (category === 'bush') {
          return materials.bushLeaves;
        }
        if (category === 'bush_flowers') {
          return lower.includes('flower') ? materials.flowers : materials.bushLeaves;
        }
        if (category === 'flower') {
          return lower.includes('grass') || lower.includes('stem') ? materials.grass : materials.flowers;
        }
        if (category === 'grass') {
          return materials.grass;
        }
        if (category === 'rock' || category === 'rock_moss') {
          return materials.rock;
        }
        return materials.rock;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => assignMat(m?.name || ''));
      } else {
        mesh.material = assignMat(mesh.material?.name || '');
      }
    });
  }

  await Promise.all(
    MODEL_MANIFEST.map(
      (item) =>
        new Promise<void>((resolve) => {
          fbxLoader.load(
            `${import.meta.env.BASE_URL}assets/nature/models/${item.file}`,
            (fbx) => {
              applyCategoryMaterials(fbx, item.category);

              // Determine tree orientation from the actual trunk/bark material faces.
              // FBXLoader can combine trunk and foliage into one Mesh with material
              // groups. Bounding the whole Mesh therefore includes the canopy and
              // incorrectly decides that a normal upright tree is lying sideways.
              const orientation = new THREE.Group();
              orientation.add(fbx);
              orientation.updateMatrixWorld(true);
              const sourceBox = new THREE.Box3().setFromObject(orientation);
              const isTree = ['palm', 'normal', 'birch', 'pine', 'maple', 'dead'].includes(item.category);
              if (isTree) {
                const trunkBox = new THREE.Box3();
                let foundTrunkGeometry = false;
                const point = new THREE.Vector3();
                fbx.traverse((child) => {
                  const mesh = child as THREE.Mesh;
                  if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
                  const geometry = mesh.geometry;
                  const position = geometry.attributes.position as THREE.BufferAttribute;
                  const materialsForMesh = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                  const groups = geometry.groups?.length ? geometry.groups : [{ start: 0, count: geometry.index ? geometry.index.count : position.count, materialIndex: 0 }];
                  for (const group of groups) {
                    const materialName = materialsForMesh[group.materialIndex]?.name || '';
                    const label = `${child.name || ''} ${materialName}`.toLowerCase();
                    if (!/(trunk|stem|bark|wood)/.test(label)) continue;
                    const end = Math.min(group.start + group.count, geometry.index ? geometry.index.count : position.count);
                    for (let i = group.start; i < end; i++) {
                      const vertexIndex = geometry.index ? geometry.index.getX(i) : i;
                      point.fromBufferAttribute(position, vertexIndex);
                      mesh.localToWorld(point);
                      trunkBox.expandByPoint(point);
                    }
                    foundTrunkGeometry = true;
                  }
                });
                const axisBox = foundTrunkGeometry && !trunkBox.isEmpty() ? trunkBox : sourceBox;
                const axisSize = axisBox.getSize(new THREE.Vector3());
                const horizontalExtent = Math.max(axisSize.x, axisSize.z);
                const horizontalAxis = axisSize.x >= axisSize.z ? 'x' : 'z';
                const threshold = item.category === 'palm' ? 1.12 : 1.28;
                if (horizontalExtent > axisSize.y * threshold) {
                  if (horizontalAxis === 'x') orientation.rotation.z = Math.PI / 2;
                  else orientation.rotation.x = -Math.PI / 2;
                }
              }
              orientation.updateMatrixWorld(true);

              // Normalize pivot to bottom-center after the axis correction.
              const box = new THREE.Box3().setFromObject(orientation);
              const size = box.getSize(new THREE.Vector3());
              if (size.y > 0.001) orientation.scale.setScalar(item.targetHeight / size.y);
              orientation.updateMatrixWorld(true);
              const scaledBox = new THREE.Box3().setFromObject(orientation);
              const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
              orientation.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

              const wrapper = new THREE.Group();
              wrapper.add(orientation);
              models[item.key] = wrapper;

              loadedCount++;
              onProgress?.(loadedCount, totalItems, item.file);
              resolve();
            },
            undefined,
            () => {
              loadedCount++;
              onProgress?.(loadedCount, totalItems, item.file);
              resolve();
            }
          );
        })
    )
  );

  return { textures, models, materials };
}
