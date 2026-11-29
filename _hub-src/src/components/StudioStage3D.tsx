import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Environment, Html, Line, OrbitControls, useGLTF, useProgress, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PRODUCTS, type CameraAngle, type Preset, type ProductId, type StageSpec } from '../data/products';

export type LightMood = 'soft' | 'rim' | 'warm';

export interface StageExtras {
  /** SceneView: show the triangles. */
  wireframe: boolean;
  /** 3D AR Viewer: studio lighting setup. */
  light: LightMood;
  /** Will It Fit: units of the dimension labels. */
  units: 'cm' | 'in';
  /** Shopify: glaze colour of the pot. */
  tint: string;
}

interface StudioStage3DProps {
  productId: ProductId;
  cameraAngle: CameraAngle;
  autoRotate: boolean;
  qa: boolean;
  extras: StageExtras;
  /** Real size of the product in metres, once loaded. */
  onMeasured?: (size: THREE.Vector3) => void;
}

interface Bounds {
  center: THREE.Vector3;
  size: THREE.Vector3;
  radius: number;
  /** A few thousand surface points in world space, for tight framing. */
  points: THREE.Vector3[];
  /** Extra points to keep in frame (dimension lines), not part of the object. */
  pad?: THREE.Vector3[];
}

class CanvasErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const DEG = Math.PI / 180;
const FOV = 32;

/** Real-scale model (metres), pivot on the floor, centred on X/Z. */
function Product({
  url,
  yaw,
  drop,
  lift = 0,
  metalRoughness = 1,
  tint,
  tintMesh,
  wireframe = false,
  receive = false,
  onBounds,
}: {
  url: string;
  yaw: number;
  drop?: string;
  /** Height of the surface the model rests on. */
  lift?: number;
  metalRoughness?: number;
  tint?: string;
  tintMesh?: string;
  wireframe?: boolean;
  /** Furniture under the product receives its shadow; the product itself does not (no self-shadow acne). */
  receive?: boolean;
  onBounds: (b: Bounds) => void;
}) {
  const gltf = useGLTF(url, false, true);
  const scene = useMemo(() => {
    const root = gltf.scene.clone(true);
    if (drop) {
      // e.g. the camera strap: draped in mid-air it reads as floating.
      const gone: THREE.Object3D[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        const name = (m.material as THREE.Material | undefined)?.name ?? '';
        if (m.isMesh && (name.includes(drop) || m.name.includes(drop))) gone.push(m);
      });
      gone.forEach((o) => o.removeFromParent());
    }
    root.rotation.y = yaw;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    root.position.set(-center.x, lift - box.min.y, -center.z);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = receive;
        // Own materials, so tint and wireframe never leak into the cached GLTF.
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        m.material = mat;
        mat.userData.baseColor = mat.color.clone();
        if ('envMapIntensity' in mat) mat.envMapIntensity = 1;
        if (metalRoughness !== 1 && (mat.metalness ?? 0) > 0.3) {
          mat.roughness = Math.min(1, Math.max(mat.roughness, 0.35) * metalRoughness);
        }
        // Sharp, moiré-free textures at grazing angles (slatted doors, leather grain).
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
          const t = mat?.[key] as THREE.Texture | null | undefined;
          if (t) t.anisotropy = 8;
        }
      }
    });
    return root;
  }, [gltf.scene, yaw, drop, lift, metalRoughness, receive]);

  useEffect(() => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const base = mat.userData.baseColor as THREE.Color | undefined;
      const tinted = !tintMesh || m.name.includes(tintMesh);
      if (base) mat.color.copy(base).multiply(new THREE.Color(tinted ? (tint ?? '#ffffff') : '#ffffff'));
      mat.wireframe = wireframe;
    });
  }, [scene, tint, tintMesh, wireframe]);

  useLayoutEffect(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const points: THREE.Vector3[] = [];
    let total = 0;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) total += m.geometry.attributes.position.count;
    });
    const step = Math.max(1, Math.floor(total / 3000));
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += step) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    onBounds({ center, size, radius: size.length() / 2, points });
  }, [scene, onBounds]);

  return <primitive object={scene} />;
}

