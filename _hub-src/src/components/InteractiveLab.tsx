import { Fragment, useState, type ReactNode } from 'react';
import { ArrowUpRight, Box, Check, ChevronDown, Copy, X } from 'lucide-react';
import type * as THREE from 'three';
import { CAR_PRESETS, PRODUCTS, VASE_VARIANTS, type ProductId, type VariantId } from '../data/products';

const GRADLE = `implementation("io.github.sceneview:sceneview:4.76.0")`;

const SNIPPET = `@Composable
fun ChairScreen() {
    SceneView(modifier = Modifier.fillMaxSize()) {
        rememberModelInstance(modelLoader, "models/lounge_chair.glb")?.let {
            ModelNode(modelInstance = it, scaleToUnits = 1.0f)
        }
    }
}`;

type Dims = { w: number; d: number; h: number };

/** Lying flat through the tailgate: longest side along the boot, the other two through the opening. */
function bootFit(o: Dims, car: (typeof CAR_PRESETS)[number]) {
  const [a, b, c] = [o.w, o.d, o.h].sort((x, y) => y - x);
  const margins = [car.lDown - a, Math.min(car.ow, car.w) - b, Math.min(car.oh, car.h) - c];
  const spare = Math.min(...margins);
  return { fits: spare >= 0, spare: Math.round(spare) };
}

/** Standard 83 × 204 cm interior door: the two smallest sides must pass the frame. */
function doorFit(o: Dims) {
  const [a, b] = [o.w, o.d, o.h].sort((x, y) => x - y);
  const spare = Math.min(83 - a, 204 - b);
  return { fits: spare >= 0, spare: Math.round(spare) };
}

/** 100 cm hallway with a 90° turn, carried flat: swept width (a + b) / √2. */
function turnFit(o: Dims) {
  const [a, b] = [o.w, o.d, o.h].sort((x, y) => x - y);
  const spare = 100 - (a + b) / Math.SQRT2;
  return { fits: spare >= 0, spare: Math.round(spare) };
}

interface LabProps {
  productId: ProductId;
  variant: VariantId;
  setVariant: (v: VariantId) => void;
  /** Real size of the model shown above, metres. */
  measured: THREE.Vector3 | null;
}

export function InteractiveLab({ productId, variant, setVariant, measured }: LabProps) {
  const { theme } = PRODUCTS[productId];
  return (
    <section id="lab" className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:pb-20">
      <div className="rounded-[28px] p-5 sm:p-10" style={{ backgroundColor: theme.surface, border: `1px solid ${theme.border}` }}>
        {productId === 'sceneview' && <SceneViewLab />}
        {productId === 'armv' && <ArmvLab measured={measured} />}
        {productId === 'willitfit' && <WifLab />}
        {productId === 'shopify' && <ShopifyLab variant={variant} setVariant={setVariant} />}
      </div>
    </section>
  );
}

function Kicker({ children, color }: { children: string; color: string }) {
  return (
    <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color }}>
      {children}
    </p>
  );
}

function SceneViewLab() {
  const { theme } = PRODUCTS.sceneview;
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
      <div className="min-w-0 lg:col-span-5">
        <Kicker color={theme.accentOnBg}>Kotlin · Jetpack Compose</Kicker>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">The chair above, in ten lines.</h2>
        <p className="mt-3 text-[15px] leading-relaxed" style={{ color: theme.textMuted }}>
          Add one dependency, drop a GLB in your assets and declare it. SceneView loads it, lights it and gives you an
          orbit camera. Swap SceneView for ARSceneView to place it on the floor.
        </p>
      </div>
      <div className="min-w-0 lg:col-span-7">
        <div className="mb-3 overflow-hidden rounded-[20px]" style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}>
          <div className="px-4 py-2.5 text-xs" style={{ borderBottom: `1px solid ${theme.border}`, color: theme.textMuted }}>
            <span className="font-mono-tech">build.gradle.kts</span>
          </div>
          <pre className="font-mono-tech m-0 overflow-x-auto p-4 text-[12px] leading-relaxed sm:px-5 sm:text-[13px]" style={{ color: theme.text }}>
            <code>
              <Kotlin source={GRADLE} />
            </code>
          </pre>
        </div>
        <div className="overflow-hidden rounded-[20px]" style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}>
          <div className="flex items-center justify-between px-4 py-2.5 text-xs" style={{ borderBottom: `1px solid ${theme.border}`, color: theme.textMuted }}>
            <span className="font-mono-tech">ChairScreen.kt</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${GRADLE}\n\n${SNIPPET}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
              style={{ backgroundColor: theme.surfaceHigh, color: theme.text }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="font-mono-tech m-0 overflow-x-auto p-4 text-[12px] leading-relaxed sm:p-5 sm:text-[13px]" style={{ color: theme.text }}>
            <code>
              <Kotlin source={SNIPPET} />
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}

/** Tiny Kotlin highlighter: enough for the snippet above, no dependency. */
const KOTLIN_TOKENS =
  /(\/\/.*)|("(?:[^"\\]|\\.)*")|(@\w+)|\b(fun|val|var|return|if|else|null|true|false|it)\b|\b(\d+(?:\.\d+)?f?)\b|\b([A-Z]\w*)\b|\b([a-z]\w*)(?=\s*[({])/g;

