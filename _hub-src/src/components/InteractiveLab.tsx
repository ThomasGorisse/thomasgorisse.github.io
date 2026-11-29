import { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Copy, X } from 'lucide-react';
import { CAR_PRESETS, PRODUCTS, type ProductId } from '../data/products';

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

export function InteractiveLab({ productId }: { productId: ProductId }) {
  const { theme } = PRODUCTS[productId];
  return (
    <section id="lab" className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:pb-20">
      <div className="rounded-[28px] p-5 sm:p-10" style={{ backgroundColor: theme.surface, border: `1px solid ${theme.border}` }}>
        {productId === 'sceneview' && <SceneViewLab />}
        {productId === 'armv' && <ArmvLab />}
        {productId === 'willitfit' && <WifLab />}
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
            <code>{GRADLE}</code>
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
            <code>{SNIPPET}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}

function ArmvLab() {
  const { theme } = PRODUCTS.armv;
  const steps = [
    { n: '1', title: 'Shoot or describe', detail: 'One photo of the object, or a sentence like “a brass desk lamp”.' },
    { n: '2', title: 'Get a 3D model', detail: 'A textured model you can turn, zoom and relight.' },
    { n: '3', title: 'Check its real size', detail: 'Width, depth and height in mm, cm or inches.' },
    { n: '4', title: 'Place it or print it', detail: 'See it 1:1 in AR, or export GLB, STL or OBJ.' },
  ];
  return (
    <div>
      <Kicker color={theme.accentOnBg}>How it works</Kicker>
      <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">From a photo to your room in four steps.</h2>
      <ol className="mt-8 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s) => (
          <li key={s.n} className="border-t pt-4" style={{ borderColor: theme.border }}>
            <span className="font-mono-tech text-sm font-medium" style={{ color: theme.accentOnBg }}>
              {s.n}
            </span>
            <h3 className="mt-2 text-base font-semibold">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed" style={{ color: theme.textMuted }}>
              {s.detail}
            </p>
          </li>
        ))}
      </ol>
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