/**
 * Key light on top of the HDRI: lifts the dark materials without flattening them, and casts
 * the real shadow. With `sun`, it sits where the HDRI's own main light is (window, sun), so the
 * shadow falls the way the room says it should.
 */
function KeyLight({
  bounds,
  intensity,
  mood,
  fill,
  sun,
  rotation,
  extent,
}: {
  bounds: Bounds;
  intensity: number;
  mood: LightMood;
  fill: boolean;
  sun?: StageSpec['sun'];
  rotation: number;
  extent: number;
}) {
  const s = Math.max(bounds.size.x, bounds.size.z, bounds.size.y);
  const c = bounds.center;
  const key =
    mood === 'rim'
      ? { dir: new THREE.Vector3(-1.2, 2.2, -3), i: intensity * 4, color: '#ffffff' }
      : mood === 'warm'
        ? { dir: new THREE.Vector3(3, 1.4, 1.2), i: intensity * 2.6, color: '#ffc58a' }
        : sun
          ? { dir: new THREE.Vector3(...sun.dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation), i: intensity, color: '#fff6ea' }
          : { dir: new THREE.Vector3(1.5, 3, 2.5), i: intensity, color: '#ffffff' };
  key.dir.normalize();
  const dist = Math.max(extent * 3, 2);
  const target = useMemo(() => new THREE.Object3D(), []);
  target.position.set(c.x, 0, c.z);
  const softness = sun?.softness ?? 10;
  return (
    <>
      <primitive object={target} />
      <directionalLight
        key={`${mood}-${softness}`}
        target={target}
        position={[c.x + key.dir.x * dist, key.dir.y * dist, c.z + key.dir.z * dist]}
        intensity={key.i}
        color={key.color}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={softness}
        shadow-blurSamples={16}
        shadow-bias={-0.0004}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={dist * 0.2}
        shadow-camera-far={dist * 2}
      />
      {/* Soft fill from the left, so a dark body never blocks up on its shadow side. */}
      {fill && <directionalLight position={[c.x - s * 3, c.y + s * 1, c.z + s * 1.5]} intensity={intensity * 0.8} />}
    </>
  );
}

/** Invisible floor that only shows the cast shadow, over the projected HDRI floor. */
function ShadowCatcher({ extent, opacity }: { extent: number; opacity: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0004, 0]} receiveShadow>
      <planeGeometry args={[extent * 4, extent * 4]} />
      <shadowMaterial transparent opacity={opacity} color="#1a1208" depthWrite={false} />
    </mesh>
  );
}

/** Studio plinth with a softly rounded top edge. */
function Plinth({
  radius,
  height,
  color,
  roughness,
  texture,
}: {
  radius: number;
  height: number;
  color: string;
  roughness: number;
  texture?: string;
}) {
  const maps = useTexture(
    texture
      ? { map: `${texture}_diff.webp`, normalMap: `${texture}_nor_gl.webp`, roughnessMap: `${texture}_rough.webp` }
      : {},
  ) as { map?: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture };
  useMemo(() => {
    for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) {
      if (!t) continue;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2.5, 1.4);
      t.anisotropy = 8;
    }
    if (maps.map) maps.map.colorSpace = THREE.SRGBColorSpace;
  }, [maps]);
  const geometry = useMemo(() => {
    // Textured: a plain cylinder, planar UVs on the top so the plaster reads flat, not as rings.
    if (texture) return new THREE.CylinderGeometry(radius, radius, height, 96, 1).translate(0, height / 2, 0);
    // Clean studio plinth: a small rounded edge catches a highlight, like a real turned plinth.
    const b = Math.min(radius, height) * 0.05;
    const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(radius, 0), new THREE.Vector2(radius, height - b)];
    for (let i = 1; i <= 8; i++) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - b + Math.cos(a) * b, height - b + Math.sin(a) * b));
    }
    pts.push(new THREE.Vector2(0, height));
    return new THREE.LatheGeometry(pts, 128);
  }, [radius, height, texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const bounds = useMemo<Bounds>(() => {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      for (const r of [radius, radius * 0.6, radius * 0.2]) points.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    return {
      center: new THREE.Vector3(0, height / 2, 0),
      size: new THREE.Vector3(radius * 2, height, radius * 2),
      radius: Math.hypot(radius, height / 2),
      points,
    };
  }, [radius, height]);
  return (
    <>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={roughness} metalness={0} {...maps} />
      </mesh>
      <FootprintShadow bounds={bounds} opacity={0.85} round={1} />
    </>
  );
}