function Kotlin({ source }: { source: string }) {
  const { theme } = PRODUCTS.sceneview;
  const colors = {
    comment: theme.textMuted,
    string: '#9BE3B4',
    annotation: '#F5C26B',
    keyword: '#C9A7FF',
    number: '#F5C26B',
    type: theme.accentOnBg,
    call: '#7FD8F0',
  };
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of source.matchAll(KOTLIN_TOKENS)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<Fragment key={n++}>{source.slice(last, at)}</Fragment>);
    const kind = m[1] ? 'comment' : m[2] ? 'string' : m[3] ? 'annotation' : m[4] ? 'keyword' : m[5] ? 'number' : m[6] ? 'type' : 'call';
    out.push(
      <span key={n++} style={{ color: colors[kind] }}>
        {m[0]}
      </span>,
    );
    last = at + m[0].length;
  }
  if (last < source.length) out.push(<Fragment key={n++}>{source.slice(last)}</Fragment>);
  return <>{out}</>;
}

/** Real-size inspector, as in the app: the bounding box of the camera above, scaled for a print. */
function ArmvLab({ measured }: { measured: THREE.Vector3 | null }) {
  const { theme } = PRODUCTS.armv;
  const [scale, setScale] = useState(100);
  const [unit, setUnit] = useState<'mm' | 'cm' | 'in'>('mm');
  const mm = measured ? [measured.x, measured.z, measured.y].map((m) => m * 1000) : [0, 0, 0];
  const fmt = (v: number) => {
    const s = (v * scale) / 100;
    return unit === 'mm' ? `${Math.round(s)}` : unit === 'cm' ? (s / 10).toFixed(1) : (s / 25.4).toFixed(2);
  };
  const axes = ['Width', 'Depth', 'Height'];
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
      <div className="min-w-0 lg:col-span-5">
        <Kicker color={theme.accentOnBg}>Real-size inspector</Kicker>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Know its size before you print it.</h2>
        <p className="mt-3 text-[15px] leading-relaxed" style={{ color: theme.textMuted }}>
          The app reads the bounding box of every model. Here it is for the camera above, measured from the 3D file.
          Scale it for a print, then place it 1:1 in AR.
        </p>
        <a
          href="/arcamera/"
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
          style={{ color: theme.accentOnBg }}
        >
          Inspect your own STL, OBJ or GLB
          <ArrowUpRight className="h-4 w-4" />
        </a>
      </div>
      <div className="min-w-0 lg:col-span-7">
        <div className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}>
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              <Box className="h-4 w-4" style={{ color: theme.accentOnBg }} />
              camera_01.glb
            </span>
            <span className="inline-flex rounded-full p-0.5" style={{ backgroundColor: theme.surfaceHigh }} role="group" aria-label="Units">
              {(['mm', 'cm', 'in'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={unit === u}
                  onClick={() => setUnit(u)}
                  className="font-mono-tech cursor-pointer rounded-full px-3 py-1 text-xs font-medium"
                  style={unit === u ? { backgroundColor: theme.accent, color: theme.onAccent } : { color: theme.text }}
                >
                  {u}
                </button>
              ))}
            </span>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {axes.map((a, i) => (
              <div key={a} className="rounded-2xl px-3 py-3 sm:px-4" style={{ backgroundColor: theme.surface }}>
                <dt className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: theme.textMuted }}>
                  {a}
                </dt>
                <dd className="font-mono-tech m-0 mt-1 text-lg font-medium sm:text-xl">
                  {measured ? fmt(mm[i]) : '…'}
                  <span className="ml-1 text-xs" style={{ color: theme.textMuted }}>
                    {unit}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <label className="mt-6 block">
            <span className="flex items-baseline justify-between text-sm">
              <span style={{ color: theme.textMuted }}>Print scale</span>
              <span className="font-mono-tech font-medium">{scale} %</span>
            </span>
            <input
              type="range"
              min={10}
              max={200}
              step={5}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value))}
              className="studio-range mt-2 w-full"
              style={{ color: theme.accent, accentColor: theme.accent, background: theme.surfaceHigh }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}

