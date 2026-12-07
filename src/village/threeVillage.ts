import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CaseRecord, Person, VillageTimeOfDay } from '../types/case';
import { ECO_CATEGORY_META, ECO_RELATION_META, EMOTIONAL_RELATION_META } from '../utils/constants';
import {
  BuildingSpot,
  HOUSE_X,
  HOUSE_Y,
  Particle,
  VillageWorldState,
  WORLD_H,
  WORLD_W,
} from './simulation';
import { OverlayMode, RenderOptions } from './renderer';
import {
  animateCharacter3D,
  Character3DRig,
  createCharacter3D,
  getCharacterAppearanceKey,
} from './threeCharacters';
import {
  createPaperClayMaterial,
  getClayBumpTexture,
  getClayRoughnessTexture,
} from './clayMaterial';

const SCALE = 30; // 30 world px = 1 Three.js unit

export function worldTo3D(wx: number, wy: number): { x: number; z: number } {
  return {
    x: (wx - WORLD_W / 2) / SCALE,
    z: (wy - WORLD_H / 2) / SCALE,
  };
}

export function threeToWorld(x: number, z: number): { wx: number; wy: number } {
  return {
    wx: x * SCALE + WORLD_W / 2,
    wy: z * SCALE + WORLD_H / 2,
  };
}

export type CameraPreset = 'default' | 'top' | 'closeup' | 'side';

interface TimeLightSpec {
  sky: string;
  fog: string;
  water: string;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  windowGlow: number;
}

const TIME_LIGHTS: Record<VillageTimeOfDay, TimeLightSpec> = {
  morning: {
    sky: '#BDDDE6',
    fog: '#CBE4EB',
    water: '#8BC2D1',
    sunColor: '#FFF3D9',
    sunIntensity: 1.45,
    sunPos: [16, 24, 14],
    hemiSky: '#F2F9FB',
    hemiGround: '#A2BA94',
    hemiIntensity: 1.15,
    windowGlow: 0.14,
  },
  afternoon: {
    sky: '#AED3E0',
    fog: '#C2DFE8',
    water: '#7DB8C9',
    sunColor: '#FFF5E1',
    sunIntensity: 1.55,
    sunPos: [12, 28, 16],
    hemiSky: '#F5FAF9',
    hemiGround: '#9DB88E',
    hemiIntensity: 1.18,
    windowGlow: 0.12,
  },
  sunset: {
    sky: '#E8B394',
    fog: '#EDC3A7',
    water: '#6C98AB',
    sunColor: '#FFC085',
    sunIntensity: 1.42,
    sunPos: [-22, 12, 14],
    hemiSky: '#FFE0C4',
    hemiGround: '#8B916D',
    hemiIntensity: 0.92,
    windowGlow: 1.05,
  },
  night: {
    sky: '#2B3B54',
    fog: '#31425E',
    water: '#2F4E66',
    sunColor: '#C5D8F2',
    sunIntensity: 0.72,
    sunPos: [-12, 22, -10],
    hemiSky: '#6C84AE',
    hemiGround: '#3E5548',
    hemiIntensity: 0.72,
    windowGlow: 1.55,
  },
};

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function drawCanvasRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createTextSprite(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  pixelW: number,
  pixelH: number,
  worldScaleW: number,
  worldScaleH: number
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = pixelW;
  canvas.height = pixelH;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx, pixelW, pixelH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(worldScaleW, worldScaleH, 1);
  return sprite;
}

function updateSpriteCanvas(
  sprite: THREE.Sprite,
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  pixelW: number,
  pixelH: number
) {
  const mat = sprite.material as THREE.SpriteMaterial;
  const oldTex = mat.map;
  const canvas = (oldTex?.image as HTMLCanvasElement | undefined) || document.createElement('canvas');
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, pixelW, pixelH);
  drawFn(ctx, pixelW, pixelH);
  if (oldTex) {
    oldTex.needsUpdate = true;
  } else {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex;
    mat.needsUpdate = true;
  }
}

interface Villager3DEntry {
  rig: Character3DRig;
  nameSprite: THREE.Sprite;
  speechSprite: THREE.Sprite;
  emoteSprite: THREE.Sprite;
  lastLabelKey: string;
  lastSpeechText: string;
  lastEmote: string;
}

interface Building3DEntry {
  group: THREE.Group;
  windowMats: THREE.MeshStandardMaterial[];
  selectionRing: THREE.Mesh;
  systemId: string;
}

interface Tree3DEntry {
  group: THREE.Group;
  swayOffset: number;
}