/**
 * Soft contact shadow drawn from the footprint: a tight dark core plus a wide penumbra.
 * Deterministic and cheap, and it reads on any HDRI floor.
 */
function FootprintShadow({
  bounds,
  opacity,
  round,
  base = 0,
  core: coreStrength = 1,
  penumbra = 0.35,
}: {
  bounds: Bounds;
  opacity: number;
  round: number;
  base?: number;
  core?: number;
  penumbra?: number;
}) {
  const span = 1.9;
  const texture = useMemo(() => {
    const W = 512;
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const ctx = c.getContext('2d')!;
    // alphaMap reads the green channel: white shapes on black.
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, W);
    const extent = Math.max(bounds.size.x, bounds.size.z) * span;
    const toPx = (v: number, c0: number) => ((v - c0) / extent + 0.5) * W;
    // 1. Wide, faint penumbra from the footprint.
    const fx = bounds.size.x / extent;
    const fz = bounds.size.z / extent;
    ctx.filter = `blur(${W * 0.06}px)`;
    ctx.fillStyle = `rgba(255,255,255,${penumbra})`;
    ctx.beginPath();
    ctx.roundRect((W - W * fx) / 2, (W - W * fz) / 2, W * fx, W * fz, Math.min(fx, fz) * W * round);
    ctx.fill();
    // 2. Contact core: surface points near the floor, darker the lower they are.
    const core = document.createElement('canvas');
    core.width = core.height = W;
    const cc = core.getContext('2d')!;
    const h = Math.max(bounds.size.y, 1e-3);
    const dot = Math.max(2, W * 0.012);
    for (const p of bounds.points) {
      const k = 1 - (p.y - base) / (h * 0.45);
      if (k <= 0) continue;
      cc.fillStyle = `rgba(255,255,255,${Math.min(1, k * k * 0.35 * coreStrength).toFixed(3)})`;
      cc.beginPath();
      cc.arc(toPx(p.x, bounds.center.x), toPx(p.z, bounds.center.z), dot * (1.6 - k * 0.6), 0, Math.PI * 2);
      cc.fill();
    }
    ctx.filter = `blur(${W * 0.012}px)`;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(core, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }, [bounds, round, coreStrength, base, penumbra]);
  useEffect(() => () => texture.dispose(), [texture]);
  const size = Math.max(bounds.size.x, bounds.size.z) * span;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bounds.center.x, base + 0.0008, bounds.center.z]} renderOrder={1}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial color="#000000" alphaMap={texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * The real HDRI projected on a ground disc, so the floor recedes with the same perspective
 * as the object standing on it. The JPG is already tonemapped: no tonemapping on top.
 */
function GroundedBackground({ url, height, radius, rotation, intensity }: { url: string; height: number; radius: number; rotation: number; intensity: number }) {
  const tex = useLoader(THREE.TextureLoader, url);
  const sky = useMemo(() => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const s = new GroundedSkybox(tex, height, radius, 96);
    s.position.y = height - 0.01;
    s.rotation.y = rotation;
    const m = s.material as THREE.MeshBasicMaterial;
    m.toneMapped = false;
    m.color.setScalar(intensity);
    return s;
  }, [tex, height, radius, rotation, intensity]);
  useEffect(() => () => sky.geometry.dispose(), [sky]);
  return <primitive object={sky} />;
}

/** A piece of furniture under the product (side table), with its own shadow on the floor. */
function Support({ url, opacity }: { url: string; opacity: number }) {
  const [b, setB] = useState<Bounds | null>(null);
  return (
    <>
      <Product url={url} yaw={0} receive onBounds={setB} />
      {b && <FootprintShadow bounds={b} opacity={opacity} round={0.5} />}
    </>
  );
}

