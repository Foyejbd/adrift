import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadNatureAssetPack, setupStudioEnvironment, NatureAssets } from './natureAssets';
import { SoundEngine } from './soundEngine';
import { preloadSurvival, model, crabModel, animateCrab } from './wildlife';
import { createIslandClimate } from './islandClimate';

type InventoryKey =
  | 'wood'
  | 'stone'
  | 'leaves'
  | 'rope'
  | 'cloth'
  | 'coconut'
  | 'berries'
  | 'raw_crab'
  | 'cooked_crab'
  | 'raw_meat'
  | 'cooked_meat'
  | 'raw_fish'
  | 'cooked_fish'
  | 'axe'
  | 'spear' | 'bow' | 'arrow' | 'rod';

interface InteractableItem {
  mesh: THREE.Object3D;
  type: 'tree' | 'rock' | 'pickup';
  name: string;
  hp?: number;
  maxHp?: number;
  drop: InventoryKey;
  amount: number;
  secondary?: InventoryKey;
  secAmount?: number;
}

interface WildlifeEntity {
  mesh: THREE.Group;
  kind: 'crab' | 'fox' | 'wolf' | 'deer';
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  currentAction?: string;
  hp: number;
  angle: number;
  timer: number;
  dead: boolean;
  attackCd: number;
}

type StructureKind = 'campfire' | 'shelter' | 'signal_fire' | 'foundation' | 'wall' | 'door' | 'roof' | 'workbench' | 'storage' | 'water_collector' | 'cabin' | 'bed' | 'table' | 'chair' | 'lantern' | 'raft';

interface PlacedStructure {
  mesh: THREE.Group;
  kind: StructureKind;
  flame?: THREE.Mesh;
  light?: THREE.PointLight;
  fireLayers?: THREE.Mesh[];
}

interface Recipe {
  id: string;
  name: string;
  desc: string;
  cost: Partial<Record<InventoryKey, number>>;
  placeable?: boolean;
}

const HOTBAR_ITEMS: Array<{ id: 'hand' | InventoryKey; label: string }> = [
  { id: 'hand', label: 'Hands' },
  { id: 'axe', label: 'Stone Axe' },
  { id: 'spear', label: 'Spear' },
  { id: 'coconut', label: 'Coconut' },
  { id: 'berries', label: 'Berries' },
  { id: 'cooked_crab', label: 'Cooked Food' },
  { id: 'bow', label: 'Bow' },
  { id: 'rod', label: 'Fishing Rod' },
];

const RECIPES: Recipe[] = [
  {id:'rod',name:'Fishing Rod',desc:'Cast from the beach or raft. Equip in slot 8.',cost:{wood:3,rope:2,stone:1}},
  {id:'raft',name:'Sailing Raft',desc:'Launch beside the shore. Board with Grab / Use, steer with joystick, and fish offshore.',cost:{wood:12,rope:4,cloth:2},placeable:true},
  {id:'cabin',name:'Wooden Cabin',desc:'Build a complete walk-in log cabin with floor, doorway and pitched roof.',cost:{wood:24,rope:4,leaves:6},placeable:true},
  {id:'bed',name:'Wooden Bed',desc:'Place inside a cabin. Choose how many hours to sleep.',cost:{wood:5,cloth:2,leaves:3},placeable:true},
  {id:'table',name:'Wooden Table',desc:'Furnish your cabin.',cost:{wood:4},placeable:true},
  {id:'chair',name:'Wooden Chair',desc:'A seat for resting.',cost:{wood:3},placeable:true},
  {id:'lantern',name:'Cabin Lantern',desc:'Light your home at night.',cost:{wood:2,stone:1,cloth:1},placeable:true},
  {id:'bow',name:'Hunting Bow',desc:'Equip to hunt wildlife at range. Requires arrows.',cost:{wood:4,rope:2}},
  {id:'arrow',name:'Arrow',desc:'One hunting arrow.',cost:{wood:1,stone:1}},
  {id:'foundation',name:'Wood Foundation',desc:'Place a modular timber platform.',cost:{wood:4},placeable:true},
  {id:'wall',name:'Wood Wall',desc:'Build a protective timber wall.',cost:{wood:3},placeable:true},
  {id:'door',name:'Wood Doorway',desc:'Place a timber entrance frame.',cost:{wood:3},placeable:true},
  {id:'roof',name:'Timber Roof',desc:'Add a pitched roof module to your wooden home.',cost:{wood:5,leaves:2},placeable:true},
  {id:'workbench',name:'Crafting Workbench',desc:'Place a table for your island workshop.',cost:{wood:5,stone:2},placeable:true},
  {id:'storage',name:'Wood Storage Crate',desc:'Place a crate beside your shelter for supplies.',cost:{wood:4},placeable:true},
  {id:'water_collector',name:'Rainwater Catcher',desc:'A simple leaf-lined collector for catching rain. (Blueprint prototype)',cost:{wood:4,leaves:5,stone:1},placeable:true},
  { id: 'axe', name: 'Stone Axe', desc: 'Required to chop trees and mine large boulders. Equip after crafting.', cost: { wood: 2, stone: 2 } },
  { id: 'rope', name: 'Palm-fibre Rope', desc: 'Twist dried palm fibres into strong binding rope for future structures.', cost: { leaves: 3 } },
  { id: 'spear', name: 'Wooden Fishing Spear', desc: 'Hunt wildlife, defend yourself and catch fish from the shoreline.', cost: { wood: 3, stone: 1 } },
  {
    id: 'campfire',
    name: 'Campfire',
    desc: 'A warm cooking fire for crab, fish and hunted meat.',
    cost: { wood: 4, stone: 3 },
    placeable: true,
  },
  {
    id: 'shelter',
    name: 'A-Frame Palm-Thatched Shelter',
    desc: 'A sturdy lean-to with timber poles, layered palm roof and a dry sleeping mat.',
    cost: { wood: 6, leaves: 4 },
    placeable: true,
  },
  {
    id: 'signal_fire',
    name: 'SOS Signal Bonfire',
    desc: 'Light this massive beacon to alert passing ships & rescue!',
    cost: { wood: 12, leaves: 6, cloth: 3 },
    placeable: true,
  },
];

const INVENTORY_LABELS: Record<Exclude<InventoryKey, 'axe' | 'spear'>, string> = {
  bow: 'Hunting Bow', arrow: 'Arrows', rod: 'Fishing Rod',
  wood: 'Wood',
  stone: 'Stone',
  leaves: 'Palm Leaves',
  rope: 'Palm-fibre Rope',
  cloth: 'Torn Cloth',
  coconut: 'Coconut',
  berries: 'Berries',
  raw_crab: 'Raw Crab',
  cooked_crab: 'Cooked Crab',
  raw_meat: 'Raw Meat',
  cooked_meat: 'Cooked Meat',
  raw_fish: 'Raw Fish',
  cooked_fish: 'Cooked Fish',
};

const ISLAND_RADIUS = 88;
const LOCAL_SAVE_KEY = 'adrift-bay-survival-save-v1';
function getTerrainHeight(x: number, z: number): number {
  const dist = Math.sqrt(x * x + z * z);
  if (dist > ISLAND_RADIUS + 20) return -6;
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 2.2));
  const hill =
    Math.sin(x * 0.055) * Math.cos(z * 0.055) * 4.5 +
    Math.sin(x * 0.13 + 1.2) * Math.sin(z * 0.11) * 1.6 +
    Math.cos((x + z) * 0.04) * 2.2;
  return falloff * (11.5 + hill) - 2.6;
}

