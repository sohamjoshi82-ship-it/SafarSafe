import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Pre-allocated scratch helpers for zero per-frame GC
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRoadTexture(maxAnisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1B1F22';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle asphalt edge shoulders
  ctx.fillStyle = '#363D44';
  ctx.fillRect(0, 4, canvas.width, 7);
  ctx.fillRect(0, canvas.height - 11, canvas.width, 7);

  // Crisp brand yellow center lane dashes
  ctx.fillStyle = '#FFD21F';
  for (let x = 14; x < canvas.width; x += 64) {
    ctx.fillRect(x, canvas.height / 2 - 4, 34, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(18, 1);
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 3D TrackIT school bus (12+ distinct parts, varied PBR roughness/metalness).
 * Local forward axis is +Z, pivoted at bottom-center (y = 0 sits flush on road).
 */
function buildSchoolBus(shadowTex) {
  const bus = new THREE.Group();
  const wheels = [];
  const disposeBag = [];

  const trackGeo = (g) => {
    disposeBag.push(g);
    return g;
  };
  const trackMat = (m) => {
    disposeBag.push(m);
    return m;
  };

  // Materials with strong roughness/metalness contrast (Brand Yellow TrackIT bus)
  const bodyBlueMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffd21f,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })
  );
  const roofWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5f5f2,
      roughness: 0.34,
      metalness: 0.08,
    })
  );
  const trimAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111416,
      roughness: 0.4,
      metalness: 0.25,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x080a0c,
      roughness: 0.08,
      metalness: 0.45,
      clearcoat: 1.0,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8cdd2,
      roughness: 0.2,
      metalness: 0.9,
    })
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111416,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffd21f,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf04444,
      emissive: 0xf04444,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    })
  );
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x4ade80,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.2,
    })
  );

  // Soft contact shadow directly under the bus
  if (shadowTex) {
    const shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.7, 5.2)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.03;
    bus.add(shadowPlane);
  }

  const chassis = new THREE.Group();
  bus.add(chassis);

  // Primary extruded rounded bus profile along Z (built in XY, rotated)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.95, 0.42);
  hullShape.lineTo(1.92, 0.42);
  hullShape.lineTo(2.05, 0.85);
  hullShape.lineTo(2.02, 1.35);
  hullShape.lineTo(1.52, 1.85);
  hullShape.lineTo(-1.82, 1.88);
  hullShape.lineTo(-1.98, 1.65);
  hullShape.closePath();

  const hullGeo = trackGeo(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.09,
      bevelSegments: 3,
    })
  );
  hullGeo.center();
  // Rotate so shape's +X faces local +Z (forward)
  hullGeo.rotateY(-Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, bodyBlueMat);
  hullMesh.position.y = 1.18;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  chassis.add(hullMesh);

  // White top roof shell
  const roofGeo = trackGeo(new THREE.BoxGeometry(1.58, 0.24, 3.35));
  const roof = new THREE.Mesh(roofGeo, roofWhiteMat);
  roof.position.set(0, 1.98, -0.18);
  roof.castShadow = true;
  chassis.add(roof);

  // Safety amber side stripe
  const stripeGeo = trackGeo(new THREE.BoxGeometry(1.74, 0.16, 3.88));
  const stripe = new THREE.Mesh(stripeGeo, trimAmberMat);
  stripe.position.set(0, 0.96, 0.02);
  chassis.add(stripe);

  // Recessed side window bands
  const sideWinGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.56, 2.95));
  [-0.84, 0.84].forEach((x) => {
    const win = new THREE.Mesh(sideWinGeo, glassMat);
    win.position.set(x, 1.48, -0.15);
    chassis.add(win);
  });

  // Windshield
  const windshieldGeo = trackGeo(new THREE.BoxGeometry(1.42, 0.56, 0.12));
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.position.set(0, 1.5, 1.72);
  windshield.rotation.x = -0.34;
  chassis.add(windshield);

  // Rear window
  const rearWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.48, 0.1)), glassMat);
  rearWin.position.set(0, 1.48, -2.02);
  chassis.add(rearWin);

  // Roof AC unit & glowing GPS telemetry beacon dome
  const acUnit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.18, 1.15)), roofWhiteMat);
  acUnit.position.set(0, 2.16, -0.45);
  acUnit.castShadow = true;
  chassis.add(acUnit);

  const beaconPedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.12, 16)), chromeMat);
  beaconPedestal.position.set(0, 2.14, 0.92);
  chassis.add(beaconPedestal);

  const gpsDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 16, 12)), beaconMat);
  gpsDome.position.set(0, 2.24, 0.92);
  chassis.add(gpsDome);

  // Front & rear chrome bumpers + grille
  const bumperGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.18, 0.22));
  const frontBumper = new THREE.Mesh(bumperGeo, chromeMat);
  frontBumper.position.set(0, 0.54, 2.09);
  chassis.add(frontBumper);

  const rearBumper = new THREE.Mesh(bumperGeo, chromeMat);
  rearBumper.position.set(0, 0.54, -2.05);
  chassis.add(rearBumper);

  const grille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.28, 0.08)), chromeMat);
  grille.position.set(0, 0.84, 2.09);
  chassis.add(grille);

  // Headlights & tail lights
  const lampGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12));
  lampGeo.rotateX(Math.PI / 2);
  [-0.58, 0.58].forEach((x) => {
    const hl = new THREE.Mesh(lampGeo, headlightMat);
    hl.position.set(x, 0.82, 2.11);
    chassis.add(hl);

    const tl = new THREE.Mesh(lampGeo, taillightMat);
    tl.position.set(x, 0.86, -2.06);
    chassis.add(tl);
  });

  // Side mirrors
  const mirrorArmGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.05, 0.05));
  const mirrorHousingGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.28, 0.16));
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(mirrorArmGeo, chromeMat);
    arm.position.set(side * 0.96, 1.56, 1.38);
    chassis.add(arm);

    const housing = new THREE.Mesh(mirrorHousingGeo, rubberMat);
    housing.position.set(side * 1.1, 1.52, 1.38);
    chassis.add(housing);
  });

  // 4 composite wheels (rubber tire + metallic hub rim)
  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.39, 0.39, 0.26, 20));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 14));
  rimGeo.rotateZ(Math.PI / 2);
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.31, 10));
  capGeo.rotateZ(Math.PI / 2);

  const wheelPositions = [
    [-0.86, 0.39, 1.24],
    [0.86, 0.39, 1.24],
    [-0.86, 0.39, -1.16],
    [0.86, 0.39, -1.16],
  ];

  wheelPositions.forEach(([x, y, z]) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(x, y, z);

    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    wheelGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, chromeMat);
    wheelGroup.add(rim);

    const cap = new THREE.Mesh(capGeo, trimAmberMat);
    wheelGroup.add(cap);

    bus.add(wheelGroup);
    wheels.push(wheelGroup);
  });

  return { group: bus, chassis, wheels, gpsDome, disposeBag };
}

