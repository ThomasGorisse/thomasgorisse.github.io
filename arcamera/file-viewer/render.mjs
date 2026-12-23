import * as THREE from './vendor/three.module.min.mjs';

const wrap = {
  33071: THREE.ClampToEdgeWrapping,
  33648: THREE.MirroredRepeatWrapping,
  10497: THREE.RepeatWrapping,
};

const MAX_PIXELS = 40_000_000;
export class ModelRenderer {
  constructor(canvas, onFrame, onNotice, onError) {
    this.canvas = canvas;
    this.onFrame = onFrame;
    this.onNotice = onNotice;
    this.onError = onError;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
    this.renderer.setClearColor(0, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.005, 100);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.scene.add(new THREE.HemisphereLight(0xfffaf2, 0x627086, 0.72));
    const key = new THREE.DirectionalLight(0xfff6eb, 1.75);
    key.position.set(3.2, 5.2, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -1.5,
      right: 1.5,
      top: 1.5,
      bottom: -1.5,
      near: 0.1,
      far: 12,
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.00015;
    key.shadow.normalBias = 0.002;
    key.shadow.radius = 3;
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight(0xdce8ff, 0.55);
    fill.position.set(-4, 2.2, -2.8);
    this.scene.add(fill);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.ShadowMaterial({ opacity: 0.24, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.floor = floor;
    this.environment = this.makeEnvironment();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.32;
    this.textures = new Map();
    this.bitmaps = [];
    this.visible = true;
    this.resizeObserver = new ResizeObserver(() => this.invalidate());
    this.resizeObserver.observe(canvas);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      this.visible = entries[0].isIntersecting;
      if (this.visible) this.invalidate();
    });
    this.intersectionObserver.observe(canvas);
    this.abort = new AbortController();
    const opts = { signal: this.abort.signal };
    document.addEventListener(
      'visibilitychange',
      () => this.invalidate(),
      opts,
    );
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.onError();
      },
      opts,
    );
    this.bindGestures(opts);
    this.reset();
  }
  makeEnvironment() {
    // A small generated studio environment supplies diffuse and specular light
    // for metallic glTF materials without any additional assets or requests.
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x6b7280);
    const geometry = new THREE.PlaneGeometry(4, 4);
    const lights = [];
    for (const [x, y, z, intensity] of [
      [2, 3, 2, 2.4],
      [-3, 1, -1, 1.0],
      [0, 2, -3, 1.4],
    ]) {
      const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(intensity, intensity, intensity),
      });
      const plane = new THREE.Mesh(geometry, material);
      plane.position.set(x, y, z);
      plane.lookAt(0, 0, 0);
      room.add(plane);
      lights.push(material);
    }
    const generator = new THREE.PMREMGenerator(this.renderer);
    const target = generator.fromScene(room, 0.06);
    generator.dispose();
    geometry.dispose();
    lights.forEach((m) => m.dispose());
    return target;
  }
  async setModel(data) {
    this.clear();
    const generation = this.generation;
    const pixels = data.images.reduce((n, i) => n + i.width * i.height, 0);
    // Several 4K textures would not fit in a phone's memory: draw them smaller.
    const shrink = Math.min(1, Math.sqrt(MAX_PIXELS / (pixels || 1)));
    let queue = Promise.resolve();
    const bitmaps = await Promise.all(
      data.images.map(async (image) => {
        const turn = queue;
        let done;
        if (shrink < 1) queue = new Promise((resolve) => (done = resolve));
        try {
          await turn;
          return await createImageBitmap(
            new Blob([image.bytes], { type: image.mime }),
            {
              imageOrientation: 'none',
              colorSpaceConversion: 'none',
              premultiplyAlpha: 'none',
              ...(shrink < 1 && {
                resizeWidth: Math.max(1, Math.round(image.width * shrink)),
                resizeHeight: Math.max(1, Math.round(image.height * shrink)),
                resizeQuality: 'high',
              }),
            },
          );
        } catch {
          return null;
        } finally {
          done?.();
        }
      }),
    );
    if (generation !== this.generation) {
      bitmaps.forEach((b) => b?.close());
      return false;
    }
    this.bitmaps = bitmaps;
    if (bitmaps.some((b) => !b)) this.onNotice('missing-texture');
    for (const chunk of data.chunks) {
      const geometry = new THREE.BufferGeometry();
      for (const [key, name, size] of [
        ['p', 'position', 3],
        ['n', 'normal', 3],
        ['c', 'color', chunk.colorSize],
        ['uv', 'uv', 2],
      ]) {
        if (chunk[key])
          geometry.setAttribute(
            name,
            new THREE.BufferAttribute(chunk[key], size),
          );
      }
      const mesh = new THREE.Mesh(
        geometry,
        this.makeMaterial(
          data.materials[chunk.material],
          !!chunk.c,
          !!chunk.uv,
        ),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.radius =
      Math.hypot(
        ...data.max.map((v, i) => (v - data.min[i]) / data.span / 2),
      ) || 0.5;
    this.floor.position.y = (data.min[1] - data.center[1]) / data.span - 0.003;
    this.renderer.shadowMap.needsUpdate = true;
    // The full-resolution geometry is still in the worker; only retain bounds here.
    this.data = {
      min: data.min,
      max: data.max,
      center: data.center,
      span: data.span,
    };
    this.reset();
    this.draw();
    return true;
  }
  texture(spec, srgb = false) {
    if (spec === undefined) return null;
    if (typeof spec === 'number') spec = { image: spec };
    const key = JSON.stringify([spec, srgb]);
    if (this.textures.has(key)) return this.textures.get(key);
    const bitmap = this.bitmaps[spec.image];
    if (!bitmap) return null;
    const t = new THREE.Texture(bitmap);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = wrap[spec.wrapS] ?? THREE.RepeatWrapping;
    t.wrapT = wrap[spec.wrapT] ?? THREE.RepeatWrapping;
    if (spec.offset || spec.scale || spec.rotation) {
      const [x, y] = spec.offset || [0, 0],
        [sx, sy] = spec.scale || [1, 1],
        c = Math.cos(spec.rotation || 0),
        s = Math.sin(spec.rotation || 0);
      t.matrixAutoUpdate = false;
      t.matrix.set(sx * c, sy * s, x, -sx * s, sy * c, y, 0, 0, 1);
    }
    t.needsUpdate = true;
    this.textures.set(key, t);
    return t;
  }
  makeMaterial(m, vertexColors, uv) {
    const [r, g, b, a] = m.color;
    const common = {
      color: new THREE.Color(r, g, b),
      vertexColors,
      side: m.doubleSided === false ? THREE.FrontSide : THREE.DoubleSide,
      map: uv ? this.texture(m.baseTexture, true) : null,
      opacity: a,
      transparent: m.alphaMode === 'BLEND' || (!m.alphaMode && a < 1),
      alphaTest: m.alphaMode === 'MASK' ? (m.alphaCutoff ?? 0.5) : 0,
    };
    if (m.unlit) return new THREE.MeshBasicMaterial(common);
    const mr = uv ? this.texture(m.mrTexture) : null;
    return new THREE.MeshStandardMaterial({
      ...common,
      metalness: m.metalness ?? 0,
      roughness: m.roughness ?? 0.8,
      metalnessMap: mr,
      roughnessMap: mr,
      normalMap: uv ? this.texture(m.normalTexture) : null,
      normalScale: new THREE.Vector2(m.normalScale ?? 1, m.normalScale ?? 1),
      emissive: m.emissive
        ? new THREE.Color(...m.emissive)
        : new THREE.Color(0),
      emissiveMap: uv ? this.texture(m.emissiveTexture, true) : null,
      aoMap: uv ? this.texture(m.aoTexture) : null,
      aoMapIntensity: m.aoStrength ?? 1,
    });
  }
  bindGestures(opts) {
    const pointers = new Map();
    let tap = null,
      lastTap = 0;
    this.canvas.style.touchAction = 'none';
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        tap =
          pointers.size === 1
            ? { x: e.clientX, y: e.clientY, time: performance.now() }
            : null;
      },
      opts,
    );
    this.canvas.addEventListener(
      'pointermove',
      (e) => {
        const old = pointers.get(e.pointerId);
        if (!old) return;
        const next = [e.clientX, e.clientY];
        if (pointers.size === 2) {
          const other = [...pointers.entries()].find(
            ([id]) => id !== e.pointerId,
          )[1];
          const before = Math.hypot(old[0] - other[0], old[1] - other[1]),
            after = Math.hypot(next[0] - other[0], next[1] - other[1]);
          if (before > 2 && after > 2) this.zoom(before / after);
        } else if (pointers.size === 1) {
          this.yaw -= (next[0] - old[0]) * 0.009;
          this.pitch = Math.max(
            -1.45,
            Math.min(1.45, this.pitch + (next[1] - old[1]) * 0.009),
          );
          this.invalidate();
        }
        pointers.set(e.pointerId, next);
        if (tap && Math.hypot(next[0] - tap.x, next[1] - tap.y) > 8) tap = null;
      },
      opts,
    );
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (e.type === 'pointerup' && tap && performance.now() - tap.time < 300) {
        const now = performance.now();
        if (now - lastTap < 350) {
          this.reset();
          lastTap = 0;
        } else lastTap = now;
      }
      tap = null;
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      this.canvas.addEventListener(event, end, opts);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        // Normal wheel scrolling stays with the page; Ctrl/trackpad pinch zooms.
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          this.zoom(Math.exp(e.deltaY * 0.005));
        }
      },
      { ...opts, passive: false },
    );
  }
  reset() {
    this.yaw = 0.75;
    // A flat piece is looked at from higher, or its face would not show.
    const size = this.data?.max.map((v, i) => v - this.data.min[i]) || [1, 1, 1];
    const ratio = size[1] / (Math.max(size[0], size[2]) || 1);
    this.pitch = 0.42 + 0.46 * Math.max(0, Math.min(1, (0.4 - ratio) / 0.25));
    this.zoomFactor = 1;
    this.invalidate();
  }
  zoom(factor) {
    this.zoomFactor = Math.max(0.35, Math.min(8, this.zoomFactor * factor));
    this.invalidate();
  }
  invalidate() {
    if (this.pending || !this.data || !this.visible || document.hidden) return;
    this.pending = requestAnimationFrame(() => {
      this.pending = 0;
      this.draw();
    });
  }
  draw() {
    if (!this.data || !this.visible || document.hidden) return;
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    if (
      this.canvas.width !== Math.floor(w * dpr) ||
      this.canvas.height !== Math.floor(h * dpr)
    ) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    }
    this.camera.aspect = w / h;
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const margin = w < 480 ? 1.44 : 1.3;
    const fit =
      (this.radius /
        Math.sin(Math.min(half, Math.atan((Math.tan(half) * w) / h)))) *
      margin;
    const d = fit * this.zoomFactor,
      cp = Math.cos(this.pitch);
    const targetY = w < 480 ? -0.055 : -0.03;
    this.camera.position.set(
      d * Math.sin(this.yaw) * cp,
      d * Math.sin(this.pitch) + targetY,
      d * Math.cos(this.yaw) * cp,
    );
    this.camera.lookAt(0, targetY, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  }
  cameraDirection() {
    return [this.camera.position.x, this.camera.position.y, this.camera.position.z];
  }
  project(point) {
    if (!this.data) return null;
    const v = new THREE.Vector3(
      ...point.map((x, i) => (x - this.data.center[i]) / this.data.span),
    ).project(this.camera);
    return {
      x: ((v.x + 1) * this.canvas.clientWidth) / 2,
      y: ((1 - v.y) * this.canvas.clientHeight) / 2,
      visible: v.z >= -1 && v.z <= 1,
    };
  }
  clear() {
    this.generation = (this.generation || 0) + 1;
    this.data = null;
    for (const mesh of [...this.group.children]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
    this.bitmaps.forEach((b) => b?.close());
    this.bitmaps = [];
    if (!document.hidden) this.renderer.clear();
  }
  dispose() {
    this.clear();
    cancelAnimationFrame(this.pending);
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.environment.dispose();
    this.scene.traverse((o) => {
      if (o.isLight && o.shadow) o.shadow.dispose();
    });
    this.renderer.dispose();
  }
}