// Pre-allocated scratch vectors/colors outside the render loop for zero GC churn
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toPlayer = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _skyCol = new THREE.Color();
const _nightCol = new THREE.Color(0x070d19);
const _rainCol = new THREE.Color(0x475569);
const _dayCol = new THREE.Color(0x7cc6fe);
const _rayOrigin = new THREE.Vector2(0, 0);

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sfxRef = useRef<SoundEngine>(new SoundEngine());
  const boatNarrationRef = useRef<HTMLAudioElement[]>([]);

  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number; label: string }>({
    loaded: 0,
    total: 51,
    label: 'Initializing Stylized Nature Pack...',
  });
  const [assetsReady, setAssetsReady] = useState(false);
  const [showAssetGallery, setShowAssetGallery] = useState(false);
  const [phase, setPhase] = useState<'title' | 'intro' | 'wake' | 'play' | 'dead' | 'win'>('title');
  const [storyCaption, setStoryCaption] = useState('');
  const [fadeOpacity, setFadeOpacity] = useState(0);
  const [craftingOpen, setCraftingOpen] = useState(false);
  const [craftTab, setCraftTab] = useState<'inventory' | 'crafting' | 'tasks'>('crafting');
  const [sleepOpen, setSleepOpen] = useState(false);
  const [selectedBlueprint, setSelectedBlueprint] = useState<Recipe | null>(null);
  const [tutorialGuide, setTutorialGuide] = useState({
    title: 'Collect 2 wood',
    detail: 'Pick up driftwood with Grab / Use. Craft an axe before chopping trees.',
    direction: 0,
    hasTarget: false,
    step: 1,
    total: 11,
  });
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [toasts, setToasts] = useState<Array<{ id: number; text: string }>>([]);
  const [interactPrompt, setInteractPrompt] = useState('');
  const [actionProgress, setActionProgress] = useState<{ label: string; value: number } | null>(null);
  const [fishingAvailable, setFishingAvailable] = useState(false);
  const [hasLocalSave, setHasLocalSave] = useState(() => {
    try { return typeof window !== 'undefined' && !!window.localStorage.getItem(LOCAL_SAVE_KEY); }
    catch { return false; }
  });
  const [isRestoringSave, setIsRestoringSave] = useState(false);
  const [builtStructures, setBuiltStructures] = useState<string[]>([]);
  const [isMobilePortrait, setIsMobilePortrait] = useState(() => {
    if (typeof window === 'undefined') return false;
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    return touch && window.matchMedia('(orientation: portrait)').matches;
  });
  const [orientationNotice, setOrientationNotice] = useState('For the best controls and wider view, play Adrift in landscape mode.');
  const [endInfo, setEndInfo] = useState<{ title: string; desc: string; isWin: boolean }>({
    title: 'You Perished',
    desc: '',
    isWin: false,
  });

  const [hudStats, setHudStats] = useState({
    hp: 100,
    hunger: 85,
    thirst: 75,
    stamina: 100,
    warmth: 80,
    day: 1,
    timeText: '06:30 — Dawn',
  });

  const [inventory, setInventory] = useState<Record<InventoryKey, number>>({
    wood: 0,
    stone: 0,
    leaves: 0,
    rope: 0,
    cloth: 0,
    coconut: 0,
    berries: 0,
    raw_crab: 0,
    cooked_crab: 0,
    raw_meat: 0,
    cooked_meat: 0,
    raw_fish: 0,
    cooked_fish: 0,
    axe: 0,
    spear: 0, bow: 0, arrow: 0, rod: 0,
  });

  // Mutable simulation state stored in ref so React renders never interrupt the 60fps WebGL loop
  const gameRef = useRef({
    phase: 'title' as 'title' | 'intro' | 'wake' | 'play' | 'dead' | 'win',
    introTime: 0,
    pickupAction: null as { target: InteractableItem; elapsed: number; duration: number } | null,
    pickupUiTimer: 0,
    pickupAnim: 0,
    fishAction: null as { elapsed: number; duration: number; slot:number; x:number; z:number } | null,
    introCaptionIndex: -1,
    introFadeTimer: 0,
    wakeTime: 0,
    localSaveTimer: 0,
    restoreSave: async () => {},
    day: 1,
    timeOfDay: 0.27,
    isRaining: false,
    hp: 100,
    hunger: 85,
    thirst: 75,
    stamina: 100,
    warmth: 80,
    swingAnim: 0,
    stepTimer: 0,
    crackleTimer: 0,
    selectedSlot: 0,
    craftingOpen: false,
    isMobile: typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0),
    inventory: {
      wood: 0,
      stone: 0,
      leaves: 0,
      rope: 0,
        cloth: 0,
      coconut: 0,
      berries: 0,
      raw_crab: 0,
      cooked_crab: 0,
      raw_meat: 0,
      cooked_meat: 0,
      raw_fish: 0,
      cooked_fish: 0,
      axe: 0,
      spear: 0, bow: 0, arrow: 0, rod: 0,
    } as Record<InventoryKey, number>,
    playerPos: new THREE.Vector3(0, 2.5, 62),
    playerVel: new THREE.Vector3(),
    onGround: false,
    playerHeight: 1.75,
    mobInput: { joyX: 0, joyY: 0, sprint: false, jump: false },
    keys: {} as Record<string, boolean>,
    renderer: null as THREE.WebGLRenderer | null,
    camera: null as THREE.PerspectiveCamera | null,
    axeGroup: null as THREE.Group | null,
    spearGroup: null as THREE.Group | null,
    bowGroup: null as THREE.Group | null,
    rodGroup: null as THREE.Group | null,
    aboard: false,
    resting: false,
    handMesh: null as THREE.Group | null,
    triggerPrimary: () => {},
    triggerInteract: () => {},
    placeStructure: (_kind: StructureKind) => false,
  });

  const addToast = (text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-4), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const syncInventoryToReact = () => {
    setInventory({ ...gameRef.current.inventory });
    const activeId = HOTBAR_ITEMS[gameRef.current.selectedSlot].id;
    const inv = gameRef.current.inventory;
    if (gameRef.current.axeGroup && gameRef.current.spearGroup && gameRef.current.handMesh) {
      gameRef.current.axeGroup.visible = activeId === 'axe' && inv.axe > 0;
      gameRef.current.spearGroup.visible = activeId === 'spear' && inv.spear > 0;
      if(gameRef.current.bowGroup) gameRef.current.bowGroup.visible = activeId === 'bow' && inv.bow > 0;
      if(gameRef.current.rodGroup) gameRef.current.rodGroup.visible = activeId === 'rod' && inv.rod > 0;
      gameRef.current.handMesh.visible = true;
    }
  };

  useEffect(() => {
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (!touch) return;
    const updateOrientation = () => {
      setIsMobilePortrait(window.matchMedia('(orientation: portrait)').matches);
    };
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    document.addEventListener('fullscreenchange', updateOrientation);
    updateOrientation();
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      document.removeEventListener('fullscreenchange', updateOrientation);
    };
  }, []);

  const enterLandscapeMode = async () => {
    try {
      const root = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
      if (orientation?.lock) {
        await orientation.lock('landscape');
      } else {
        setOrientationNotice('Please rotate your phone sideways. Fullscreen is enabled where supported.');
      }
    } catch (error) {
      console.warn('Landscape lock is not supported by this browser:', error);
      setOrientationNotice('Rotate your phone sideways to continue. Your browser may not allow automatic rotation lock.');
    }
    setIsMobilePortrait(window.matchMedia('(orientation: portrait)').matches);
  };

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    let disposed = false;
    const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1320);
    scene.fog = new THREE.FogExp2(0x0b1320, 0.013);

    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 450);
    camera.rotation.order = 'YXZ';
    gameRef.current.camera = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobileDevice,
      powerPreference: 'high-performance',
      precision: isMobileDevice ? 'mediump' : 'highp',
      stencil: false,
      depth: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setSize(window.innerWidth, window.innerHeight);
    // Mobile browsers often report DPR 2.5-3.0. Rendering at that scale
    // multiplies fragment work dramatically, so cap it for stable frame time.
    renderer.setPixelRatio(isSoftwareGl ? 0.7 : isMobileDevice ? Math.min(window.devicePixelRatio, 1.05) : Math.min(window.devicePixelRatio, 1.45));
    renderer.shadowMap.enabled = !isSoftwareGl && !isMobileDevice;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    mount.appendChild(renderer.domElement);
    gameRef.current.renderer = renderer;

    // PMREM studio environment generation is expensive on many Android GPUs.
    if (!isMobileDevice && !isSoftwareGl) setupStudioEnvironment(renderer, scene);

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    const hemiLight = new THREE.HemisphereLight(0x8ecae6, 0x2b2d42, 0.62);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d0, 1.2);
    sunLight.position.set(60, 90, 40);
    sunLight.castShadow = !isSoftwareGl && !isMobileDevice;
    sunLight.shadow.mapSize.width = isMobileDevice ? 512 : 1024;
    sunLight.shadow.mapSize.height = isMobileDevice ? 512 : 1024;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 230;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    const d = 90;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);

    const lightningLight = new THREE.PointLight(0xdbeafe, 0, 160);
    scene.add(lightningLight);

    // Sky, clouds, sun, moon, stars, rain and water shaders are supplied by islandClimate.ts.

    // Terrain
    const terrainSegments = isMobileDevice ? 68 : 104;
    const terrainGeo = new THREE.PlaneGeometry(220, 220, terrainSegments, terrainSegments);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colors: number[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getTerrainHeight(vx, vz);
      posAttr.setY(i, vy);
      const c = new THREE.Color(0xdcc69a);
      const wetSand = new THREE.Color(0x9f9a79);
      const grass = new THREE.Color(0x47764a);
      const highland = new THREE.Color(0x65745a);
      const beachBand = 1 - THREE.MathUtils.smoothstep(Math.abs(vy - 0.10), 0.0, 2.25);
      c.lerp(wetSand, beachBand * 0.48);
      // Keep a broad, readable tropical sand shelf before vegetation takes over.
      c.lerp(grass, THREE.MathUtils.smoothstep(vy, 0.55, 4.8));
      c.lerp(highland, THREE.MathUtils.smoothstep(vy, 7.0, 12.0) * 0.78);
      if (vy < 0.25) c.lerp(new THREE.Color(0xb99d70), 0.18);
      colors.push(c.r, c.g, c.b);
    }
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    // Small procedural ground albedo: natural mottling prevents the island from
    // reading as a single flat green plane, while avoiding large mobile textures.
    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 256;
    groundCanvas.height = 256;
    const groundCtx = groundCanvas.getContext('2d');
    if (groundCtx) {
      const pixels = groundCtx.createImageData(256, 256);
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const broad = Math.sin(x * 0.045 + Math.sin(y * 0.031) * 1.7) * 3.2 + Math.cos(y * 0.052 + x * 0.018) * 2.4;
          const fine = Math.sin(x * 0.73 + y * 0.31) * 1.6 + Math.cos(y * 0.91 - x * 0.27) * 1.2;
          const grain = (Math.random() - 0.5) * 13;
          const fleck = Math.random() > 0.992 ? -18 : Math.random() > 0.986 ? 10 : 0;
          const n = 232 + broad + fine + grain + fleck;
          const i = (y * 256 + x) * 4;
          pixels.data[i] = Math.max(0, Math.min(255, n * 1.02));
          pixels.data[i + 1] = Math.max(0, Math.min(255, n * 0.985));
          pixels.data[i + 2] = Math.max(0, Math.min(255, n * 0.91));
          pixels.data[i + 3] = 255;
        }
      }
      groundCtx.putImageData(pixels, 0, 0);
    }
    const groundTexture = new THREE.CanvasTexture(groundCanvas);
    groundTexture.colorSpace = THREE.SRGBColorSpace;
    groundTexture.wrapS = THREE.RepeatWrapping;
    groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(17, 17);
    groundTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileDevice ? 3 : 8);

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        map: groundTexture,
        vertexColors: true,
        roughness: 0.98,
        metalness: 0.0,
        flatShading: false,
      })
    );
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Dedicated shoreline ribbon: the source expedition environment uses a
    // broad pale beach meeting the lagoon. Build that as real 3D terrain,
    // following the existing island height field rather than a flat decal.
    const shoreSegments = isMobileDevice ? 112 : 176;
    const shoreRows = 5;
    const shorePositions = new Float32Array((shoreSegments + 1) * shoreRows * 3);
    const shoreUvs = new Float32Array((shoreSegments + 1) * shoreRows * 2);
    const shoreColors: number[] = [];
    for (let a = 0; a <= shoreSegments; a++) {
      const angle = (a / shoreSegments) * Math.PI * 2;
      let coastRadius = 78;
      let best = Number.POSITIVE_INFINITY;
      for (let r = 58; r <= 101; r += 0.5) {
        const h = getTerrainHeight(Math.cos(angle) * r, Math.sin(angle) * r);
        const score = Math.abs(h - 0.08);
        if (score < best) { best = score; coastRadius = r; }
      }
      for (let row = 0; row < shoreRows; row++) {
        const t = row / (shoreRows - 1);
        const radius = coastRadius - 8.2 + t * 7.8;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const h = getTerrainHeight(x, z);
        const i = (a * shoreRows + row) * 3;
        shorePositions[i] = x;
        shorePositions[i + 1] = h + 0.035;
        shorePositions[i + 2] = z;
        const uv = (a * shoreRows + row) * 2;
        shoreUvs[uv] = a / shoreSegments * 12;
        shoreUvs[uv + 1] = t * 2.2;
        // Damp darker edge at the water, dry warm sand inland.
        const damp = 1 - t;
        const sand = new THREE.Color(0xe8d2a0).lerp(new THREE.Color(0xb6aa83), damp * 0.58);
        shoreColors.push(sand.r, sand.g, sand.b);
      }
    }
    const shoreIndices: number[] = [];
    for (let a = 0; a < shoreSegments; a++) {
      for (let row = 0; row < shoreRows - 1; row++) {
        const i = a * shoreRows + row;
        const n = (a + 1) * shoreRows + row;
        shoreIndices.push(i, n, i + 1, n, n + 1, i + 1);
      }
    }
    const shoreGeo = new THREE.BufferGeometry();
    shoreGeo.setAttribute('position', new THREE.BufferAttribute(shorePositions, 3));
    shoreGeo.setAttribute('uv', new THREE.BufferAttribute(shoreUvs, 2));
    shoreGeo.setAttribute('color', new THREE.Float32BufferAttribute(shoreColors, 3));
    shoreGeo.setIndex(shoreIndices);
    shoreGeo.computeVertexNormals();
    const sandCanvas = document.createElement('canvas');
    sandCanvas.width = sandCanvas.height = 256;
    const sandCtx = sandCanvas.getContext('2d');
    if (sandCtx) {
      const sandPixels = sandCtx.createImageData(256, 256);
      for (let i = 0; i < 256 * 256; i++) {
        const grain = (Math.random() - 0.5) * 24;
        const shell = Math.random() > 0.997 ? 18 : 0;
        sandPixels.data[i * 4] = Math.max(0, Math.min(255, 224 + grain + shell));
        sandPixels.data[i * 4 + 1] = Math.max(0, Math.min(255, 202 + grain + shell));
        sandPixels.data[i * 4 + 2] = Math.max(0, Math.min(255, 158 + grain + shell * 0.7));
        sandPixels.data[i * 4 + 3] = 255;
      }
      sandCtx.putImageData(sandPixels, 0, 0);
    }
    const sandTexture = new THREE.CanvasTexture(sandCanvas);
    sandTexture.colorSpace = THREE.SRGBColorSpace;
    sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping;
    sandTexture.repeat.set(12, 2.5);
    sandTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileDevice ? 2 : 6);
    const shorelineMesh = new THREE.Mesh(shoreGeo, new THREE.MeshStandardMaterial({
      map: sandTexture,
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    }));
    shorelineMesh.receiveShadow = true;
    shorelineMesh.renderOrder = 1;
    scene.add(shorelineMesh);

    // Ocean
    const oceanSegments = isMobileDevice ? 44 : 72;
    const oceanGeo = new THREE.PlaneGeometry(700, 700, oceanSegments, oceanSegments);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMaterial = new THREE.MeshStandardMaterial({
      color: 0x0b5274,
      roughness: 0.3,
      metalness: 0.12,
      flatShading: false,
      transparent: false,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMaterial);
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    const oceanBaseY: number[] = [];
    const oPos = oceanGeo.attributes.position;
    for (let i = 0; i < oPos.count; i++) oceanBaseY.push(oPos.getY(i));

    // Materials for props, boat, tools, pickups
    const makeMat = (hex: number, rough = 0.85, metal = 0.05) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, flatShading: true });
    const matWood = makeMat(0x6f4e37, 0.85);
    const matDarkWood = makeMat(0x4a3222, 0.9);
    const matLeaf = makeMat(0x2d6a4f, 0.75);
    const matPalmLeaf = makeMat(0x40916c, 0.7);
    const matRedLeaf = makeMat(0x8a2f2f, 0.82, 0.0);
    const matStone = makeMat(0x7d8597, 0.88, 0.08);
    const matCoconut = makeMat(0x582f0e, 0.8);
    const matBerry = makeMat(0xbe123c, 0.45);
    const matCrab = makeMat(0xd9480f, 0.55);
    const matCloth = makeMat(0xcbd5e1, 0.92);

    const interactables: InteractableItem[] = [];
    const colliders: Array<{ x: number; z: number; r: number; mesh?: THREE.Object3D }> = [];
    const fallingTrees: Array<{mesh: THREE.Object3D; age:number; axis: number}> = [];
    let weatherTimer = 75;
    let weather: 'Clear' | 'Cloudy' | 'Rain' | 'Storm' = 'Clear';
    const climateState = {
      phase: gameRef.current.phase,
      timeOfDay: gameRef.current.timeOfDay,
      isRaining: gameRef.current.isRaining,
      craftingOpen: gameRef.current.craftingOpen,
      isMobile: gameRef.current.isMobile,
      weatherName: weather as string,
      sheltered: false,
    };
    const updateClimate = createIslandClimate({
      scene,
      camera,
      ocean: oceanMesh,
      terrain: terrainMesh,
      sunlight: sunLight,
      fill: hemiLight,
      state: climateState,
      ambient: (oceanVolume: number, windVolume: number) => sfxRef.current.setAmbient(oceanVolume, windVolume),
      thunder: () => sfxRef.current.playThunder(),
    });
    let animalSpawnTimer = 8;
    let actionCooldown = 0;
    const planarDistance = (a: THREE.Vector3,b: THREE.Vector3) => Math.hypot(a.x-b.x,a.z-b.z);
    const isFishingShore = (x: number, z: number) => {
      const radius = Math.hypot(x, z);
      const height = getTerrainHeight(x, z);
      return radius > 62 && radius < 106 && height < 4.2;
    };
    function resolveCollision(pos: THREE.Vector3, radius: number) {
      for(let pass=0;pass<2;pass++) for(const c of colliders){const dx=pos.x-c.x,dz=pos.z-c.z,d=Math.hypot(dx,dz), min=c.r+radius;if(d<min){pos.x=c.x+(d>0.0001?dx/d:1)*min;pos.z=c.z+(d>0.0001?dz/d:0)*min;}}
    }
    const wildlife: WildlifeEntity[] = [];
    const placedObjects: PlacedStructure[] = [];

    // A world-space guide marker points toward the current survival objective.
    const guideMarker = new THREE.Group();
    const guideRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.055, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0xf0c878, transparent: true, opacity: 0.9, depthTest: false })
    );
    guideRing.rotation.x = Math.PI / 2;
    guideRing.position.y = 0.12;
    const guideBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 2.7, 7),
      new THREE.MeshBasicMaterial({ color: 0xf0c878, transparent: true, opacity: 0.72, depthTest: false })
    );
    guideBeam.position.y = 1.55;
    const guideArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.58, 7),
      new THREE.MeshBasicMaterial({ color: 0xffe1a0, depthTest: false })
    );
    guideArrow.position.y = 3.15;
    guideMarker.add(guideRing, guideBeam, guideArrow);
    guideMarker.visible = false;
    guideMarker.renderOrder = 20;
    scene.add(guideMarker);
    const guideLineGeometry = new THREE.BufferGeometry();
    guideLineGeometry.setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const guideLine = new THREE.Line(
      guideLineGeometry,
      new THREE.LineDashedMaterial({ color: 0xf0c878, dashSize: 1.1, gapSize: 0.65, transparent: true, opacity: 0.72, depthTest: false })
    );
    guideLine.computeLineDistances();
    guideLine.renderOrder = 19;
    guideLine.visible = false;
    scene.add(guideLine);

    function addGroundShadow(group: THREE.Group, radius: number, alpha = 0.18) {
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 18),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: alpha, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.03;
      group.add(shadow);
    }

    function addBeamBetween(group: THREE.Group, start: THREE.Vector3, end: THREE.Vector3, radius: number, material: THREE.Material, radialSegments = 7) {
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, length, radialSegments), material);
      beam.position.copy(start).add(end).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      beam.castShadow = !isMobileDevice;
      beam.receiveShadow = !isMobileDevice;
      group.add(beam);
      return beam;
    }

    // Purpose-built upright coastal coconut palm. This avoids exporter-dependent
    // FBX pivot/axis problems that made the palm trunk lie sideways on mobile.
    function createUprightCoconutPalm() {
      const group = new THREE.Group();
      const height = 5.4 + Math.random() * 1.0;
      const lean = (Math.random() - 0.5) * 0.18;
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * 0.18, height * 0.32, 0),
        new THREE.Vector3(lean * 0.52, height * 0.68, 0),
        new THREE.Vector3(lean, height, 0),
      ]);
      const rootFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.24, 9), matDarkWood);
      rootFlare.position.y = 0.12;
      rootFlare.castShadow = !isMobileDevice;
      group.add(rootFlare);
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 12, 0.17, 7, false), matDarkWood);
      trunk.castShadow = !isMobileDevice;
      group.add(trunk);

      // Build all palm fronds into one buffer mesh to keep mobile draw calls low.
      const vertices: number[] = [];
      const indices: number[] = [];
      const crown = new THREE.Vector3(lean, height, 0);
      const frondCount = 9;
      const rows = 12;
      for (let f = 0; f < frondCount; f++) {
        const angle = (f / frondCount) * Math.PI * 2 + Math.random() * 0.08;
        const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const side = new THREE.Vector3(-direction.z, 0, direction.x);
        const length = 2.7 + Math.random() * 0.45;
        const drop = 0.9 + Math.random() * 0.45;
        const baseIndex = vertices.length / 3;
        for (let r = 0; r <= rows; r++) {
          const t = r / rows;
          const center = crown.clone()
            .addScaledVector(direction, length * t)
            .add(new THREE.Vector3(0, -drop * t * t + 0.18 * Math.sin(Math.PI * t), 0));
          const width = Math.pow(Math.sin(Math.PI * t), 0.72) * 0.43;
          const tipBias = direction.clone().multiplyScalar(0.08 * t);
          const left = center.clone().addScaledVector(side, -width).add(tipBias);
          const right = center.clone().addScaledVector(side, width).add(tipBias);
          vertices.push(left.x, left.y, left.z, right.x, right.y, right.z);
          if (r < rows) {
            const a = baseIndex + r * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            indices.push(a, c, b, b, c, d);
          }
        }
      }
      const leafGeometry = new THREE.BufferGeometry();
      leafGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      leafGeometry.setIndex(indices);
      leafGeometry.computeVertexNormals();
      const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x397b3b, roughness: 0.86, side: THREE.DoubleSide, flatShading: false });
      const leaves = new THREE.Mesh(leafGeometry, leafMaterial);
      leaves.castShadow = !isMobileDevice;
      group.add(leaves);

      const coconutMat = new THREE.MeshStandardMaterial({ color: 0x65401f, roughness: 0.92 });
      const youngCoconutMat = new THREE.MeshStandardMaterial({ color: 0x8a6a32, roughness: 0.88 });
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2 + 0.3;
        const coconut = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 1), i % 2 ? coconutMat : youngCoconutMat);
        coconut.scale.set(1, 1.12, 0.92);
        coconut.position.copy(crown).add(new THREE.Vector3(Math.cos(angle) * 0.27, -0.34 - (i % 2) * 0.12, Math.sin(angle) * 0.27));
        coconut.castShadow = !isMobileDevice;
        group.add(coconut);
      }
      addGroundShadow(group, 0.9, 0.2);
      return group;
    }

    function createStablePalmTree(trunkMat: THREE.Material, leafMat: THREE.Material) {
      const group = new THREE.Group();
      const trunkHeight = 4.6 + Math.random() * 1.7;
      const bend = (Math.random() - 0.5) * 0.45;
      let yCursor = 0;
      for (let i = 0; i < 7; i++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12 + (6 - i) * 0.02, 0.16 + (6 - i) * 0.02, trunkHeight / 7, 8),
          trunkMat
        );
        yCursor += trunkHeight / 14;
        seg.position.set(Math.sin(i * 0.25) * bend, yCursor, 0);
        seg.rotation.z = bend * 0.22;
        seg.castShadow = true;
        group.add(seg);
        yCursor += trunkHeight / 14;
      }
      const crownY = trunkHeight * 0.98;
      for (let i = 0; i < 7; i++) {
        const frond = new THREE.Mesh(
          new THREE.ConeGeometry(0.48 + Math.random() * 0.1, 2.6 + Math.random() * 0.25, 6),
          leafMat
        );
        frond.position.set(0, crownY - 0.28, 0);
        frond.rotation.z = Math.PI / 2.65 + (Math.random() - 0.5) * 0.2;
        frond.rotation.y = (i / 7) * Math.PI * 2;
        frond.castShadow = true;
        group.add(frond);
      }
      addGroundShadow(group, 1.0, 0.14);
      return group;
    }

    function createStableBroadleafTree(trunkMat: THREE.Material, leafMat: THREE.Material) {
      const group = new THREE.Group();
      const trunkHeight = 3.4 + Math.random() * 2.1;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, trunkHeight, 8), trunkMat);
      trunk.position.y = trunkHeight / 2;
      trunk.castShadow = true;
      group.add(trunk);
      for (let i = 0; i < 3; i++) {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.6, 6), trunkMat);
        branch.position.set((i - 1) * 0.26, trunkHeight * (0.68 + i * 0.05), 0);
        branch.rotation.z = (i - 1) * 0.65;
        branch.rotation.x = (Math.random() - 0.5) * 0.25;
        branch.castShadow = true;
        group.add(branch);
      }
      const canopyY = trunkHeight + 0.55;
      for (let i = 0; i < 4; i++) {
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(0.95 + Math.random() * 0.22, 10, 10),
          leafMat
        );
        canopy.position.set((Math.random() - 0.5) * 1.2, canopyY + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.2);
        canopy.scale.y = 0.9 + Math.random() * 0.35;
        canopy.castShadow = true;
        group.add(canopy);
      }
      addGroundShadow(group, 1.15, 0.18);
      return group;
    }

    function createStablePineTree(trunkMat: THREE.Material, leafMat: THREE.Material) {
      const group = new THREE.Group();
      const trunkHeight = 4.8 + Math.random() * 1.9;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, trunkHeight, 8), trunkMat);
      trunk.position.y = trunkHeight / 2;
      trunk.castShadow = true;
      group.add(trunk);
      for (let i = 0; i < 4; i++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.95 - i * 0.1, 1.8 - i * 0.12, 8),
          leafMat
        );
        cone.position.y = trunkHeight * 0.42 + i * 0.82;
        cone.castShadow = true;
        group.add(cone);
      }
      addGroundShadow(group, 1.0, 0.16);
      return group;
    }

    function createStableBerryBush(leafMat: THREE.Material) {
      const group = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.46 + Math.random() * 0.16, 10, 10),
          leafMat
        );
        puff.position.set((Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 0.25, (Math.random() - 0.5) * 0.5);
        puff.scale.y = 0.85 + Math.random() * 0.2;
        puff.castShadow = true;
        group.add(puff);
      }
      return group;
    }

    function createStableFlora() {
      const group = new THREE.Group();
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4c8a4d, roughness: 0.95, metalness: 0.0 });
      const flowerMat = new THREE.MeshStandardMaterial({ color: 0xd28fdc, roughness: 0.7, metalness: 0.0 });
      const stemCount = 8 + Math.floor(Math.random() * 5);
      for (let i = 0; i < stemCount; i++) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, 0.65 + Math.random() * 0.35, 5), bladeMat);
        stem.position.set((Math.random() - 0.5) * 0.7, 0.22 + Math.random() * 0.16, (Math.random() - 0.5) * 0.7);
        stem.rotation.z = (Math.random() - 0.5) * 0.6;
        group.add(stem);
      }
      if (Math.random() < 0.42) {
        for (let i = 0; i < 3; i++) {
          const flower = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), flowerMat);
          flower.position.set((Math.random() - 0.5) * 0.55, 0.32 + Math.random() * 0.18, (Math.random() - 0.5) * 0.55);
          group.add(flower);
        }
      }
      return group;
    }

    function spawnPickup(kind: InventoryKey, label: string, x: number, z: number, assets?: NatureAssets) {
      const y = getTerrainHeight(x, z);
      if (y < 0.2) return;
      let mesh: THREE.Object3D;
      if (kind === 'coconut') {
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), matCoconut);
        mesh.position.set(x, y + 0.22, z);
      } else if (kind === 'wood') {
        const woodMat = assets?.materials.palmTrunk || matDarkWood;
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.25, 7), woodMat);
        mesh.rotation.z = Math.PI / 2;
        mesh.rotation.y = Math.random() * Math.PI;
        mesh.position.set(x, y + 0.12, z);
      } else if (kind === 'stone') {
        // A hand-sized, grounded stone, distinct from mineable boulders.
        const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(.23, 0), new THREE.MeshStandardMaterial({color:0x92948c,roughness:.96,flatShading:true}));
        pebble.scale.set(1.15,.68,.85);
        pebble.rotation.y = Math.random()*Math.PI*2;
        pebble.position.set(x,y+.13,z);
        mesh=pebble;
      } else {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.55), matCloth);
        mesh.position.set(x, y + 0.08, z);
      }
      const pickupAsset=kind==='wood'?(model('newlog',.24)||model('wood',.28)):null;if(pickupAsset){mesh=pickupAsset.root;mesh.position.set(x,y,z);}
      mesh.castShadow = true;
      scene.add(mesh);
      interactables.push({ mesh, type: 'pickup', name: label, drop: kind, amount: 1 });
    }

    function spawnTreeWithAsset(x: number, z: number, assets: NatureAssets) {
      const y = getTerrainHeight(x, z);
      if (y < 1.0 || y > 8.6 || colliders.some(c => Math.hypot(c.x - x, c.z - z) < 3.1)) return;
      const isCoastal = y < 3.6;
      if (isCoastal) {
        const groundSamples = [getTerrainHeight(x + 0.9, z), getTerrainHeight(x - 0.9, z), getTerrainHeight(x, z + 0.9), getTerrainHeight(x, z - 0.9)];
        if (Math.max(...groundSamples, y) - Math.min(...groundSamples, y) > 0.72) return;
      }
      let group: THREE.Group;
      if (isCoastal) {
        // Always use a guaranteed upright palm on the beach; the supplied palm
        // FBX variants have inconsistent local axes and can appear horizontal.
        group = createUprightCoconutPalm();
      } else {
        const inlandKeys = ['NormalTree_1', 'NormalTree_2', 'BirchTree_1', 'BirchTree_2', 'PineTree_1', 'PineTree_2', 'MapleTree_1', 'MapleTree_2'];
        const key = inlandKeys[Math.floor(Math.random() * inlandKeys.length)];
        const template = assets.models[key];
        if (!template) return;
        group = new THREE.Group();
        const clone = template.clone(true);
        const scale = 0.9 + Math.random() * 0.18;
        clone.scale.multiplyScalar(scale);
        clone.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(clone);
        if (!bounds.isEmpty()) clone.position.y -= bounds.min.y;
        clone.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !isMobileDevice;
            mesh.receiveShadow = !isMobileDevice;
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => { m.side = THREE.DoubleSide; });
            else if (mesh.material) mesh.material.side = THREE.DoubleSide;
          }
        });
        group.add(clone);
        addGroundShadow(group, 0.95, 0.16);
      }
      group.position.set(x, y + 0.035, z);
      group.rotation.y = Math.random() * Math.PI * 2;
      scene.add(group);
      colliders.push({ x, z, r: isCoastal ? 0.78 : 0.82, mesh: group });
      interactables.push({
        mesh: group,
        type: 'tree',
        name: isCoastal ? 'Coconut Palm' : 'Island Forest Tree',
        hp: 4,
        maxHp: 4,
        drop: 'wood',
        amount: isCoastal ? 3 : 4,
        secondary: 'leaves',
        secAmount: isCoastal ? 4 : 2,
      });
      if (isCoastal) {
        const drops = 1 + Math.floor(Math.random() * 3);
        for (let c = 0; c < drops; c++) {
          const a = Math.random() * Math.PI * 2;
          const r = 1.2 + Math.random() * 1.7;
          spawnPickup('coconut', 'Coconut', x + Math.cos(a) * r, z + Math.sin(a) * r, assets);
        }
      }
    }

    function spawnRockWithAsset(x: number, z: number, assets: NatureAssets) {
      const y = getTerrainHeight(x, z);
      if (y < 0.6) return;
      const rockKeys = ['Rock_1', 'Rock_2', 'Rock_3', 'Rock_4', 'Rock_5'];
      const key = rockKeys[Math.floor(Math.random() * rockKeys.length)];
      const template = assets.models[key];
      const scale = 0.75 + Math.random() * 0.9;

      const rockGroup = new THREE.Group();
      rockGroup.position.set(x, y, z);
      if (template) {
        const clone = template.clone();
        clone.scale.multiplyScalar(scale);
        rockGroup.add(clone);
      } else {
        const main = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), assets.materials.rock);
        main.position.y = scale * 0.42;
        main.castShadow = true;
        rockGroup.add(main);
      }
      rockGroup.rotation.y = Math.random() * Math.PI * 2;
      scene.add(rockGroup);
      colliders.push({ x, z, r: scale * 0.85, mesh: rockGroup });
      interactables.push({
        mesh: rockGroup,
        type: 'rock',
        name: 'Boulder',
        hp: 4,
        maxHp: 4,
        drop: 'stone',
        amount: 2,
      });
    }

    function spawnBerryBushWithAsset(x: number, z: number, assets: NatureAssets) {
      const y = getTerrainHeight(x, z);
      if (y < 1.9 || colliders.some(c => Math.hypot(c.x - x, c.z - z) < 1.25)) return;
      const bushKeys = ['Bush_Flowers', 'Bush_Large_Flowers', 'Bush', 'Bush_Large', 'Bush_Small'];
      const key = bushKeys[Math.floor(Math.random() * bushKeys.length)];
      const template = assets.models[key];
      if (!template) return;
      const group = new THREE.Group();
      const clone = template.clone(true);
      clone.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(clone);
      if (!bounds.isEmpty()) clone.position.y -= bounds.min.y;
      group.add(clone);
      group.position.set(x, y, z);
      for (let i = 0; i < 5; i++) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 7), matBerry);
        berry.position.set((Math.random() - 0.5) * 0.75, 0.28 + Math.random() * 0.55, (Math.random() - 0.5) * 0.75);
        group.add(berry);
      }
      group.rotation.y = Math.random() * Math.PI * 2;
      scene.add(group);
      interactables.push({ mesh: group, type: 'pickup', name: 'Wild Berries', drop: 'berries', amount: 2 });
    }

    function spawnGroundFloraWithAsset(x: number, z: number, assets: NatureAssets) {
      const y = getTerrainHeight(x, z);
      if (y < 1.4 || y > 8.2) return;
      const floraKeys = ['Flower_1_Clump', 'Flower_2_Clump', 'Plant_Flowers', 'Plant_1', 'Grass_Large', 'Grass_Small'];
      const key = floraKeys[Math.floor(Math.random() * floraKeys.length)];
      const template = assets.models[key];
      if (!template) return;
      const clone = template.clone(true);
      clone.position.set(x, y, z);
      clone.rotation.y = Math.random() * Math.PI * 2;
      const scale = 0.8 + Math.random() * 0.45;
      clone.scale.multiplyScalar(scale);
      scene.add(clone);
    }

    function spawnCrab(x: number, z: number) {
      const y = getTerrainHeight(x, z);
      if (y < 0.4 || y > 2.6) return;
      const group = new THREE.Group();
      group.add(crabModel());
      group.position.set(x, y, z);
      scene.add(group);
      wildlife.push({
        mesh: group,
        kind: 'crab',
        hp: 2,
        angle: Math.random() * Math.PI * 2,
        timer: Math.random() * 3,
        dead: false,
        attackCd: 0,
      });
    }

    function spawnAnimal(kind: 'fox'|'wolf'|'deer', x:number,z:number) {
      const y=getTerrainHeight(x,z); if(y<0.8 || colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.r+0.6))return;
      const asset=model(kind,kind==='wolf'?1.05:kind==='fox'?0.62:1.45); if(!asset)return;
      const group=new THREE.Group(); group.add(asset.root);group.position.set(x,y,z);scene.add(group);
      const mixer=new THREE.AnimationMixer(asset.root);const actions:Record<string,THREE.AnimationAction>={};
      for(const clip of asset.clips)actions[clip.name]=mixer.clipAction(clip);
      const w:WildlifeEntity={mesh:group,kind,hp:kind==='wolf'?6:kind==='fox'?3:4,angle:Math.random()*Math.PI*2,timer:0,dead:false,attackCd:0,mixer,actions};wildlife.push(w);playAnimal(w,'Idle');
    }
    function playAnimal(w:WildlifeEntity,name:string){if(w.currentAction===name||!w.actions?.[name])return;const old=w.currentAction&&w.actions[w.currentAction];if(old)old.fadeOut(.18);w.actions[name].reset().fadeIn(.18).play();w.currentAction=name;}

    // Load the island pack first. Wildlife is deliberately loaded after the
    // playable world is ready, so slow mobile GLTF decoding cannot trap the title screen.
    let loadedNatureAssets: NatureAssets | null = null;
    loadNatureAssetPack(renderer, (loaded, total, label) => {
      if (!disposed) setLoadProgress({ loaded, total, label });
    }).then(async (assets) => {
      if (disposed) return;
      loadedNatureAssets = assets;
      setLoadProgress({ loaded: 51, total: 51, label: 'Preparing island in small batches...' });

      const yieldToBrowser = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      const batchSize = isMobileDevice ? 4 : 10;
      const spawnInBatches = async (count: number, spawn: (index: number) => void) => {
        for (let i = 0; i < count; i++) {
          if (disposed) return;
          spawn(i);
          if ((i + 1) % batchSize === 0) await yieldToBrowser();
        }
      };
      const randomPoint = (minRadius: number, radiusRange: number) => {
        const a = Math.random() * Math.PI * 2;
        const r = minRadius + Math.random() * radiusRange;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r };
      };

      // Lower object density on phones; each batch yields to the browser so
      // touch input, painting and the loading UI remain responsive.
      const treeCount = isMobileDevice ? 62 : 104;
      const rockCount = isMobileDevice ? 22 : 42;
      const bushCount = isMobileDevice ? 18 : 30;
      const floraCount = isMobileDevice ? 54 : 110;
      const driftwoodCount = isMobileDevice ? 30 : 52;
      const clothCount = isMobileDevice ? 4 : 8;
      const crabCount = isMobileDevice ? 7 : 12;

      await spawnInBatches(treeCount, () => {
        const p = randomPoint(12, 60);
        spawnTreeWithAsset(p.x, p.z, assets);
      });
      await spawnInBatches(rockCount, () => {
        const p = randomPoint(10, 62);
        spawnRockWithAsset(p.x, p.z, assets);
      });
      await spawnInBatches(bushCount, () => {
        const p = randomPoint(10, 46);
        spawnBerryBushWithAsset(p.x, p.z, assets);
      });
      await spawnInBatches(floraCount, () => {
        const p = randomPoint(6, 54);
        spawnGroundFloraWithAsset(p.x, p.z, assets);
      });
      await spawnInBatches(driftwoodCount, (i) => {
        const p = randomPoint(52, 24);
        spawnPickup(i % 2 === 0 ? 'stone' : 'wood', i % 2 === 0 ? 'Loose Stone' : 'Driftwood', p.x, p.z, assets);
      });
      // Extra starter supplies close to the beach spawn, on dry ground.
      let starterWood=0, starterStone=0;
      for(let radius=2.5; radius<=14 && (starterWood<6 || starterStone<6); radius+=1.8){
        for(let i=0;i<16 && (starterWood<6 || starterStone<6);i++){
          const angle=i*Math.PI/8, x=Math.cos(angle)*radius, z=62+Math.sin(angle)*radius;
          if(getTerrainHeight(x,z)<.35 || colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.r+.65) || interactables.some(o=>Math.hypot(o.mesh.position.x-x,o.mesh.position.z-z)<.8))continue;
          const stone=starterStone<6 && (starterStone<=starterWood || starterWood>=6);
          spawnPickup(stone?'stone':'wood',stone?'Loose Stone':'Driftwood',x,z,assets);
          if(stone)starterStone++;else starterWood++;
        }
      }
      await spawnInBatches(clothCount, () => {
        const p = randomPoint(58, 14);
        spawnPickup('cloth', 'Torn Tarp / Cloth', p.x, p.z, assets);
      });
      await spawnInBatches(crabCount, () => {
        const p = randomPoint(54, 18);
        spawnCrab(p.x, p.z);
      });

      if (disposed) return;
      setAssetsReady(true);
      setLoadProgress({ loaded: 51, total: 51, label: 'Island ready' });

      // Wildlife and hand-held equipment stream in after the player can start.
      // Failure to decode an optional animal never blocks the game itself.
      preloadSurvival().then(async () => {
        if (disposed) return;
        const animalCount = isMobileDevice ? 5 : 12;
        await spawnInBatches(animalCount, (i) => {
          // Keep the forest dwellers at a visible but non-intrusive distance
          // from the survivor. Predators remain passive until dusk/night.
          const angle = Math.random() * Math.PI * 2;
          const radius = 42 + Math.random() * 18;
          const p = { x: gameRef.current.playerPos.x + Math.cos(angle) * radius, z: gameRef.current.playerPos.z + Math.sin(angle) * radius };
          const kind = i % 4 === 0 ? 'wolf' : i % 4 === 1 ? 'fox' : 'deer';
          spawnAnimal(kind, p.x, p.z);
        });
        // The detailed arm is loaded independently of optional equipment.
        const rodAsset=model('rod',.70); if(rodAsset){rodGroup.clear();rodGroup.add(rodAsset.root);rodAsset.root.position.y=-.13;rodAsset.root.rotation.x=-.35;}
        const bowAsset = model('bow', .52);
        if(bowAsset){bowGroup.clear();bowGroup.add(bowAsset.root);bowAsset.root.position.y=-.26;}
        for(const item of interactables.filter(i=>i.drop==='wood' && i.type==='pickup')){const log=model('newlog',.24);if(log){log.root.position.copy(item.mesh.position);log.root.position.y=getTerrainHeight(log.root.position.x,log.root.position.z);scene.remove(item.mesh);item.mesh=log.root;scene.add(log.root);}}
        // Keep the grip-aligned stone axe instead of swapping in an unaligned mesh.
      }).catch((error) => {
        console.warn('Optional wildlife/equipment assets could not finish loading:', error);
      });
    }).catch((error) => {
      console.error('Island asset loading failed:', error);
      if (!disposed) setLoadProgress({ loaded: 0, total: 51, label: 'Asset loading failed — refresh to retry' });
    });

    // Intro Trawler Boat
    const boatGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 10.2), matDarkWood);
    hull.position.y = 0.2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.2, 9.4), matWood);
    deck.position.y = 0.85;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.8, 6), matDarkWood);
    mast.position.set(0, 3.9, -1.4);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.7, 2.5), matWood);
    cabin.position.set(0, 1.65, 2.5);
    const lantern = new THREE.PointLight(0xff9933, 1.6, 12);
    lantern.position.set(0, 2.6, 1.1);
    boatGroup.add(hull, deck, mast, cabin, lantern);
    boatGroup.position.set(0, 0.4, 155);
    scene.add(boatGroup);

    // First-person held item viewmodel
    const viewGroup = new THREE.Group();
    camera.add(viewGroup);
    scene.add(camera);

    // Detailed textured human arm, adapted from the supplied CC-BY FPS asset.
    // The original black outline shell is omitted and the grip is the local origin.
    const handMesh = new THREE.Group();
    handMesh.position.set(.28, -.36, -.67);
    viewGroup.add(handMesh);
    gameRef.current.handMesh = handMesh;
    const armVisual = new THREE.Group();
    handMesh.add(armVisual);
    const gripVisual = new THREE.Group();
    gripVisual.visible = false;
    handMesh.add(gripVisual);
    let gripReady = false;
    let armReady = false;
    const armLoader = new GLTFLoader();
    armLoader.load(`${import.meta.env.BASE_URL}assets/expansion/hands/adrift-right-arm.glb`, (asset) => {
      if (disposed) return;
      asset.scene.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false; obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) { mat.fog = false; }
        }
      });
      armVisual.add(asset.scene);
      armReady = true;
    }, undefined, error => console.warn('Detailed arm could not load:', error));
    armLoader.load(`${import.meta.env.BASE_URL}assets/expansion/hands/adrift-right-grip.glb`, (asset) => {
      if (disposed) return;
      asset.scene.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false; obj.receiveShadow = false;
          for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.fog = false;
        }
      });
      gripVisual.add(asset.scene);
      gripReady = true;
    }, undefined, error => console.warn('Grip pose could not load:', error));
    // Dedicated first-person light prevents terrain shadows blackening the skin.
    const viewFill = new THREE.HemisphereLight(0xfff2df, 0x8796ac, 2.0);
    const viewKey = new THREE.DirectionalLight(0xfff5e7, 1.7);
    viewKey.position.set(-1, 2, 1);
    camera.add(viewFill, viewKey, viewKey.target);
    viewFill.layers.set(1); viewKey.layers.set(1);

    const axeGroup = new THREE.Group();
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(.011,.013,.43,10), matWood);
    axeHandle.position.y=.075;
    const axeHead = new THREE.Mesh(new THREE.DodecahedronGeometry(1,0), matStone);
    axeHead.scale.set(.088,.055,.029);axeHead.position.set(-.045,.255,0);
    const binding=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.065,10),matDarkWood);binding.position.y=.24;
    axeGroup.add(axeHandle, axeHead,binding);
    axeGroup.position.set(.019, 0, .016);
    axeGroup.visible = false;
    handMesh.add(axeGroup);
    gameRef.current.axeGroup = axeGroup;

    const spearGroup = new THREE.Group();
    const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.25, 6), matWood);
    spearShaft.rotation.x = Math.PI / 2;
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), matStone);
    spearTip.rotation.x = -Math.PI / 2;
    spearTip.position.z = -0.68;
    spearGroup.add(spearShaft, spearTip);
    spearGroup.position.set(0, 0, -.16);
    spearGroup.visible = false;
    handMesh.add(spearGroup);
    gameRef.current.spearGroup = spearGroup;

    const bowGroup=new THREE.Group();
    const bowFallback=new THREE.Mesh(new THREE.TorusGeometry(.32,.025,6,20,Math.PI),matWood);bowFallback.rotation.z=-Math.PI/2;bowGroup.add(bowFallback);bowGroup.position.set(0,0,0);bowGroup.visible=false;handMesh.add(bowGroup);gameRef.current.bowGroup=bowGroup;
    const rodGroup=new THREE.Group();const rodFallback=new THREE.Mesh(new THREE.CylinderGeometry(.009,.017,.65,8),matWood);rodFallback.position.y=.20;rodFallback.rotation.x=-.35;rodGroup.add(rodFallback);rodGroup.position.set(0,0,0);rodGroup.visible=false;handMesh.add(rodGroup);gameRef.current.rodGroup=rodGroup;
    const fishingLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineBasicMaterial({color:0xd4e2df,transparent:true,opacity:.75}));scene.add(fishingLine);fishingLine.visible=false;
    const fishSchool=new THREE.Group();scene.add(fishSchool);let catchDisplay:THREE.Group|null=null;let catchUntil=0;
    const raycaster = new THREE.Raycaster();
    function getLookTarget(): InteractableItem | null {
      raycaster.setFromCamera(_rayOrigin, camera);
      const meshes = interactables.map((i) => i.mesh);
      const hits = raycaster.intersectObjects(meshes, true);
      if (hits.length > 0 && hits[0].distance < 4.8) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && obj.parent && !meshes.includes(obj)) {
          obj = obj.parent;
        }
        return interactables.find((i) => i.mesh === obj) || null;
      }
      return null;
    }

    function placeStructure(
      kind: StructureKind,
      savedTransform?: { x: number; z: number; rotationY: number },
      restoring = false
    ) {
      const g = gameRef.current;
      if(kind==='raft'){
        if(placedObjects.some(p=>p.kind==='raft')){if(!restoring)addToast('Your raft is already launched.');return false;}
        const asset=model('raft',2.5);if(!asset){addToast('Raft model is still loading.');return false;}
        let x=savedTransform?.x,z=savedTransform?.z;
        if(!restoring){let best=Infinity;for(let i=0;i<48;i++){const angle=i*Math.PI/24;for(let d=2;d<=9;d+=.5){const xx=g.playerPos.x+Math.cos(angle)*d,zz=g.playerPos.z+Math.sin(angle)*d;const h=getTerrainHeight(xx,zz);if(h<-.35&&h>-2.7&&d<best){x=xx;z=zz;best=d;}}}}
        if(x===undefined||z===undefined||!Number.isFinite(x+z)){addToast('Move closer to the water to launch your raft.');return false;}
        const root=new THREE.Group();root.add(asset.root);root.position.set(x,-.12,z);root.rotation.y=savedTransform?.rotationY??camera.rotation.y;scene.add(root);placedObjects.push({kind:'raft',mesh:root});if(!restoring){setBuiltStructures(prev=>[...prev,'raft']);addToast('Raft launched. Approach and tap Grab / Use to board.');}return true;
      }
      _euler.set(0, camera.rotation.y, 0);
      _forward.set(0, 0, -1).applyEuler(_euler);
      const distance=kind==='cabin'?5.5:['bed','table','chair','lantern'].includes(kind)?1.3:3.2;
      const rawX = g.playerPos.x + _forward.x * distance;
      const rawZ = g.playerPos.z + _forward.z * distance;
      const isBuildingPiece = ['foundation','wall','door','roof'].includes(kind);
      const px = savedTransform?.x ?? (isBuildingPiece ? Math.round(rawX / 2.2) * 2.2 : rawX);
      const pz = savedTransform?.z ?? (isBuildingPiece ? Math.round(rawZ / 2.2) * 2.2 : rawZ);
      const furniture = ['bed','table','chair','lantern'].includes(kind);
      const cabinAt = (x:number,z:number) => placedObjects.find(p=>p.kind==='cabin' && Math.abs(p.mesh.position.x-x)<2.1 && Math.abs(p.mesh.position.z-z)<2.1);
      const home = furniture ? cabinAt(px,pz) : undefined;
      const py = home ? home.mesh.position.y+.15 : kind==='cabin' ? Math.max(...[-2.4,0,2.4].flatMap(dx=>[-2.4,0,2.4].map(dz=>getTerrainHeight(px+dx,pz+dz)))) : getTerrainHeight(px, pz);
      const colliderPadding = isBuildingPiece ? 0.45 : 1.4;
      const placedSpacing = isBuildingPiece ? 1.7 : 2.4;
      if(furniture && !home && !restoring){addToast('Stand inside a cabin and face an empty interior spot.');return false;}
      const clearance=kind==='cabin'?3.5:furniture ? .35:colliderPadding;
      const spacing=kind==='cabin'?5:furniture ? .75:placedSpacing;
      const uneven=kind==='cabin' && [-2.4,2.4].some(dx=>[-2.4,2.4].some(dz=>Math.abs(getTerrainHeight(px+dx,pz+dz)-py)>.65));
      if (!Number.isFinite(py) || py < 0.4 || (!restoring && (uneven || colliders.some(c=>Math.hypot(c.x-px,c.z-pz)<c.r+clearance) || placedObjects.some(p=>p!==home && Math.hypot(p.mesh.position.x-px,p.mesh.position.z-pz)<spacing)))) {
        if (!restoring) addToast('Choose clear, dry ground to build.');
        return false;
      }

      const group = new THREE.Group();
      group.position.set(px, py, pz);
      group.rotation.y = savedTransform?.rotationY ?? 0;
      group.userData.structureKind = kind;

      if(kind==='cabin' || furniture){
        const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material=matWood)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);group.add(m);return m;};
        if(kind==='cabin'){
          group.rotation.y=0; // axis-aligned cabin keeps collision and floor consistent
          for(let i=0;i<12;i++)box(.4,.24,4.8,-2.2+i*.4,.03,0);
          for(const x of [-2,2])for(const z of [-2,2])box(.25,.8,.25,x,-.35,z,matDarkWood);
          for(let i=0;i<10;i++){const y=.27+i*.24;box(4.8,.23,.22,0,y,-2.3);box(.22,.23,4.8,-2.3,y,0);box(.22,.23,4.8,2.3,y,0);if(i<8){box(1.7,.23,.22,-1.55,y,2.3);box(1.7,.23,.22,1.55,y,2.3);}else box(4.8,.23,.22,0,y,2.3);}
          for(const side of [-1,1]){const roof=box(2.9,.17,5.25,side*1.23,3.08,0,matDarkWood);roof.rotation.z=-side*.48;}
          for(const z of [-2.3,2.3])for(let i=0;i<5;i++)box(4.5-i*.84,.23,.22,0,2.65+i*.23,z);
          for(let i=-2.1;i<=2.2;i+=.42){for(const side of [-1,1])colliders.push({x:px+side*2.3,z:pz+i,r:.18,mesh:group});colliders.push({x:px+i,z:pz-2.3,r:.18,mesh:group});if(Math.abs(i)>.65)colliders.push({x:px+i,z:pz+2.3,r:.18,mesh:group});}
        } else if(kind==='bed'){
          box(.95,.22,1.8,0,.35,0);for(const x of [-.38,.38])for(const z of [-.75,.75])box(.1,.35,.1,x,.17,z,matDarkWood);box(.88,.16,1.65,0,.54,0,matCloth);box(.78,.12,.38,0,.68,-.6,matPalmLeaf);
        } else if(kind==='table'||kind==='chair'){
          const table=kind==='table', w=table?1.1:.5,d=table ? .8:.5,h=table ? .85:.46;box(w,.12,d,0,h,0);for(const x of [-w*.4,w*.4])for(const z of [-d*.4,d*.4])box(.09,h,.09,x,h/2,z,matDarkWood);if(!table)box(w,.5,.09,0,.72,-.22);
        } else {const asset=model('lantern',.5);if(asset)group.add(asset.root);else box(.22,.45,.22,0,.23,0,matDarkWood);const light=new THREE.PointLight(0xffc475,2.1,9);light.position.y=.65;group.add(light);}
        scene.add(group);placedObjects.push({mesh:group,kind});setBuiltStructures(prev=>[...prev,kind]);if(!restoring)addToast(kind==='cabin'?'Cabin built. Enter through the open doorway.':kind+' placed.');
      } else if(kind==='foundation'||kind==='wall'||kind==='door'||kind==='roof'){
        const modelHeight = kind === 'roof' ? 2.82 : kind === 'door' ? 2.05 : 2.05;
        const part=model(kind,modelHeight);if(part)group.add(part.root);else{const block=new THREE.Mesh(new THREE.BoxGeometry(2.5,kind==='foundation'?.35:2.5,kind==='foundation'?2.5:.25),matWood);block.position.y=kind==='foundation'?.175:1.25;group.add(block);}
        if (!savedTransform) group.rotation.y=Math.round(camera.rotation.y/(Math.PI/2))*Math.PI/2;scene.add(group);placedObjects.push({mesh:group,kind});setBuiltStructures((prev)=>[...prev,kind]);if(kind==='wall')colliders.push({x:px,z:pz,r:.9,mesh:group});if(!restoring)addToast(kind==='roof'?'Timber roof module built.':'Timber module built.');
      } else if (kind === 'water_collector') {
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.72, 0.22, 12), matWood);
        basin.position.y = 0.38;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 6, 16), matDarkWood);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.52;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.3, 6), matDarkWood);
        post.position.set(0, 0.72, -0.55);
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.12, 8), matPalmLeaf);
        leaf.position.set(0, 1.36, -0.55);
        leaf.rotation.x = Math.PI;
        group.add(basin, rim, post, leaf);
        scene.add(group);
        placedObjects.push({ mesh: group, kind });
        setBuiltStructures((prev)=>[...prev,kind]);
        if (!restoring) addToast('Rainwater catcher built.');
      } else if (kind === 'workbench' || kind === 'storage') {
        const prop = model(kind, kind === 'workbench' ? 1.55 : 1.25);
        if (prop) group.add(prop.root);
        else {
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.75), matWood);
          box.position.y = 0.4;
          group.add(box);
        }
        scene.add(group);
        placedObjects.push({ mesh: group, kind });
        setBuiltStructures((prev)=>[...prev,kind]);
        if (!restoring) addToast(kind === 'workbench' ? 'Crafting workbench placed.' : 'Storage crate placed.');
      } else if (kind === 'campfire') {
        for (let i = 0; i < 6; i++) {
          const st = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.18, 0),
            loadedNatureAssets?.materials.rock || matStone
          );
          const a = (i / 6) * Math.PI * 2;
          st.position.set(Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45);
          group.add(st);
        }
        const fireAsset=model('campfire',.65);if(fireAsset){group.clear();group.add(fireAsset.root);}
        const fireLayers: THREE.Mesh[] = [];
        const fireSpecs = [
          { color: 0xf0441e, radius: 0.42, height: 1.18, y: 0.58, opacity: 0.78 },
          { color: 0xff9b22, radius: 0.29, height: 0.88, y: 0.48, opacity: 0.86 },
          { color: 0xffdf79, radius: 0.16, height: 0.55, y: 0.34, opacity: 0.92 },
        ];
        for (const spec of fireSpecs) {
          const layer = new THREE.Mesh(
            new THREE.ConeGeometry(spec.radius, spec.height, 7),
            new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: spec.opacity, depthWrite: false })
          );
          layer.position.y = spec.y;
          layer.rotation.y = Math.random() * Math.PI;
          group.add(layer);
          fireLayers.push(layer);
        }
        const flame = fireLayers[0];
        const light = new THREE.PointLight(0xff8a2a, 3.1, 24);
        light.position.y = 1.0;
        group.add(light);
        scene.add(group);
        placedObjects.push({ mesh: group, kind: 'campfire', flame, light, fireLayers });
        setBuiltStructures((prev)=>[...prev,kind]);
        if(!restoring)addToast('Campfire lit. Cook crab, fish or meat here.');
      } else if (kind === 'shelter') {
        // Build a recognisable A-frame lean-to from real beams and layered palm-leaf thatch.
        const wood = matDarkWood;
        const ridgeFront = new THREE.Vector3(0, 2.25, 0.95);
        const ridgeBack = new THREE.Vector3(0, 2.25, -1.05);
        const feet = [
          new THREE.Vector3(-1.25, 0.08, 1.0),
          new THREE.Vector3(1.25, 0.08, 1.0),
          new THREE.Vector3(-1.25, 0.08, -1.1),
          new THREE.Vector3(1.25, 0.08, -1.1),
        ];
        addBeamBetween(group, feet[0], ridgeFront, 0.095, wood, 7);
        addBeamBetween(group, feet[1], ridgeFront, 0.095, wood, 7);
        addBeamBetween(group, feet[2], ridgeBack, 0.095, wood, 7);
        addBeamBetween(group, feet[3], ridgeBack, 0.095, wood, 7);
        addBeamBetween(group, ridgeFront, ridgeBack, 0.12, matWood, 7);
        addBeamBetween(group, feet[0], feet[2], 0.065, matWood, 6);
        addBeamBetween(group, feet[1], feet[3], 0.065, matWood, 6);
        addBeamBetween(group, new THREE.Vector3(-1.25, 0.08, 1.0), new THREE.Vector3(1.25, 0.08, 1.0), 0.07, matWood, 6);
        addBeamBetween(group, new THREE.Vector3(-1.25, 0.08, -1.1), new THREE.Vector3(1.25, 0.08, -1.1), 0.07, matWood, 6);
        const thatchMat = new THREE.MeshStandardMaterial({ color: 0x526c3d, roughness: 1, side: THREE.DoubleSide });
        const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 2.45), thatchMat);
        roofLeft.position.set(-0.67, 1.23, -0.03);
        roofLeft.rotation.z = -0.98;
        roofLeft.castShadow = !isMobileDevice;
        const roofRight = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 2.45), thatchMat);
        roofRight.position.set(0.67, 1.23, -0.03);
        roofRight.rotation.z = 0.98;
        roofRight.castShadow = !isMobileDevice;
        group.add(roofLeft, roofRight);
        // Overlapping leaf bundles soften the roof edge and make it read as thatch.
        for (let side of [-1, 1]) {
          for (let i = 0; i < 7; i++) {
            const bundle = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.15, 5), i % 2 ? matPalmLeaf : matLeaf);
            bundle.position.set(side * (0.48 + (i % 3) * 0.23), 1.72 - (i % 4) * 0.18, -0.88 + i * 0.28);
            bundle.rotation.z = side * 0.95;
            bundle.rotation.x = 0.2;
            group.add(bundle);
          }
        }
        const mat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.09, 1.8), new THREE.MeshStandardMaterial({ color: 0x9a8055, roughness: 1 }));
        mat.position.set(0, 0.12, -0.05);
        group.add(mat);
        const bedroll = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: 0xb6a17b, roughness: 0.95 }));
        bedroll.position.set(0, 0.24, 0.68);
        group.add(bedroll);
        scene.add(group);
        placedObjects.push({ mesh: group, kind: 'shelter' });
        setBuiltStructures((prev)=>[...prev,kind]);
        if(!restoring)addToast('A-frame shelter built. Sleep here after dark.');
      } else if (kind === 'signal_fire') {
        const pyre = new THREE.Mesh(
          new THREE.ConeGeometry(1.4, 2.2, 6),
          loadedNatureAssets?.materials.palmTrunk || matDarkWood
        );
        pyre.position.y = 1.1;
        const fireLayers: THREE.Mesh[] = [];
        for (const spec of [
          { color: 0xef3f16, radius: 1.08, height: 3.1, y: 2.55, opacity: 0.76 },
          { color: 0xff8a1e, radius: 0.72, height: 2.4, y: 2.15, opacity: 0.84 },
          { color: 0xffd36a, radius: 0.38, height: 1.65, y: 1.8, opacity: 0.9 },
        ]) {
          const layer = new THREE.Mesh(new THREE.ConeGeometry(spec.radius, spec.height, 7), new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: spec.opacity, depthWrite: false }));
          layer.position.y = spec.y;
          group.add(layer);
          fireLayers.push(layer);
        }
        const flame = fireLayers[0];
        const light = new THREE.PointLight(0xff7622, 6.2, 72);
        light.position.y = 3.2;
        const beacon=model('signal',2.2);group.add(beacon?beacon.root:pyre, light);
        scene.add(group);
        placedObjects.push({ mesh: group, kind: 'signal_fire', flame, light, fireLayers });
        setBuiltStructures((prev)=>[...prev,kind]);
        g.phase = 'win';
        setPhase('win');
        if (document.pointerLockElement) document.exitPointerLock();
        setEndInfo({
          title: 'Rescued!',
          desc: `A passing cargo vessel spotted your SOS bonfire smoke on Day ${g.day}. You survived the cyclone and the island.`,
          isWin: true,
        });
      }
      if(kind==='shelter')colliders.push({x:px,z:pz,r:1.0,mesh:group});
      if(!restoring)sfxRef.current.playPickup();
      return true;
    }
    gameRef.current.placeStructure = placeStructure;

    const saveLocalProgress = () => {
      const g = gameRef.current;
      if (g.phase !== 'play') return;
      const payload = {
        version: 1,
        savedAt: Date.now(),
        player: { x: g.playerPos.x, y: g.playerPos.y, z: g.playerPos.z },
        day: g.day,
        timeOfDay: g.timeOfDay,
        hp: g.hp, hunger: g.hunger, thirst: g.thirst, stamina: g.stamina, warmth: g.warmth,
        inventory: g.inventory,
        selectedSlot: g.selectedSlot, aboard:g.aboard,
        structures: placedObjects
          .filter((p) => p.kind !== 'signal_fire')
          .map((p) => ({ kind: p.kind, x: p.mesh.position.x, z: p.mesh.position.z, rotationY: p.mesh.rotation.y })),
      };
      try {
        window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(payload));
        setHasLocalSave(true);
      } catch (error) {
        console.warn('Local save unavailable:', error);
      }
    };
    const saveOnPageExit = () => saveLocalProgress();
    window.addEventListener('pagehide', saveOnPageExit);
    window.addEventListener('beforeunload', saveOnPageExit);

    gameRef.current.restoreSave = async () => {
      setIsRestoringSave(true);
      try {
        const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
        if (!raw) { addToast('No local save found.'); return; }
        const data = JSON.parse(raw);
        if (!data || data.version !== 1 || !data.player || !data.inventory) throw new Error('Save data format is invalid.');
        await preloadSurvival();
        const g = gameRef.current;
        g.inventory = { ...g.inventory, ...data.inventory };
        g.selectedSlot = Math.max(0, Math.min(HOTBAR_ITEMS.length-1, Number(data.selectedSlot) || 0));
        g.day = Math.max(1, Number(data.day) || 1);
        g.timeOfDay = Math.max(0, Math.min(0.999, Number(data.timeOfDay) || 0.25));
        g.hp = Number(data.hp) || 100; g.hunger = Number(data.hunger) || 80; g.thirst = Number(data.thirst) || 80;
        g.stamina = Number(data.stamina) || 100; g.warmth = Number(data.warmth) || 80;
        g.playerPos.set(Number(data.player.x) || 0, Number(data.player.y) || getTerrainHeight(0, 62) + g.playerHeight, Number(data.player.z) || 62);
        g.playerVel.set(0, 0, 0);
        if (g.camera) { g.camera.position.copy(g.playerPos); g.camera.rotation.set(0, 0, 0); }
        for (const item of (Array.isArray(data.structures) ? data.structures : [])) {
          if (['campfire','shelter','foundation','wall','door','roof','workbench','storage','water_collector','cabin','bed','table','chair','lantern','raft'].includes(item.kind)) {
            placeStructure(item.kind, { x: Number(item.x), z: Number(item.z), rotationY: Number(item.rotationY) || 0 }, true);
          }
        }
        g.aboard=!!data.aboard && placedObjects.some(p=>p.kind==='raft');
        g.phase = 'play';
        setPhase('play');
        setBuiltStructures((Array.isArray(data.structures) ? data.structures : []).map((v:any)=>String(v.kind)));
        setHudStats({ hp:g.hp, hunger:g.hunger, thirst:g.thirst, stamina:g.stamina, warmth:g.warmth, day:g.day, timeText:'Saved game restored' });
        setInventory({ ...g.inventory });
        setSelectedSlot(g.selectedSlot);
        syncInventoryToReact();
        addToast('Local survival save restored.');
      } catch (error) {
        console.error('Could not restore local save:', error);
        addToast('Save could not be loaded. Start a new journey.');
      } finally {
        setIsRestoringSave(false);
      }
    };

    function handlePrimaryAction() {
      const g = gameRef.current;
      if (g.phase !== 'play' || g.craftingOpen || actionCooldown>0) return;
      actionCooldown=.38;g.swingAnim = 1.0;
      const active = HOTBAR_ITEMS[g.selectedSlot].id;

      if (active === 'coconut' && g.inventory.coconut > 0) {
        g.inventory.coconut--;
        g.thirst = Math.min(100, g.thirst + 32);
        g.hunger = Math.min(100, g.hunger + 12);
        sfxRef.current.playEat(true);
        addToast('Drank coconut water (+Thirst, +Hunger)');
        syncInventoryToReact();
        return;
      }
      if (active === 'berries' && g.inventory.berries > 0) {
        g.inventory.berries--;
        g.hunger = Math.min(100, g.hunger + 16);
        g.thirst = Math.min(100, g.thirst + 6);
        sfxRef.current.playEat(false);
        syncInventoryToReact();
        return;
      }
      if (active === 'cooked_crab') {
        const foodKey: InventoryKey | null = g.inventory.cooked_crab > 0 ? 'cooked_crab' : g.inventory.cooked_fish > 0 ? 'cooked_fish' : g.inventory.cooked_meat > 0 ? 'cooked_meat' : null;
        if (foodKey) {
          g.inventory[foodKey]--;
          g.hunger = Math.min(100, g.hunger + (foodKey === 'cooked_crab' ? 38 : foodKey === 'cooked_fish' ? 32 : 36));
          g.hp = Math.min(100, g.hp + (foodKey === 'cooked_meat' ? 12 : 8));
          sfxRef.current.playEat(false);
          addToast(`Ate ${foodKey.replace('cooked_', '').replace('_', ' ')}.`);
          syncInventoryToReact();
          return;
        }
      }

      if (active === 'rod' && g.inventory.rod>0 && (g.aboard || isFishingShore(g.playerPos.x,g.playerPos.z)) || active === 'spear' && g.inventory.spear > 0 && !g.aboard && isFishingShore(g.playerPos.x, g.playerPos.z)) {
        if (!g.fishAction) {
          g.fishAction = { elapsed: 0, duration: g.aboard ? 5 : 2.5, slot:g.selectedSlot,x:g.playerPos.x,z:g.playerPos.z };
          g.pickupAnim = 0;
          setActionProgress({ label: g.aboard ? 'Deep-sea fishing' : 'Fishing from shore', value: 0 });
          sfxRef.current.playSplash();addToast('Hold position while you fish...');
        }
        return;
      }

      if(active==='rod'){addToast(g.inventory.rod?'Move to the shore or board your raft.':'Craft a fishing rod first.');return;}
      const ranged=active==='bow' && g.inventory.bow>0;
      if(ranged){if(g.inventory.arrow<1){addToast('Craft arrows in the workshop first.');return;}g.inventory.arrow--;syncInventoryToReact();sfxRef.current.playChop();}
      const dmg = ranged ? 3 : active === 'spear' && g.inventory.spear > 0 ? 2 : 1;
      for (let i = wildlife.length - 1; i >= 0; i--) {
        const w = wildlife[i];
        if (w.dead) continue;
        const delta = new THREE.Vector3().subVectors(w.mesh.position,g.playerPos); delta.y=0;
        camera.getWorldDirection(_forward);_forward.y=0;_forward.normalize();
        if (delta.length() < (ranged?22:active==='spear'?3.5:2.2) && delta.normalize().dot(_forward)>(ranged ? .97:.65)) {
          w.hp -= dmg;
          sfxRef.current.playChop();
          if (w.hp <= 0) {
            w.dead = true;
            scene.remove(w.mesh);
            if (w.kind === 'crab') {
              g.inventory.raw_crab++;
              addToast('Caught Raw Crab! Cook it at a campfire.');
            } else {
              g.inventory.cloth++;
              const meatYield = w.kind === 'deer' ? 2 : 1;
              g.inventory.raw_meat += meatYield;
              addToast(`Hunted ${w.kind}. +${meatYield} raw meat.`);
            }
            syncInventoryToReact();
          }
          return;
        }
      }

      if(ranged){addToast('Arrow missed.');return;}
      const target = getLookTarget();
      if (!target || target.type === 'pickup') return;

      if ((target.type === 'tree' || target.type === 'rock') && !(active === 'axe' && g.inventory.axe > 0)) {
        addToast(g.inventory.axe > 0 ? 'Equip your Stone Axe (slot 2) first.' : 'Craft a Stone Axe: collect 2 wood and 2 loose stones.');
        return;
      }
      const toolPower = 2;
      target.hp = (target.hp || 4) - toolPower;
      if (target.type === 'tree') sfxRef.current.playChop();
      else sfxRef.current.playMine();

      if (target.hp <= 0) {
        if(target.type==='tree')fallingTrees.push({mesh:target.mesh,age:0,axis:Math.random()*Math.PI*2});else scene.remove(target.mesh);
        for(let i=colliders.length-1;i>=0;i--)if(colliders[i].mesh===target.mesh)colliders.splice(i,1);
        const idx = interactables.indexOf(target);
        if (idx !== -1) interactables.splice(idx, 1);
        g.inventory[target.drop] += target.amount;
        if (target.secondary && target.secAmount) {
          g.inventory[target.secondary] += target.secAmount;
        }
        if (target.name === 'Coconut Palm') {
          g.inventory.coconut += 2;
          addToast('The palm dropped 2 coconuts.');
        }
        addToast(
          `+${target.amount} ${target.drop}` +
            (target.secondary ? `, +${target.secAmount} ${target.secondary}` : '')
        );
        syncInventoryToReact();
      }
    }
    gameRef.current.triggerPrimary = handlePrimaryAction;

    function handleInteract() {
      const g = gameRef.current;
      if (g.phase !== 'play' || g.craftingOpen) return;
      const raft=placedObjects.find(p=>p.kind==='raft');
      if(raft && (g.aboard || planarDistance(raft.mesh.position,g.playerPos)<4)){
        if(g.aboard){if(g.fishAction){g.fishAction=null;setActionProgress(null);}let shore:THREE.Vector3|null=null;for(let i=0;i<32;i++){const a=i*Math.PI/16;for(let d=1;d<=5;d+=.5){const x=raft.mesh.position.x+Math.cos(a)*d,z=raft.mesh.position.z+Math.sin(a)*d;if(getTerrainHeight(x,z)>.1){shore=new THREE.Vector3(x,getTerrainHeight(x,z)+g.playerHeight,z);break;}}if(shore)break;}if(!shore){addToast('Sail back to shallow water before leaving the raft.');return;}g.aboard=false;g.playerPos.copy(shore);g.playerVel.set(0,0,0);addToast('Back on land.');}
        else{g.aboard=true;g.playerPos.copy(raft.mesh.position);g.playerPos.y+=g.playerHeight+.35;g.playerVel.set(0,0,0);addToast('Raft boarded. Use movement controls to sail.');}sfxRef.current.playSplash();return;
      }
      for (const p of placedObjects) {
        if (p.mesh.position.distanceTo(g.playerPos) < (p.kind==='bed'||p.kind==='chair'?2.3:3.6)) {
          if (p.kind === 'campfire') {
            const cookingPair: Array<[InventoryKey, InventoryKey, string]> = [
              ['raw_crab', 'cooked_crab', 'crab'],
              ['raw_fish', 'cooked_fish', 'fish'],
              ['raw_meat', 'cooked_meat', 'meat'],
            ];
            const available = cookingPair.find(([raw]) => g.inventory[raw] > 0);
            if (available) {
              const [raw, cooked, label] = available;
              g.inventory[raw]--;
              g.inventory[cooked]++;
              sfxRef.current.playEat(false);
              addToast(`Cooked 1 ${label}.`);
              syncInventoryToReact();
            } else {
              addToast('Bring raw crab, fish or meat to cook.');
            }
            return;
          }
          if (p.kind === 'water_collector') {
            if (g.isRaining) {
              g.thirst = Math.min(100, g.thirst + 18);
              addToast('Collected fresh rainwater. Thirst restored.');
              syncInventoryToReact();
            } else {
              addToast('The rainwater catcher fills during rain.');
            }
            return;
          }
          if (p.kind === 'shelter' || p.kind === 'bed') {
            g.resting=true;g.craftingOpen=true;setSleepOpen(true);if(document.pointerLockElement)document.exitPointerLock();return;
          }
          if(p.kind==='chair'){g.stamina=Math.min(100,g.stamina+15);addToast('Rested on chair.');return;}
        }
      }

      const target = getLookTarget();
      if (target && target.type === 'pickup' && !g.pickupAction) {
        // Collect over a short, visible action instead of teleporting the item into inventory.
        g.pickupAction = { target, elapsed: 0, duration: 0.82 };
        g.pickupUiTimer = 0;
        g.pickupAnim = 0;
        if (g.handMesh) g.handMesh.visible = true;
        if (g.axeGroup) g.axeGroup.visible = false;
        if (g.spearGroup) g.spearGroup.visible = false;
        if(g.bowGroup)g.bowGroup.visible=false;
        setActionProgress({ label: target.name, value: 0 });
      }
    }
    gameRef.current.triggerInteract = handleInteract;

    // Input Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current;
      g.keys[e.code] = true;
      if (g.phase !== 'play' || g.resting) return;
      if (e.code >= 'Digit1' && e.code <= 'Digit8') {
        const slot = parseInt(e.code.replace('Digit', ''), 10) - 1;
        g.selectedSlot = slot;
        setSelectedSlot(slot);
        syncInventoryToReact();
      }
      if (e.code === 'Tab' || e.code === 'KeyC') {
        e.preventDefault();
        const nextOpen = !g.craftingOpen;
        g.craftingOpen = nextOpen;
        if (nextOpen) setCraftTab('crafting');
        setCraftingOpen(nextOpen);
        if (nextOpen) {
          if (document.pointerLockElement) document.exitPointerLock();
        } else if (!g.isMobile) {
          renderer.domElement.requestPointerLock();
        }
      }
      if (e.code === 'KeyE') handleInteract();
      if (e.code === 'KeyF' && (g.selectedSlot===7 || g.selectedSlot===2)) handlePrimaryAction();
      if (e.code === 'KeyM') {
        addToast(sfxRef.current.toggleMute() ? 'Audio Muted' : 'Audio Unmuted');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      gameRef.current.keys[e.code] = false;
    };

    const onBlur = () => {
      gameRef.current.keys = {};
    };

    const onMouseMove = (e: MouseEvent) => {
      const g = gameRef.current;
      if (g.phase !== 'play' || g.craftingOpen || document.pointerLockElement !== renderer.domElement) return;
      camera.rotation.y -= e.movementX * 0.0022;
      camera.rotation.x -= e.movementY * 0.0022;
      camera.rotation.x = Math.max(-Math.PI / 2 + 0.08, Math.min(Math.PI / 2 - 0.08, camera.rotation.x));
    };

    const onMouseDown = (e: MouseEvent) => {
      const g = gameRef.current;
      if (g.phase !== 'play' || g.craftingOpen || e.button !== 0 || g.isMobile) return;
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock();
        return;
      }
      handlePrimaryAction();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);

    // Software WebGL guard frame scheduler
    let frameId = 0;
    function afterDraw(cb: (now: number) => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(() => cb(performance.now()), 16);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastTime = performance.now();
    let stormFlash = 0;
    let uiSyncAccum = 0;
    let guideSyncAccum = 0;

    function updateTutorialGuide() {
      const g = gameRef.current;
      const structureCount = (kind: string) => placedObjects.filter((item) => item.kind === kind).length;
      const objectives = [
        { title: 'Collect 2 wood', detail: 'Use Grab / Use on driftwood near the beach.', done: g.inventory.axe > 0 || g.inventory.wood >= 2, resource: 'wood' },
        { title: 'Collect 2 loose stones', detail: 'Look down and grab small stones. Boulders require an axe.', done: g.inventory.axe > 0 || g.inventory.stone >= 2, resource: 'stone' },
        { title: 'Craft a Stone Axe', detail: 'Open Bag / Workshop → Crafting. Cost: 2 wood + 2 stone.', done: g.inventory.axe > 0, resource: null },
        { title: 'Craft a Wooden Spear', detail: 'Open Bag / Workshop → Craft & Build. Cost: 3 wood + 1 stone.', done: g.inventory.spear > 0, resource: null },
        { title: 'Collect a coconut', detail: 'Look for a coastal coconut palm and collect a fallen coconut.', done: g.inventory.coconut > 0, resource: 'coconut' },
        { title: 'Craft palm-fibre rope', detail: 'Use 3 palm leaves in the Workshop to make rope.', done: g.inventory.rope > 0, resource: null },
        { title: 'Catch your first fish', detail: 'Craft a rod, equip it and tap FISH from the shore or raft.', done: g.inventory.raw_fish + g.inventory.cooked_fish > 0, resource: null },
        { title: 'Build a Campfire', detail: 'Craft a Campfire in the Workshop. Cost: 4 wood + 3 stone.', done: structureCount('campfire') > 0, resource: null },
        { title: 'Build a Shelter', detail: 'Build an A-frame palm-thatched shelter. Cost: 6 wood + 4 palm leaves.', done: structureCount('shelter') > 0, resource: null },
        { title: 'Build your wooden home', detail: 'Craft a Wooden Cabin on clear, level ground.', done: structureCount('cabin') > 0 || (structureCount('foundation') > 0 && structureCount('wall') >= 2 && structureCount('door') > 0 && structureCount('roof') > 0), resource: null },
        { title: 'Place a Workbench', detail: 'Craft and place the Crafting Workbench. Cost: 5 wood + 2 stone.', done: structureCount('workbench') > 0, resource: null },
        { title: 'Place a Storage Crate', detail: 'Craft and place a Wood Storage Crate. Cost: 4 wood.', done: structureCount('storage') > 0, resource: null },
        { title: 'Light the SOS Signal Fire', detail: 'Craft the signal bonfire to call a passing ship.', done: structureCount('signal_fire') > 0, resource: null },
      ];
      const index = objectives.findIndex((item) => !item.done);
      const objective = objectives[index >= 0 ? index : objectives.length - 1];
      let direction = 0;
      let hasTarget = false;
      if (objective.resource) {
        const candidate = interactables
          .filter((item) => objective.resource === 'wood'
            ? (g.inventory.axe > 0 && item.type === 'tree') || (item.type === 'pickup' && item.drop === 'wood')
            : objective.resource === 'coconut'
            ? item.type === 'pickup' && item.drop === 'coconut'
            : (g.inventory.axe > 0 && item.type === 'rock') || (item.type === 'pickup' && item.drop === 'stone'))
          .sort((a, b) => planarDistance(a.mesh.position as THREE.Vector3, g.playerPos) - planarDistance(b.mesh.position as THREE.Vector3, g.playerPos))[0];
        if (candidate && g.camera) {
          const dx = candidate.mesh.position.x - g.playerPos.x;
          const dz = candidate.mesh.position.z - g.playerPos.z;
          const targetYaw = Math.atan2(dx, -dz);
          let relative = targetYaw - g.camera.rotation.y;
          while (relative > Math.PI) relative -= Math.PI * 2;
          while (relative < -Math.PI) relative += Math.PI * 2;
          direction = relative * 180 / Math.PI;
          hasTarget = true;
          const targetX = candidate.mesh.position.x;
          const targetZ = candidate.mesh.position.z;
          const targetY = getTerrainHeight(targetX, targetZ);
          guideMarker.position.set(targetX, targetY, targetZ);
          guideMarker.visible = true;
          guideLine.geometry.setFromPoints([
            new THREE.Vector3(g.playerPos.x, getTerrainHeight(g.playerPos.x, g.playerPos.z) + 0.28, g.playerPos.z),
            new THREE.Vector3(targetX, targetY + 0.3, targetZ),
          ]);
          guideLine.computeLineDistances();
          guideLine.visible = true;
        } else {
          guideMarker.visible = false;
          guideLine.visible = false;
        }
      } else {
        guideMarker.visible = false;
        guideLine.visible = false;
      }
      setTutorialGuide({
        title: objective.title,
        detail: objective.detail,
        direction,
        hasTarget,
        step: index < 0 ? objectives.length : index + 1,
        total: objectives.length,
      });
    }

    function tick(now: number) {
      const dt = Math.min(0.15, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const t = now * 0.001;
      const g = gameRef.current;

      if (g.phase === 'play' && g.pickupAction) {
        const action = g.pickupAction;
        action.elapsed = Math.min(action.duration, action.elapsed + dt);
        const progress = Math.min(1, action.elapsed / action.duration);
        g.pickupAnim = Math.sin(progress * Math.PI);
        g.pickupUiTimer -= dt;
        if (g.pickupUiTimer <= 0 || progress >= 1) {
          setActionProgress(progress >= 1 ? null : { label: action.target.name, value: progress });
          g.pickupUiTimer = 0.07;
        }
        if (progress >= 1) {
          const target = action.target;
          if (interactables.includes(target)) {
            scene.remove(target.mesh);
            const idx = interactables.indexOf(target);
            if (idx !== -1) interactables.splice(idx, 1);
            g.inventory[target.drop] += target.amount;
            sfxRef.current.playPickup();
            addToast(`Picked up ${target.name}`);
            syncInventoryToReact();
          }
          g.pickupAction = null;
          g.pickupAnim = 0;
          setActionProgress(null);
        }
      }

      if(g.fishAction && (g.selectedSlot!==g.fishAction.slot || Math.hypot(g.playerPos.x-g.fishAction.x,g.playerPos.z-g.fishAction.z)>1.2)){g.fishAction=null;setActionProgress(null);addToast('Fishing cancelled.');}
      if (g.phase === 'play' && g.fishAction && !g.craftingOpen) {
        const action = g.fishAction;
        action.elapsed = Math.min(action.duration, action.elapsed + dt);
        const progress = Math.min(1, action.elapsed / action.duration);
        if (progress >= 1) {
          if (Math.random() < 0.82) {
            g.inventory.raw_fish++;
            const fish=model(['greenfish','fish1','fish2','fish3'][Math.floor(Math.random()*4)],.22);if(fish){if(catchDisplay)viewGroup.remove(catchDisplay);catchDisplay=fish.root;catchDisplay.position.set(-.15,-.12,-.65);viewGroup.add(catchDisplay);catchUntil=now+1800;}
            addToast('Caught a fish! Cook it over your campfire.');
            sfxRef.current.playPickup();
          } else {
            addToast('The fish slipped away. Try again.');
          }
          g.fishAction = null;
          setActionProgress(null);
          syncInventoryToReact();
        } else if (Math.floor(progress * 20) !== Math.floor((progress - dt / action.duration) * 20)) {
          setActionProgress({ label: g.aboard ? 'Deep-sea fishing' : 'Fishing from shore', value: progress });
        }
      }

      if (g.phase === 'title') {
        // Atmospheric island panorama orbit on title screen showing loaded Google Drive 3D assets
        const orbitAng = t * 0.12;
        camera.position.set(Math.cos(orbitAng) * 58, 16 + Math.sin(t * 0.3) * 2, Math.sin(orbitAng) * 58);
        camera.lookAt(0, 4, 0);
      } else if (g.phase === 'intro') {
        g.introTime += dt;
        const it = g.introTime;
        boatGroup.visible = true;
        const stormStrength = Math.min(1, Math.max(0, (it - 8) / 13));
        boatGroup.rotation.z = Math.sin(t * 2.2) * (0.09 + stormStrength * 0.11) + Math.sin(t * 4.1) * stormStrength * 0.035;
        boatGroup.rotation.x = Math.cos(t * 1.7) * (0.055 + stormStrength * 0.045);
        // Let the boat sink below the water near the end, but keep the player's
        // viewpoint at passenger/plank height until the fade completes.
        boatGroup.position.y = Math.sin(t * 2.1) * (0.45 + stormStrength * 0.35) - Math.min(Math.max(0, it - 22) * 0.42, 3.2);
        boatGroup.position.z -= dt * 3.1;

        camera.position.set(boatGroup.position.x, Math.max(2.0, boatGroup.position.y + 3.0), boatGroup.position.z + 5.2);
        camera.rotation.set(-0.025 + Math.sin(t * 1.5) * 0.025, 0, THREE.MathUtils.clamp(boatGroup.rotation.z * 0.22, -0.08, 0.08));

        if (Math.random() < 0.015) {
          stormFlash = 1.0;
          sfxRef.current.playThunder();
        }
        stormFlash = Math.max(0, stormFlash - dt * 3.5);
        lightningLight.intensity = stormFlash * 8;
        lightningLight.position.set(camera.position.x + 20, 40, camera.position.z - 30);

        const captionIndex = it < 9.12 ? 0 : it < 17.44 ? 1 : it < 26.64 ? 2 : 3;
        if (g.introCaptionIndex !== captionIndex) {
          g.introCaptionIndex = captionIndex;
          const captions = [
            'The broker promised a safe passage to Europe. You board an overcrowded trawler under the night sky...',
            'The trawler pushes deeper into the Bay of Bengal. The sea grows rough and the passengers grow quiet...',
            'A cyclone rises over the dark water. Wind tears across the deck as huge waves strike the boat...',
            'The boat breaks apart. You cling to a floating plank as the storm swallows everything...',
          ];
          setStoryCaption(captions[captionIndex]);
        }
        if (it >= 26.64 && it < 30.4) {
          g.introFadeTimer -= dt;
          if (g.introFadeTimer <= 0) {
            setFadeOpacity(Math.min(1, (it - 26.64) / 3.5));
            g.introFadeTimer = 0.08;
          }
        }
        if (it >= 30.4) {
          g.phase = 'wake';
          setPhase('wake');
          g.wakeTime = 0;
          boatGroup.visible = false;
          lightningLight.intensity = 0;
          stopBoatNarration();
          sfxRef.current.setAmbient(0.11, 0.0);
          g.playerPos.set(0, getTerrainHeight(0, 62) + g.playerHeight, 62);
          camera.position.copy(g.playerPos);
          camera.rotation.set(-0.3, 0, 0.5);
          setStoryCaption('Waves... sand... You are alive. Somehow, you washed ashore.');
        }
      } else if (g.phase === 'wake') {
        g.wakeTime += dt;
        setFadeOpacity(Math.max(0, 1 - g.wakeTime * 0.5));
        camera.rotation.z = THREE.MathUtils.lerp(0.5, 0, Math.min(1, g.wakeTime / 2.5));
        camera.rotation.x = THREE.MathUtils.lerp(-0.3, 0, Math.min(1, g.wakeTime / 2.5));
        if (g.wakeTime > 3.2) {
          g.phase = 'play';
          setPhase('play');
          setStoryCaption('');
          setFadeOpacity(0);
          if (!g.isMobile) {
            addToast('Click screen to look around • Tab for Crafting');
          }
          syncInventoryToReact();
        }
      } else if (g.phase === 'play' && !g.craftingOpen) {
        actionCooldown=Math.max(0,actionCooldown-dt);
        g.timeOfDay += dt / 900;
        weatherTimer-=dt;if(weatherTimer<=0){const roll=Math.random();weather=roll<.45?'Clear':roll<.7?'Cloudy':roll<.9?'Rain':'Storm';weatherTimer=65+Math.random()*100;g.isRaining=weather==='Rain'||weather==='Storm';sfxRef.current.setAmbient(g.isRaining?.16:.11,g.isRaining?.14:0);addToast(`Weather: ${weather}`);}
        if(weather==='Storm'&&Math.random()<dt*.18){stormFlash=1;sfxRef.current.playThunder();}stormFlash=Math.max(0,stormFlash-dt*3);lightningLight.intensity=stormFlash*8;lightningLight.position.set(g.playerPos.x+12,35,g.playerPos.z-15);
        for(let i=fallingTrees.length-1;i>=0;i--){const f=fallingTrees[i];f.age+=dt;const a=Math.min(1.5,f.age*f.age*.8);f.mesh.rotation.x=Math.cos(f.axis)*a;f.mesh.rotation.z=Math.sin(f.axis)*a;if(f.age>2.4){scene.remove(f.mesh);fallingTrees.splice(i,1);}}

        if (g.timeOfDay >= 1) {
          g.timeOfDay -= 1;
          g.day++;
          addToast(`Day ${g.day} begins`);
          g.isRaining = weather==='Rain'||weather==='Storm';
          sfxRef.current.setAmbient(g.isRaining ? 0.16 : 0.11, g.isRaining ? 0.14 : 0.0);
        }

        const hoursNow = g.timeOfDay * 24;
        const isDusk = hoursNow >= 17 && hoursNow < 20;
        const isNight = hoursNow >= 20 || hoursNow < 6;
        const predatorActive = isDusk || isNight;

        animalSpawnTimer -= dt;
        if (animalSpawnTimer <= 0) {
          animalSpawnTimer = predatorActive ? 24 : 38;
          const predators = wildlife.filter(w => !w.dead && (w.kind === 'wolf' || w.kind === 'fox')).length;
          const deerCount = wildlife.filter(w => !w.dead && w.kind === 'deer').length;
          if (predatorActive && predators < (isMobileDevice ? 4 : 7)) {
            const a = Math.random() * Math.PI * 2;
            const r = 46 + Math.random() * 15;
            spawnAnimal(Math.random() < 0.55 ? 'wolf' : 'fox', g.playerPos.x + Math.cos(a) * r, g.playerPos.z + Math.sin(a) * r);
          } else if (!predatorActive && deerCount < 4) {
            const a = Math.random() * Math.PI * 2;
            const r = 40 + Math.random() * 16;
            spawnAnimal('deer', g.playerPos.x + Math.cos(a) * r, g.playerPos.z + Math.sin(a) * r);
          }
        }

        _euler.set(0, camera.rotation.y, 0);
        _forward.set(0, 0, -1).applyEuler(_euler);
        _right.set(1, 0, 0).applyEuler(_euler);
        _moveDir.set(0, 0, 0);

        if (g.keys['KeyW']) _moveDir.add(_forward);
        if (g.keys['KeyS']) _moveDir.sub(_forward);
        if (g.keys['KeyD']) _moveDir.add(_right);
        if (g.keys['KeyA']) _moveDir.sub(_right);
        if (Math.abs(g.mobInput.joyY) > 0.08) _moveDir.addScaledVector(_forward, g.mobInput.joyY);
        if (Math.abs(g.mobInput.joyX) > 0.08) _moveDir.addScaledVector(_right, g.mobInput.joyX);
        if (_moveDir.lengthSq() > 1) _moveDir.normalize();

        const sprinting = (g.keys['ShiftLeft'] || g.mobInput.sprint) && g.stamina > 5 && _moveDir.lengthSq() > 0.02;
        const inWater = getTerrainHeight(g.playerPos.x, g.playerPos.z) < 0.1;
        const speed = g.aboard ? (g.fishAction?0:7.2) : (sprinting ? 9.2 : 5.4) * (inWater ? 0.58 : 1.0);

        const accel=1-Math.exp(-dt*12);g.playerVel.x=THREE.MathUtils.lerp(g.playerVel.x,_moveDir.x*speed,accel);g.playerVel.z=THREE.MathUtils.lerp(g.playerVel.z,_moveDir.z*speed,accel);
        const steps=Math.max(1,Math.ceil(dt/.016));for(let i=0;i<steps;i++){g.playerPos.x+=g.playerVel.x*dt/steps;g.playerPos.z+=g.playerVel.z*dt/steps;if(!g.aboard)resolveCollision(g.playerPos,.45);}

        const rDist = Math.sqrt(g.playerPos.x * g.playerPos.x + g.playerPos.z * g.playerPos.z);
        const raft=placedObjects.find(p=>p.kind==='raft');
        if(g.aboard && raft){if(getTerrainHeight(g.playerPos.x,g.playerPos.z)>-.25){g.playerPos.x=raft.mesh.position.x;g.playerPos.z=raft.mesh.position.z;g.playerVel.set(0,0,0);}const limit=280;if(rDist>limit){g.playerPos.x*=limit/rDist;g.playerPos.z*=limit/rDist;}raft.mesh.position.x=g.playerPos.x;raft.mesh.position.z=g.playerPos.z;if(_moveDir.lengthSq()>.05&&!g.fishAction)raft.mesh.rotation.y=Math.atan2(-_moveDir.x,-_moveDir.z);}
        else if (rDist > 102) {g.playerPos.x *= 102 / rDist;g.playerPos.z *= 102 / rDist;}
        if(raft){const x=raft.mesh.position.x,z=raft.mesh.position.z;raft.mesh.position.y=-.12+(.52*Math.sin(x*.026+z*.018+t*1.05)+.22*Math.sin(z*.071-x*.019-t*1.42))*.48;raft.mesh.rotation.z=Math.sin(t*1.4)*.035;raft.mesh.rotation.x=Math.cos(t*1.1)*.025;}
        
        if(catchDisplay&&now>catchUntil){viewGroup.remove(catchDisplay);catchDisplay=null;}
        if(g.aboard && raft){if(fishSchool.children.length===0){for(let i=0;i<8;i++){const f=model(['greenfish','fish1','fish2','fish3'][i%4],.19);if(f)fishSchool.add(f.root);}}fishSchool.visible=true;fishSchool.children.forEach((f,i)=>{const a=t*.35+i*2.4;f.position.set(raft.mesh.position.x+Math.cos(a)*(4+i*.3),-.35+Math.max(0,Math.sin(t*1.3+i*2.4))**12*.65-i*.04,raft.mesh.position.z+Math.sin(a)*(4+i*.3));f.rotation.y=-a;});}else fishSchool.visible=false;

        const insideCabin=placedObjects.find(p=>p.kind==='cabin' && Math.abs(p.mesh.position.x-g.playerPos.x)<2.35 && Math.abs(p.mesh.position.z-g.playerPos.z)<2.35);
        climateState.sheltered=!!insideCabin;
        const groundY = g.aboard && raft ? raft.mesh.position.y+.35 : Math.max(-0.6, getTerrainHeight(g.playerPos.x, g.playerPos.z),insideCabin?insideCabin.mesh.position.y+.15:-100);
        if ((g.keys['Space'] || g.mobInput.jump) && g.onGround && !g.aboard) {
          g.playerVel.y = 7.2;
          g.onGround = false;
        }
        g.playerVel.y -= (inWater?7:20) * dt;
        g.playerPos.y += g.playerVel.y * dt;
        if (g.playerPos.y <= groundY + g.playerHeight) {
          g.playerPos.y = groundY + g.playerHeight;
          g.playerVel.y = 0;
          g.onGround = true;
        }
        if(g.aboard&&raft){g.playerPos.y=groundY+g.playerHeight;g.playerVel.y=0;}
        camera.position.copy(g.playerPos);

        if (_moveDir.lengthSq() > 0.05 && g.onGround) {
          camera.position.y += Math.sin(t*(sprinting?13:9))*.035;
          g.stepTimer -= dt * (sprinting ? 1.55 : 1);
          if (g.stepTimer <= 0) {
            if(g.aboard)sfxRef.current.playSplash();else sfxRef.current.playStep(inWater);
            g.stepTimer = 0.42;
          }
        }

        if (g.swingAnim > 0) {
          g.swingAnim = Math.max(0, g.swingAnim - dt * 4.5);
          const s = Math.sin(g.swingAnim * Math.PI);
          viewGroup.rotation.x = -s * 0.7;
          viewGroup.position.z = -s * 0.18;
        } else {
          viewGroup.rotation.x = THREE.MathUtils.lerp(viewGroup.rotation.x, 0, Math.min(1, dt * 10));
          viewGroup.position.z = THREE.MathUtils.lerp(viewGroup.position.z, 0, Math.min(1, dt * 10));
        }
        // Hand reach animation: extend the wrist toward the item, then return to idle.
        const reach = g.pickupAnim;
        const activeTool = HOTBAR_ITEMS[g.selectedSlot].id;
        const collecting = !!g.pickupAction;
        axeGroup.visible = armReady && !collecting && activeTool==='axe' && g.inventory.axe>0;
        spearGroup.visible = !collecting && activeTool==='spear' && g.inventory.spear>0;
        bowGroup.visible = !collecting && activeTool==='bow' && g.inventory.bow>0;
        rodGroup.visible = !collecting && activeTool==='rod' && g.inventory.rod>0;
        const gripping = axeGroup.visible || spearGroup.visible || bowGroup.visible || rodGroup.visible;
        const bob = _moveDir.lengthSq()>.05 ? Math.sin(t*9)*.009 : Math.sin(t*2)*.003;
        const side = Math.min(.32, camera.aspect*.23);
        // Relaxed hands stay low; tools raise the wrist, and pickup reaches forward.
        handMesh.position.set(side - reach*.13, (gripping ? -.30 : -.43) + bob + reach*.19, -.67 - reach*.12);
        handMesh.rotation.set(-reach*.16, reach*.08, -.07-reach*.06);
        const closedGrip = gripReady && axeGroup.visible;
        gripVisual.visible = closedGrip;
        armVisual.visible = armReady && !closedGrip;
        axeGroup.rotation.set(0,0,0);

        fishingLine.visible = !!g.fishAction && rodGroup.visible;
        if (fishingLine.visible) {
          const tip=rodGroup.localToWorld(new THREE.Vector3(0,.50,-.18));
          const end=g.playerPos.clone().addScaledVector(_forward,4);end.y=.05;
          const pos=fishingLine.geometry.attributes.position;
          pos.setXYZ(0,tip.x,tip.y,tip.z);pos.setXYZ(1,end.x,end.y,end.z);
          pos.needsUpdate=true;fishingLine.frustumCulled=false;
        }

        let nearFire = false;
        for (const p of placedObjects) {
          if ((p.kind === 'campfire' || p.kind === 'signal_fire') && p.flame && p.light) {
            const layers = p.fireLayers || [p.flame];
            layers.forEach((layer, index) => {
              const flicker = Math.sin(t * (13 + index * 3) + index * 1.8);
              layer.scale.y = 0.88 + flicker * 0.18;
              layer.scale.x = 0.92 + Math.cos(t * 11 + index) * 0.12;
              layer.rotation.y += dt * (0.5 + index * 0.22);
            });
            p.light.intensity = (p.kind === 'signal_fire' ? 5.2 : 2.8) + Math.sin(t * 18) * 0.7;
            if (p.mesh.position.distanceTo(g.playerPos) < 5.5) nearFire = true;
          }
        }
        if (nearFire) {
          g.crackleTimer -= dt;
          if (g.crackleTimer <= 0) {
            sfxRef.current.playCrackle();
            g.crackleTimer = 0.25 + Math.random() * 0.65;
          }
        }

        for (const w of wildlife) {
          if (w.dead) continue;
          if (w.kind === 'crab') {
            animateCrab(w.mesh.children[0] as THREE.Group,t);
            w.timer -= dt;
            if (w.timer <= 0) {
              w.angle += (Math.random() - 0.5) * 2.5;
              w.timer = 1.5 + Math.random() * 2;
            }
            const nx = w.mesh.position.x + Math.cos(w.angle) * 1.1 * dt;
            const nz = w.mesh.position.z + Math.sin(w.angle) * 1.1 * dt;
            const ny = getTerrainHeight(nx, nz);
            if (ny > 0.3 && ny < 2.8) {
              w.mesh.position.set(nx, ny, nz);
              w.mesh.rotation.y = -w.angle + Math.PI/2;
            } else {
              w.angle += Math.PI;
            }
          } else {
            const p=w.mesh.position;const dist=planarDistance(p,g.playerPos);if(dist>65)continue;
            w.attackCd=Math.max(0,w.attackCd-dt);w.timer-=dt;
            const flee = (w.kind === 'deer' && dist < 15) || nearFire && dist < 9 || (w.kind !== 'deer' && !predatorActive && dist < 23);
            const hunt = w.kind !== 'deer' && predatorActive && !nearFire && !insideCabin && dist < (isDusk ? 30 : 40);
            let vx=0,vz=0,velocity=0;
            if(flee||hunt){const sign=flee?-1:1;vx=(g.playerPos.x-p.x)/Math.max(.01,dist)*sign;vz=(g.playerPos.z-p.z)/Math.max(.01,dist)*sign;velocity=w.kind==='wolf'?4.7:w.kind==='fox'?4.0:5.2;if(hunt&&dist<2.0){velocity=0;playAnimal(w,'Attack');if(w.attackCd<=0){g.hp-=w.kind==='wolf'?12:6;w.attackCd=w.kind==='wolf'?1.8:2.2;sfxRef.current.playHurt();addToast(`A ${w.kind} attacked!`);}}}
            else {if(w.timer<=0){w.angle+=(Math.random()-.5)*3;w.timer=2+Math.random()*5;}vx=Math.cos(w.angle);vz=Math.sin(w.angle);velocity=1.0;}
            if(velocity>0){const nx=p.x+vx*velocity*dt,nz=p.z+vz*velocity*dt;if(getTerrainHeight(nx,nz)>.55){p.x=nx;p.z=nz;resolveCollision(p,.32);p.y=getTerrainHeight(p.x,p.z);w.mesh.rotation.y=Math.atan2(vx,vz);playAnimal(w,velocity>2?'Gallop':'Walk');}else{w.angle+=Math.PI;playAnimal(w,'Idle');}}
            w.mixer?.update(dt);
          }
        }
        for(let i=wildlife.length-1;i>=0;i--)if(wildlife[i].dead){wildlife[i].mixer?.stopAllAction();wildlife.splice(i,1);}

        g.stamina = sprinting ? Math.max(0, g.stamina - 18 * dt) : Math.min(100, g.stamina + 14 * dt);
        g.hunger = Math.max(0, g.hunger - 0.075 * dt);
        g.thirst = Math.max(0, g.thirst - 0.11 * dt);

        const targetWarmth = nearFire ? 100 : insideCabin ? 82 : isNight || g.isRaining || (inWater&&!g.aboard) ? 20 : 82;
        g.warmth = THREE.MathUtils.lerp(g.warmth, targetWarmth, dt * 0.06);
        if (g.hunger <= 0 || g.thirst <= 0 || g.warmth <= 5) {
          g.hp -= 2.5 * dt;
        }

        if (g.hp <= 0) {
          g.phase = 'dead';
          setPhase('dead');
          if (document.pointerLockElement) document.exitPointerLock();
          const reason =
            g.thirst <= 0
              ? 'Dehydration claimed you.'
              : g.hunger <= 0
              ? 'Starvation claimed you.'
              : 'You succumbed to the island.';
          setEndInfo({
            title: 'Lost to the Island',
            desc: `${reason} You survived for ${g.day} day(s) after the shipwreck.`,
            isWin: false,
          });
        }

        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.12) {
          uiSyncAccum = 0;
          const hours = Math.floor(g.timeOfDay * 24);
          const mins = Math.floor((g.timeOfDay * 24 - hours) * 60);
          const phaseName =
            hours < 6 ? 'Night' : hours < 10 ? 'Morning' : hours < 17 ? 'Day' : hours < 20 ? 'Dusk' : 'Night';
          const timeText =
            `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')} — ${phaseName}` +
            ` (${weather})`;

          setHudStats({
            hp: Math.max(0, g.hp),
            hunger: g.hunger,
            thirst: g.thirst,
            stamina: g.stamina,
            warmth: g.warmth,
            day: g.day,
            timeText,
          });

          const target = getLookTarget();
          let promptText = '';
          for (const p of placedObjects) {
            if (p.mesh.position.distanceTo(g.playerPos) < (p.kind==='bed'||p.kind==='chair'?2.3:3.6)) {
              if (p.kind === 'campfire') promptText = '[E / Grab] Cook raw crab, fish or meat';
              if (p.kind === 'water_collector') promptText = '[E / Grab] Collect rainwater';
              if (p.kind === 'shelter' || p.kind==='bed') promptText = '[E / Grab] Sleep';
              if(p.kind==='chair')promptText='[E / Grab] Rest';
            }
          }
          if (!promptText && target) {
            promptText = target.type === 'pickup' ? `[E / Grab] ${target.name}` : HOTBAR_ITEMS[g.selectedSlot].id === 'axe' && g.inventory.axe > 0 ? `[Hit] ${target.type === 'tree' ? 'Chop' : 'Mine'} ${target.name}` : g.inventory.axe > 0 ? 'Equip Stone Axe (slot 2)' : 'Stone Axe required - craft first';
          }
          if(raft && (g.aboard||planarDistance(raft.mesh.position,g.playerPos)<4))promptText=g.aboard?'[Grab / E] Leave raft near shore':'[Grab / E] Board raft';
          setInteractPrompt(promptText);
          setFishingAvailable((g.selectedSlot===7&&g.inventory.rod>0&&(g.aboard||isFishingShore(g.playerPos.x,g.playerPos.z))) || (!g.aboard&&g.inventory.spear>0&&g.selectedSlot===2&&isFishingShore(g.playerPos.x,g.playerPos.z)));
        }
        guideSyncAccum += dt;
        if (guideSyncAccum >= 0.55) {
          guideSyncAccum = 0;
          updateTutorialGuide();
        }
      }

      if (g.phase === 'play') {
        g.localSaveTimer += dt;
        if (g.localSaveTimer >= 4) {
          g.localSaveTimer = 0;
          saveLocalProgress();
        }
      }

      climateState.phase = g.phase;
      climateState.timeOfDay = g.timeOfDay;
      climateState.isRaining = g.isRaining;
      climateState.craftingOpen = g.craftingOpen;
      climateState.isMobile = g.isMobile;
      climateState.weatherName = weather;
      updateClimate(t, dt);
      viewGroup.visible = g.phase === 'play';
      // Render the world and first-person equipment separately to avoid ground clipping.
      viewGroup.traverse(obj => {
        obj.layers.set(1);
        if (obj instanceof THREE.Mesh) { obj.castShadow = false; obj.receiveShadow = false; }
      });
      camera.layers.set(0);
      renderer.render(scene, camera);
      if (viewGroup.visible) {
        const previousBackground = scene.background;
        const previousFog = scene.fog;
        const previousAutoClear = renderer.autoClear;
        scene.background = null; scene.fog = null;
        renderer.autoClear = false;
        renderer.clearDepth();
        camera.layers.set(1);
        renderer.render(scene, camera);
        camera.layers.set(0);
        renderer.autoClear = previousAutoClear;
        scene.background = previousBackground; scene.fog = previousFog;
      }
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('pagehide', saveOnPageExit);
      window.removeEventListener('beforeunload', saveOnPageExit);
      boatNarrationRef.current.forEach((audio) => { audio.pause(); audio.src = ''; });
      boatNarrationRef.current = [];
      renderer.dispose();
      oceanGeo.dispose(); oceanMaterial.dispose();
      groundTexture.dispose();
      shoreGeo.dispose();
      sandTexture.dispose();
      (shorelineMesh.material as THREE.Material).dispose();
      guideLineGeometry.dispose();
      guideMarker.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material) material.dispose();
      });
      (guideLine.material as THREE.Material).dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const stopBoatNarration = () => {
    boatNarrationRef.current.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
      audio.onended = null;
      audio.onerror = null;
    });
    boatNarrationRef.current = [];
  };

  const startBoatNarration = () => {
    stopBoatNarration();
    const sources = [
      `${import.meta.env.BASE_URL}audio/dalal1.wav`,
      `${import.meta.env.BASE_URL}audio/dalal2.wav`,
      `${import.meta.env.BASE_URL}audio/dalal3.wav`,
      `${import.meta.env.BASE_URL}audio/dalal4.wav`,
    ];
    const clips = sources.map((src) => {
      const audio = new Audio(src);
      audio.preload = 'auto';
      audio.volume = 0.92;
      return audio;
    });
    boatNarrationRef.current = clips;
    let index = 0;
    const playNext = () => {
      if (index >= clips.length) return;
      const audio = clips[index];
      audio.onended = () => { index += 1; playNext(); };
      audio.onerror = () => { index += 1; playNext(); };
      void audio.play().catch((error) => {
        console.warn('Boat narration playback was blocked:', error);
        addToast('Narration could not start. Check your phone media volume.');
      });
    };
    playNext();
  };

  const handleStartJourney = () => {
    const sfx = sfxRef.current;
    sfx.init();
    sfx.setAmbient(0.28, 0.34);
    gameRef.current.phase = 'intro';
    gameRef.current.introTime = 0;
    startBoatNarration();
    setPhase('intro');
    setStoryCaption(
      'The broker promised a safe passage to Europe. You board an overcrowded trawler under the night sky...'
    );
  };

  const handleSkipIntro = () => {
    stopBoatNarration();
    const g = gameRef.current;
    sfxRef.current.init();
    sfxRef.current.setAmbient(0.11, 0.0);
    g.phase = 'play';
    g.playerPos.set(0, getTerrainHeight(0, 62) + g.playerHeight, 62);
    if (g.camera) {
      g.camera.position.copy(g.playerPos);
      g.camera.rotation.set(0, 0, 0);
    }
    setPhase('play');
    setStoryCaption('');
    setFadeOpacity(0);
    syncInventoryToReact();
  };

  const handleCraft = (r: Recipe) => {
    const g = gameRef.current;
    const canCraft = Object.entries(r.cost).every(([k, v]) => g.inventory[k as InventoryKey] >= (v || 0));
    if (!canCraft) return;
    if (r.placeable) {
      // Blueprint confirmation keeps resources safe until a valid placement succeeds.
      setSelectedBlueprint(r);
      return;
    }
    Object.entries(r.cost).forEach(([k, v]) => {
      g.inventory[k as InventoryKey] -= Number(v) || 0;
    });
    if (!r.placeable) {
      g.inventory[r.id as InventoryKey]++;
      sfxRef.current.playPickup();
      if (r.id === 'axe') { g.selectedSlot = 1; setSelectedSlot(1); addToast('Stone Axe crafted and equipped. You can now chop trees and mine boulders.'); }
      else addToast(`Crafted ${r.name}`);
    }
    syncInventoryToReact();
  };

  // Mobile touch joystick refs
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const lookTouchRef = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const zone = joyZoneRef.current;
    const knob = joyKnobRef.current;
    if (!zone || !knob) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const maxR = rect.width * 0.38;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > maxR) {
      dx *= maxR / dist;
      dy *= maxR / dist;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    gameRef.current.mobInput.joyX = dx / maxR;
    gameRef.current.mobInput.joyY = -dy / maxR;
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070b12] text-[#e8edf2] select-none font-sans">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-screen h-screen" />

      {/* Fade Screen */}
      <div
        className="fixed inset-0 bg-black pointer-events-none z-24 transition-opacity duration-1000"
        style={{ opacity: fadeOpacity }}
      />

      {/* Low-HP Vignette */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-shadow duration-300"
        style={{
          boxShadow:
            hudStats.hp < 35 ? `inset 0 0 110px rgba(220, 38, 38, ${(35 - hudStats.hp) / 45})` : 'none',
        }}
      />

      {/* Story Cutscene Caption */}
      {storyCaption && (
        <div className="fixed bottom-[14%] left-1/2 -translate-x-1/2 max-w-[700px] w-[90%] text-center z-25 text-base md:text-lg leading-relaxed text-slate-50 bg-black/75 px-5 py-3.5 rounded-md border border-white/10">
          <p>{storyCaption}</p>
          {phase === 'intro' && (
            <button
              onClick={handleSkipIntro}
              className="mt-2.5 text-xs uppercase tracking-widest text-[#f4d08b] hover:underline pointer-events-auto"
            >
              Skip Cutscene →
            </button>
          )}
        </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed top-[145px] left-3.5 flex flex-col gap-1.5 pointer-events-none z-20 max-w-[280px]">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="bg-[#0c121c]/92 border-l-4 border-[#f4d08b] px-3 py-1.5 rounded text-xs text-slate-100 shadow-lg"
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* Title Screen */}
      {phase === 'title' && (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center z-30 p-5 bg-[#070c14]/80"
          style={{
            backgroundImage: `linear-gradient(90deg, rgba(5,16,20,.84), rgba(5,16,20,.42) 58%, rgba(5,16,20,.18)), linear-gradient(0deg, rgba(4,13,18,.78), transparent 58%), url('${import.meta.env.BASE_URL}assets/environment/coast-reference.jpg')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center 54%',
          }}
        >
          {/* Bespoke SVG Title Lockup */}
          <div className="flex flex-col items-center mb-3">
            <svg width="88" height="44" viewBox="0 0 88 44" fill="none" className="mb-2">
              <path
                d="M10 34C22 30 34 38 46 34C58 30 68 38 78 34"
                stroke="#38bdf8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path d="M24 27L64 25L56 33H30L24 27Z" fill="#f4d08b" />
              <path d="M44 8V26M44 8L57 22H44" stroke="#f4d08b" strokeWidth="2.5" strokeLinejoin="round" />
            </svg>
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-[0.16em] uppercase text-[#f4d08b] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] text-center">
              Adrift
            </h1>
            <span className="text-xs uppercase tracking-[0.25em] text-sky-300/90 mt-1">
              Bay of Survival • Stylized Nature Edition
            </span>
          </div>

          <p className="max-w-[580px] text-center leading-relaxed text-[#b4c2d1] text-sm md:text-base mb-5">
            You left Bangladesh chasing the promise of Europe. The broker took your family&apos;s savings and put you
            on an overcrowded wooden trawler at night. Somewhere in the Bay of Bengal, the cyclone struck.
          </p>

          {/* Google Drive Stylized Nature Pack Loading & Status Bar */}
          <div className="w-full max-w-[460px] bg-[#0c131f]/95 border border-[#f4d08b]/30 rounded-lg p-3.5 mb-5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#f4d08b]">
                {assetsReady
                  ? '✓ Stylized Nature 3D Asset Pack Loaded (32 FBX Models & 19 PBR Textures)'
                  : `Loading Drive Assets: ${loadProgress.label}`}
              </span>
              <span className="font-mono text-slate-300">
                {Math.round((loadProgress.loaded / Math.max(1, loadProgress.total)) * 100)}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-[#f4d08b] transition-all duration-200"
                style={{ width: `${(loadProgress.loaded / Math.max(1, loadProgress.total)) * 100}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {hasLocalSave && (
              <button
                onClick={() => void gameRef.current.restoreSave()}
                disabled={isRestoringSave || !assetsReady}
                className="px-7 py-3.5 text-sm font-bold tracking-[0.08em] uppercase border-2 border-emerald-400/80 bg-emerald-500/15 text-emerald-200 disabled:opacity-40 rounded-md"
              >
                {isRestoringSave ? 'Restoring Local Save...' : 'Continue Saved Game'}
              </button>
            )}
            <button
              onClick={handleStartJourney}
              disabled={!assetsReady}
              className="px-9 py-3.5 text-base font-bold tracking-[0.1em] uppercase border-2 border-[#f4d08b] bg-[#f4d08b]/15 text-[#f4d08b] hover:bg-[#f4d08b] hover:text-[#0c131d] disabled:opacity-40 rounded-md transition-colors cursor-pointer"
            >
              {assetsReady ? 'Begin Journey' : 'Loading 3D World...'}
            </button>
            {assetsReady && (
              <button
                onClick={handleSkipIntro}
                className="px-5 py-3.5 text-sm font-semibold tracking-wider uppercase border border-slate-600 bg-slate-900/80 text-slate-200 hover:border-[#f4d08b] hover:text-[#f4d08b] rounded-md transition-colors cursor-pointer"
              >
                Skip Straight to Island
              </button>
            )}
            <button
              onClick={() => setShowAssetGallery(true)}
              className="px-5 py-3.5 text-sm font-semibold tracking-wider uppercase border border-sky-400/50 bg-sky-950/60 text-sky-300 hover:bg-sky-400 hover:text-slate-950 rounded-md transition-colors cursor-pointer"
            >
              Inspect Loaded Drive Assets
            </button>
          </div>

          <div className="mt-6 hidden sm:grid grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#8c9bae] bg-black/55 px-5 py-3.5 rounded-md border border-white/10">
            <span>
              <b className="text-slate-200">WASD / Joystick</b> Move
            </span>
            <span>
              <b className="text-slate-200">Mouse / Swipe</b> Look
            </span>
            <span>
              <b className="text-slate-200">Click / Hit</b> Gather &amp; Attack
            </span>
            <span>
              <b className="text-slate-200">E / Grab</b> Pickup, Cook &amp; Sleep
            </span>
            <span>
              <b className="text-slate-200">1 - 8 / Tap</b> Hotbar
            </span>
            <span>
              <b className="text-slate-200">Tab / Bag</b> Craft &amp; Inventory
            </span>
          </div>
        </div>
      )}

      {/* End / Death / Rescue Screen */}
      {(phase === 'dead' || phase === 'win') && (
        <div className="fixed inset-0 flex flex-col items-center justify-center z-30 p-5 bg-[#070c14]/90">
          <h1
            className={`text-4xl md:text-6xl font-extrabold tracking-[0.14em] uppercase mb-3 text-center ${
              endInfo.isWin ? 'text-emerald-400' : 'text-[#f4d08b]'
            }`}
          >
            {endInfo.title}
          </h1>
          <p className="max-w-[560px] text-center leading-relaxed text-[#b4c2d1] text-base mb-7">{endInfo.desc}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-9 py-3.5 text-base font-bold tracking-[0.1em] uppercase border-2 border-[#f4d08b] bg-[#f4d08b]/15 text-[#f4d08b] hover:bg-[#f4d08b] hover:text-[#0c131d] rounded-md transition-colors cursor-pointer"
          >
            Play Again
          </button>
        </div>
      )}

      {/* HUD */}
      {phase === 'play' && (
        <div className="fixed inset-0 pointer-events-none z-20">
          {/* Crosshair */}
          <div className="fixed top-1/2 left-1/2 w-1.5 h-1.5 rounded-full bg-white/85 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_4px_rgba(0,0,0,0.8)]" />

          {/* Interact Prompt */}
          {interactPrompt && (
            <div className="fixed top-[55%] left-1/2 -translate-x-1/2 bg-[#0a0f16]/90 border border-[#f4d08b]/60 px-3.5 py-1.5 rounded text-sm text-[#f4d08b] whitespace-nowrap">
              {interactPrompt}
            </div>
          )}

          {fishingAvailable && !actionProgress && (
            <div className="fixed left-1/2 top-[61%] -translate-x-1/2 rounded-full border border-sky-200/45 bg-[#0a1a25]/90 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-sky-100 shadow-lg">
              FISHING AVAILABLE · TAP FISH
            </div>
          )}

          {/* Visible collection progress */}
          {actionProgress && (
            <div className="fixed left-1/2 top-[58%] -translate-x-1/2 w-[min(78vw,320px)] bg-[#08111d]/95 border border-[#f4d08b]/55 rounded-lg px-3 py-2 shadow-xl">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-100 mb-1.5">
                <span className="truncate">Taking {actionProgress.label}...</span>
                <span className="tabular-nums text-[#f4d08b]">{Math.round(actionProgress.value * 100)}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
                <div className="h-full rounded-full bg-[#f4d08b] transition-[width] duration-75" style={{ width: `${actionProgress.value * 100}%` }} />
              </div>
            </div>
          )}

          {/* Top Right Day/Time & Asset Pack Button */}
          <div className="game-day-panel fixed top-3.5 right-3.5 text-right bg-[#10202a]/78 backdrop-blur-md px-4 py-3 rounded-xl border border-white/15 shadow-[0_10px_32px_rgba(0,0,0,.22)] pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="text-sm font-bold text-[#f4d08b] tabular-nums">Day {hudStats.day}</div>
            <div className="text-xs text-slate-300 tabular-nums">{hudStats.timeText}</div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                gameRef.current.craftingOpen = true;
                setCraftTab('crafting');
                setCraftingOpen(true);
                if (document.pointerLockElement) document.exitPointerLock();
              }}
              className="mt-1.5 rounded-lg border border-[#ead4a0]/65 bg-gradient-to-b from-[#e5cf9d]/20 to-[#b89a63]/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#f3dfb5] shadow-[0_5px_18px_rgba(0,0,0,.18)] pointer-events-auto touch-manipulation active:scale-[.98]"
            >
              Bag / Craft
            </button>
            <span className="text-[9px] text-emerald-300/80">Auto-save on this device</span>
          </div>

          {/* Top Left Stat Bars */}
          <div className="game-stat-panel fixed top-3.5 left-3.5 w-[170px] sm:w-[195px] bg-[#10202a]/78 backdrop-blur-md p-3 rounded-xl border border-white/15 shadow-[0_10px_32px_rgba(0,0,0,.22)] flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="w-[52px] text-slate-300 font-semibold">Health</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded overflow-hidden">
                <div className="h-full bg-red-500 transition-all" style={{ width: `${hudStats.hp}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-[52px] text-slate-300 font-semibold">Hunger</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded overflow-hidden">
                <div className="h-full bg-amber-500 transition-all" style={{ width: `${hudStats.hunger}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-[52px] text-slate-300 font-semibold">Thirst</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded overflow-hidden">
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${hudStats.thirst}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-[52px] text-slate-300 font-semibold">Stamina</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded overflow-hidden">
                <div className="h-full bg-green-500 transition-all" style={{ width: `${hudStats.stamina}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-[52px] text-slate-300 font-semibold">Warmth</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded overflow-hidden">
                <div className="h-full bg-orange-400 transition-all" style={{ width: `${hudStats.warmth}%` }} />
              </div>
            </div>
          </div>

          {/* Top-center quick inventory */}
          <div className="game-hotbar fixed flex bg-[#0b1820]/78 backdrop-blur-md rounded-xl border border-white/20 shadow-[0_8px_28px_rgba(0,0,0,.25)] pointer-events-auto">
            {HOTBAR_ITEMS.map((item, idx) => {
              const count = item.id === 'hand' ? null : item.id === 'cooked_crab'
                ? inventory.cooked_crab + inventory.cooked_fish + inventory.cooked_meat
                : inventory[item.id] || 0;
              const isActive = selectedSlot === idx;
              return (
                <button
                  key={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    gameRef.current.selectedSlot = idx;
                    setSelectedSlot(idx);
                    syncInventoryToReact();
                  }}
                  className={`game-hotbar-slot rounded-md border-2 flex flex-col items-center justify-center relative text-[11px] text-center p-1 cursor-pointer transition-colors ${
                    isActive
                      ? 'border-[#f4d08b] bg-[#f4d08b]/20 text-white'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:border-white/30'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 text-[10px] text-slate-400">{idx + 1}</span>
                  <span className="leading-tight">{item.label}{item.id==='bow' && <span className="block text-[9px]">{inventory.arrow} arrows</span>}</span>
                  {count !== null && (
                    <span className="absolute bottom-0.5 right-1 text-[11px] font-bold text-[#f4d08b] tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                gameRef.current.craftingOpen = true;
                setCraftTab('crafting');
                setCraftingOpen(true);
                if (document.pointerLockElement) document.exitPointerLock();
              }}
              className="game-hotbar-slot rounded-md border-2 border-[#f4d08b]/50 bg-[#f4d08b]/10 text-[#f4d08b] flex flex-col items-center justify-center text-[11px] font-bold cursor-pointer hover:bg-[#f4d08b]/20 touch-manipulation"
            >
              <span>Bag</span>
              <span className="text-[9px] font-normal text-slate-300">[Tab]</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      {phase === 'play' && gameRef.current.isMobile && (
        <div className="fixed inset-0 pointer-events-none z-15">
          <div
            ref={joyZoneRef}
            onTouchStart={(e) => {
              e.preventDefault();
              const t = e.changedTouches[0];
              joyTouchIdRef.current = t.identifier;
              updateJoystick(t.clientX, t.clientY);
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === joyTouchIdRef.current) {
                  updateJoystick(t.clientX, t.clientY);
                }
              }
            }}
            onTouchEnd={(e) => {
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === joyTouchIdRef.current) {
                  joyTouchIdRef.current = null;
                  gameRef.current.mobInput.joyX = 0;
                  gameRef.current.mobInput.joyY = 0;
                  if (joyKnobRef.current) {
                    joyKnobRef.current.style.transform = 'translate(0px, 0px)';
                  }
                }
              }
            }}
            className="fixed bottom-[86px] left-[22px] w-[124px] h-[124px] rounded-full bg-white/10 border-2 border-white/20 pointer-events-auto touch-none"
          >
            <div
              ref={joyKnobRef}
              className="absolute left-1/2 top-1/2 w-[50px] h-[50px] -ml-[25px] -mt-[25px] rounded-full bg-[#f4d08b]/65 border-2 border-[#f4d08b] pointer-events-none"
            />
          </div>

          <div
            onTouchStart={(e) => {
              const t = e.changedTouches[0];
              lookTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const g = gameRef.current;
              if (g.phase !== 'play' || g.craftingOpen || !g.camera) return;
              for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === lookTouchRef.current.id) {
                  const dx = t.clientX - lookTouchRef.current.x;
                  const dy = t.clientY - lookTouchRef.current.y;
                  lookTouchRef.current.x = t.clientX;
                  lookTouchRef.current.y = t.clientY;
                  g.camera.rotation.y -= dx * 0.0045;
                  g.camera.rotation.x -= dy * 0.0045;
                  g.camera.rotation.x = Math.max(
                    -Math.PI / 2 + 0.08,
                    Math.min(Math.PI / 2 - 0.08, g.camera.rotation.x)
                  );
                }
              }
            }}
            className="fixed top-[70px] right-0 w-[52vw] h-[calc(100vh-210px)] pointer-events-auto touch-none"
          />

          <div className="fixed bottom-[86px] right-[18px] grid grid-cols-2 gap-2.5 pointer-events-auto">
            {fishingAvailable && (
              <button
                onTouchStart={(e) => {
                  e.preventDefault();
                  gameRef.current.triggerPrimary();
                }}
                className="w-[62px] h-[62px] rounded-full border-2 border-sky-200/70 bg-sky-900/85 text-sky-100 text-xs font-bold flex items-center justify-center"
              >
                FISH
              </button>
            )}
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                gameRef.current.mobInput.jump = true;
              }}
              onTouchEnd={() => {
                gameRef.current.mobInput.jump = false;
              }}
              className="w-[62px] h-[62px] rounded-full border-2 border-white/30 bg-[#10232c]/78 backdrop-blur-md text-slate-100 text-xs font-bold flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,.22)]"
            >
              Jump
            </button>
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                gameRef.current.triggerInteract();
              }}
              className="w-[62px] h-[62px] rounded-full border-2 border-white/30 bg-[#10232c]/78 backdrop-blur-md text-slate-100 text-xs font-bold flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,.22)]"
            >
              Grab / Use
            </button>
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                gameRef.current.mobInput.sprint = !gameRef.current.mobInput.sprint;
              }}
              className="w-[62px] h-[62px] rounded-full border-2 border-white/30 bg-[#10232c]/78 backdrop-blur-md text-slate-100 text-xs font-bold flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,.22)]"
            >
              Sprint
            </button>
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                gameRef.current.triggerPrimary();
              }}
              className="w-[62px] h-[62px] rounded-full border-2 border-[#f4d08b] bg-[#c9a66a]/25 backdrop-blur-md text-[#f4dfb5] text-xs font-bold flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,.22)]"
            >
              Hit / Eat
            </button>
          </div>
        </div>
      )}

      {/* Field Workshop / Inventory / Crafting / Tasks */}
      {craftingOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#050a0d]/80 p-3 sm:p-5 backdrop-blur-sm">
          <div className="w-full max-w-[760px] max-h-[90vh] overflow-hidden rounded-2xl border border-[#c8a96d]/35 bg-[#111a1d] shadow-[0_24px_80px_rgba(0,0,0,0.58)] flex flex-col">
            <div className="shrink-0 border-b border-white/10 bg-gradient-to-r from-[#1b2927] to-[#172027] px-4 py-3.5 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[9px] tracking-[0.24em] uppercase text-[#cbb17e]">Adrift · Island survival systems</div>
                  <h2 className="mt-1 text-xl sm:text-2xl font-semibold tracking-wide text-[#f0e4c8]">Field Workshop</h2>
                  <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">Manage supplies, make equipment and build a safe home.</p>
                </div>
                <button
                  onClick={() => { gameRef.current.craftingOpen = false; setCraftingOpen(false); }}
                  className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >Close ✕</button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-black/25 p-1">
                {([
                  ['inventory', 'SUPPLIES'],
                  ['crafting', 'CRAFT & BUILD'],
                  ['tasks', 'FIELD GUIDE'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setCraftTab(id)}
                    className={`rounded-md px-2 py-2 text-[9px] sm:text-[10px] font-bold tracking-[0.12em] transition-colors ${craftTab === id ? 'bg-[#c8a96d] text-[#18201e]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'}`}
                  >{label}</button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5">
              {craftTab === 'inventory' && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#eee2c8]">Collected supplies</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">Resources are stored automatically on this device.</p>
                    </div>
                    <span className="text-[9px] text-emerald-300">LOCAL SAVE ACTIVE</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(INVENTORY_LABELS) as Array<keyof typeof INVENTORY_LABELS>).map((k) => (
                      <div key={k} className="rounded-xl border border-white/10 bg-[#1a2528] px-3 py-3">
                        <div className="text-[10px] text-slate-400">{INVENTORY_LABELS[k]}</div>
                        <div className="mt-1 text-2xl font-semibold tabular-nums text-[#e6d2a5]">{inventory[k]}</div>
                      </div>
                    ))}
                    <div className="rounded-xl border border-white/10 bg-[#1a2528] px-3 py-3">
                      <div className="text-[10px] text-slate-400">Stone Axe</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-[#e6d2a5]">{inventory.axe}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#1a2528] px-3 py-3">
                      <div className="text-[10px] text-slate-400">Wooden Spear</div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-[#e6d2a5]">{inventory.spear}</div>
                    </div>
                  </div>
                  <div className="mt-4 rounded-xl border border-[#c8a96d]/20 bg-[#c8a96d]/5 p-3.5">
                    <h4 className="text-xs font-semibold text-[#e8d5ae] mb-2">Resource handbook</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-[11px] leading-relaxed text-slate-300">
                      <p><b className="text-slate-100">Wood</b> — grab driftwood by hand; chop trees with an equipped axe. Used for tools, fire and building.</p>
                      <p><b className="text-slate-100">Stone</b> — grab loose stones by hand; mine boulders with an equipped axe. Used for tools and campfire rings.</p>
                      <p><b className="text-slate-100">Palm leaves</b> — harvest coastal coconut palms. Used for shelter roofs and rope.</p>
                      <p><b className="text-slate-100">Torn cloth</b> — search the shoreline. Used for survival shelter.</p>
                      <p><b className="text-slate-100">Coconuts</b> — harvest beneath coastal palms; drink for thirst and eat for hunger.</p>
                      <p><b className="text-slate-100">Palm-fibre rope</b> — craft from 3 palm leaves; used for future advanced building.</p>
                      <p><b className="text-slate-100">Raw crab / fish / meat</b> — cook at a campfire before eating.</p>
                      <p><b className="text-slate-100">Fishing rod</b> — craft, equip slot 8 and use FISH at the beach or on your raft.</p>
                      <p><b className="text-slate-100">Rainwater catcher</b> — build it near camp; interact while it rains to restore thirst.</p>
                    </div>
                  </div>
                </div>
              )}

              {craftTab === 'crafting' && (
                <div>
                  <div className="flex items-end justify-between gap-3 mb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#eee2c8]">Workshop recipes</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">Choose an item to craft or a structure to place in the world.</p>
                    </div>
                    <span className="text-[9px] tracking-wider text-slate-500">{RECIPES.length} RECIPES</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {RECIPES.map((r) => {
                      const canCraft = Object.entries(r.cost).every(([k, v]) => inventory[k as InventoryKey] >= (v || 0));
                      const costText = Object.entries(r.cost).map(([k, v]) => `${v} ${k.replace('_', ' ')}`).join('  ·  ');
                      return (
                        <div key={r.id} className="rounded-xl border border-white/10 bg-[#1a2528] p-3.5 flex flex-col justify-between min-h-[132px]">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-[13px] font-semibold text-[#f0e4cc]">{r.name}</h4>
                              <span className="text-[8px] tracking-wider text-slate-500 uppercase">{r.placeable ? 'BUILD' : 'EQUIPMENT'}</span>
                            </div>
                            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{r.desc}</p>
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2">
                            <div className="text-[9px] leading-relaxed text-[#d3b77d]">{costText}</div>
                            <button
                              disabled={!canCraft}
                              onClick={() => handleCraft(r)}
                              className="shrink-0 rounded-md border border-[#c8a96d]/60 bg-[#c8a96d]/15 px-3 py-2 text-[9px] font-bold tracking-wider text-[#ead8ae] disabled:border-white/10 disabled:bg-white/5 disabled:text-slate-600"
                            >{canCraft ? (r.placeable ? 'BUILD' : 'CRAFT') : 'NEED MORE'}</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {craftTab === 'tasks' && (
                <div>
                  <div className="rounded-xl border border-[#c8a96d]/25 bg-[#c8a96d]/5 p-3.5 mb-3">
                    <div className="text-[9px] tracking-[0.2em] uppercase text-[#c8a96d]">Your next objective</div>
                    <h3 className="mt-1 text-base font-semibold text-[#f0e4c8]">{tutorialGuide.title}</h3>
                    <p className="mt-1 text-[11px] text-slate-300">{tutorialGuide.detail}</p>
                    {tutorialGuide.hasTarget && <p className="mt-2 text-[9px] text-emerald-300">Directional pointer is shown on the field guide while you play.</p>}
                  </div>
                  <h3 className="text-sm font-semibold text-[#eee2c8] mb-2">Survival progression</h3>
                  <div className="space-y-1.5">
                    {[
                      { label: 'Collect 2 driftwood', done: inventory.axe > 0 || inventory.wood >= 2 },
                      { label: 'Collect 2 loose stones', done: inventory.axe > 0 || inventory.stone >= 2 },
                      { label: 'Craft and equip a Stone Axe', done: inventory.axe > 0 },
                      { label: 'Collect a coconut from a coastal palm', done: inventory.coconut > 0 },
                      { label: 'Craft palm-fibre rope', done: inventory.rope > 0 },
                      { label: 'Craft a Stone Axe', done: inventory.axe > 0 },
                      { label: 'Craft a Wooden Spear', done: inventory.spear > 0 },
                      { label: 'Catch your first fish', done: inventory.raw_fish + inventory.cooked_fish > 0 },
                      { label: 'Build a Campfire', done: builtStructures.includes('campfire') },
                      { label: 'Collect a coconut from the beach palms', done: inventory.coconut > 0 },
                      { label: 'Craft palm-fibre rope', done: inventory.rope > 0 },
                      { label: 'Build a Shelter', done: builtStructures.includes('shelter') },
                      { label: 'Build a wooden home (foundation, 2 walls, doorway, roof)', done: builtStructures.includes('foundation') && builtStructures.filter(x=>x==='wall').length >= 2 && builtStructures.includes('door') && builtStructures.includes('roof') },
                      { label: 'Build a walk-in cabin', done: builtStructures.includes('cabin') },
                      { label: 'Furnish your cabin with a bed', done: builtStructures.includes('bed') },
                      { label: 'Place a Crafting Workbench', done: builtStructures.includes('workbench') },
                      { label: 'Place a Storage Crate', done: builtStructures.includes('storage') },
                      { label: 'Light the SOS Signal Fire', done: builtStructures.includes('signal_fire') },
                    ].map((task) => (
                      <div key={task.label} className="flex items-center gap-2.5 rounded-lg border border-white/5 bg-white/[0.025] px-3 py-2">
                        <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-[10px] ${task.done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-600'}`}>{task.done ? '✓' : '·'}</span>
                        <span className={`text-[11px] ${task.done ? 'text-emerald-200 line-through' : 'text-slate-300'}`}>{task.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 rounded-xl border border-white/10 bg-[#1a2528] p-3.5">
                    <h4 className="text-xs font-semibold text-[#e8d5ae] mb-1">Building your first home</h4>
                    <p className="text-[10px] leading-relaxed text-slate-400">Gather wood, rope and leaves, then build a Wooden Cabin on clear level ground. Walk through the open doorway. Face an empty spot inside to place a bed, table, chair or lantern. Keep the campfire outside.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="shrink-0 flex items-center justify-between gap-3 border-t border-white/10 bg-[#0d1518] px-4 py-2.5 sm:px-5">
              <span className="text-[9px] text-slate-500">Day {hudStats.day} · Auto-save · <a href={`${import.meta.env.BASE_URL}asset-credits.txt`} target="_blank" rel="noreferrer" className="underline">Asset credits</a></span>
              <button onClick={() => setCraftTab(craftTab === 'inventory' ? 'crafting' : craftTab === 'crafting' ? 'tasks' : 'inventory')} className="rounded-md bg-[#c8a96d] px-3 py-2 text-[9px] font-bold tracking-wider text-[#17201e]">NEXT SECTION →</button>
            </div>
          </div>
        </div>
      )}

      {sleepOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-sm rounded-xl bg-[#172126] border border-[#c8a96d]/50 p-5"><h2 className="text-xl text-[#e8d5ae]">Rest for the night</h2><p className="text-xs my-3 text-slate-300">Sleep restores stamina but consumes food and water.</p><div className="grid grid-cols-3 gap-2">{[2,4,8].map(hours=><button key={hours} className="rounded border border-[#c8a96d] p-3" onClick={()=>{const g=gameRef.current;const next=g.timeOfDay+hours/24;g.day+=Math.floor(next);g.timeOfDay=next%1;g.stamina=Math.min(100,g.stamina+hours*15);g.hunger=Math.max(0,g.hunger-hours*2);g.thirst=Math.max(0,g.thirst-hours*3);g.hp=Math.min(100,g.hp+hours*2);g.resting=false;g.craftingOpen=false;setSleepOpen(false);addToast(`Slept ${hours} hours.`);}}>{hours}h</button>)}</div><button className="mt-4 text-sm text-slate-300" onClick={()=>{gameRef.current.resting=false;gameRef.current.craftingOpen=false;setSleepOpen(false);}}>Cancel</button></div></div>}
      {selectedBlueprint && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#c8a96d]/50 bg-[#111a1d] p-5 shadow-2xl">
            <div className="text-[9px] tracking-[0.22em] text-[#c8a96d]">BUILDING BLUEPRINT</div>
            <h3 className="mt-2 text-lg font-semibold text-[#f0e4c8]">{selectedBlueprint.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{selectedBlueprint.desc}</p>
            <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="mb-2 text-[9px] tracking-wider text-slate-400">MATERIALS REQUIRED</div>
              {Object.entries(selectedBlueprint.cost).map(([key, amount]) => (
                <div key={key} className="flex justify-between py-1 text-xs"><span className="capitalize text-slate-300">{key.replace('_',' ')}</span><b className="text-[#e6d2a5]">{amount} / {inventory[key as InventoryKey]}</b></div>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-slate-400">Rafts launch in nearby water. Other structures are placed in front of you on clear, dry ground. For furniture, stand inside the cabin and face the desired location. Materials are only used if placement succeeds.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => setSelectedBlueprint(null)} className="rounded-lg border border-white/15 px-3 py-2.5 text-xs text-slate-300">Cancel</button>
              <button onClick={() => {
                const bp = selectedBlueprint;
                if (!bp) return;
                const g = gameRef.current;
                if(!Object.entries(bp.cost).every(([k,v])=>g.inventory[k as InventoryKey]>=(v||0)))return;
                const ok = g.placeStructure(bp.id as StructureKind);
                if (ok) {
                  Object.entries(bp.cost).forEach(([k, v]) => { g.inventory[k as InventoryKey] -= Number(v) || 0; });
                  syncInventoryToReact();
                  setSelectedBlueprint(null);
                  g.craftingOpen = false;
                  setCraftingOpen(false);
                }
              }} className="rounded-lg bg-[#c8a96d] px-3 py-2.5 text-xs font-bold text-[#17201e]">CONFIRM BUILD</button>
            </div>
          </div>
        </div>
      )}

      {/* Loaded Google Drive Stylized Nature Pack Inspector Modal */}
      {showAssetGallery && (
        <div className="fixed inset-0 bg-[#05080f]/92 z-40 flex items-center justify-center p-4">
          <div className="w-full max-w-[900px] max-h-[88vh] overflow-y-auto bg-[#0f1722] border border-[#f4d08b]/40 rounded-xl p-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#f4d08b]">
                  Google Drive Asset Pack — Stylized Nature MegaKit
                </h2>
                <p className="text-xs text-slate-400">
                  Integrated directly from drive.google.com/drive/folders/1IV3bXHzkNvuNWFHPi4KPx-G4ghuxIuT-
                </p>
              </div>
              <button
                onClick={() => setShowAssetGallery(false)}
                className="px-4 py-1.5 bg-[#f4d08b] text-slate-950 font-bold rounded text-xs cursor-pointer"
              >
                Close Inspector
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
              <div className="bg-black/40 rounded-lg overflow-hidden border border-white/10">
                <img
                  src={`${import.meta.env.BASE_URL}assets/nature/Preview.jpg`}
                  alt="Stylized Nature Pack Preview"
                  className="w-full h-48 object-cover"
                />
                <div className="p-3 text-xs text-slate-300">
                  <b className="text-[#f4d08b]">Pack Preview (Preview.jpg)</b> — The full art pack is loaded. Stable mobile-friendly world props, trees and shoreline effects are built from the pack materials and curated models.
                </div>
              </div>

              <div className="bg-white/5 rounded-lg p-3.5 border border-white/10 flex flex-col justify-between text-xs">
                <div>
                  <h3 className="font-bold text-slate-100 text-sm mb-2">Loaded Nature Assets & Curated World Set</h3>
                  <ul className="space-y-1.5 text-slate-300">
                    <li>
                      • <b className="text-[#f4d08b]">Coastal Palms:</b> PalmTree_1.fbx, PalmTree_2.fbx,
                      PalmTree_3.fbx, PalmTree_4.fbx, PalmTree_5.fbx
                    </li>
                    <li>
                      • <b className="text-[#f4d08b]">Inland Canopy Trees:</b> NormalTree_1..2.fbx, BirchTree_1..2.fbx,
                      PineTree_1..2.fbx, MapleTree_1..2.fbx
                    </li>
                    <li>
                      • <b className="text-[#f4d08b]">Weathered Driftwood Trees:</b> DeadTree_1.fbx, DeadTree_2.fbx,
                      DeadTree_3.fbx
                    </li>
                    <li>
                      • <b className="text-[#f4d08b]">Bushes &amp; Berry Shrubs:</b> Bush.fbx, Bush_Flowers.fbx,
                      Bush_Large.fbx, Bush_Large_Flowers.fbx, Bush_Small.fbx
                    </li>
                    <li>
                      • <b className="text-[#f4d08b]">Tropical Flora &amp; Grass:</b> Flower_1_Clump.fbx,
                      Flower_2_Clump.fbx, Plant_Flowers.fbx, Plant_1.fbx, Grass_Large.fbx, Grass_Small.fbx
                    </li>
                    <li>
                      • <b className="text-[#f4d08b]">Island Boulders:</b> Rock_1.fbx, Rock_2.fbx, Rock_3.fbx,
                      Rock_4.fbx, Rock_5.fbx
                    </li>
                  </ul>
                </div>
                <div className="mt-3 pt-2 border-t border-white/10 text-emerald-400 font-semibold">
                  ✓ Mobile-safe stable placement mode enabled for trees, flora and shoreline surf
                </div>
              </div>
            </div>

            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
              Loaded PBR Textures &amp; Normal Maps from Google Drive Folder
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {[
                'PalmTree_Trunk.png',
                'PalmTree_Trunk_Normal.png',
                'PalmTree_Leaves.png',
                'NormalTree_Bark.png',
                'NormalTree_Bark_Normal.png',
                'NormalTree_Leaves.png',
                'BirchTree_Bark.png',
                'BirchTree_Bark_Normal.png',
                'BirchTree_Leaves.png',
                'PineTree_Bark.png',
                'PineTree_Bark_Normal.png',
                'PineTree_Leaves.png',
                'MapleTree_Bark.png',
                'MapleTree_Bark_Normal.png',
                'MapleTree_Leaves.png',
                'Bush_Leaves.png',
                'Flowers.png',
                'Grass.png',
                'Rocks.png',
              ].map((texFile) => (
                <div
                  key={texFile}
                  className="bg-black/50 border border-white/10 rounded p-1.5 flex flex-col items-center text-center"
                >
                  <img
                    src={`${import.meta.env.BASE_URL}assets/nature/textures/${texFile}`}
                    alt={texFile}
                    className="w-14 h-14 object-cover rounded mb-1 bg-slate-900"
                  />
                  <span className="text-[10px] text-slate-300 truncate w-full" title={texFile}>
                    {texFile.replace('.png', '')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {isMobilePortrait && phase !== 'dead' && phase !== 'win' && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#071018]/96 px-6 py-8 text-center">
          <div className="w-full max-w-[390px] rounded-2xl border border-[#c8a96d]/35 bg-[#111d23] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-[#c8a96d]/35 bg-[#c8a96d]/10">
              <svg viewBox="0 0 64 64" className="h-12 w-12 text-[#e6d1a2]" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="19" y="5" width="26" height="54" rx="5" transform="rotate(90 32 32)" />
                <path d="M25 32h14M33 26l6 6-6 6" />
              </svg>
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#c8a96d]">Adrift · Bay of Survival</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-wide text-[#f1e7d3]">Turn your phone sideways</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{orientationNotice}</p>
            <button
              type="button"
              onClick={enterLandscapeMode}
              className="mt-6 w-full rounded-xl border border-[#d6bd88]/70 bg-gradient-to-b from-[#d9c18d] to-[#b4935d] px-5 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-[#17201f] shadow-lg active:scale-[0.98]"
            >Enter fullscreen landscape</button>
            <p className="mt-3 text-[10px] leading-relaxed text-slate-500">If your browser cannot rotate automatically, turn the phone manually after tapping the button.</p>
          </div>
        </div>
      )}
    </div>
  );
}
