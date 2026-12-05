// Wurst Game — Three.js 3D Renderer
// Playful, chunky coastal grilling island diorama with procedural textures,
// 3 themes, smooth roll/slide/swing animations, and particle effects.

import * as THREE from '../vendor/three/three.module.min.js';
import { WATER, FLOOR, GRILL, WALL, BUTTER, RAW, COOKED, BURNT, DIR_DX, DIR_DY, isSausageBurnt } from './engine.js';

export const THEMES = {
  cove: {
    id: 'cove',
    name: 'Sausage Cove',
    sky: 0x7fd4ff,
    fog: 0x9be0ff,
    sea: 0x1b9ce0,
    seaDeep: 0x117ab8,
    floorA: 0xeac798,
    floorB: 0xdfb681,
    floorSide: 0xb68652,
    wall: 0xc86446,
    wallCap: 0xdc7a5c,
    ambient: 0xfff5e6,
    ambientInt: 0.72,
    sun: 0xfff8e7,
    sunInt: 1.15,
    clouds: true,
    cloudColor: 0xffffff,
    lanterns: false,
  },
  biergarten: {
    id: 'biergarten',
    name: 'Biergarten Dusk',
    sky: 0x1e2845,
    fog: 0x263152,
    sea: 0x152c52,
    seaDeep: 0x0d1d38,
    floorA: 0xb98b5b,
    floorB: 0xa47749,
    floorSide: 0x6f4c2c,
    wall: 0x5c3c26,
    wallCap: 0x7a5134,
    ambient: 0xffd2a1,
    ambientInt: 0.62,
    sun: 0xffb36b,
    sunInt: 1.05,
    clouds: false,
    cloudColor: 0x3b486b,
    lanterns: true,
  },
  frost: {
    id: 'frost',
    name: 'Alpine Grill',
    sky: 0xf1c7d2,
    fog: 0xe9d2dc,
    sea: 0x3a8ac0,
    seaDeep: 0x256594,
    floorA: 0xf0f5fa,
    floorB: 0xdce7f2,
    floorSide: 0x9ab0c4,
    wall: 0x586f82,
    wallCap: 0xeef5fc,
    ambient: 0xfff0f5,
    ambientInt: 0.78,
    sun: 0xffe4d6,
    sunInt: 1.1,
    clouds: true,
    cloudColor: 0xfff6f8,
    lanterns: false,
  },
};

