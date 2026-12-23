import { ERROR_CODES, UNIT_MM } from './model.mjs';
export { ERROR_CODES };

export class FileViewer extends EventTarget {
  constructor(
    canvas,
    {
      previewTriangles = matchMedia('(pointer:coarse)').matches
        ? 250000
        : 600000,
      timeout = 60000,
    } = {},
  ) {
    super();
    this.canvas = canvas;
    this.limit = Math.max(1000, Math.min(600000, previewTriangles));
    this.timeout = timeout;
    this.unit = 'mm';
  }
  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
  open(file) {
    this.cancel();
    let worker;
    try {
      worker = new Worker(new URL('./worker.mjs', import.meta.url), {
        type: 'module',
      });
    } catch {
      this.fail('io');
      return;
    }
    this.worker = worker;
    this.loading = true;
    worker.onmessage = (event) => {
      if (worker === this.worker) this.handle(event.data, worker);
    };
    worker.onerror = () => {
      if (worker === this.worker) this.fail('invalid');
    };
    this.startTimer();
    worker.postMessage({ type: 'open', file, limit: this.limit });
  }
  choose(choice) {
    if (!this.choices?.includes(choice) || !this.worker) return;
    if (this.pendingSave || this.loading) return;
    this.info = null;
    this.renderer?.clear();
    this.loading = true;
    this.startTimer();
    this.worker.postMessage({ type: 'choose', choice, limit: this.limit });
  }
  startTimer() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail('timeout'), this.timeout);
  }
  async handle({ type, detail }, worker) {
    if (type === 'progress') {
      this.emit(type, detail);
      return;
    }
    clearTimeout(this.timer);
    if (type === 'error') {
      if (this.pendingSave) {
        this.pendingSave.reject(new Error(detail.code));
        this.pendingSave = null;
        this.emit('error', { ...detail, operation: 'save' });
      } else this.fail(detail.code);
      return;
    }
    if (type === 'choice') {
      this.loading = false;
      this.choices = detail.choices;
      this.emit(type, detail);
      return;
    }
    if (type === 'saved') {
      this.pendingSave?.resolve(detail.blob);
      this.pendingSave = null;
      return;
    }
    if (type === 'ready') {
      try {
        this.startTimer();
        this.emit('progress', { stage: 'render' });
        const { ModelRenderer } = await import('./render.mjs');
        if (worker !== this.worker) return;
        if (!this.renderer)
          this.renderer = new ModelRenderer(
            this.canvas,
            () => this.emit('frame', {}),
            (code) => this.emit('notice', { code }),
            () => this.fail('render'),
          );
        const ok = await this.renderer.setModel(detail);
        if (!ok || worker !== this.worker) return;
        const { chunks, images, materials, ...info } = detail;
        clearTimeout(this.timer);
        this.info = info;
        this.unit = info.unit;
        this.loading = false;
        for (const code of info.notices) this.emit('notice', { code });
        if (info.drawn < info.triangles)
          this.emit('notice', {
            code: 'reduced-preview',
            drawn: info.drawn,
            triangles: info.triangles,
          });
        this.emit('ready', { ...info, dimensions: this.dimensions() });
      } catch {
        if (worker === this.worker) this.fail('render');
      }
    }
  }
  fail(code) {
    this.cancel();
    this.emit('error', { code: ERROR_CODES.includes(code) ? code : 'invalid' });
  }
  cancel() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.choices = null;
    this.loading = false;
    this.info = null;
    this.renderer?.clear();
    this.pendingSave?.reject(new Error('io'));
    this.pendingSave = null;
  }
  setUnit(unit) {
    if (
      this.info &&
      !this.info.unitKnown &&
      ['mm', 'cm', 'm', 'in'].includes(unit)
    ) {
      this.unit = unit;
      this.emit('dimensions', this.dimensions());
    }
  }
  dimensions(displayUnit = 'mm') {
    if (!this.info) return null;
    const { min, max } = this.info,
      factor = UNIT_MM[this.unit] / UNIT_MM[displayUnit];
    return {
      width: (max[0] - min[0]) * factor,
      height: (max[1] - min[1]) * factor,
      depth: (max[2] - min[2]) * factor,
      unit: displayUnit,
      unitKnown: this.info.unitKnown,
      sourceUnit: this.unit,
    };
  }
  project(point) {
    return this.renderer?.project(point) ?? null;
  }
  dimensionLines(displayUnit = 'mm') {
    if (!this.info) return [];
    const { min, max } = this.info,
      d = this.dimensions(displayUnit);
    return ['width', 'height', 'depth'].map((axis, i) => {
      const end = [...min];
      end[i] = max[i];
      return {
        axis,
        start: this.project(min),
        end: this.project(end),
        value: d[axis],
        unit: displayUnit,
      };
    });
  }
  reset() {
    this.renderer?.reset();
  }
  zoom(factor) {
    this.renderer?.zoom(factor);
  }
  save(format) {
    if (
      !this.info ||
      !this.worker ||
      this.pendingSave ||
      !['stl', 'glb'].includes(format)
    )
      return Promise.reject(new Error('io'));
    this.startTimer();
    return new Promise((resolve, reject) => {
      this.pendingSave = { resolve, reject };
      this.worker.postMessage({ type: 'save', format, unit: this.unit });
    });
  }
  dispose() {
    this.cancel();
    this.renderer?.dispose();
    this.renderer = null;
    this.info = null;
  }
}