/** A product page as a shopper sees it: the glaze picked here recolours the vase above. */
function ShopifyLab({ variant, setVariant }: { variant: VariantId; setVariant: (v: VariantId) => void }) {
  const { theme } = PRODUCTS.shopify;
  const current = VASE_VARIANTS.find((v) => v.id === variant) ?? VASE_VARIANTS[0];
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
      <div className="min-w-0 lg:col-span-5">
        <Kicker color={theme.accentOnBg}>On the product page</Kicker>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">The same 3D, right next to the price.</h2>
        <p className="mt-3 text-[15px] leading-relaxed" style={{ color: theme.textMuted }}>
          The block sits in your theme, beside your photos. Shoppers turn the product, change the variant and open AR
          at 1:1: WebXR in Chrome on Android, Quick Look on iPhone. Try a glaze: the vase above follows.
        </p>
      </div>
      <div className="min-w-0 lg:col-span-7">
        <div className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}>
          <p className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: theme.textMuted }}>
            Demo product
          </p>
          <div className="mt-2 flex items-baseline justify-between gap-4">
            <h3 className="text-xl font-semibold tracking-tight">Glazed ceramic vase</h3>
            <span className="font-mono-tech text-lg font-medium">€64</span>
          </div>
          <p className="mt-1 text-sm" style={{ color: theme.textMuted }}>
            Height 40 cm · {current.name}
          </p>
          <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Glaze">
            {VASE_VARIANTS.map((v) => {
              const on = v.id === variant;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setVariant(v.id)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-sm font-medium"
                  style={{
                    backgroundColor: theme.surface,
                    border: `1.5px solid ${on ? theme.accent : theme.border}`,
                    color: theme.text,
                  }}
                >
                  <span className="h-6 w-6 rounded-full" style={{ backgroundColor: v.swatch, boxShadow: 'inset 0 0 0 1px rgba(15,23,42,0.18)' }} />
                  {v.name}
                </button>
              );
            })}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <span className="inline-flex h-12 items-center justify-center rounded-full text-[15px] font-semibold" style={{ backgroundColor: theme.text, color: theme.bg }}>
              Add to cart
            </span>
            <span
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold"
              style={{ border: `1.5px solid ${theme.accent}`, color: theme.accentOnBg }}
            >
              <Box className="h-4 w-4" />
              View in your space
            </span>
          </div>
          <p className="mt-3 text-center text-xs" style={{ color: theme.textMuted }}>
            Demo: these buttons are not live here.
          </p>
        </div>
      </div>
    </div>
  );
}

function WifLab() {
  const { theme } = PRODUCTS.willitfit;
  const [dims, setDims] = useState<Dims>({ w: 244, d: 52, h: 68 });
  const [carId, setCarId] = useState(CAR_PRESETS[0].id);
  const car = CAR_PRESETS.find((c) => c.id === carId) ?? CAR_PRESETS[0];
  const checks = [
    { label: `Boot of a ${car.name}`, ...bootFit(dims, car) },
    { label: 'Through an 83 cm door', ...doorFit(dims) },
    { label: 'Around a 100 cm hallway turn', ...turnFit(dims) },
  ];
  const sliders: Array<{ key: keyof Dims; label: string; min: number; max: number }> = [
    { key: 'w', label: 'Width', min: 10, max: 260 },
    { key: 'd', label: 'Depth', min: 5, max: 120 },
    { key: 'h', label: 'Height', min: 10, max: 220 },
  ];
  const ok = '#146C43';
  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-6">
        <Kicker color={theme.accentOnBg}>Try it here</Kicker>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Will the sideboard above fit?</h2>
        <p className="mt-3 text-[15px] leading-relaxed" style={{ color: theme.textMuted }}>
          It is 244 × 52 × 68 cm. Not in a car, but through the door and around the corner. Change the sizes or
          the car to try your own object: same rules as the app, real boot measurements.
        </p>
        <div className="mt-6 space-y-5">
          {sliders.map((s) => (
            <label key={s.key} className="block">
              <span className="flex items-baseline justify-between text-sm">
                <span style={{ color: theme.textMuted }}>{s.label}</span>
                <span className="font-mono-tech font-medium">{dims[s.key]} cm</span>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={dims[s.key]}
                onChange={(e) => setDims((d) => ({ ...d, [s.key]: Number(e.target.value) }))}
                className="studio-range mt-2 w-full"
                style={{ color: theme.accent, accentColor: theme.accent, background: theme.surfaceHigh }}
              />
            </label>
          ))}
          <label className="block text-sm">
            <span style={{ color: theme.textMuted }}>Car</span>
            <span className="relative mt-2 block">
            <select
              value={carId}
              onChange={(e) => setCarId(e.target.value)}
              className="block h-12 w-full cursor-pointer appearance-none rounded-xl pr-10 pl-4 text-[15px] font-medium"
              style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}`, color: theme.text }}
            >
              {CAR_PRESETS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.lDown} cm
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2" style={{ color: theme.textMuted }} />
            </span>
          </label>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-6">
        <ul className="m-0 list-none space-y-3 p-0">
          {checks.map((c) => (
            <li
              key={c.label}
              className="flex items-center justify-between gap-4 rounded-[20px] px-5 py-4"
              style={{ backgroundColor: theme.bg, border: `1px solid ${theme.border}` }}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{c.label}</span>
                <span className="font-mono-tech block text-xs" style={{ color: theme.textMuted }}>
                  {c.fits ? `${c.spare} cm to spare` : `${-c.spare} cm too big`}
                </span>
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: c.fits ? ok : theme.text }}
              >
                {c.fits ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                {c.fits ? 'Fits' : 'No'}
              </span>
            </li>
          ))}
        </ul>
        <a
          href={`/willitfit/?car=${car.id}`}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
          style={{ color: theme.accentOnBg }}
        >
          See it inside the {car.name} boot, in 3D
          <ArrowUpRight className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