export const THEME_ORDER = ['cove', 'biergarten', 'frost'];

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
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, pal.cookedEdge);
    grad.addColorStop(0.5, pal.cookedMid);
    grad.addColorStop(1, pal.cookedEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Crisp dark seared grill stripes!
    ctx.fillStyle = pal.stripe;
    for (let y = 16; y < 128; y += 30) {
      ctx.beginPath();
      ctx.roundRect(0, y, 128, 9, 4);
      ctx.fill();
    }
    // Glossy oil sheen highlights
    ctx.fillStyle = 'rgba(255, 214, 150, 0.25)';
    ctx.fillRect(0, 4, 128, 6);
    ctx.fillRect(0, 62, 128, 5);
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
    this.targetYaw = 0.34;
    this.currentYaw = 0.34;
    this.boardCenter = new THREE.Vector3(0, 0, 0);
    this.cameraBounds = null;
    this.cameraPitch = 0.76;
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
    this.particles = [];
    this.animations = [];
    this.currentState = null;

    this._setupLights();
    this._setupOcean();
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

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x3b6e8c, 0.45);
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

  _setupOcean() {
    const geo = new THREE.PlaneGeometry(180, 180, 56, 56);
    geo.rotateX(-Math.PI / 2);

    this.shoreMask = document.createElement('canvas');
    this.shoreTexture = new THREE.CanvasTexture(this.shoreMask);
    this.shoreUniforms = {
      seaTime: { value: 0 },
      shoreMask: { value: this.shoreTexture },
      shoreSize: { value: new THREE.Vector2(1, 1) },
    };
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: this.theme.sea,
      roughness: 0.3,
      metalness: 0.12,
      flatShading: true,
    });
    this.oceanMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shoreUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float seaTime;
          varying vec2 seaPosition;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          seaPosition = position.xz;
          transformed.y += 0.085 * sin(position.x * 0.39 + seaTime * 1.4)
            + 0.065 * cos(position.z * 0.32 - seaTime * 1.1);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float seaTime;
          uniform sampler2D shoreMask;
          uniform vec2 shoreSize;
          varying vec2 seaPosition;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 p = seaPosition;
          float ripple = sin(p.x * 0.55 + p.y * 0.35 + seaTime * 0.9 + 0.7 * sin(p.y * 0.45 - seaTime * 0.55));
          float crossWave = sin(p.x * 0.22 - p.y * 0.68 + seaTime * 0.75);
          float crest = smoothstep(0.76, 1.0, ripple * 0.75 + crossWave * 0.25);
          diffuseColor.rgb *= 0.96 + 0.04 * crossWave;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.93, 1.0), crest * 0.11);

          vec2 drift = 0.045 * vec2(crossWave, ripple);
          vec2 uv = (vec2(p.x, -p.y) + drift) / shoreSize + 0.5;
          if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
            float foam = texture2D(shoreMask, uv).a;
            foam *= 0.63 + 0.25 * sin(p.x * 6.0 + p.y * 5.0 - seaTime * 2.1);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.97, 1.0), foam);
          }`);
    };
    this.ocean = new THREE.Mesh(geo, this.oceanMat);
    this.ocean.position.y = -0.42;
    this.ocean.receiveShadow = true;
    this.scene.add(this.ocean);
  }

  _buildShoreMask({ grid, width, height }) {
    const pixelsPerTile = 48;
    this.shoreMask.width = (width + 2) * pixelsPerTile;
    this.shoreMask.height = (height + 2) * pixelsPerTile;
    const ctx = this.shoreMask.getContext('2d');
    ctx.scale(pixelsPerTile, pixelsPerTile);
    ctx.translate(1.5, 1.5);
    ctx.lineCap = 'round';

    // Stroke only edges that face water, including the shores of inland pools.
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (grid[y][x] === WATER) continue;
        for (let dir = 0; dir < 4; dir++) {
          const dx = DIR_DX[dir];
          const dy = DIR_DY[dir];
          const neighbor = grid[y + dy]?.[x + dx];
          if (neighbor !== undefined && neighbor !== WATER) continue;
          ctx.moveTo(x + dx * 0.52 - dy * 0.49, y + dy * 0.52 + dx * 0.49);
          ctx.lineTo(x + dx * 0.52 + dy * 0.49, y + dy * 0.52 - dx * 0.49);
        }
      }
    }
    ctx.lineWidth = 0.30;
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.stroke();
    ctx.lineWidth = 0.095;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.stroke();

    // Recreate the texture when dimensions change so Three can allocate new storage.
    this.shoreTexture.dispose();
    this.shoreTexture = new THREE.CanvasTexture(this.shoreMask);
    this.shoreUniforms.shoreMask.value = this.shoreTexture;
    this.shoreUniforms.shoreSize.value.set(width + 2, height + 2);
  }

  _setupClouds() {
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: this.theme.cloudColor,
      roughness: 0.9,
      metalness: 0.0,
    });
    const puffGeo = new THREE.BoxGeometry(1, 0.7, 1);
    const positions = [
      [-11, 6.5, -12, 2.2],
      [10, 7.2, -14, 1.9],
      [-14, 5.8, 6, 1.7],
      [13, 6.2, 8, 2.1],
      [0, 7.8, -16, 2.4],
    ];
    this.clouds = [];
    for (const [x, y, z, s] of positions) {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(puffGeo, this.cloudMat);
      b1.scale.set(s * 1.4, s * 0.7, s * 0.9);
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
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd93b3b, roughness: 0.6 });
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

    // Red chef neckerchief
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.45), scarfMat);
    scarf.position.set(0, 0.72, 0);
    chef.add(scarf);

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
    this.oceanMat.color.setHex(this.theme.sea);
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
    this.targetYaw -= delta * (Math.PI / 2);
    if (this.reducedMotion.matches) {
      this.currentYaw = this.targetYaw;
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
    this._fitIslandBounds(state);
    this._buildShoreMask(state);
    this._positionCamera();

    this._buildBoard(state);
    this._rebuildSausages(state);
    this._snapChef(state.player);
  }

  _fitIslandBounds({ grid, width, height, sausages = [] }) {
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

    // Measure the coastline before allowing for the fork and any unsupported segments.
    const halfWidth = (maxX - minX + 1) / 2;
    const halfDepth = (maxZ - minZ + 1) / 2;
    this.cameraFocus.x = (maxX + minX) / 2 - this.boardCenter.x;
    this.cameraFocus.z = (maxZ + minZ) / 2 - this.boardCenter.z;
    const overhangX = Math.max(1, ...sausages.filter((s) => s.orient === 'H').map((s) => s.segments.length - 1));
    const overhangZ = Math.max(1, ...sausages.filter((s) => s.orient === 'V').map((s) => s.segments.length - 1));
    this.cameraBounds = [
      { x: halfWidth + overhangX, z: halfDepth + overhangZ, bottom: -0.59, top: 0.65 },
      { x: halfWidth, z: halfDepth, bottom: 0.65, top: 2.05 },
    ];
  }

  _buildBoard(state) {
    // Each board owns its geometries and materials, with sharing between its tiles.
    const geometries = new Set();
    const materials = new Set();
    for (const tile of this.boardGroup.children) {
      geometries.add(tile.geometry);
      materials.add(tile.material);
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.boardGroup.clear();
    this.grillGlows = [];

    const floorMatA = new THREE.MeshStandardMaterial({ color: this.theme.floorA, roughness: 0.78 });
    const floorMatB = new THREE.MeshStandardMaterial({ color: this.theme.floorB, roughness: 0.78 });
    const sideMat = new THREE.MeshStandardMaterial({ color: this.theme.floorSide, roughness: 0.85 });
    const wallMat = new THREE.MeshStandardMaterial({ color: this.theme.wall, roughness: 0.75 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: this.theme.wallCap, roughness: 0.65 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.45, metalness: 0.7 });
    const butterMat = new THREE.MeshStandardMaterial({
      color: 0xffdf4d,
      emissive: 0x4a3400,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.08,
    });
    const butterSheenMat = new THREE.MeshStandardMaterial({
      color: 0xfff08a,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    });

    const tileTopGeo = new THREE.BoxGeometry(0.96, 0.26, 0.96);
    const pillarGeo = new THREE.BoxGeometry(0.94, 1.35, 0.94);
    const wallGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const wallCapGeo = new THREE.BoxGeometry(0.96, 0.16, 0.96);

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        const t = state.grid[y][x];
        if (t === WATER) continue;

        const wx = x - this.boardCenter.x;
        const wz = y - this.boardCenter.z;

        // Deep base pillar dipping into the ocean
        const pillar = new THREE.Mesh(pillarGeo, sideMat);
        pillar.position.set(wx, -0.8, wz);
        pillar.receiveShadow = true;
        this.boardGroup.add(pillar);

        if (t === FLOOR || t === BUTTER) {
          const mat = (x + y) % 2 === 0 ? floorMatA : floorMatB;
          const top = new THREE.Mesh(tileTopGeo, mat);
          top.position.set(wx, -0.13, wz);
          top.receiveShadow = true;
          top.castShadow = true;
          this.boardGroup.add(top);

          if (t === BUTTER) {
            // Glossy butter slick + cute pat of butter
            const slick = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.76), butterSheenMat);
            slick.position.set(wx, 0.015, wz);
            slick.receiveShadow = true;
            this.boardGroup.add(slick);

            const pat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.22), butterMat);
            pat.position.set(wx + 0.22, 0.06, wz - 0.22);
            pat.rotation.y = 0.35;
            pat.castShadow = true;
            this.boardGroup.add(pat);
          }
        } else if (t === WALL) {
          const base = new THREE.Mesh(tileTopGeo, floorMatB);
          base.position.set(wx, -0.13, wz);
          this.boardGroup.add(base);

          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(wx, 0.46, wz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          this.boardGroup.add(wall);

          const cap = new THREE.Mesh(wallCapGeo, wallCapMat);
          cap.position.set(wx, 0.95, wz);
          cap.castShadow = true;
          cap.receiveShadow = true;
          this.boardGroup.add(cap);
        } else if (t === GRILL) {
          // Dark iron frame
          const frame = new THREE.Mesh(tileTopGeo, ironMat);
          frame.position.set(wx, -0.15, wz);
          frame.receiveShadow = true;
          this.boardGroup.add(frame);

          // Glowing charcoal bed
          const coalMat = new THREE.MeshStandardMaterial({
            color: 0xff4500,
            emissive: 0xff5a12,
            emissiveIntensity: 1.35,
            roughness: 0.7,
          });
          const coals = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), coalMat);
          coals.position.set(wx, -0.04, wz);
          this.boardGroup.add(coals);
          this.grillGlows.push({ mat: coalMat, x: wx, z: wz, phase: (x * 1.7 + y * 2.3) });

          // Cast-iron grate bars
          const barGeo = new THREE.BoxGeometry(0.82, 0.045, 0.06);
          for (let b = -2; b <= 2; b++) {
            const bar = new THREE.Mesh(barGeo, ironMat);
            bar.position.set(wx, 0.005, wz + b * 0.16);
            bar.receiveShadow = true;
            this.boardGroup.add(bar);
          }
        }
      }
    }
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
    const joinRadius = length === 3 ? radius * 0.92 : 0.13;
    const casing = new THREE.MeshStandardMaterial({ color: 0x713429, roughness: 0.78 });
    const segments = s.segments.map((_, i) => {
      const offset = i - (length - 1) / 2;
      const roundLeft = i === 0;
      const roundRight = i === length - 1;
      const profile = [
        [roundLeft ? 0 : joinRadius, roundLeft ? -endCap : -0.5],
        [roundLeft ? radius * 0.62 : radius * 0.96, roundLeft ? -(endCap - 0.04) : -0.47],
        [roundLeft ? radius * 0.90 : radius, roundLeft ? -(endCap - 0.13) : -0.40],
        [radius, -0.14],
        [radius, 0.14],
        [roundRight ? radius * 0.90 : radius, roundRight ? (endCap - 0.13) : 0.40],
        [roundRight ? radius * 0.62 : radius * 0.96, roundRight ? (endCap - 0.04) : 0.47],
        [roundRight ? 0 : joinRadius, roundRight ? endCap : 0.5],
      ].map(([r, x]) => new THREE.Vector2(r, x));

      const makeSide = (angle) => {
        const geometry = new THREE.LatheGeometry(profile, 16, angle, Math.PI);
        geometry.rotateZ(-Math.PI / 2);
        const mesh = new THREE.Mesh(geometry, mats[RAW]);
        mesh.position.x = offset;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        pivot.add(mesh);
        return mesh;
      };
      return { top: makeSide(Math.PI), bottom: makeSide(0) };
    });

    if (length === 1) {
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
    } else if (length === 2) {
      // Classic butcher's twist ring in the middle of the chubby bratwurst
      const bandGeometry = new THREE.TorusGeometry(joinRadius, 0.028, 8, 16);
      const band = new THREE.Mesh(bandGeometry, casing);
      band.position.x = 0;
      band.rotation.y = Math.PI / 2;
      pivot.add(band);
    } else {
      // Sleek footlong hot dog: subtle sear-divider rings so the 3 thirds read clearly without breaking the sleek silhouette
      const seamGeometry = new THREE.TorusGeometry(joinRadius, 0.011, 6, 16);
      for (let i = 1; i < length; i++) {
        const seam = new THREE.Mesh(seamGeometry, casing);
        seam.position.x = i - length / 2;
        seam.rotation.y = Math.PI / 2;
        pivot.add(seam);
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
    entry.root.position.y = s.splashed ? -0.65 : entry.radius;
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
      entry.casing.dispose();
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

      this.animations.push({
        t: 0,
        dur: durationSum,
        update: (u) => {
          const time = u * durationSum;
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
          const last = motions.at(-1);
          if (last.butterSlide) {
            this.spawnParticles(last.to.x, 0.25, last.to.z, 0xffe45e, 10, 1.4);
          }
        },
      });
    }

    // 3. Particle bursts for sizzles, burns, splashes
    for (const sz of events.sizzles) {
      const pos = this._gridToWorld(sz.x, sz.y);
      this.spawnParticles(pos.x, 0.2, pos.z, 0xfff3d6, 12, 1.6);
      this.spawnParticles(pos.x, 0.18, pos.z, 0xff9b36, 8, 1.8);
    }
    for (const bn of events.burns) {
      const pos = this._gridToWorld(bn.x, bn.y);
      this.spawnParticles(pos.x, 0.25, pos.z, 0x2a2524, 16, 1.7);
    }
    for (const sp of events.splashes) {
      const pos = this._gridToWorld(sp.x, sp.y);
      this.spawnParticles(pos.x, -0.25, pos.z, 0xc8f0ff, 20, 2.5);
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
    // view into the full canvas so the ocean runs behind the HUD and controls.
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

    // Fit during the orbit too, when the island presents a wider diagonal.
    if (this.currentYaw !== this.targetYaw) {
      const remaining = this.targetYaw - this.currentYaw;
      this.currentYaw = Math.abs(remaining) < 0.001
        ? this.targetYaw
        : this.currentYaw + remaining * (1 - Math.exp(-dt * 14));
      this._positionCamera();
    }

    this.shoreUniforms.seaTime.value = this.reducedMotion.matches ? 0 : now;

    // Subtle chef hat bob
    if (this.chefHat) {
      this.chefHat.position.y = 1.16 + Math.sin(now * 4.2) * 0.025;
      this.chefHat.rotation.z = Math.sin(now * 2.1) * 0.04;
    }

    // Drifting clouds
    if (this.cloudGroup.visible) {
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