/** Will It Fit: real dimensions drawn on the floor and up the side, in cm. */
function Dimensions({ size, color, units }: { size: THREE.Vector3; color: string; units: 'cm' | 'in' }) {
  // Wide cards: the height pill sits left of its line, over the floor. Narrow cards: above it.
  const narrow = useThree((st) => st.size.width) < 520;
  const hw = size.x / 2;
  const hd = size.z / 2;
  const gap = Math.max(0.06, size.y * 0.12);
  const tick = gap * 0.35;
  const y = 0.004;
  const cm = (m: number) => (units === 'in' ? `${Math.round((m * 100) / 2.54)} in` : `${Math.round(m * 100)} cm`);
  // A light halo under each line keeps it readable on any floor.
  const seg = (a: [number, number, number], b: [number, number, number], k: string) => (
    <group key={k}>
      <Line points={[a, b]} color="#ffffff" lineWidth={6} transparent opacity={0.85} depthWrite={false} renderOrder={1} />
      <Line points={[a, b]} color={color} lineWidth={2.5} transparent opacity={1} depthWrite={false} renderOrder={2} />
    </group>
  );
  // Labels sit beside their line, never on it: `shift` moves the pill off the anchor point.
  const label = (pos: [number, number, number], text: string, shift: string) => (
    <Html position={pos} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <span className="dim-pill" style={{ display: 'block', transform: shift, whiteSpace: 'nowrap' }}>
        {text}
      </span>
    </Html>
  );
  return (
    <group>
      {seg([-hw, y, hd + gap], [hw, y, hd + gap], 'w')}
      {seg([-hw, y, hd + gap - tick], [-hw, y, hd + gap + tick], 'w1')}
      {seg([hw, y, hd + gap - tick], [hw, y, hd + gap + tick], 'w2')}
      {seg([hw + gap, y, -hd], [hw + gap, y, hd], 'd')}
      {seg([hw + gap - tick, y, -hd], [hw + gap + tick, y, -hd], 'd1')}
      {seg([hw + gap - tick, y, hd], [hw + gap + tick, y, hd], 'd2')}
      {seg([-hw - gap, 0, hd], [-hw - gap, size.y, hd], 'h')}
      {seg([-hw - gap - tick, size.y, hd], [-hw - gap + tick, size.y, hd], 'h1')}
      {seg([-hw - gap - tick, 0, hd], [-hw - gap + tick, 0, hd], 'h2')}
      {label([0, y, hd + gap], cm(size.x), 'translate(-50%, 8px)')}
      {label([hw + gap, y, hd], cm(size.z), 'translate(-30%, 12px)')}
      {narrow
        ? label([-hw - gap, size.y, hd], cm(size.y), 'translate(-50%, calc(-100% - 10px))')
        : label([-hw - gap, size.y / 2, hd], cm(size.y), 'translate(calc(-100% - 10px), -50%)')}
    </group>
  );
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Frames the bounds so the object fills ~78 % of the safe area, above the control dock. */
function CameraRig({
  bounds,
  angle,
  autoRotate,
  azimuth,
  elevation,
  interactive,
  instant,
  presets,
}: {
  bounds: Bounds | null;
  presets?: { detail?: Preset; profile?: Preset };
  angle: CameraAngle;
  autoRotate: boolean;
  azimuth: number;
  elevation: number;
  interactive: boolean;
  instant: boolean;
}) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const anim = useRef<{ t: number; from: THREE.Vector3; to: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const [limits, setLimits] = useState({ min: 0.5, max: 6 });
  const lastBounds = useRef<Bounds | null>(null);

  useEffect(() => {
    if (!bounds) return;
    const persp = camera as THREE.PerspectiveCamera;
    persp.aspect = size.width / Math.max(size.height, 1);
    persp.fov = FOV;
    const custom = angle === 'detail' ? presets?.detail : angle === 'profile' ? presets?.profile : undefined;
    const preset = custom
      ? { az: azimuth + custom.daz, el: custom.el, k: custom.k }
      : angle === 'detail'
        ? { az: azimuth - 14, el: elevation + 10, k: 0.62 }
        : angle === 'profile'
          ? { az: azimuth + 58, el: Math.max(12, elevation - 10), k: 1.0 }
          : { az: azimuth, el: elevation, k: 1.0 };
    const dirFor = (az: number, el: number) =>
      new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
    const corners = bounds.pad ? [...bounds.points, ...bounds.pad] : bounds.points;
    // Safe area in NDC: object spans ~80 % of the width and sits between the dock and the top edge.
    // The control dock covers ~76 px at the bottom of the card.
    const safe = { x: 0.8, yMin: -1 + (2 * 76) / Math.max(size.height, 200) + 0.05, yMax: 0.8 };
    const fitAt = (az: number, el: number) => {
      let target = bounds.center.clone();
      // Start far enough that no framing point (e.g. the table edge) sits behind the camera.
      let dist = Math.max(bounds.radius, ...corners.map((c) => c.distanceTo(bounds.center))) * 3;
      const dir = dirFor(az, el);
      const p = new THREE.Vector3();
      for (let i = 0; i < 6; i++) {
        persp.position.copy(target).addScaledVector(dir, dist);
        persp.lookAt(target);
        persp.updateMatrixWorld(true);
        persp.updateProjectionMatrix();
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const c of corners) {
          p.copy(c).project(persp);
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        }
        const sx = Math.max(Math.abs(minX), Math.abs(maxX)) / safe.x;
        const sy = (maxY - minY) / (safe.yMax - safe.yMin);
        dist *= Math.max(sx, sy);
        // Move the look-at point so the projected box is centred in the safe band.
        const want = (safe.yMax + safe.yMin) / 2;
        const now = (maxY + minY) / 2;
        const visibleH = 2 * Math.tan((FOV * DEG) / 2) * dist;
        target = target.clone().add(new THREE.Vector3(0, ((now - want) / 2) * visibleH * Math.cos(el * DEG), 0));
      }
      return { dist, target };
    };
    const hero = fitAt(preset.az, preset.el);
    // While it turns, keep the widest pose inside the frame too.
    let worst = hero.dist;
    if (angle === 'hero') for (let a = 0; a < 360; a += 45) worst = Math.max(worst, fitAt(a, preset.el).dist * 0.92);
    const dist = Math.max(hero.dist, Math.min(worst, hero.dist * 1.12));
    const d = dist * preset.k;
    const target = hero.target;
    const dir = dirFor(preset.az, preset.el);
    const r = bounds.radius;
    const to = target.clone().addScaledVector(dir, d);
    const lim = { min: Math.max(r * 0.8, dist * 0.45), max: dist * 1.5 };
    setLimits(lim);
    persp.near = Math.max(0.005, d / 100);
    persp.far = d * 60;
    persp.updateProjectionMatrix();
    const c = controls.current;
    // Apply the new zoom limits now: the first update would otherwise clamp to the previous ones.
    if (c) {
      c.minDistance = lim.min;
      c.maxDistance = lim.max;
    }
    if (instant || prefersReducedMotion()) {
      lastBounds.current = bounds;
      camera.position.copy(to);
      c?.target.copy(target);
      anim.current = null;
    } else {
      // Entry: distance x1.06 -> 1.00, azimuth -12° -> 0 over 550 ms.
      const startDir = dirFor(preset.az - 12, preset.el);
      const isEntry = lastBounds.current !== bounds;
      const from = isEntry ? target.clone().addScaledVector(startDir, d * 1.06) : camera.position.clone();
      camera.position.copy(from);
      anim.current = { t: 0, from, to, target };
      lastBounds.current = bounds;
      c?.target.copy(target);
    }
    c?.update();
  }, [bounds, angle, azimuth, elevation, size.width, size.height, camera, instant, presets]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const a = anim.current;
    c.autoRotate = autoRotate && !a;
    if (a) {
      a.t = Math.min(1, a.t + delta / 0.55);
      // cubic-bezier(0.05, 0.7, 0.1, 1) approximated by an ease-out quint
      const e = 1 - Math.pow(1 - a.t, 5);
      camera.position.lerpVectors(a.from, a.to, e);
      c.target.copy(a.target);
      if (a.t >= 1) anim.current = null;
    }
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={interactive}
      enablePan={false}
      enableZoom={interactive}
      minDistance={limits.min}
      maxDistance={limits.max}
      minPolarAngle={0.35}
      maxPolarAngle={Math.PI / 2 - 0.06}
      autoRotateSpeed={0.5}
      enableDamping
      dampingFactor={0.08}
      onStart={() => {
        anim.current = null;
      }}
    />
  );
}

