// Wurst Game — Three.js 3D Renderer
// Oktoberfest grill table, procedural meadow, and animated tavern patrons.

import * as THREE from '../vendor/three/three.module.min.js';
import { WATER, GRILL, WALL, BUTTER, RAW, COOKED, BURNT, DIR_DX, DIR_DY, isSausageBurnt, mulberry32, tileAt } from './engine.js';

const MEADOW_Y = -1.12;

export const THEMES = {
  cove: {
    id: 'cove',
    name: 'Munich Meadow',
    sky: 0x8dd5f4,
    fog: 0xbde3c3,
    grass: 0x608d36,
    clover: 0x365e27,
    dapple: 0xa5b95a,
    steel: 0xdce8ee,
    steelAlt: 0xcbd8dd,
    ambient: 0xfff5e6,
    ambientInt: 0.72,
    sun: 0xfff4d6,
    sunInt: 1.38,
    clouds: true,
    cloudColor: 0xfffaf0,
    lanterns: false,
  },
  biergarten: {
    id: 'biergarten',
    name: 'Biergarten Dusk',
    sky: 0x263858,
    fog: 0x394361,
    grass: 0x285840,
    clover: 0x163e32,
    dapple: 0x54724b,
    steel: 0xbd947f,
    steelAlt: 0xa58071,
    ambient: 0x9ab4fa,
    ambientInt: 0.56,
    sun: 0xffb36b,
    sunInt: 0.92,
    clouds: false,
    cloudColor: 0x8096bc,
    lanterns: true,
  },
  frost: {
    id: 'frost',
    name: 'Alpine Frost',
    sky: 0xbbd8fa,
    fog: 0xd9e8f3,
    grass: 0x7c9d91,
    clover: 0x4a7468,
    dapple: 0xf4f8ff,
    steel: 0xe5eef8,
    steelAlt: 0xc5d5e4,
    ambient: 0xe6edff,
    ambientInt: 0.82,
    sun: 0xe8f4ff,
    sunInt: 1.25,
    clouds: true,
    cloudColor: 0xf9faff,
    lanterns: false,
  },
};

export const THEME_ORDER = ['cove', 'biergarten', 'frost'];

function makeSteelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const random = mulberry32('wurst-brushed-steel');
  const reflection = ctx.createLinearGradient(0, 0, 0, 256);
  reflection.addColorStop(0, '#aebac1');
  reflection.addColorStop(0.28, '#e6e9eb');
  reflection.addColorStop(0.38, '#fcfdfe');
  reflection.addColorStop(0.62, '#cbd1d5');
  reflection.addColorStop(1, '#9faeb7');
  ctx.fillStyle = reflection;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = random() * 0.18;
    ctx.fillStyle = random() < 0.5 ? '#fff' : '#253542';
    ctx.fillRect(random() * 256 - 60, random() * 256, 15 + random() * 150, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeSteelEnvironment() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, '#deeaf7');
  sky.addColorStop(0.43, '#f9f3df');
  sky.addColorStop(0.51, '#8596a2');
  sky.addColorStop(0.60, '#3b4a50');
  sky.addColorStop(1, '#59604d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(14, 13, 36, 8);
  ctx.fillRect(78, 28, 26, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

function block(group, geometry, material, x, y, z, width, height, depth, tilt = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.rotation.z = tilt;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

const SAUSAGE_PALETTES = {
  1: { // Little Weenie / Cocktail Smokie: warm rosy-coral -> glazed mahogany
    rawBase: '#df7666',
    rawLight: 'rgba(255, 224, 210, 0.38)',
    rawDark: 'rgba(155, 58, 44, 0.28)',
    herbs: null,
    cookedEdge: '#b84b1e',
    cookedMid: '#9d3b15',
    stripe: '#421606',
  },
  2: { // Chubby Classic Bratwurst: creamy herb-flecked -> golden amber
    rawBase: '#e8b39a',
    rawLight: 'rgba(255, 240, 228, 0.42)',
    rawDark: 'rgba(176, 118, 92, 0.24)',
    herbs: 'rgba(62, 92, 54, 0.48)',
    cookedEdge: '#ce7c2e',
    cookedMid: '#b6611e',
    stripe: '#4d2209',
  },
  3: { // Skinny Footlong Hot Dog: bright ballpark coral-red -> smoky charred red
    rawBase: '#e26752',
    rawLight: 'rgba(255, 206, 194, 0.30)',
    rawDark: 'rgba(165, 52, 38, 0.22)',
    herbs: null,
    cookedEdge: '#be421c',
    cookedMid: '#a53114',
    stripe: '#3f1306',
  },
};

function makeSausageTexture(cookState, variant = 2) {
  const pal = SAUSAGE_PALETTES[variant] || SAUSAGE_PALETTES[2];
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (cookState === RAW) {
    ctx.fillStyle = pal.rawBase;
    ctx.fillRect(0, 0, 128, 128);
    // Subtle natural sausage casing flecks
    ctx.fillStyle = pal.rawLight;
    for (let i = 0; i < 36; i++) {
      const x = (i * 37) % 128;
      const y = (i * 53) % 128;
      ctx.fillRect(x, y, 4, 3);
    }
    ctx.fillStyle = pal.rawDark;
    for (let i = 0; i < 24; i++) {
      const x = (i * 47 + 19) % 128;
      const y = (i * 29 + 11) % 128;
      ctx.fillRect(x, y, 3, 3);
    }
    if (pal.herbs) {
      ctx.fillStyle = pal.herbs;
      for (let i = 0; i < 22; i++) {
        const x = (i * 59 + 7) % 124;
        const y = (i * 43 + 13) % 124;
        ctx.fillRect(x, y, 3, 2);
      }
    }
  } else if (cookState === COOKED) {
    // Rich seared skin
    const grad = ctx.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, pal.cookedEdge);
    grad.addColorStop(0.5, pal.cookedMid);
    grad.addColorStop(1, pal.cookedEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // The grill marks taper out along the sides of each face.
    ctx.fillStyle = pal.stripe;
    for (let i = 0; i < variant * 2; i++) {
      const y = 12 + i * 104 / (variant * 2);
      ctx.beginPath();
      ctx.roundRect(12 + i % 2 * 5, y, 99 - i % 3 * 6, 6, 3);
      ctx.fill();
    }
  } else {
    // Charred burnt charcoal black
    ctx.fillStyle = '#221d1c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#0e0b0a';
    for (let y = 10; y < 128; y += 22) {
      ctx.fillRect(0, y, 128, 7);
    }
    ctx.fillStyle = 'rgba(255, 92, 36, 0.22)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i * 41) % 120, (i * 67) % 120, 6, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class WurstRenderer {
  constructor(canvas, initialTheme = 'cove') {
    this.canvas = canvas;
    this.themeId = THEMES[initialTheme] ? initialTheme : 'cove';
    this.theme = THEMES[this.themeId];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.sky);
    this.scene.fog = new THREE.FogExp2(this.theme.fog, 0.022);

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Camera orbit state
    this.defaultYaw = 0.34;
    this.defaultPitch = 0.76;
    this.targetYaw = this.defaultYaw;
    this.currentYaw = this.defaultYaw;
    this.boardCenter = new THREE.Vector3(0, 0, 0);
    this.cameraBounds = null;
    this.cameraPitch = this.defaultPitch;
    this.targetPitch = this.defaultPitch;
    this.cameraFocus = new THREE.Vector3(0, 0.4, 0);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Shared burnt material + distinct raw/cooked materials per sausage variety (1=Weenie, 2=Chubby Brat, 3=Skinny Footlong)
    const burntMat = new THREE.MeshStandardMaterial({
      map: makeSausageTexture(BURNT, 2),
      roughness: 0.88,
      metalness: 0.05,
    });
    this.sausageMatsByLen = {};
    for (const len of [1, 2, 3]) {
      this.sausageMatsByLen[len] = {
        [RAW]: new THREE.MeshStandardMaterial({
          map: makeSausageTexture(RAW, len),
          roughness: len === 3 ? 0.36 : 0.48,
          metalness: 0.04,
        }),
        [COOKED]: new THREE.MeshStandardMaterial({
          map: makeSausageTexture(COOKED, len),
          roughness: len === 3 ? 0.28 : 0.36,
          metalness: 0.08,
        }),
        [BURNT]: burntMat,
      };
    }
    this.sausageMats = this.sausageMatsByLen[2];

    // Groups
    this.worldGroup = new THREE.Group();
    this.boardGroup = new THREE.Group();
    this.cloudGroup = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.particleGeometry = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this.worldGroup.add(this.boardGroup);
    this.scene.add(this.worldGroup);
    this.scene.add(this.cloudGroup);
    this.scene.add(this.particleGroup);

    // State refs
    this.chefGroup = null;
    this.chefHat = null;
    this.chefFork = null;
    this.sausageMeshes = new Map();
    this.grillGlows = [];
    this.patrons = [];
    this.particles = [];
    this.animations = [];
    this.currentState = null;

    this._setupLights();
    this.steelTexture = makeSteelTexture();
    this.steelEnvironment = makeSteelEnvironment();
    this._setupMeadow();
    this._setupClouds();
    this._setupChef();

    this._clock = new THREE.Clock();
    this._rafId = null;
    this._running = false;
    this._lastSmokeAt = 0;

    this.resize();
    this.start();
  }

  _setupLights() {
    this.ambientLight = new THREE.AmbientLight(this.theme.ambient, this.theme.ambientInt);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xe0efff, 0x667647, 0.52);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(this.theme.sun, this.theme.sunInt);
    this.sunLight.position.set(9, 16, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 45;
    const d = 9;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  _setupMeadow() {
    const geometry = new THREE.PlaneGeometry(180, 180);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({ color: this.theme.grass, roughness: 1 });
    this.meadowColors = {
      clover: { value: new THREE.Color(this.theme.clover) },
      dapple: { value: new THREE.Color(this.theme.dapple) },
      snow: { value: Number(this.themeId === 'frost') },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.meadowColors);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 meadowPosition;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nmeadowPosition = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 meadowPosition;
          uniform vec3 clover;
          uniform vec3 dapple;
          uniform float snow;
          float meadowHash(vec2 p) {
            vec3 q = fract(vec3(p.xyx) * 0.1031);
            q += dot(q, q.yzx + 33.33);
            return fract((q.x + q.y) * q.z);
          }
          float meadowNoise(vec2 p) {
            vec2 cell = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(meadowHash(cell), meadowHash(cell + vec2(1, 0)), f.x),
              mix(meadowHash(cell + vec2(0, 1)), meadowHash(cell + vec2(1, 1)), f.x), f.y);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 p = meadowPosition;
          float patches = meadowNoise(p * 0.42) * 0.72 + meadowNoise(p * 2.4) * 0.28;
          float stripes = sin(dot(p, vec2(1.55, 0.85)));
          float sunlight = meadowNoise(p * 0.17 + 12.0) * 0.6 + meadowNoise(p * 0.93) * 0.4;
          float grain = meadowNoise(p * vec2(34.0, 48.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, clover, smoothstep(0.37, 0.76, patches) * 0.78);
          float sunPatches = smoothstep(0.33, 0.74, sunlight) * (0.68 + 0.14 * grain);
          float snowDrifts = smoothstep(0.40, 0.57, sunlight + 0.07 * grain);
          diffuseColor.rgb = mix(diffuseColor.rgb, dapple, mix(sunPatches, snowDrifts, snow));
          diffuseColor.rgb *= 0.91 + 0.07 * stripes + 0.17 * grain;
        `);
    };
    this.meadow = new THREE.Mesh(geometry, material);
    this.meadow.position.y = MEADOW_Y;
    this.meadow.receiveShadow = true;
    this.scene.add(this.meadow);
  }

  _decorateMeadow(state, { box, facets, cylinder }, tiles) {
    const random = mulberry32('wurst-meadow');
    const stems = [];
    const petals = [];
    const petalColors = [];
    const centers = [];
    const matrix = new THREE.Object3D();
    const put = (entries, x, y, z, width, height, depth, tilt, yaw) => {
      matrix.position.set(x, y, z);
      matrix.scale.set(width, height, depth);
      matrix.rotation.set(0, yaw, tilt);
      matrix.updateMatrix();
      entries.push(matrix.matrix.clone());
    };
    const frost = this.themeId === 'frost';
    const daisy = new THREE.Color(0xfff5dc);
    const buttercup = new THREE.Color(0xffd64d);
    const spread = Math.max(state.width, state.height);
    for (let i = 0; i < 480; i++) {
      const x = (random() - 0.5) * (spread + 23);
      const z = (random() - 0.5) * (spread + 23);
      if (tiles.some(([tx, tz]) => Math.abs(tx - x) < 0.72 && Math.abs(tz - z) < 0.72)) continue;
      const h = 0.11 + random() * 0.16;
      const angle = random() * Math.PI;
      for (let blade = -1; blade <= 1; blade++) {
        put(stems, x + blade * 0.055, MEADOW_Y + h * 0.34, z, 0.033, h, 0.024, -blade * 0.46, angle);
      }
      if (random() > (frost ? 0.18 : 0.48)) continue;
      const blossom = !frost && i % 3 === 0 ? buttercup : daisy;
      put(centers, x, MEADOW_Y + h, z, 0.074, 0.055, 0.074, 0, angle);
      for (let p = 0; p < 4; p++) {
        const a = angle + p * Math.PI / 2;
        put(petals, x + 0.068 * Math.cos(a), MEADOW_Y + h, z + 0.068 * Math.sin(a),
          0.11, 0.046, 0.067, 0, -a);
        petalColors.push(blossom);
      }
    }
    for (const [instances, geometry, color] of [
      [stems, box, frost ? 0x8eaea0 : this.theme.clover],
      [petals, facets, 0xffffff],
      [centers, facets, frost ? 0xd7e9f6 : 0xffcd36],
    ]) {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.92 }), instances.length);
      instances.forEach((entry, i) => mesh.setMatrixAt(i, entry));
      if (instances === petals) petalColors.forEach((color, i) => mesh.setColorAt(i, color));
      mesh.receiveShadow = true;
      this.boardGroup.add(mesh);
    }

    if (!this.theme.lanterns) return;
    const bronze = new THREE.MeshStandardMaterial({ color: 0x473122, roughness: 0.45, metalness: 0.56 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xfdbd58, emissive: 0xff9c2b, emissiveIntensity: 2.2 });
    const west = Math.min(...tiles.map(([x]) => x)) - 0.87;
    const east = Math.max(...tiles.map(([x]) => x)) + 0.87;
    const north = Math.min(...tiles.map(([, z]) => z)) - 0.87;
    const south = Math.max(...tiles.map(([, z]) => z)) + 0.87;
    for (const [lx, lz] of [[west, north + 0.8], [east - 0.8, north], [west + 0.8, south], [east, south - 0.8]]) {
      block(this.boardGroup, box, bronze, lx, MEADOW_Y + 0.26, lz, 0.09, 0.52, 0.09);
      block(this.boardGroup, box, glass, lx, MEADOW_Y + 0.64, lz, 0.23, 0.25, 0.23);
      for (const dx of [-0.12, 0.12]) {
        for (const dz of [-0.12, 0.12]) {
          block(this.boardGroup, box, bronze, lx + dx, MEADOW_Y + 0.64, lz + dz, 0.032, 0.30, 0.032);
        }
      }
      for (const y of [0.50, 0.78]) {
        block(this.boardGroup, cylinder, bronze, lx, MEADOW_Y + y, lz, 0.37, 0.09, 0.37);
      }
      const light = new THREE.PointLight(0xffa442, 6, 4.2);
      light.position.set(lx, MEADOW_Y + 0.79, lz);
      this.boardGroup.add(light);
    }
  }

  _setupClouds() {
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: this.theme.cloudColor,
      roughness: 0.9,
      metalness: 0.0,
    });
    const puffGeo = new THREE.IcosahedronGeometry(0.65, 1);
    const positions = [
      [-17, 8.5, -18, 3.4],
      [14, 9.2, -22, 2.9],
      [-21, 8.8, 9, 2.6],
      [21, 9.2, 12, 3.3],
      [0, 11, -26, 3.7],
    ];
    this.clouds = [];
    for (const [x, y, z, s] of positions) {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(puffGeo, this.cloudMat);
      b1.scale.set(s * 1.45, s * 0.46, s * 0.92);
      const b2 = new THREE.Mesh(puffGeo, this.cloudMat);
      b2.scale.set(s * 0.9, s * 0.85, s * 0.8);
      b2.position.set(s * 0.4, s * 0.25, 0.1);
      const b3 = new THREE.Mesh(puffGeo, this.cloudMat);
      b3.scale.set(s * 0.8, s * 0.65, s * 0.75);
      b3.position.set(-s * 0.5, s * 0.15, -0.1);
      g.add(b1, b2, b3);
      g.position.set(x, y, z);
      g.userData = { baseX: x, speed: 0.25 + Math.random() * 0.2, phase: Math.random() * Math.PI * 2 };
      this.cloudGroup.add(g);
      this.clouds.push(g);
    }
    this.cloudGroup.visible = this.theme.clouds;
  }

  _setupChef() {
    const chef = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x304258, roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcfa8, roughness: 0.6 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xf08c7d, roughness: 0.55 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x0074c8, roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xdce4ec, roughness: 0.22, metalness: 0.82 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e4226, roughness: 0.75 });

    // Chunky boots/legs
    const legGeo = new THREE.BoxGeometry(0.18, 0.24, 0.22);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.14, 0.12, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.14, 0.12, 0);
    legR.castShadow = true;
    chef.add(legL, legR);

    // Apron torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.42), bodyMat);
    torso.position.set(0, 0.48, 0);
    torso.castShadow = true;
    chef.add(torso);

    // Bavarian blue neckerchief with ivory lozenges
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.45), scarfMat);
    scarf.position.set(0, 0.72, 0);
    chef.add(scarf);
    const diamond = new THREE.BoxGeometry(0.052, 0.052, 0.052);
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const lozenge = new THREE.Mesh(diamond, whiteMat);
        lozenge.position.set(i * 0.10, 0.721, side * 0.221);
        lozenge.rotation.z = Math.PI / 4;
        chef.add(lozenge);
      }
      for (let i = -1; i <= 1; i++) {
        const lozenge = new THREE.Mesh(diamond, whiteMat);
        lozenge.position.set(side * 0.273, 0.721, i * 0.108);
        lozenge.rotation.x = Math.PI / 4;
        chef.add(lozenge);
      }
    }

    // Blocky head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.42), skinMat);
    head.position.set(0, 0.96, 0);
    head.castShadow = true;
    chef.add(head);

    // Rosy nose (facing -Z = North in local chef space!)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), noseMat);
    nose.position.set(0, 0.94, -0.24);
    chef.add(nose);

    // Expressive googly square eyes
    const eyeGeo = new THREE.BoxGeometry(0.11, 0.11, 0.04);
    const pupilGeo = new THREE.BoxGeometry(0.055, 0.055, 0.05);
    const eyeL = new THREE.Mesh(eyeGeo, whiteMat);
    eyeL.position.set(-0.11, 1.02, -0.215);
    const eyeR = new THREE.Mesh(eyeGeo, whiteMat);
    eyeR.position.set(0.11, 1.02, -0.215);
    const pupL = new THREE.Mesh(pupilGeo, darkMat);
    pupL.position.set(-0.1, 1.02, -0.225);
    const pupR = new THREE.Mesh(pupilGeo, darkMat);
    pupR.position.set(0.12, 1.02, -0.225);
    chef.add(eyeL, eyeR, pupL, pupR);

    // Quirky handlebar mustache
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), darkMat);
    stache.position.set(0, 0.86, -0.22);
    chef.add(stache);

    // Silly oversized puffy chef's toque hat!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 1.16, 0);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.44), whiteMat);
    band.position.y = 0.09;
    band.castShadow = true;
    const puff1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.52), whiteMat);
    puff1.position.set(0, 0.34, 0);
    puff1.castShadow = true;
    const puff2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.36), whiteMat);
    puff2.position.set(-0.14, 0.48, -0.05);
    const puff3 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.34), whiteMat);
    puff3.position.set(0.15, 0.5, 0.06);
    hatGroup.add(band, puff1, puff2, puff3);
    chef.add(hatGroup);
    this.chefHat = hatGroup;

    // Gleaming 2-pronged steel BBQ fork extending forward (-Z) into the fork tile!
    const forkGroup = new THREE.Group();
    forkGroup.position.set(0, 0.44, -0.18);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.44), woodMat);
    handle.position.set(0, 0, -0.22);
    handle.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.48), steelMat);
    shaft.position.set(0, 0, -0.64);
    shaft.castShadow = true;
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), steelMat);
    crossbar.position.set(0, 0, -0.88);
    const prongL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.34), steelMat);
    prongL.position.set(-0.11, 0, -1.04);
    prongL.castShadow = true;
    const prongR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.34), steelMat);
    prongR.position.set(0.11, 0, -1.04);
    prongR.castShadow = true;

    forkGroup.add(handle, shaft, crossbar, prongL, prongR);
    chef.add(forkGroup);
    this.chefFork = forkGroup;

    this.chefGroup = chef;
    this.worldGroup.add(chef);
  }

  _dirToAngle(dir) {
    // Local chef faces -Z (North = 0).
    // Rotating around Y by -PI/2 faces +X (East = 1).
    return -dir * (Math.PI / 2);
  }

  _gridToWorld(gx, gy) {
    return new THREE.Vector3(gx - this.boardCenter.x, 0, gy - this.boardCenter.z);
  }

  setTheme(themeId) {
    if (!THEMES[themeId]) return;
    this.themeId = themeId;
    this.theme = THEMES[themeId];
    this.scene.background.setHex(this.theme.sky);
    this.scene.fog.color.setHex(this.theme.fog);
    this.meadow.material.color.setHex(this.theme.grass);
    this.meadowColors.clover.value.setHex(this.theme.clover);
    this.meadowColors.dapple.value.setHex(this.theme.dapple);
    this.meadowColors.snow.value = Number(this.themeId === 'frost');
    this.ambientLight.color.setHex(this.theme.ambient);
    this.ambientLight.intensity = this.theme.ambientInt;
    this.sunLight.color.setHex(this.theme.sun);
    this.sunLight.intensity = this.theme.sunInt;
    this.cloudMat.color.setHex(this.theme.cloudColor);
    this.cloudGroup.visible = this.theme.clouds;

    if (this.currentState) {
      this._buildBoard(this.currentState);
    }
  }

  rotateCamera(delta) {
    const snapped = Math.round((this.defaultYaw - this.targetYaw) / (Math.PI / 2));
    this.targetYaw = this.defaultYaw - (snapped + delta) * (Math.PI / 2);
    this.targetPitch = this.defaultPitch;
    if (this.reducedMotion.matches) {
      this.currentYaw = this.targetYaw;
      this.cameraPitch = this.targetPitch;
      this._positionCamera();
    }
  }

  orbitCamera(dx, dy, dt = 1 / 60) {
    this.targetYaw -= dx * 2.4 * dt;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 1.45 * dt, 0.45, 1.28);
    if (this.reducedMotion.matches) {
      this.currentYaw = this.targetYaw;
      this.cameraPitch = this.targetPitch;
      this._positionCamera();
    }
  }

  resetCamera() {
    const snapped = Math.round((this.defaultYaw - this.targetYaw) / (Math.PI / 2));
    this.targetYaw = this.defaultYaw - snapped * (Math.PI / 2);
    this.targetPitch = this.defaultPitch;
    if (this.reducedMotion.matches) {
      this.currentYaw = this.targetYaw;
      this.cameraPitch = this.targetPitch;
      this._positionCamera();
    }
  }

  getCameraAngleIndex() {
    const quarterTurns = Math.round(-this.currentYaw / (Math.PI / 2));
    return THREE.MathUtils.euclideanModulo(quarterTurns, 4);
  }

  screenDirToWorldDir(screenDir) {
    const base = { up: 0, right: 1, down: 2, left: 3 }[screenDir];
    if (base === undefined) return 0;
    return (base + this.getCameraAngleIndex()) % 4;
  }

  loadLevel(state) {
    this.currentState = state;
    this.animations = [];
    this.boardCenter.set((state.width - 1) / 2, 0, (state.height - 1) / 2);
    this._fitDeckBounds(state);
    this._positionCamera();

    this._buildBoard(state);
    this._rebuildSausages(state);
    this._snapChef(state.player);
  }

  _fitDeckBounds({ grid, width, height, sausages = [] }) {
    let minX = width;
    let maxX = -1;
    let minZ = height;
    let maxZ = -1;
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        if (grid[z][x] === WATER) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
    }

    // Measure the deck before allowing for the fork and any overhanging links.
    const halfWidth = (maxX - minX + 1) / 2;
    const halfDepth = (maxZ - minZ + 1) / 2;
    this.cameraFocus.x = (maxX + minX) / 2 - this.boardCenter.x;
    this.cameraFocus.z = (maxZ + minZ) / 2 - this.boardCenter.z;
    const overhangX = Math.max(1, ...sausages.filter((s) => s.orient === 'H').map((s) => s.segments.length - 1));
    const overhangZ = Math.max(1, ...sausages.filter((s) => s.orient === 'V').map((s) => s.segments.length - 1));
    // A fork or sausage extends along one grid axis at a time.
    this.cameraBounds = [
      { x: halfWidth + overhangX, z: halfDepth, bottom: MEADOW_Y, top: 0.65 },
      { x: halfWidth, z: halfDepth + overhangZ, bottom: MEADOW_Y, top: 0.65 },
      { x: halfWidth, z: halfDepth, bottom: 0.65, top: 2.05 },
    ];
  }

  _createPatron(x, y, parts, mats) {
    const { box, cylinder, facets, mugHandle } = parts;
    const maid = (x + y) % 2 === 1;
    const phase = (x * 7 + y * 13) * 0.57;
    const root = new THREE.Group();
    const rig = new THREE.Group();
    root.add(rig);
    root.rotation.y = 0.16 + 0.07 * Math.sin(phase);
    rig.scale.set(0.84, 1, 0.84);

    const bit = (material, px, py, pz, w, h, d, tilt = 0, geometry = box) =>
      block(rig, geometry, material, px, py, pz, w, h, d, tilt);
    for (const side of [-1, 1]) {
      bit(mats.boot, side * 0.125, 0.145, 0.05, 0.145, 0.12, 0.245);
      bit(mats.shirt, side * 0.125, 0.24, 0, 0.105, 0.12, 0.14);
    }

    if (maid) {
      const dress = (x * 7 + y * 13) % 4 === 1 ? mats.blue : mats.crimson;
      bit(dress, 0, 0.37, 0, 0.54, 0.35, 0.48, 0, parts.skirt);
      bit(mats.shirt, 0, 0.377, 0.222, 0.27, 0.26, 0.06, 0.10);
      bit(dress, 0, 0.62, 0, 0.37, 0.30, 0.315);
      bit(mats.shirt, 0, 0.71, 0.17, 0.20, 0.13, 0.044);
      bit(mats.band, 0, 0.52, 0.16, 0.34, 0.042, 0.045);
      for (const side of [-1, 1]) {
        bit(mats.shirt, side * 0.247, 0.70, 0.015, 0.167, 0.19, 0.18, side * 0.38, facets);
        bit(mats.skin, side * 0.304, 0.777, 0.125, 0.103, 0.172, 0.12, side * 0.25);
      }
    } else {
      for (const side of [-1, 1]) {
        bit(mats.leather, side * 0.125, 0.365, 0, 0.196, 0.205, 0.255);
        bit(mats.shirt, side * 0.244, 0.62, 0, 0.15, 0.25, 0.18, side * 0.25);
      }
      bit(mats.shirt, 0, 0.595, 0, 0.42, 0.35, 0.35);
      bit(mats.leather, 0, 0.45, 0.014, 0.44, 0.15, 0.35);
      for (const side of [-1, 1]) {
        bit(mats.leather, side * 0.118, 0.614, 0.184, 0.065, 0.275, 0.038, side * 0.09);
        bit(mats.band, side * 0.118, 0.54, 0.209, 0.038, 0.038, 0.021);
      }
      bit(mats.leather, 0, 0.618, 0.19, 0.25, 0.048, 0.039);
      bit(mats.skin, -0.269, 0.51, 0.082, 0.115, 0.13, 0.122);
      bit(mats.skin, 0.29, 0.754, 0.126, 0.117, 0.185, 0.12, 0.24);
    }

    const faceY = maid ? 0.935 : 0.978;
    bit(mats.skin, 0, faceY, 0.013, 0.388, 0.325, 0.322);
    for (const side of [-1, 1]) {
      bit(mats.rose, side * 0.136, faceY - 0.048, 0.178, 0.072, 0.059, 0.035, 0, facets);
      bit(mats.foam, side * 0.086, faceY + 0.045, 0.178, 0.094, 0.067, 0.026, side * (maid ? 0.13 : -0.17));
      bit(mats.boot, side * 0.077 + (maid ? 0.007 : -0.014), faceY + 0.045, 0.197, 0.038, 0.047, 0.014);
    }
    bit(mats.skin, 0, faceY - 0.012, 0.187, 0.079, 0.073, 0.087, 0, facets);
    bit(mats.mouth, 0.014, faceY - 0.098, 0.178, 0.133, 0.047, 0.025, maid ? 0.1 : -0.13);
    bit(mats.foam, 0.018, faceY - 0.089, 0.194, 0.083, 0.018, 0.013, maid ? 0.1 : -0.13);
    if (maid) {
      bit(mats.hair, 0, 1.084, -0.023, 0.405, 0.155, 0.37, -0.11, facets);
      bit(mats.hair, -0.081, 1.048, 0.151, 0.217, 0.099, 0.071, 0.28, facets);
      for (const side of [-1, 1]) {
        for (let braid = 0; braid < 3; braid++) {
          bit(braid === 1 ? mats.band : mats.hair, side * (0.201 + braid * 0.014), 0.96 - braid * 0.046,
            -0.005 + braid * 0.028, 0.144, 0.116, 0.152, side * 0.34, facets);
        }
        bit(mats.blue, side * 0.222, 0.839, 0.089, 0.096, 0.057, 0.086, side * 0.24);
      }
    } else {
      bit(mats.leather, -0.056, 0.914, 0.203, 0.118, 0.034, 0.026, 0.14);
      bit(mats.leather, 0.066, 0.906, 0.203, 0.120, 0.034, 0.026, -0.19);
      bit(mats.felt, 0.01, 1.144, 0.012, 0.58, 0.064, 0.445, -0.22, cylinder);
      bit(mats.felt, 0.024, 1.25, -0.01, 0.391, 0.22, 0.345, -0.22, parts.hat);
      bit(mats.leather, 0.01, 1.18, 0, 0.438, 0.048, 0.36, -0.22, cylinder);
      bit(mats.band, 0.207, 1.313, -0.025, 0.071, 0.276, 0.066, -0.49, facets);
    }

    const steins = [];
    for (const side of maid ? [-1, 1] : [1]) {
      const stein = new THREE.Group();
      stein.position.set(side * 0.32, maid ? 0.895 : 0.864, 0.25);
      rig.add(stein);
      steins.push(stein);
      const mugBit = (material, px, py, pz, w, h, d, geometry = box) =>
        block(stein, geometry, material, px, py, pz, w, h, d);
      mugBit(mats.beer, 0, 0, 0, 0.192, 0.264, 0.19, cylinder);
      mugBit(mats.glass, 0, -0.11, 0, 0.202, 0.052, 0.202, cylinder);
      mugBit(mats.glass, 0, 0.074, 0.088, 0.026, 0.18, 0.017);
      mugBit(mats.glass, -side * 0.095, -0.025, -0.023, 0.13, 0.171, 0.12, mugHandle);
      mugBit(mats.foam, 0, 0.141, 0, 0.216, 0.083, 0.205, cylinder);
      mugBit(mats.foam, -side * 0.038, 0.181, 0.005, 0.132, 0.097, 0.126, facets);
      mugBit(mats.foam, side * 0.058, 0.109, 0.078, 0.086, 0.112, 0.078, facets);
    }

    const soleHeight = 0.145 - 0.12 / 2;
    for (const part of rig.children) part.position.y -= soleHeight;
    this.patrons.push({
      x, y, rig, steins, maid, phase,
      headHeight: (maid ? 1.17 : 1.46) - soleHeight,
      bumpStarted: -Infinity,
    });
    return root;
  }

  _buildBoard(state) {
    // Dispose shared resources once, including meshes nested inside patrons.
    const geometries = new Set();
    const materials = new Set();
    this.boardGroup.traverse((object) => {
      if (!object.isMesh) return;
      geometries.add(object.geometry);
      materials.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.boardGroup.clear();
    this.grillGlows = [];
    this.patrons = [];

    const steel = (color, envMapIntensity = 0.82) => new THREE.MeshStandardMaterial({
      color, map: this.steelTexture, envMap: this.steelEnvironment, envMapIntensity,
      metalness: 0.62, roughness: 0.30,
    });
    const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const floor = [steel(this.theme.steel), steel(this.theme.steelAlt)];
    const rail = steel(this.theme.steel, 1.16);
    const skirt = steel(this.theme.steelAlt, 0.35);
    const seam = matte(0x495660);
    const iron = new THREE.MeshStandardMaterial({ color: 0x2b2928, roughness: 0.5, metalness: 0.43 });
    const charcoal = matte(0x4b2c21);
    const butter = new THREE.MeshStandardMaterial({
      color: 0xffdf4d, emissive: 0x654708, emissiveIntensity: 0.26,
      roughness: 0.18, metalness: 0.08,
    });
    const butterSheen = new THREE.MeshStandardMaterial({
      color: 0xffd33d, emissive: 0x6a3700, emissiveIntensity: 0.19,
      roughness: 0.16, metalness: 0.23, transparent: true, opacity: 0.78,
    });
    const parts = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
      facets: new THREE.IcosahedronGeometry(0.59, 0),
      skirt: new THREE.CylinderGeometry(0.32, 0.53, 1, 8),
      hat: new THREE.CylinderGeometry(0.36, 0.5, 1, 8),
      mugHandle: new THREE.TorusGeometry(0.36, 0.12, 5, 9),
    };
    const { box, cylinder, facets } = parts;
    // A bevel on the rail catches a narrow highlight along each exposed edge.
    const crossSection = new THREE.Shape();
    crossSection.moveTo(-0.485, -0.027);
    crossSection.lineTo(0.485, -0.027);
    crossSection.lineTo(0.485, 0.018);
    crossSection.lineTo(-0.485, 0.018);
    crossSection.closePath();
    const railGeometry = new THREE.ExtrudeGeometry(crossSection, {
      depth: 0.041, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1,
    });
    railGeometry.translate(0, 0, -0.0205);
    const patronColors = {
      band: 0xe1ae54, boot: 0x29211d, shirt: 0xf9edce, leather: 0x70391c,
      skin: 0xf5b085, rose: 0xe66464, mouth: 0x602c28, felt: 0x32603a, blue: 0x0074c8,
      crimson: 0xb72c45, hair: 0xf5ba48, foam: 0xfff4df, glass: 0xf4cc83,
    };
    const patronMats = Object.fromEntries(Object.entries(patronColors).map(([name, color]) => [name, matte(color)]));
    patronMats.beer = new THREE.MeshStandardMaterial({
      color: 0xf0a519, emissive: 0x9b5206, emissiveIntensity: 0.36, roughness: 0.28,
    });

    const tiles = [];
    const board = this.boardGroup;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const tile = state.grid[y][x];
        if (tile === WATER) continue;
        const wx = x - this.boardCenter.x;
        const wz = y - this.boardCenter.z;
        tiles.push([wx, wz]);

        block(board, box, seam, wx, -0.075, wz, 1, 0.08, 1);
        block(board, box, skirt, wx, -0.19, wz, 0.995, 0.21, 0.995);
        const tileSteel = floor[(x + y) % 2];
        for (let dir = 0; dir < 4; dir++) {
          const dx = DIR_DX[dir];
          const dz = DIR_DY[dir];
          if (tileAt(state.grid, x + dx, y + dz) !== WATER) continue;
          const edge = block(board, railGeometry, rail, wx + dx * 0.474, -0.033, wz + dz * 0.474, 1, 1, 1);
          edge.rotation.y = dx ? Math.PI / 2 : 0;
        }

        if (tile === GRILL) {
          // Four steel lips frame a charcoal bed recessed under the cast-iron bars.
          for (const side of [-1, 1]) {
            block(board, box, tileSteel, wx + side * 0.438, -0.016, wz, 0.09, 0.08, 0.96);
            block(board, box, tileSteel, wx, -0.016, wz + side * 0.438, 0.80, 0.08, 0.09);
          }
          block(board, box, iron, wx, -0.084, wz, 0.82, 0.06, 0.82);
          const coal = new THREE.MeshStandardMaterial({
            color: 0xc83a14, emissive: 0xc73208, emissiveIntensity: 1.25, roughness: 0.78,
          });
          block(board, box, coal, wx, -0.048, wz, 0.75, 0.039, 0.75);
          this.grillGlows.push({ mat: coal, x: wx, z: wz, phase: x * 1.7 + y * 2.3 });
          for (let i = 0; i < 12; i++) {
            const ember = block(board, facets, i % 4 === 0 ? coal : charcoal,
              wx + ((i * 7) % 13 - 6) * 0.054, -0.024, wz + ((i * 11) % 17 - 8) * 0.043,
              0.16, 0.05, 0.14);
            ember.rotation.y = i * 1.7;
          }
          for (let bar = -2; bar <= 2; bar++) {
            block(board, box, iron, wx, 0.004, wz + bar * 0.16, 0.82, 0.041, 0.055);
          }
          continue;
        }

        const top = block(board, box, tileSteel, wx, -0.038, wz, 0.961, 0.076, 0.961);
        if ((x + y) % 2) top.rotation.y = Math.PI;
        if (tile === BUTTER) {
          const slick = block(board, cylinder, butterSheen, wx - 0.02, 0.009, wz + 0.018, 0.81, 0.018, 0.75);
          slick.castShadow = false;
          slick.rotation.y = 0.25;
          const pat = block(board, box, butter, wx + 0.15, 0.062, wz - 0.15, 0.285, 0.105, 0.234);
          pat.rotation.y = 0.35;
        }
        if (tile === WALL) {
          const patron = this._createPatron(x, y, parts, patronMats);
          patron.position.set(wx, 0, wz);
          board.add(patron);
        }
      }
    }

    // Anchor each outer corner on its nearest supported tile, including cutaway decks.
    const feet = new Set();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = tiles.reduce((best, tile) =>
          (tile[0] * sx + tile[1] * sz > best[0] * sx + best[1] * sz ? tile : best), tiles[0]);
        if (!foot || feet.has(foot)) continue;
        feet.add(foot);
        const x = foot[0] + sx * 0.22;
        const z = foot[1] + sz * 0.22;
        block(board, box, rail, x, (MEADOW_Y - 0.23) / 2, z, 0.192, -MEADOW_Y - 0.23, 0.192);
        block(board, box, skirt, x, -0.325, z, 0.31, 0.13, 0.31);
        block(board, box, iron, x, MEADOW_Y + 0.044, z, 0.25, 0.088, 0.25);
      }
    }
    this._decorateMeadow(state, parts, tiles);
  }

  _createSausageMesh(s) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);
    if (s.orient === 'V') root.rotation.y = -Math.PI / 2;

    const length = s.segments.length;
    const mats = this.sausageMatsByLen?.[length] || this.sausageMats;
    // Distinct silhouettes: 1 = cute stubby weenie, 2 = chubby classic bratwurst, 3 = sleek skinny footlong hot dog
    const radius = length === 1 ? 0.22 : length === 2 ? 0.305 : 0.18;
    const endCap = length === 1 ? 0.36 : length === 2 ? 0.44 : 0.46;
    const sideSteps = 16;
    const capSteps = 8;
    const cap = Array.from({ length: capSteps + 1 }, (_, i) => {
      const angle = i * Math.PI / (2 * capSteps);
      const axial = i === capSteps ? 0 : Math.cos(angle);
      const radial = Math.sin(angle);
      return { x: endCap - radius + radius * axial, r: radius * radial, axial, radial };
    });
    const segments = s.segments.map((_, i) => {
      const offset = i - (length - 1) / 2;
      // Each internal boundary is an open cylinder edge shared by its two slices.
      const join = { r: radius, axial: 0, radial: 1 };
      const profile = [
        ...(i === 0 ? cap.map((p) => ({ ...p, x: -p.x, axial: -p.axial })) : [{ ...join, x: -0.5 }]),
        ...(i === length - 1 ? cap.slice().reverse() : [{ ...join, x: 0.5 }]),
      ];
      const points = profile.map(({ r, x }) => new THREE.Vector2(r, x));

      const makeSide = (angle) => {
        const geometry = new THREE.LatheGeometry(points, sideSteps, angle, Math.PI);
        const { position, normal, uv } = geometry.attributes;
        for (let side = 0; side <= sideSteps; side++) {
          const phi = angle + side * Math.PI / sideSteps;
          const sin = side === 0 || side === sideSteps ? 0 : Math.sin(phi);
          const cos = Math.cos(phi);
          for (const [ring, { x, r, axial, radial }] of profile.entries()) {
            const vertex = side * profile.length + ring;
            position.setXYZ(vertex, x, -r * sin, r * cos);
            normal.setXYZ(vertex, axial, -radial * sin, radial * cos);
            // Keep the texture continuous in board space across all tile slices.
            uv.setY(vertex, (x + offset) / length + 0.5);
          }
        }
        const mesh = new THREE.Mesh(geometry, mats[RAW]);
        mesh.position.x = offset;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        pivot.add(mesh);
        return mesh;
      };
      return { top: makeSide(Math.PI), bottom: makeSide(0) };
    });

    let casing = null;
    if (length === 1) {
      casing = new THREE.MeshStandardMaterial({ color: 0x713429, roughness: 0.78 });
      // Cute pinched weenie casing knots on both ends
      const knotGeometry = new THREE.SphereGeometry(0.062, 10, 6);
      const tieGeometry = new THREE.TorusGeometry(0.04, 0.012, 6, 12);
      for (const side of [-1, 1]) {
        const knot = new THREE.Mesh(knotGeometry, mats[RAW]);
        knot.position.x = side * (endCap + 0.025);
        knot.scale.set(0.75, 1, 1);
        const tie = new THREE.Mesh(tieGeometry, casing);
        tie.position.x = side * (endCap - 0.005);
        tie.rotation.y = Math.PI / 2;
        pivot.add(knot, tie);
      }
    }

    const entry = { root, pivot, segments, radius, casing, mats };
    this._positionSausageImmediate(entry, s);
    return entry;
  }

  _sausageCenterWorld(x, y, orient, length) {
    const offset = (length - 1) / 2;
    const cx = orient === 'H' ? x + offset : x;
    const cy = orient === 'V' ? y + offset : y;
    return new THREE.Vector3(cx - this.boardCenter.x, 0, cy - this.boardCenter.z);
  }

  _positionSausageImmediate(entry, s) {
    const pos = this._sausageCenterWorld(s.x, s.y, s.orient, s.segments.length);
    entry.root.position.copy(pos);
    entry.root.position.y = s.splashed ? MEADOW_Y + entry.radius : entry.radius;
    entry.pivot.quaternion.identity();
    const mats = entry.mats || this.sausageMats;
    for (const [i, meshes] of entry.segments.entries()) {
      meshes.top.material = mats[s.segments[i].top];
      meshes.bottom.material = mats[s.segments[i].bottom];
    }
  }

  _rebuildSausages(state) {
    for (const entry of this.sausageMeshes.values()) {
      const geometries = new Set();
      entry.root.traverse((object) => {
        if (!object.isMesh) return;
        geometries.add(object.geometry);
      });
      for (const geometry of geometries) geometry.dispose();
      entry.casing?.dispose();
      this.worldGroup.remove(entry.root);
    }
    this.sausageMeshes.clear();

    for (const s of state.sausages) {
      const entry = this._createSausageMesh(s);
      this.worldGroup.add(entry.root);
      this.sausageMeshes.set(s.id, entry);
    }
  }

  _snapChef(player) {
    const pos = this._gridToWorld(player.x, player.y);
    this.chefGroup.position.set(pos.x, 0, pos.z);
    this.chefGroup.rotation.y = this._dirToAngle(player.dir);
  }

  syncStateImmediate(state) {
    this.currentState = state;
    this.animations = [];
    this._snapChef(state.player);
    for (const s of state.sausages) {
      const entry = this.sausageMeshes.get(s.id);
      if (entry) this._positionSausageImmediate(entry, s);
    }
  }

  animateStep(prevState, nextState, events) {
    this.currentState = nextState;
    this.animations = [];

    // Snap sausages to prev positions before animating
    for (const s of prevState.sausages) {
      const entry = this.sausageMeshes.get(s.id);
      if (entry) this._positionSausageImmediate(entry, s);
    }

    const duration = 0.14;

    // 1. Chef animation
    const fromP = this.chefGroup.position.clone();
    const toP = this._gridToWorld(events.toPlayer.x, events.toPlayer.y);
    const fromRot = this.chefGroup.rotation.y;
    let toRot = this._dirToAngle(events.toPlayer.dir);
    // Shortest angular path
    let diff = toRot - fromRot;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    toRot = fromRot + diff;

    this.animations.push({
      t: 0,
      dur: duration,
      update: (u) => {
        const ease = 1 - (1 - u) * (1 - u);
        this.chefGroup.position.x = fromP.x + (toP.x - fromP.x) * ease;
        this.chefGroup.position.z = fromP.z + (toP.z - fromP.z) * ease;
        const hop = events.action === 'turn' ? 0.08 : 0.18;
        this.chefGroup.position.y = fromP.y * (1 - ease) + Math.sin(u * Math.PI) * hop;
        this.chefGroup.rotation.y = fromRot + (toRot - fromRot) * ease;
      },
      done: () => {
        this._snapChef(nextState.player);
      },
    });

    // 2. Sausage push/roll/butter-slide animations
    for (const sausage of nextState.sausages) {
      const entry = this.sausageMeshes.get(sausage.id);
      const pushes = events.pushes.filter((push) => push.id === sausage.id);
      if (!entry || !pushes.length) continue;

      const { orient, segments } = sausage;
      const oneTile = segments.length === 1;
      const priorRoll = new THREE.Quaternion();
      const rotation = new THREE.Quaternion();
      let durationSum = 0;
      const motions = pushes.map((push) => {
        const { dir, fromX, fromY, toX, toY, rolled, butterSlide } = push;
        const from = this._sausageCenterWorld(fromX, fromY, orient, segments.length);
        const to = this._sausageCenterWorld(toX, toY, orient, segments.length);
        const dx = DIR_DX[dir];
        const dz = DIR_DY[dir];
        // The single-tile Smokie rolls around either axis. Longer links roll around their own axis.
        const axis = oneTile
          ? new THREE.Vector3(dz, 0, -dx)
          : new THREE.Vector3(orient === 'H' ? dz : -dx, 0, 0);
        const initialRoll = priorRoll.clone();
        if (rolled) priorRoll.premultiply(rotation.setFromAxisAngle(axis, Math.PI));
        const dur = butterSlide ? 0.21 : duration;
        const start = durationSum;
        durationSum += dur;
        return { from, to, start, dur, rolled, butterSlide, axis, initialRoll, dx, dz };
      });

      const last = motions.at(-1);
      const landing = sausage.splashed ? 0.43 : 0;
      const tumbleAxis = oneTile ? new THREE.Vector3(last.dz, 0, -last.dx) : new THREE.Vector3(1, 0, 0);
      this.animations.push({
        t: 0,
        dur: durationSum + landing,
        update: (u) => {
          const time = u * (durationSum + landing);
          if (landing && time >= durationSum) {
            const fall = (time - durationSum) / landing;
            const drop = Math.min(1, fall / 0.79);
            const bounce = Math.max(0, (fall - 0.79) / 0.21);
            entry.root.position.copy(last.to);
            entry.root.position.y = entry.radius + MEADOW_Y * drop ** 2 + Math.sin(bounce * Math.PI) * 0.09;
            entry.pivot.quaternion.copy(priorRoll);
            entry.pivot.quaternion.premultiply(rotation.setFromAxisAngle(tumbleAxis, Math.PI * 2 * fall));
            return;
          }
          const motion = motions.find(({ start, dur }) => time < start + dur) ?? motions.at(-1);
          const { from, to, start, dur, rolled, butterSlide, axis, initialRoll, dx, dz } = motion;
          const progress = THREE.MathUtils.clamp((time - start) / dur, 0, 1);
          const ease = 1 - (1 - progress) ** 2;
          const rollProgress = butterSlide ? Math.min(1, progress / 0.65) : ease;
          entry.root.position.lerpVectors(from, to, ease);
          if (rolled && butterSlide) {
            const distance = rollProgress + Math.max(0, (progress - 0.65) / 0.35);
            entry.root.position.set(from.x + dx * distance, 0, from.z + dz * distance);
          }
          entry.root.position.y = entry.radius + (rolled ? Math.sin(rollProgress * Math.PI) * 0.1 : 0);
          entry.pivot.quaternion.copy(initialRoll);
          if (rolled) entry.pivot.quaternion.premultiply(rotation.setFromAxisAngle(axis, Math.PI * rollProgress));
        },
        done: () => {
          this._positionSausageImmediate(entry, sausage);
          if (landing) {
            this.spawnParticles(last.to.x, MEADOW_Y + 0.07, last.to.z, this.theme.clover, 10, 1.2);
            this.spawnParticles(last.to.x, MEADOW_Y + 0.05, last.to.z, 0x9a7139, 6, 0.8);
          } else if (last.butterSlide) {
            this.spawnParticles(last.to.x, 0.25, last.to.z, 0xffe45e, 10, 1.4);
          }
        },
      });
    }

    // 3. Particle bursts for sizzles and burns
    for (const sz of events.sizzles) {
      const pos = this._gridToWorld(sz.x, sz.y);
      this.spawnParticles(pos.x, 0.2, pos.z, 0xfff3d6, 12, 1.6);
      this.spawnParticles(pos.x, 0.18, pos.z, 0xff9b36, 8, 1.8);
    }
    for (const bn of events.burns) {
      const pos = this._gridToWorld(bn.x, bn.y);
      this.spawnParticles(pos.x, 0.25, pos.z, 0x2a2524, 16, 1.7);
    }
  }

  animateBlocked(dir, hot = false) {
    if (this.animations.length) return;
    const startX = this.chefGroup.position.x;
    const startZ = this.chefGroup.position.z;
    const bx = DIR_DX[dir] * 0.14;
    const bz = DIR_DY[dir] * 0.14;
    if (hot) {
      this.spawnParticles(startX + bx * 5, 0.12, startZ + bz * 5, 0xffb452, 9, 1.6);
    }
    this.animations.push({
      t: 0,
      dur: 0.11,
      update: (u) => {
        const bump = Math.sin(u * Math.PI);
        this.chefGroup.position.x = startX + bx * bump;
        this.chefGroup.position.z = startZ + bz * bump;
      },
      done: () => {
        this.chefGroup.position.x = startX;
        this.chefGroup.position.z = startZ;
      },
    });
  }

  animatePatronBump(x, y) {
    const patron = this.patrons.find((entry) => entry.x === x && entry.y === y);
    if (patron) patron.bumpStarted = performance.now() * 0.001;
    return patron;
  }

  projectWorldToScreen(x, y, heightOffset = 0) {
    const point = this._gridToWorld(x, y);
    point.y = heightOffset;
    const patron = this.patrons.find((entry) => entry.x === x && entry.y === y);
    if (patron) patron.rig.localToWorld(point.set(0, heightOffset, 0));
    this.camera.updateWorldMatrix(true, false);
    point.project(this.camera);
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    return {
      x: left + (point.x + 1) * width / 2,
      y: top + (1 - point.y) * height / 2,
    };
  }

  _updatePatrons(now, idleTime) {
    for (const { rig, steins, maid, phase, bumpStarted } of this.patrons) {
      const time = idleTime ? idleTime + phase : 0;
      const hiccup = maid ? 0 : Math.max(0, Math.sin(time * 1.6)) ** 28;
      const age = now - bumpStarted;
      const reacting = idleTime && age < 0.55;
      const bounce = reacting ? Math.sin(Math.PI * Math.min(age / 0.34, 1)) : 0;
      const wobble = reacting ? Math.sin(age * 34) * (1 - age / 0.55) ** 2 : 0;
      rig.rotation.z = Math.sin(time * (maid ? 2.7 : 2.1)) * (maid ? 0.026 : 0.067) + 0.15 * wobble;
      rig.position.y = Math.abs(Math.sin(rig.rotation.z)) * 0.166 + hiccup * 0.066 + bounce * 0.21;
      for (const [i, stein] of steins.entries()) {
        stein.rotation.x = 0.28 * wobble;
        stein.rotation.z = (i === 0 ? -0.24 : 0.24) * wobble;
      }
    }
  }

  celebrateVictory() {
    const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0xffffff];
    for (let i = 0; i < 48; i++) {
      const c = colors[i % colors.length];
      this.spawnParticles(
        (Math.random() - 0.5) * 3.5,
        0.8 + Math.random() * 1.2,
        (Math.random() - 0.5) * 3.5,
        c,
        1,
        3.2
      );
    }
  }

  spawnParticles(x, y, z, colorHex, count = 8, speed = 1.8) {
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(this.particleGeometry, material);
      m.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(angle) * spd * 0.5,
        vy: spd * (0.7 + Math.random() * 0.5),
        vz: Math.sin(angle) * spd * 0.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  resize(view = null) {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const { left = 0, top = 0, width = w, height = h } = view ?? {};

    // Treat the unobstructed region as the camera gate, then render the extended
    // view into the full canvas so the meadow runs behind the HUD and controls.
    this.camera.setViewOffset(width, height, -left, -top, w, h);
    this._positionCamera();
    this.renderer.setSize(w, h, false);
  }

  _positionCamera() {
    const sinYaw = Math.sin(this.currentYaw);
    const cosYaw = Math.cos(this.currentYaw);
    const sinPitch = Math.sin(this.cameraPitch);
    const cosPitch = Math.cos(this.cameraPitch);
    const focus = this.cameraFocus;
    const tanY = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const tanX = tanY * this.camera.aspect;
    let distance = 9.5;

    for (const box of this.cameraBounds ?? []) {
      for (const x of [-box.x, box.x]) {
        for (const z of [-box.z, box.z]) {
          const forward = x * sinYaw + z * cosYaw;
          const horizontal = x * cosYaw - z * sinYaw;
          for (const y of [box.bottom, box.top]) {
            const height = y - focus.y;
            const depth = forward * cosPitch + height * sinPitch;
            const vertical = height * cosPitch - forward * sinPitch;
            // For a perspective projection, both axes have to fit at this
            // corner's own depth. The closest corners need the most room.
            distance = Math.max(distance, depth + Math.max(
              Math.abs(horizontal) / tanX, Math.abs(vertical) / tanY,
            ));
          }
        }
      }
    }

    this.camera.position.set(
      focus.x + sinYaw * cosPitch * distance,
      focus.y + sinPitch * distance,
      focus.z + cosYaw * cosPitch * distance,
    );
    this.camera.lookAt(focus);
  }

  start() {
    if (this._running) return;
    this._running = true;
    const tick = () => {
      if (!this._running) return;
      this._rafId = requestAnimationFrame(tick);
      this._update(Math.min(this._clock.getDelta(), 0.05));
      this.renderer.render(this.scene, this.camera);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stop() {
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _update(dt) {
    const now = performance.now() * 0.001;

    // Fit during the orbit too, when the deck presents a wider diagonal.
    if (this.currentYaw !== this.targetYaw || this.cameraPitch !== this.targetPitch) {
      if (this.reducedMotion.matches) {
        this.currentYaw = this.targetYaw;
        this.cameraPitch = this.targetPitch;
      } else {
        const remYaw = this.targetYaw - this.currentYaw;
        const remPitch = this.targetPitch - this.cameraPitch;
        const factor = 1 - Math.exp(-dt * 14);
        this.currentYaw = Math.abs(remYaw) < 0.001 ? this.targetYaw : this.currentYaw + remYaw * factor;
        this.cameraPitch = Math.abs(remPitch) < 0.001 ? this.targetPitch : this.cameraPitch + remPitch * factor;
      }
      this._positionCamera();
    }

    const idleTime = this.reducedMotion.matches ? 0 : now;
    this._updatePatrons(now, idleTime);

    // Subtle chef hat bob
    if (this.chefHat) {
      this.chefHat.position.y = 1.16 + Math.sin(now * 4.2) * 0.025;
      this.chefHat.rotation.z = Math.sin(now * 2.1) * 0.04;
    }

    // Drifting clouds
    if (this.cloudGroup.visible && idleTime) {
      for (const c of this.clouds) {
        c.position.x = c.userData.baseX + Math.sin(now * c.userData.speed + c.userData.phase) * 2.5;
      }
    }

    // Pulsing charcoal grills + occasional ambient ember
    for (const g of this.grillGlows) {
      g.mat.emissiveIntensity = 1.15 + Math.sin(now * 4.5 + g.phase) * 0.32;
      if (Math.random() < dt * 1.8) {
        this.spawnParticles(g.x, 0.05, g.z, 0xff8b24, 1, 0.9);
      }
    }

    // Continuous smoke from burnt sausages
    if (this.currentState && now - this._lastSmokeAt > 0.25) {
      this._lastSmokeAt = now;
      for (const s of this.currentState.sausages) {
        if (isSausageBurnt(s)) {
          const c = this._sausageCenterWorld(s.x, s.y, s.orient, s.segments.length);
          this.spawnParticles(c.x, 0.4, c.z, 0x333030, 1, 0.75);
        }
      }
    }

    // Step active animations
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const a = this.animations[i];
      a.t += dt;
      const u = Math.min(1, a.t / a.dur);
      a.update(u);
      if (u >= 1) {
        a.done?.();
        this.animations.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particleGroup.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 2.4 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const alpha = 1 - p.life / p.maxLife;
      p.mesh.material.opacity = alpha;
      p.mesh.scale.setScalar(0.5 + alpha * 0.6);
    }
  }
}