export class ThreeVillageScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private oceanMesh: THREE.Mesh;
  private foamMesh: THREE.Mesh;
  private groundMesh: THREE.Mesh;
  private groundTexCanvas: HTMLCanvasElement;
  private groundTex: THREE.CanvasTexture;
  private lastGroundKey = '';

  private cottageGroup: THREE.Group;
  private cottageWindowMats: THREE.MeshStandardMaterial[] = [];

  private villagersMap = new Map<string, Villager3DEntry>();
  private buildingsMap = new Map<string, Building3DEntry>();
  private buildingsContainer = new THREE.Group();
  private treesList: Tree3DEntry[] = [];
  private treesContainer = new THREE.Group();
  private flowersContainer = new THREE.Group();
  private overlaysContainer = new THREE.Group();
  private particlesContainer = new THREE.Group();

  private particlePool = new Map<number, THREE.Object3D>();
  private particleSharedMats: Record<string, THREE.Material>;
  private particleSphereGeo = new THREE.SphereGeometry(0.18, 10, 10);
  private emoteTexCache = new Map<string, THREE.CanvasTexture>();

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private currentTimeOfDay: VillageTimeOfDay = 'afternoon';
  private decorBuilt = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(TIME_LIGHTS.afternoon.sky);
    this.scene.fog = new THREE.Fog(TIME_LIGHTS.afternoon.fog, 42, 92);

    this.camera = new THREE.PerspectiveCamera(37, 16 / 10, 0.5, 180);
    this.camera.position.set(0, 23.5, 29.5);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.2, 0.4);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 9;
    this.controls.maxDistance = 52;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.2;
    this.controls.update();

    // Lights
    this.hemiLight = new THREE.HemisphereLight('#E6F8FF', '#82C273', 1.1);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF8E8', 1.7);
    this.sunLight.position.set(12, 28, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 70;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // 1. Matte painted paper-clay ocean plane
    const oceanGeo = new THREE.PlaneGeometry(180, 140, 32, 32);
    const oceanMat = createPaperClayMaterial(TIME_LIGHTS.afternoon.water, {
      roughness: 0.82,
      bumpScale: 0.026,
      chalkMix: 0.12,
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.y = -0.58;
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);

    // 2. Soft handmade shoreline rim
    const foamShape = makeRoundedRectShape(39.4, 24.4, 4.0);
    const foamGeo = new THREE.ShapeGeometry(foamShape);
    const foamMat = new THREE.MeshBasicMaterial({
      color: '#FBF7EE',
      transparent: true,
      opacity: 0.42,
    });
    this.foamMesh = new THREE.Mesh(foamGeo, foamMat);
    this.foamMesh.rotation.x = -Math.PI / 2;
    this.foamMesh.position.y = -0.52;
    this.scene.add(this.foamMesh);

    // 3. Hand-molded cream paper-clay island rim base (top cleanly at y = -0.06)
    const sandShape = makeRoundedRectShape(38.2, 23.4, 3.6);
    const sandGeo = new THREE.ExtrudeGeometry(sandShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.28,
      bevelSegments: 4,
    });
    sandGeo.rotateX(Math.PI / 2);
    const sandMesh = new THREE.Mesh(
      sandGeo,
      createPaperClayMaterial('#EBDCB9', { roughness: 0.96, bumpScale: 0.048, chalkMix: 0.1 })
    );
    sandMesh.position.y = -0.18;
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // 4. Matte Paper-Clay Meadow Top Surface (soft hand-painted clay grain, no AC triangle grid!)
    this.groundTexCanvas = document.createElement('canvas');
    this.groundTexCanvas.width = 1200;
    this.groundTexCanvas.height = 740;
    this.groundTex = new THREE.CanvasTexture(this.groundTexCanvas);
    this.groundTex.colorSpace = THREE.SRGBColorSpace;
    this.groundTex.anisotropy = 4;

    const grassW = 36.2;
    const grassH = 21.4;
    const grassGeo = new THREE.PlaneGeometry(grassW, grassH);
    const grassMat = new THREE.MeshPhysicalMaterial({
      map: this.groundTex,
      bumpMap: getClayBumpTexture(),
      bumpScale: 0.042,
      roughnessMap: getClayRoughnessTexture(),
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.94,
      sheenColor: new THREE.Color('#FFF8EC'),
      transparent: true,
    });
    this.groundMesh = new THREE.Mesh(grassGeo, grassMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0.01;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // 5. Decorative 3D Pond (bottom-left-center matching 2D)
    this.addPond3D();

    // 6. Central Cozy Family Cottage
    this.cottageGroup = this.buildFamilyCottage3D();
    const housePos = worldTo3D(HOUSE_X, HOUSE_Y);
    this.cottageGroup.position.set(housePos.x, 0, housePos.z);
    this.scene.add(this.cottageGroup);

    // Containers
    this.scene.add(this.buildingsContainer);
    this.scene.add(this.treesContainer);
    this.scene.add(this.flowersContainer);
    this.scene.add(this.overlaysContainer);
    this.scene.add(this.particlesContainer);

    // Shared particle materials
    this.particleSharedMats = {
      'orb-good': new THREE.MeshBasicMaterial({ color: '#4AE084' }),
      'orb-stress': new THREE.MeshBasicMaterial({ color: '#FF645C' }),
      smoke: new THREE.MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.62, roughness: 1 }),
      firefly: new THREE.MeshBasicMaterial({ color: '#FFF078' }),
    };

    this.resize();
  }

  private addPond3D() {
    const pondPos = worldTo3D(290, 585);
    const group = new THREE.Group();
    group.position.set(pondPos.x, 0.04, pondPos.z);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 2.05, 0.09, 28),
      createPaperClayMaterial('#E4D2AA', { roughness: 0.96, bumpScale: 0.042 })
    );
    rim.scale.set(1, 1, 0.62);
    group.add(rim);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.68, 1.68, 0.1, 28),
      createPaperClayMaterial('#7EC0D1', { roughness: 0.72, bumpScale: 0.02, chalkMix: 0.14 })
    );
    water.scale.set(1, 1, 0.6);
    water.position.y = 0.01;
    group.add(water);

    // Clay lily pad & soft lotus
    const lily = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16, 1, false, 0.3, Math.PI * 1.8),
      createPaperClayMaterial('#6FA978', { roughness: 0.94 })
    );
    lily.position.set(-0.5, 0.08, -0.1);
    group.add(lily);

    const lotus = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      createPaperClayMaterial('#EFA7B9', { roughness: 0.94 })
    );
    lotus.position.set(-0.5, 0.14, -0.1);
    group.add(lotus);

    this.scene.add(group);
  }

  private buildFamilyCottage3D(): THREE.Group {
    const g = new THREE.Group();

    // Base foundation
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.24, 2.6),
      createPaperClayMaterial('#CBB89E', { roughness: 0.96, bumpScale: 0.045 })
    );
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Cream paper-clay cottage walls
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.75, 2.3),
      createPaperClayMaterial('#FAF2E2', { roughness: 0.96, bumpScale: 0.042, chalkMix: 0.08 })
    );
    walls.position.y = 1.1;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    // Matte terracotta clay roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.55, 1.45, 4),
      createPaperClayMaterial('#D9785D', { roughness: 0.94, bumpScale: 0.046, chalkMix: 0.14 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.12, 1, 0.88);
    roof.position.y = 2.62;
    roof.castShadow = true;
    g.add(roof);

    // Chimney
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.05, 0.42),
      createPaperClayMaterial('#AD7259', { roughness: 0.96, bumpScale: 0.045 })
    );
    chimney.position.set(1.1, 2.55, -0.45);
    chimney.castShadow = true;
    g.add(chimney);

    // Clay wooden door
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.05, 0.12),
      createPaperClayMaterial('#A0764E', { roughness: 0.94, bumpScale: 0.038 })
    );
    door.position.set(0, 0.76, 1.15);
    g.add(door);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 10),
      createPaperClayMaterial('#E8C062', { roughness: 0.82, chalkMix: 0.1 })
    );
    knob.position.set(0.2, 0.74, 1.24);
    g.add(knob);

    // Glowing cozy windows
    [-0.95, 0.95].forEach((wx) => {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.62, 0.12),
        createPaperClayMaterial('#946E4B', { roughness: 0.94 })
      );
      frame.position.set(wx, 1.15, 1.15);
      g.add(frame);

      const glassMat = new THREE.MeshStandardMaterial({
        color: '#FCEAC0',
        emissive: '#F5C458',
        emissiveIntensity: 0.22,
        roughness: 0.68,
      });
      this.cottageWindowMats.push(glassMat);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.14), glassMat);
      glass.position.set(wx, 1.15, 1.16);
      g.add(glass);
    });

    // Cute clay mailbox next to cottage
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8),
      createPaperClayMaterial('#946E4B', { roughness: 0.95 })
    );
    post.position.set(-2.0, 0.32, 1.1);
    g.add(post);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.2, 0.36),
      createPaperClayMaterial('#74AD81', { roughness: 0.94 })
    );
    box.position.set(-2.0, 0.66, 1.1);
    g.add(box);

    // Cottage label sprite
    const label = createTextSprite(
      (ctx, w, h) => {
        drawCanvasRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
        ctx.fillStyle = 'rgba(255, 251, 240, 0.94)';
        ctx.fill();
        ctx.strokeStyle = '#D9B886';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.font = '800 24px Inter, "Segoe UI", sans-serif';
        ctx.fillStyle = '#5C3D22';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🏡 Family Home', w / 2, h / 2 + 1);
      },
      260,
      64,
      3.1,
      0.76
    );
    label.position.set(0, 3.65, 0);
    g.add(label);

    return g;
  }

  private buildEcoBuilding3D(b: BuildingSpot): Building3DEntry {
    const meta = ECO_CATEGORY_META[b.category];
    const g = new THREE.Group();
    const windowMats: THREE.MeshStandardMaterial[] = [];

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.68, 32),
      new THREE.MeshBasicMaterial({
        color: '#F7C948',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 1.35, 1.75),
      createPaperClayMaterial('#FAF3E4', { roughness: 0.96, bumpScale: 0.04, chalkMix: 0.08 })
    );
    wall.position.y = 0.72;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    // Matte clay colored roof matching category
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.75, 1.05, 4),
      createPaperClayMaterial(meta.roofColor, { roughness: 0.94, bumpScale: 0.044, chalkMix: 0.18 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.08, 1, 0.9);
    roof.position.y = 1.9;
    roof.castShadow = true;
    g.add(roof);

    // Door
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.78, 0.1),
      createPaperClayMaterial('#96714E', { roughness: 0.94, bumpScale: 0.036 })
    );
    door.position.set(0, 0.44, 0.88);
    g.add(door);

    // Side windows
    [-0.64, 0.64].forEach((wx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: '#FCEAC0',
        emissive: '#F5C458',
        emissiveIntensity: 0.18,
        roughness: 0.68,
      });
      windowMats.push(mat);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.1), mat);
      win.position.set(wx, 0.82, 0.88);
      g.add(win);
    });

    // Crisp floating name badge
    const label = createTextSprite(
      (ctx, w, h) => {
        drawCanvasRoundedRect(ctx, 6, 8, w - 12, h - 16, 22);
        ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
        ctx.fill();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.font = '800 20px Inter, "Segoe UI", sans-serif';
        ctx.fillStyle = '#3E2F20';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const txt = `${meta.emoji} ${b.name}`;
        ctx.fillText(txt.length > 21 ? `${txt.slice(0, 20)}…` : txt, w / 2, h / 2 + 1);
      },
      320,
      64,
      3.55,
      0.72
    );
    label.position.set(0, 2.88, 0);
    g.add(label);

    const pos = worldTo3D(b.x, b.y);
    g.position.set(pos.x, 0, pos.z);
    g.userData = { kind: 'ecoSystem', id: b.systemId };
    g.traverse((obj) => {
      obj.userData = { kind: 'ecoSystem', id: b.systemId };
    });

    return { group: g, windowMats, selectionRing: ring, systemId: b.systemId };
  }

  private buildDecor3D(world: VillageWorldState) {
    if (this.decorBuilt) return;
    this.decorBuilt = true;

    const trunkMat = createPaperClayMaterial('#946E4B', { roughness: 0.96, bumpScale: 0.044 });
    const leafMat1 = createPaperClayMaterial('#6DA876', { roughness: 0.95, bumpScale: 0.048, chalkMix: 0.14 });
    const leafMat2 = createPaperClayMaterial('#82BA86', { roughness: 0.95, bumpScale: 0.046, chalkMix: 0.14 });

    world.trees.forEach((tr) => {
      const g = new THREE.Group();
      const pos = worldTo3D(tr.x, tr.y);
      g.position.set(pos.x, 0, pos.z);
      g.scale.setScalar(tr.scale * 0.95);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.25, 10), trunkMat);
      trunk.position.y = 0.62;
      trunk.castShadow = true;
      g.add(trunk);

      const canopy1 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), leafMat1);
      canopy1.position.set(0, 1.72, 0);
      canopy1.castShadow = true;
      g.add(canopy1);

      const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), leafMat2);
      canopy2.position.set(-0.48, 1.5, 0.22);
      canopy2.castShadow = true;
      g.add(canopy2);

      const canopy3 = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 12), leafMat2);
      canopy3.position.set(0.46, 1.52, -0.18);
      canopy3.castShadow = true;
      g.add(canopy3);

      if (tr.fruitColor) {
        const fMat = createPaperClayMaterial(tr.fruitColor, { roughness: 0.92, bumpScale: 0.03, chalkMix: 0.16 });
        [
          [-0.4, 1.75, 0.65],
          [0.42, 1.9, 0.56],
          [0.05, 1.45, 0.82],
        ].forEach(([fx, fy, fz]) => {
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), fMat);
          fruit.position.set(fx, fy, fz);
          g.add(fruit);
        });
      }

      this.treesContainer.add(g);
      this.treesList.push({ group: g, swayOffset: tr.swayOffset });
    });

    // Handmade paper-clay flowers
    const stemMat = createPaperClayMaterial('#649E6E', { roughness: 0.95 });
    const centerMat = createPaperClayMaterial('#ECC764', { roughness: 0.94 });
    world.flowers.forEach((f) => {
      const g = new THREE.Group();
      const pos = worldTo3D(f.x, f.y);
      g.position.set(pos.x, 0.04, pos.z);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), stemMat);
      stem.position.y = 0.11;
      g.add(stem);

      const blossom = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        createPaperClayMaterial(f.color, { roughness: 0.94, chalkMix: 0.18 })
      );
      blossom.scale.set(1.2, 0.55, 1.2);
      blossom.position.y = 0.24;
      g.add(blossom);

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), centerMat);
      dot.position.y = 0.27;
      g.add(dot);

      this.flowersContainer.add(g);
    });
  }

  private redrawGroundTexture(world: VillageWorldState, caseData: CaseRecord, opts: RenderOptions) {
    const key = [
      opts.timeOfDay,
      opts.showEcoBuildings ? 'eco' : 'noeco',
      caseData.people.some((p) => p.isDeceased) ? 'mem' : 'nomem',
      world.buildings.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`).join(';'),
    ].join('|');

    if (key === this.lastGroundKey) return;
    this.lastGroundKey = key;

    const ctx = this.groundTexCanvas.getContext('2d')!;
    const W = WORLD_W;
    const H = WORLD_H;
    ctx.clearRect(0, 0, W, H);

    const grassColor =
      opts.timeOfDay === 'night'
        ? '#55765E'
        : opts.timeOfDay === 'sunset'
          ? '#96B27D'
          : opts.timeOfDay === 'morning'
            ? '#A6CC94'
            : '#9BC48B';
    const grassPatchLight =
      opts.timeOfDay === 'night'
        ? 'rgba(130, 168, 138, 0.14)'
        : 'rgba(232, 240, 206, 0.22)';
    const grassPatchDark =
      opts.timeOfDay === 'night'
        ? 'rgba(42, 66, 50, 0.18)'
        : 'rgba(108, 146, 92, 0.14)';

    // Rounded matte paper-clay meadow shape
    ctx.save();
    drawCanvasRoundedRect(ctx, 20, 16, W - 40, H - 32, 74);
    ctx.fillStyle = grassColor;
    ctx.fill();
    ctx.clip();

    // Soft organic hand-painted paper-clay tonal mottling (no cartoon triangle grid!)
    for (let i = 0; i < 48; i++) {
      const px = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * W;
      const py = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1 * H;
      const rad = 55 + (i % 5) * 28;
      const grad = ctx.createRadialGradient(px, py, 6, px, py, rad);
      grad.addColorStop(0, i % 2 === 0 ? grassPatchLight : grassPatchDark);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine chalky paper-clay specks across the meadow
    ctx.fillStyle = opts.timeOfDay === 'night' ? 'rgba(255,255,255,0.05)' : 'rgba(255,250,235,0.22)';
    for (let i = 0; i < 180; i++) {
      const sx = ((Math.sin(i * 41.3 + 3) * 43758.5453) % 1 + 1) % 1 * W;
      const sy = ((Math.sin(i * 93.7 + 7) * 43758.5453) % 1 + 1) % 1 * H;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Winding warm cream clay paths to eco buildings
    ctx.lineCap = 'round';
    ctx.strokeStyle = opts.timeOfDay === 'night' ? '#ABA18B' : '#EAE0C5';
    ctx.lineWidth = 34;
    if (opts.showEcoBuildings) {
      world.buildings.forEach((b) => {
        ctx.beginPath();
        ctx.moveTo(HOUSE_X, HOUSE_Y + 62);
        const cx = (HOUSE_X + b.x) / 2;
        const cy = (HOUSE_Y + 62 + b.doorY) / 2 + 18;
        ctx.quadraticCurveTo(cx, cy, b.doorX, b.doorY);
        ctx.stroke();
      });
    }

    // Central handmade clay plaza
    ctx.fillStyle = opts.timeOfDay === 'night' ? '#ABA18B' : '#EAE0C5';
    ctx.beginPath();
    ctx.ellipse(HOUSE_X, HOUSE_Y + 70, 162, 92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft sculpted clay border ring
    ctx.strokeStyle = opts.timeOfDay === 'night' ? '#8E836E' : '#DACBAE';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(HOUSE_X, HOUSE_Y + 70, 152, 84, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Memorial Starlight Garden ring
    if (caseData.people.some((p) => p.isDeceased)) {
      ctx.fillStyle = 'rgba(255, 250, 224, 0.34)';
      ctx.beginPath();
      ctx.ellipse(HOUSE_X, 148, 128, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240, 220, 155, 0.75)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
    this.groundTex.needsUpdate = true;
  }

  private applyTimeOfDay(tod: VillageTimeOfDay) {
    if (this.currentTimeOfDay === tod) return;
    this.currentTimeOfDay = tod;
    const spec = TIME_LIGHTS[tod];
    this.scene.background = new THREE.Color(spec.sky);
    this.scene.fog = new THREE.Fog(spec.fog, 42, 92);
    (this.oceanMesh.material as THREE.MeshStandardMaterial).color.set(spec.water);
    this.sunLight.color.set(spec.sunColor);
    this.sunLight.intensity = spec.sunIntensity;
    this.sunLight.position.set(...spec.sunPos);
    this.hemiLight.color.set(spec.hemiSky);
    this.hemiLight.groundColor.set(spec.hemiGround);
    this.hemiLight.intensity = spec.hemiIntensity;

    this.cottageWindowMats.forEach((m) => (m.emissiveIntensity = spec.windowGlow));
    this.buildingsMap.forEach((b) =>
      b.windowMats.forEach((m) => (m.emissiveIntensity = spec.windowGlow))
    );
  }

  private syncBuildings(world: VillageWorldState, opts: RenderOptions) {
    this.buildingsContainer.visible = opts.showEcoBuildings;
    const activeIds = new Set(world.buildings.map((b) => b.systemId));

    // Remove deleted buildings
    for (const [id, entry] of this.buildingsMap) {
      if (!activeIds.has(id)) {
        this.buildingsContainer.remove(entry.group);
        this.buildingsMap.delete(id);
      }
    }

    // Add or update buildings
    for (const b of world.buildings) {
      let entry = this.buildingsMap.get(b.systemId);
      if (!entry) {
        entry = this.buildEcoBuilding3D(b);
        const glow = TIME_LIGHTS[this.currentTimeOfDay].windowGlow;
        entry.windowMats.forEach((m) => (m.emissiveIntensity = glow));
        this.buildingsContainer.add(entry.group);
        this.buildingsMap.set(b.systemId, entry);
      }
      const pos = worldTo3D(b.x, b.y);
      entry.group.position.set(pos.x, 0, pos.z);
      const isSelected = opts.selectedSystemId === b.systemId;
      (entry.selectionRing.material as THREE.MeshBasicMaterial).opacity = isSelected ? 0.85 : 0;
    }
  }

  private syncVillagers(world: VillageWorldState, caseData: CaseRecord, opts: RenderOptions) {
    const personMap = new Map<string, Person>();
    caseData.people.forEach((p) => personMap.set(p.id, p));

    // Remove deleted villagers
    for (const [pid, entry] of this.villagersMap) {
      if (!personMap.has(pid)) {
        this.scene.remove(entry.rig.root);
        this.villagersMap.delete(pid);
      }
    }

    for (const v of world.villagers) {
      const person = personMap.get(v.personId);
      if (!person) continue;

      const appKey = getCharacterAppearanceKey(person);
      let entry = this.villagersMap.get(person.id);

      if (!entry || entry.rig.appearanceKey !== appKey) {
        if (entry) {
          this.scene.remove(entry.rig.root);
        }
        const rig = createCharacter3D(person);
        rig.root.userData = { kind: 'person', id: person.id };
        rig.root.traverse((obj) => {
          obj.userData = { kind: 'person', id: person.id };
        });

        const nameSprite = createTextSprite(() => {}, 340, 56, 2.45, 0.41);
        nameSprite.position.set(0, 2.08, 0);
        nameSprite.renderOrder = 20;
        rig.root.add(nameSprite);

        const speechSprite = createTextSprite(() => {}, 560, 96, 4.0, 0.69);
        speechSprite.position.set(0, 2.66, 0);
        speechSprite.visible = false;
        speechSprite.renderOrder = 30;
        rig.root.add(speechSprite);

        const emoteSprite = createTextSprite(() => {}, 96, 96, 0.62, 0.62);
        emoteSprite.position.set(0.54, 1.82, 0.15);
        emoteSprite.visible = false;
        emoteSprite.renderOrder = 25;
        rig.root.add(emoteSprite);

        this.scene.add(rig.root);
        entry = {
          rig,
          nameSprite,
          speechSprite,
          emoteSprite,
          lastLabelKey: '',
          lastSpeechText: '',
          lastEmote: '',
        };
        this.villagersMap.set(person.id, entry);
      }

      // Position & animate 3D character
      const pos = worldTo3D(v.x, v.y);
      entry.rig.root.position.set(pos.x, 0, pos.z);
      animateCharacter3D(
        entry.rig,
        v,
        person,
        world.time,
        opts.selectedPersonId === person.id,
        world.draggedPersonId === person.id
      );

      // Update nameplate texture only when changed
      const labelKey = `${person.name}|${person.role}|${person.isClient ? '1' : '0'}|${opts.selectedPersonId === person.id ? 's' : ''}`;
      if (entry.lastLabelKey !== labelKey) {
        entry.lastLabelKey = labelKey;
        const isSel = opts.selectedPersonId === person.id;
        updateSpriteCanvas(
          entry.nameSprite,
          (ctx, w, h) => {
            drawCanvasRoundedRect(ctx, 8, 6, w - 16, h - 12, 22);
            ctx.fillStyle = person.isClient
              ? 'rgba(255, 245, 224, 0.96)'
              : 'rgba(255, 253, 247, 0.92)';
            ctx.fill();
            ctx.strokeStyle = isSel ? '#368F4D' : person.isClient ? '#E07A2F' : '#DFCFAF';
            ctx.lineWidth = isSel ? 5 : 3;
            ctx.stroke();

            ctx.font = '800 20px Inter, "Segoe UI", sans-serif';
            ctx.fillStyle = '#3E2F20';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const badge = person.isClient ? '🌿 ' : person.isDeceased ? '✨ ' : '';
            const shortPersonName = person.name.split(/\s+/)[0] || person.name;
            const text = `${badge}${shortPersonName} (${person.role})`;
            ctx.fillText(text.length > 24 ? `${text.slice(0, 23)}…` : text, w / 2, h / 2 + 1);
          },
          340,
          56
        );
      }

      // Speech bubble sprite
      if (opts.showSpeechBubbles && v.speechText && v.speechTimer > 0) {
        entry.speechSprite.visible = true;
        entry.speechSprite.position.y = 2.75 + Math.sin(world.time * 4) * 0.05;
        (entry.speechSprite.material as THREE.SpriteMaterial).opacity = Math.min(1, v.speechTimer * 2);
        if (entry.lastSpeechText !== v.speechText) {
          entry.lastSpeechText = v.speechText;
          const speech = v.speechText;
          updateSpriteCanvas(
            entry.speechSprite,
            (ctx, w, h) => {
              drawCanvasRoundedRect(ctx, 10, 8, w - 20, h - 26, 24);
              ctx.fillStyle = '#FFFDF7';
              ctx.fill();
              ctx.strokeStyle = '#6D543B';
              ctx.lineWidth = 4;
              ctx.stroke();
              // Tail triangle
              ctx.beginPath();
              ctx.moveTo(w / 2 - 12, h - 18);
              ctx.lineTo(w / 2, h - 4);
              ctx.lineTo(w / 2 + 12, h - 18);
              ctx.closePath();
              ctx.fillStyle = '#FFFDF7';
              ctx.fill();
              ctx.stroke();

              const fontSize = speech.length > 34 ? 17 : 20;
              ctx.font = `700 ${fontSize}px Inter, "Segoe UI", sans-serif`;
              ctx.fillStyle = '#3E2F20';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              const shown = speech.length > 46 ? `${speech.slice(0, 45)}…` : speech;
              ctx.fillText(shown, w / 2, (h - 18) / 2 + 3);
            },
            560,
            96
          );
        }
      } else {
        entry.speechSprite.visible = false;
      }

      // Emote sprite
      if (v.emote && v.emoteTimer > 0) {
        entry.emoteSprite.visible = true;
        entry.emoteSprite.position.y = 1.92 + Math.sin(world.time * 8) * 0.08;
        if (entry.lastEmote !== v.emote) {
          entry.lastEmote = v.emote;
          const iconMap: Record<string, string> = {
            heart: '❤️',
            note: '🎵',
            sparkle: '✨',
            lightning: '⚡',
            sweat: '💧',
            dots: '…',
            gift: '🎁',
          };
          const icon = iconMap[v.emote] || '✨';
          updateSpriteCanvas(
            entry.emoteSprite,
            (ctx, w, h) => {
              ctx.beginPath();
              ctx.arc(w / 2, h / 2, 36, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
              ctx.fill();
              ctx.strokeStyle = v.emote === 'lightning' ? '#E04F45' : '#58B970';
              ctx.lineWidth = 5;
              ctx.stroke();
              ctx.font = '44px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(icon, w / 2, h / 2 + 4);
            },
            96,
            96
          );
        }
      } else {
        entry.emoteSprite.visible = false;
      }
    }
  }

  private rebuildRelationshipOverlays(world: VillageWorldState, caseData: CaseRecord, opts: RenderOptions) {
    // Clear previous frame's dynamic lines cleanly
    while (this.overlaysContainer.children.length > 0) {
      const child = this.overlaysContainer.children[0];
      this.overlaysContainer.remove(child);
      if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (!Array.isArray(child.material)) child.material.dispose();
      }
    }

    if (opts.overlayMode === 'none') return;

    const agentMap = new Map(world.villagers.map((v) => [v.personId, v]));

    const addLine3D = (
      points: THREE.Vector3[],
      color: string,
      opacity = 0.72,
      dashed = false
    ) => {
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = dashed
        ? new THREE.LineDashedMaterial({ color, dashSize: 0.35, gapSize: 0.28, transparent: true, opacity })
        : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      const line = new THREE.Line(geo, mat);
      if (dashed) line.computeLineDistances();
      this.overlaysContainer.add(line);
    };

    const makeZigzagPoints = (
      a: { x: number; z: number },
      b: { x: number; z: number },
      y: number,
      amp = 0.22,
      phase = 0
    ): THREE.Vector3[] => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz) || 1;
      const nx = -dz / dist;
      const nz = dx / dist;
      const steps = Math.max(6, Math.floor(dist * 2.2));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const zig =
          i === 0 || i === steps
            ? 0
            : (i % 2 === 0 ? 1 : -1) * amp * (0.85 + Math.sin(phase + i) * 0.25);
        pts.push(new THREE.Vector3(a.x + dx * t + nx * zig, y, a.z + dz * t + nz * zig));
      }
      return pts;
    };

    // 1. Eco-system ground ribbons
    if (opts.showEcoBuildings) {
      const house3D = worldTo3D(HOUSE_X, HOUSE_Y + 45);
      for (const link of caseData.ecoLinks) {
        if (
          opts.overlayMode === 'selected' &&
          opts.selectedSystemId !== link.systemId &&
          !(link.targetType === 'person' && link.personId === opts.selectedPersonId)
        ) {
          continue;
        }
        const b = world.buildings.find((bb) => bb.systemId === link.systemId);
        if (!b) continue;
        const start = worldTo3D(b.doorX, b.doorY);
        let end = house3D;
        if (link.targetType === 'person' && link.personId) {
          const ag = agentMap.get(link.personId);
          if (ag) end = worldTo3D(ag.x, ag.y);
        }
        const meta = ECO_RELATION_META[link.relationType];
        if (link.relationType === 'stressful') {
          addLine3D(makeZigzagPoints(start, end, 0.09, 0.2, world.time * 8), meta.color, 0.72);
        } else {
          addLine3D(
            [new THREE.Vector3(start.x, 0.08, start.z), new THREE.Vector3(end.x, 0.08, end.z)],
            meta.color,
            0.55,
            link.relationType === 'weak'
          );
        }
      }
    }

    // 2. Emotional links between villagers
    for (const link of caseData.emotionalLinks) {
      if (
        opts.overlayMode === 'selected' &&
        opts.selectedPersonId !== link.sourceId &&
        opts.selectedPersonId !== link.targetId
      ) {
        continue;
      }
      const aAg = agentMap.get(link.sourceId);
      const bAg = agentMap.get(link.targetId);
      if (!aAg || !bAg) continue;

      const a = worldTo3D(aAg.x, aAg.y);
      const b = worldTo3D(bAg.x, bAg.y);
      const meta = EMOTIONAL_RELATION_META[link.type];
      const y = 0.11;

      if (link.type === 'conflict') {
        addLine3D(makeZigzagPoints(a, b, y + 0.05, 0.24, world.time * 12), meta.color, 0.88);
      } else if (link.type === 'very-close' || link.type === 'close') {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1;
        const nx = (-dz / dist) * 0.14;
        const nz = (dx / dist) * 0.14;
        const offsets = link.type === 'very-close' ? [-1, 0, 1] : [-0.6, 0.6];
        offsets.forEach((off) => {
          addLine3D(
            [
              new THREE.Vector3(a.x + nx * off, y, a.z + nz * off),
              new THREE.Vector3(b.x + nx * off, y, b.z + nz * off),
            ],
            meta.color,
            0.82
          );
        });
      } else {
        addLine3D(
          [new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z)],
          meta.color,
          0.65,
          link.type === 'distant'
        );
      }
    }
  }

  private getEmoteTexture(emoji: string): THREE.CanvasTexture {
    const cached = this.emoteTexCache.get(emoji);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.font = '44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 32, 36);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.emoteTexCache.set(emoji, tex);
    return tex;
  }

  private syncParticles(world: VillageWorldState) {
    const activeIds = new Set<number>();

    for (const pt of world.particles) {
      activeIds.add(pt.id);
      let obj = this.particlePool.get(pt.id);
      if (!obj) {
        if (pt.kind === 'orb-good' || pt.kind === 'orb-stress' || pt.kind === 'smoke' || pt.kind === 'firefly') {
          obj = new THREE.Mesh(this.particleSphereGeo, this.particleSharedMats[pt.kind]);
        } else {
          const emojiMap: Record<string, string> = {
            heart: '❤️',
            note: '🎵',
            sparkle: '✨',
            lightning: '⚡',
            sweat: '💧',
          };
          const mat = new THREE.SpriteMaterial({
            map: this.getEmoteTexture(emojiMap[pt.kind] || '✨'),
            transparent: true,
            depthTest: false,
          });
          obj = new THREE.Sprite(mat);
          obj.scale.set(0.68, 0.68, 1);
        }
        this.particlesContainer.add(obj);
        this.particlePool.set(pt.id, obj);
      }

      const pos = worldTo3D(pt.x, pt.y);
      const tNorm = Math.min(1, pt.life / pt.maxLife);
      let py = 1.6 + tNorm * 1.4;
      if (pt.kind === 'orb-good' || pt.kind === 'orb-stress') {
        // Parabolic glowing energy arc!
        py = 0.6 + Math.sin(tNorm * Math.PI) * 2.4;
      } else if (pt.kind === 'smoke') {
        py = 3.2 + tNorm * 2.1;
        const s = 0.8 + tNorm * 1.4;
        obj.scale.setScalar(s);
      } else if (pt.kind === 'firefly') {
        py = 0.7 + Math.sin(world.time * 3 + pt.id) * 0.45;
      }

      obj.position.set(pos.x, py, pos.z);
    }

    // Cleanup expired particles
    for (const [id, obj] of this.particlePool) {
      if (!activeIds.has(id)) {
        this.particlesContainer.remove(obj);
        if (obj instanceof THREE.Sprite) {
          (obj.material as THREE.SpriteMaterial).dispose();
        }
        this.particlePool.delete(id);
      }
    }
  }

  public render(world: VillageWorldState, caseData: CaseRecord, opts: RenderOptions) {
    if (this.disposed) return;

    this.buildDecor3D(world);
    this.applyTimeOfDay(opts.timeOfDay);
    this.redrawGroundTexture(world, caseData, opts);
    this.syncBuildings(world, opts);
    this.syncVillagers(world, caseData, opts);
    this.rebuildRelationshipOverlays(world, caseData, opts);
    this.syncParticles(world);

    // Gentle shoreline pulse & swaying trees
    const foamScale = 1 + Math.sin(world.time * 2.0) * 0.009;
    this.foamMesh.scale.set(foamScale, foamScale, 1);

    for (const tr of this.treesList) {
      tr.group.rotation.z = Math.sin(world.time * 1.7 + tr.swayOffset) * 0.032;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  public resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(320, parent.clientWidth);
    const h = Math.max(240, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public setCameraPreset(preset: CameraPreset) {
    if (preset === 'default') {
      this.camera.position.set(0, 23.5, 29.5);
      this.controls.target.set(0, 0.2, 0.4);
    } else if (preset === 'top') {
      this.camera.position.set(0, 36, 9.5);
      this.controls.target.set(0, 0, 0.4);
    } else if (preset === 'closeup') {
      this.camera.position.set(0, 10.5, 14.5);
      this.controls.target.set(0, 1.0, 2.2);
    } else if (preset === 'side') {
      this.camera.position.set(24, 17.5, 20.5);
      this.controls.target.set(0, 0.5, 0.6);
    }
    this.controls.update();
  }

  public setOrbitEnabled(enabled: boolean) {
    this.controls.enabled = enabled;
  }

  private getNDC(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  public hitTest(clientX: number, clientY: number): { kind: 'person' | 'ecoSystem'; id: string } | null {
    const ndc = this.getNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);

    const targets: THREE.Object3D[] = [];
    this.villagersMap.forEach((v) => targets.push(v.rig.root));
    if (this.buildingsContainer.visible) {
      targets.push(this.buildingsContainer);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur.userData?.kind === 'person' || cur.userData?.kind === 'ecoSystem') {
          return { kind: cur.userData.kind, id: cur.userData.id };
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  public projectToWorldCoords(clientX: number, clientY: number): { wx: number; wy: number } | null {
    const ndc = this.getNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, pt)) {
      return threeToWorld(pt.x, pt.z);
    }
    return null;
  }

  public dispose() {
    this.disposed = true;
    this.controls.dispose();
    this.renderer.dispose();
  }
}