function LoadingVeil({ color, text, poster }: { color: string; text: string; poster: string }) {
  const { active, progress } = useProgress();
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (!active && progress >= 100) {
      const t = setTimeout(() => setShown(false), 150);
      return () => clearTimeout(t);
    }
    setShown(true);
  }, [active, progress]);
  if (!shown) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex items-end justify-center bg-cover bg-center pb-20"
      style={{ backgroundColor: color, backgroundImage: `url(${poster})` }}
    >
      <span className="rounded-full px-3 py-1.5 text-xs font-medium tracking-wide backdrop-blur-md" style={{ color: text, backgroundColor: `${color}CC` }}>
        Loading 3D… {Math.round(progress)}%
      </span>
    </div>
  );
}

export function StudioStage3D({ productId, cameraAngle, autoRotate, qa, extras, onMeasured }: StudioStage3DProps) {
  const product = PRODUCTS[productId];
  const { theme } = product;
  const stage = useMemo<StageSpec>(() => {
    if (!qa) return product.stage;
    const q = new URLSearchParams(window.location.search);
    const num = (k: string, v: number) => (q.has(k) ? Number(q.get(k)) : v);
    const st = product.stage;
    const hdr = q.get('hdr');
    return {
      ...st,
      ...(hdr ? { hdri: `/assets/hub-2026-media/hdri/${hdr}_1k.hdr`, bg: `/assets/hub-2026-media/hdri/${hdr}_bg.jpg` } : {}),
      envRotation: num('rot', st.envRotation),
      exposure: num('exp', st.exposure),
      envIntensity: num('env', st.envIntensity),
      azimuth: num('az', st.azimuth),
      elevation: num('el', st.elevation),
      yaw: num('yaw', st.yaw),
      keyLight: num('key', st.keyLight),
      groundHeight: num('gh', st.groundHeight),
      groundRadius: num('gr', st.groundRadius),
      bgIntensity: num('bgi', st.bgIntensity),
      metalRoughness: num('mr', st.metalRoughness ?? 1),
      plinth: st.plinth && { ...st.plinth, radius: num('pr', st.plinth.radius), height: num('ph', st.plinth.height) },
    };
  }, [qa, product.stage]);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [interactive, setInteractive] = useState(true);
  const plinth = stage.plinth;
  const support = stage.support;
  const lift = plinth?.height ?? support?.top ?? 0;

  useEffect(() => {
    setBounds(null);
  }, [productId]);

  const onBounds = useCallback(
    (b: Bounds) => {
      onMeasured?.(b.size.clone());
      if (plinth) {
        // Frame the product with the top of its plinth and a little of its side: it rests on something real.
        const pad: THREE.Vector3[] = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          pad.push(new THREE.Vector3(Math.cos(a) * plinth.radius, plinth.height, Math.sin(a) * plinth.radius));
        }
        return setBounds({ ...b, pad });
      }
      if (support) {
        // The product with the front of the table top: it rests on something real, in a room.
        const t = support.top;
        const [hx, front, back] = support.pad ?? [0.2, 0.17, -0.12];
        const pad = [
          [-hx, t, front], [hx, t, front], [-hx, t, back], [hx, t, back],
        ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
        return setBounds({ ...b, pad });
      }
      if (productId !== 'willitfit') return setBounds(b);
      // Will It Fit draws dimension lines around the object: keep them and their pills in frame.
      const gap = Math.max(0.06, b.size.y * 0.12) + 0.08;
      const hw = b.size.x / 2 + gap;
      const hd = b.size.z / 2 + gap;
      const extra = [
        [-hw, 0, -hd], [hw, 0, -hd], [-hw, 0, hd], [hw, 0, hd], [-hw, b.size.y, b.size.z / 2],
        [0, 0, hd + 0.3], [hw, 0, b.size.z / 2 + 0.35], [-hw - 0.3, b.size.y + 0.3, b.size.z / 2],
      ].map(([x, y, z]) => new THREE.Vector3(b.center.x + x, y, b.center.z + z));
      setBounds({ ...b, pad: extra });
    },
    [productId, plinth, support, onMeasured],
  );

  useEffect(() => {
    // On touch screens a full-width canvas would trap page scrolling: keep it as a picture there.
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    setInteractive(!coarse);
  }, []);

  const fallback = (
    <div className="flex h-full w-full items-center justify-center p-8 text-center" style={{ color: theme.textMuted }}>
      <p className="text-sm">3D is not available in this browser.</p>
    </div>
  );

  const isArmv = productId === 'armv';
  const mood: LightMood = isArmv ? extras.light : 'soft';
  const envFactor = mood === 'rim' ? 0.5 : mood === 'warm' ? 0.75 : 1;
  // Half-size of the shadow map's footprint: the object, its plinth or table, and room for the cast shadow.
  const shadowExtent = bounds ? Math.max(bounds.size.x, bounds.size.z, bounds.size.y + lift) * 1.6 + 0.2 : 1;

  return (
    <div
      className="relative h-full w-full select-none"
      style={{ backgroundColor: theme.surfaceHigh }}
      role="img"
      aria-label={`Interactive 3D view: ${stage.usage}. Drag to turn it.`}
    >
      <CanvasErrorBoundary fallback={fallback}>
        <Canvas
          key={productId}
          dpr={[1.5, 2]}
          shadows="variance"
          camera={{ position: [2, 1.2, 2.5], fov: FOV, near: 0.01, far: 100 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: stage.exposure, preserveDrawingBuffer: qa }}
          style={{ touchAction: interactive ? 'none' : 'pan-y' }}
        >
          <Suspense fallback={null}>
            <Environment
              files={stage.hdri}
              background={false}
              environmentIntensity={stage.envIntensity * envFactor}
              environmentRotation={[0, stage.envRotation, 0]}
            />
            <GroundedBackground
              url={stage.bg}
              height={stage.groundHeight}
              radius={stage.groundRadius}
              rotation={stage.envRotation}
              intensity={stage.bgIntensity}
            />
            {plinth && <Plinth {...plinth} />}
            {support && <Support url={support.model} opacity={stage.shadowOpacity * 0.8} />}
            <Product
              url={stage.model}
              yaw={stage.yaw}
              drop={isArmv ? 'strap' : undefined}
              lift={lift}
              metalRoughness={stage.metalRoughness}
              tint={productId === 'shopify' ? extras.tint : undefined}
              tintMesh={stage.tintMesh}
              wireframe={productId === 'sceneview' && extras.wireframe}
              onBounds={onBounds}
            />
            {bounds && (
              <KeyLight
                bounds={bounds}
                intensity={stage.keyLight}
                mood={mood}
                fill={isArmv}
                sun={stage.sun}
                rotation={stage.envRotation}
                extent={shadowExtent}
              />
            )}
            {bounds && <ShadowCatcher extent={shadowExtent} opacity={stage.sun?.opacity ?? 0.3} />}
            {bounds && (
              <FootprintShadow
                bounds={bounds}
                base={lift}
                opacity={stage.shadowOpacity}
                core={stage.shadowCore ?? 1}
                penumbra={stage.penumbra}
                round={productId === 'willitfit' ? 0.2 : 0.5}
              />
            )}
            {bounds && productId === 'willitfit' && <Dimensions size={bounds.size} color={theme.accent} units={extras.units} />}
          </Suspense>
          <CameraRig
            bounds={bounds}
            angle={cameraAngle}
            autoRotate={autoRotate && !qa}
            azimuth={stage.azimuth}
            elevation={stage.elevation}
            interactive={interactive}
            instant={qa}
            presets={stage.presets}
          />
        </Canvas>
      </CanvasErrorBoundary>
      <LoadingVeil color={theme.surfaceHigh} text={theme.text} poster={`/assets/hub-2026-media/posters/${productId}.webp`} />
    </div>
  );
}