/**
 * Interactive 3D Smart Transit World built with Three.js.
 * Runs persistently across the entire TrackIT app (intro splash + all stakeholder views).
 */
export const Scene3DBackground = ({
  progressRatio = 0.5,
  activeRole = 'parents',
  mode = 'intro',
  simulationRunning = true,
}) => {
  const mountRef = useRef(null);
  const progressRef = useRef(progressRatio);
  const roleRef = useRef(activeRole);
  const modeRef = useRef(mode);
  const simRef = useRef(simulationRunning);
  progressRef.current = progressRatio;
  roleRef.current = activeRole;
  modeRef.current = mode;
  simRef.current = simulationRunning;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080a0c);
    scene.fog = new THREE.FogExp2(0x080a0c, 0.0175);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 180);
    camera.position.set(0, 14.2, 33.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Mandatory studio environment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Moody industrial 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf5f5f2, 0x1b1f22, 0.42);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1c2, 1.9);
    keyLight.position.set(22, 32, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 90;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd21f, 0.85);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    const geometries = [];
    const materials = [];
    const textures = [];

    const regGeo = (g) => {
      geometries.push(g);
      return g;
    };
    const regMat = (m) => {
      materials.push(m);
      return m;
    };

    // Extended horizon ground + crisp subtle dark blueprint grid
    const ground = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(140, 64)),
      regMat(
        new THREE.MeshStandardMaterial({
          color: 0x0d1013,
          roughness: 0.94,
          metalness: 0.02,
        })
      )
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(130, 52, 0x2c3237, 0x1b1f22);
    grid.position.y = 0.01;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.65;
        regMat(m);
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.65;
      regMat(grid.material);
    }
    scene.add(grid);

    // Sweeping closed route curve representing the optimized school corridor
    const routePoints = [
      new THREE.Vector3(-19, 0.06, 8),
      new THREE.Vector3(-11, 0.06, 13.5),
      new THREE.Vector3(0, 0.06, 9.5),
      new THREE.Vector3(12, 0.06, 12),
      new THREE.Vector3(20, 0.06, 3.5),
      new THREE.Vector3(15.5, 0.06, -9.5),
      new THREE.Vector3(4.5, 0.06, -12.5),
      new THREE.Vector3(-8.5, 0.06, -8.5),
      new THREE.Vector3(-18, 0.06, -3),
    ];
    const routeCurve = new THREE.CatmullRomCurve3(routePoints, true, 'catmullrom', 0.45);

    // Flat road ribbon mesh extruded cleanly along the curve (counter-clockwise upward facing)
    const roadTex = createRoadTexture(renderer.capabilities.getMaxAnisotropy());
    if (roadTex) textures.push(roadTex);

    const roadSegments = 160;
    const roadHalfWidth = 1.9;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    for (let i = 0; i <= roadSegments; i++) {
      const t = i / roadSegments;
      routeCurve.getPointAt(t, _pos);
      routeCurve.getTangentAt(t, _tan).normalize();
      side.crossVectors(up, _tan).normalize();

      positions.push(
        _pos.x - side.x * roadHalfWidth,
        0.04,
        _pos.z - side.z * roadHalfWidth,
        _pos.x + side.x * roadHalfWidth,
        0.04,
        _pos.z + side.z * roadHalfWidth
      );
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(t, 0, t, 1);

      if (i < roadSegments) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const roadGeo = regGeo(new THREE.BufferGeometry());
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);

    const roadMat = regMat(
      new THREE.MeshStandardMaterial({
        map: roadTex || null,
        color: roadTex ? 0xffffff : 0x243b64,
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Subtle glowing brand-yellow GPS rail along route edge
    const glowTubeGeo = regGeo(new THREE.TubeGeometry(routeCurve, 150, 0.09, 6, true));
    const glowTubeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd21f,
        emissive: 0xffd21f,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      })
    );
    const glowTube = new THREE.Mesh(glowTubeGeo, glowTubeMat);
    glowTube.position.y = 0.08;
    scene.add(glowTube);

    // Skipped detour dashed arc (representing fuel-saving bypass around an absent student's stop)
    const detourCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(12, 0.1, 12),
      new THREE.Vector3(16.5, 0.1, 17),
      new THREE.Vector3(21, 0.1, 10.5),
      new THREE.Vector3(20, 0.1, 3.5),
    ]);
    const detourGeo = regGeo(new THREE.BufferGeometry().setFromPoints(detourCurve.getPoints(36)));
    const detourMat = regMat(
      new THREE.LineDashedMaterial({
        color: 0x9a9fa3,
        dashSize: 0.75,
        gapSize: 0.55,
      })
    );
    const detourLine = new THREE.Line(detourGeo, detourMat);
    detourLine.computeLineDistances();
    scene.add(detourLine);

    // Composite route waypoint beacons along the optimized loop
    const beaconStops = [0.02, 0.24, 0.48, 0.72, 0.9];
    const beaconRings = [];
    const pinBaseGeo = regGeo(new THREE.CylinderGeometry(0.48, 0.62, 0.16, 18));
    const pinStemGeo = regGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 10));
    const pinGemGeo = regGeo(new THREE.OctahedronGeometry(0.36, 0));
    const ringGeo = regGeo(new THREE.RingGeometry(0.65, 0.85, 28));
    ringGeo.rotateX(-Math.PI / 2);

    const pinBaseMat = regMat(new THREE.MeshStandardMaterial({ color: 0x252a2e, roughness: 0.35, metalness: 0.25 }));
    const pinStemMat = regMat(new THREE.MeshStandardMaterial({ color: 0x9a9fa3, roughness: 0.3, metalness: 0.75 }));

    beaconStops.forEach((t, idx) => {
      routeCurve.getPointAt(t, _pos);
      routeCurve.getTangentAt(t, _tan).normalize();
      side.crossVectors(up, _tan).normalize();

      const group = new THREE.Group();
      group.position.set(_pos.x + side.x * 2.55, 0, _pos.z + side.z * 2.55);

      const isSchool = idx === 0;
      const base = new THREE.Mesh(pinBaseGeo, pinBaseMat);
      base.position.y = 0.08;
      group.add(base);

      const stem = new THREE.Mesh(pinStemGeo, pinStemMat);
      stem.position.y = 0.8;
      group.add(stem);

      const gemMat = regMat(
        new THREE.MeshStandardMaterial({
          color: isSchool ? 0xffd21f : 0x4ade80,
          emissive: isSchool ? 0xffd21f : 0x4ade80,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.35,
        })
      );
      const gem = new THREE.Mesh(pinGemGeo, gemMat);
      gem.position.y = 1.85;
      group.add(gem);

      const ringMat = regMat(
        new THREE.MeshBasicMaterial({
          color: isSchool ? 0xffd21f : 0x4ade80,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.06;
      group.add(ring);

      beaconRings.push({ ring, gem, phase: idx * 1.15 });
      scene.add(group);
    });

    // Instanced minimalist blue-white architectural campus blocks framing outer perimeter
    const blockCount = 46;
    const blockGeo = regGeo(new THREE.BoxGeometry(1, 1, 1));
    const blockMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.08,
      })
    );
    const buildings = new THREE.InstancedMesh(blockGeo, blockMat, blockCount);
    buildings.castShadow = !isSoftwareGl;
    buildings.receiveShadow = true;

    const palette = [0x1b1f22, 0x252a2e, 0x16191c, 0x2c3237, 0x1e2327];
    let placed = 0;
    for (let i = 0; i < blockCount; i++) {
      const angle = (i / blockCount) * Math.PI * 2 + (i % 3) * 0.08;
      const innerRing = i % 3 === 0;
      const radius = innerRing ? 27 + (i % 5) * 1.8 : 35 + (i % 7) * 2.1;
      const bx = Math.cos(angle) * radius;
      const bz = Math.sin(angle) * (radius * 0.8);
      const sx = 2.0 + ((i * 17) % 10) * 0.22;
      const sz = 2.0 + ((i * 13) % 9) * 0.24;
      const sy = 2.4 + ((i * 23) % 12) * 0.68;

      _dummy.position.set(bx, sy / 2, bz);
      _dummy.rotation.set(0, angle * 0.5, 0);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      buildings.setMatrixAt(placed, _dummy.matrix);
      _color.setHex(palette[i % palette.length]);
      buildings.setColorAt(placed, _color);
      placed++;
    }
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    buildings.computeBoundingSphere();
    scene.add(buildings);

    // Instanced stylized roadside trees (trunk + foliage canopy)
    const treeCount = 26;
    const trunkGeo = regGeo(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 8));
    const trunkMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.9 }));
    const foliageGeo = regGeo(new THREE.DodecahedronGeometry(0.95, 1));
    const foliageMat = regMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
    const leafColors = [0x1f3a2e, 0x244637, 0x2c5240, 0x4ade80, 0x2f3b36];

    for (let i = 0; i < treeCount; i++) {
      const t = (i + 0.35) / treeCount;
      routeCurve.getPointAt(t, _pos);
      routeCurve.getTangentAt(t, _tan).normalize();
      side.crossVectors(up, _tan).normalize();
      const offsetDir = i % 2 === 0 ? -1 : 1;
      const dist = 3.2 + (i % 3) * 1.1;
      const scale = 0.85 + ((i * 7) % 5) * 0.08;

      _dummy.position.set(_pos.x + side.x * offsetDir * dist, 0.5 * scale, _pos.z + side.z * offsetDir * dist);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(scale, scale, scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(i, _dummy.matrix);

      _dummy.position.y = 1.45 * scale;
      _dummy.scale.set(scale, scale * 1.1, scale);
      _dummy.updateMatrix();
      canopies.setMatrixAt(i, _dummy.matrix);
      _color.setHex(leafColors[i % leafColors.length]);
      canopies.setColorAt(i, _color);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    scene.add(trunks, canopies);

    // Floating telemetry nodes in atmosphere (single InstancedMesh draw call)
    const particleCount = 64;
    const particleGeo = regGeo(new THREE.OctahedronGeometry(0.16, 0));
    const particleMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffd21f,
        transparent: true,
        opacity: 0.35,
      })
    );
    const particles = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
    particles.frustumCulled = false;
    const particleSeeds = Array.from({ length: particleCount }, (_, i) => ({
      angle: (i / particleCount) * Math.PI * 2,
      radius: 10 + (i % 13) * 2.4,
      baseY: 3.5 + ((i * 19) % 10) * 0.9,
      speed: 0.14 + (i % 5) * 0.04,
      scale: 0.7 + (i % 4) * 0.25,
    }));
    scene.add(particles);

    // Interactive click-pulse radar ring expanding from the bus
    const pulseRingGeo = regGeo(new THREE.RingGeometry(0.8, 1.12, 36));
    pulseRingGeo.rotateX(-Math.PI / 2);
    const pulseRingMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffd21f,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.position.y = 0.12;
    scene.add(pulseRing);

    // Hero composite school bus
    const shadowTex = createContactShadowTexture();
    if (shadowTex) textures.push(shadowTex);
    const heroBus = buildSchoolBus(shadowTex);
    heroBus.group.scale.setScalar(1.12);
    scene.add(heroBus.group);

    // Pointer interaction state
    let pointerX = 0;
    let pointerY = 0;
    let dampedX = 0;
    let dampedY = 0;
    let pulseProgress = 1;
    let boostVelocity = 0;
    let busT = 0.18;
    let lastTime = performance.now();

    const handlePointerMove = (e) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerX = (e.clientX / w) * 2 - 1;
      pointerY = (e.clientY / h) * 2 - 1;
    };

    const handlePointerDown = (e) => {
      if (e.target && e.target.closest && e.target.closest('button, input, a, [data-testid="transit-map"]')) return;
      pulseProgress = 0;
      boostVelocity = 0.12;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let elapsed = 0;

    function afterDraw(cb) {
      const gl = renderer.getContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += delta;
      }

      // Smooth pointer damping
      dampedX = THREE.MathUtils.damp(dampedX, pointerX, 3.5, delta);
      dampedY = THREE.MathUtils.damp(dampedY, pointerY, 3.5, delta);
      boostVelocity = THREE.MathUtils.damp(boostVelocity, 0, 2.2, delta);

      // Gentle bus travel along route curve (respects Pause Live in app mode)
      const isAppMode = modeRef.current === 'app';
      const shouldMove = !prefersReducedMotion && (!isAppMode || simRef.current);
      if (shouldMove) {
        const baseSpeed = isAppMode ? 0.032 : 0.048 + progressRef.current * 0.012;
        busT = (busT + delta * (baseSpeed + boostVelocity)) % 1;
      }
      routeCurve.getPointAt(busT, _pos);
      routeCurve.getTangentAt(busT, _tan).normalize();

      heroBus.group.position.set(_pos.x, 0.04, _pos.z);
      _lookTarget.set(_pos.x + _tan.x, 0.04, _pos.z + _tan.z);
      heroBus.group.lookAt(_lookTarget);

      // Subtle chassis bounce & wheel spin
      heroBus.chassis.position.y = !shouldMove ? 0 : Math.sin(elapsed * 9.5) * 0.032;
      if (shouldMove) {
        const spin = delta * (6.5 + boostVelocity * 28);
        heroBus.wheels.forEach((w) => {
          w.rotation.x += spin;
        });
      }

      // Waypoint beacon animation
      beaconRings.forEach(({ ring, gem, phase }) => {
        const wave = ((elapsed * 0.7 + phase) % 1);
        ring.scale.setScalar(1 + wave * 1.45);
        ring.material.opacity = prefersReducedMotion ? 0.35 : (1 - wave) * 0.55;
        gem.rotation.y = elapsed * 1.2 + phase;
        gem.position.y = 1.85 + Math.sin(elapsed * 2.2 + phase) * 0.14;
      });

      // Click radar pulse ring
      if (pulseProgress < 1) {
        pulseProgress = Math.min(1, pulseProgress + delta * 1.4);
        pulseRing.position.set(_pos.x, 0.14, _pos.z);
        pulseRing.scale.setScalar(1 + pulseProgress * 12);
        pulseRingMat.opacity = (1 - pulseProgress) * 0.7;
      } else {
        pulseRingMat.opacity = 0;
      }

      // Floating telemetry particles
      for (let i = 0; i < particleCount; i++) {
        const p = particleSeeds[i];
        const a = p.angle + elapsed * p.speed * 0.3;
        _dummy.position.set(
          Math.cos(a) * p.radius,
          p.baseY + Math.sin(elapsed * 1.1 + i) * 0.45,
          Math.sin(a) * (p.radius * 0.76)
        );
        _dummy.rotation.set(elapsed * 0.4 + i, elapsed * 0.6 + i, 0);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        particles.setMatrixAt(i, _dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;

      // Smoothly transition camera framing between Intro and full-app background modes
      const roleYaw = roleRef.current === 'schools' ? 0.36 : roleRef.current === 'drivers' ? -0.38 : 0;
      const orbitAmp = isAppMode ? 0.28 : 0.45;
      const driftAmp = isAppMode ? 0.12 : 0.16;
      const orbitAngle = roleYaw + dampedX * orbitAmp + (prefersReducedMotion ? 0 : Math.sin(elapsed * 0.18) * driftAmp);
      const radius = (isAppMode ? 39.5 : 33.5) - dampedY * 2.5;
      const camHeight = (isAppMode ? 17.5 : 13.8) + dampedY * -2.0;
      _camGoal.set(Math.sin(orbitAngle) * radius, camHeight, Math.cos(orbitAngle) * radius);
      camera.position.lerp(_camGoal, 1 - Math.exp(-3.0 * delta));
      camera.lookAt(0, isAppMode ? 0.2 : -1.6, 0.5);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleResize);

      heroBus.disposeBag.forEach((item) => item.dispose?.());
      geometries.forEach((g) => g.dispose?.());
      materials.forEach((m) => m.dispose?.());
      textures.forEach((t) => t.dispose?.());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 w-full h-full" aria-hidden="true" />;
};
