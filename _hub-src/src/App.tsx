import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Grid3x3, Pause, Play, Sun } from 'lucide-react';
import type * as THREE from 'three';
import { TopNav } from './components/TopNav';
import { InteractiveLab } from './components/InteractiveLab';
import { Creation } from './components/Creation';
import { SceneCode } from './components/SceneCode';
import { FitVerdict, ProductCard } from './components/StageNotes';
import { GitHubMark, ShopifyMark, StoreBadge } from './components/BrandMarks';
import type { LightMood, StageExtras } from './components/AtelierStage';
import { PAPER, PRODUCTS, PRODUCT_ORDER, VASE_VARIANTS, type CameraAngle, type ProductId, type VariantId } from './data/products';

const AtelierStage = lazy(() => import('./components/AtelierStage').then((m) => ({ default: m.AtelierStage })));

function readProduct(): ProductId {
  const hash = window.location.hash.replace('#', '');
  if ((PRODUCT_ORDER as string[]).includes(hash)) return hash as ProductId;
  const param = new URLSearchParams(window.location.search).get('app');
  if (param && (PRODUCT_ORDER as string[]).includes(param)) return param as ProductId;
  return 'sceneview';
}

const STATIC_SCENE_QUERY = '(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)';
function allowsAutomatic3D() {
  return !window.matchMedia(STATIC_SCENE_QUERY).matches && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

const QA = new URLSearchParams(window.location.search).has('qa');
const external = (href: string) => /^https?:/.test(href);

/** What the figure shows, per product: the same scene, read by a different tool. */
const CAPTIONS: Record<ProductId, string> = {
  sceneview: 'One scene, rendered live in your browser. Pick an object, or its lines of code, to open its tool.',
  armv: 'An owl made in 3D AR Viewer from one sentence, on the sideboard at its real size, in studio light.',
  willitfit: 'The sideboard, measured the way Will It Fit measures it before it leaves the shop.',
  shopify: 'The pot on the sideboard, as a Shopify store shows it: turn it, change the glaze.',
};

export function App() {
  const [automatic3D, setAutomatic3D] = useState(allowsAutomatic3D);
  const [requested3D, setRequested3D] = useState(false);
  const show3D = automatic3D || requested3D;
  useEffect(() => {
    const query = window.matchMedia(STATIC_SCENE_QUERY);
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    const sync = () => setAutomatic3D(allowsAutomatic3D());
    query.addEventListener('change', sync);
    connection?.addEventListener('change', sync);
    return () => { query.removeEventListener('change', sync); connection?.removeEventListener('change', sync); };
  }, []);
  const [productId, setProductId] = useState<ProductId>(readProduct);
  const product = PRODUCTS[productId];
  const { theme } = product;
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('hero');
  const [sway, setSway] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [light, setLight] = useState<LightMood>('soft');
  const [units, setUnits] = useState<'cm' | 'in'>('cm');
  const [variant, setVariant] = useState<VariantId>('porcelain');
  const [sizes, setSizes] = useState<Record<ProductId, THREE.Vector3> | null>(null);
  const onMeasured = useCallback((s: Record<ProductId, THREE.Vector3>) => setSizes(s), []);
  const tint = VASE_VARIANTS.find((v) => v.id === variant)?.color ?? '#ffffff';
  const extras: StageExtras = { wireframe: productId === 'sceneview' && wireframe, light, units, tint };

  const select = useCallback((id: ProductId) => setProductId(id), []);
  const nextLight = () => setLight((l) => MOODS[(MOODS.indexOf(l) + 1) % MOODS.length]);
  const proof =
    productId === 'sceneview' ? (
      <SceneCode onSelect={select} />
    ) : productId === 'armv' ? (
      <Creation size={sizes?.armv ?? null} light={light} onLight={nextLight} />
    ) : null;

  useEffect(() => {
    const sync = () => setProductId(readProduct());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    setCameraAngle('hero');
    if (window.location.hash !== `#${productId}`) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${productId}`);
    }
    const { bg, paperHex } = PRODUCTS[productId].theme;
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    document.querySelector('meta[name="theme-color"][media*="light"]')?.setAttribute('content', paperHex);
  }, [productId]);

  return (
    <div className="min-h-screen overflow-x-clip transition-colors duration-500" style={{ backgroundColor: theme.bg, color: PAPER.text }}>
      <TopNav activeId={productId} onSelect={select} />

      <main>
        <section className="mx-auto grid max-w-[1440px] items-center gap-2 px-4 pt-16 pb-10 sm:px-8 lg:min-h-[100svh] lg:grid-cols-12 lg:gap-8 lg:pt-20 lg:pb-12">
          <div className="order-2 min-w-0 lg:order-1 lg:col-span-5 lg:pl-4">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
              >
                <p className="flex items-center gap-2.5 text-[13px] font-medium" style={{ color: PAPER.textMuted }}>
                  <img src={product.icon} alt="" width={24} height={24} className="h-6 w-6 rounded-[7px]" />
                  <span style={{ color: PAPER.text }}>{product.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{product.eyebrow}</span>
                </p>
                <h1 className="font-display mt-4 text-[40px] leading-[1.02] sm:text-[56px] lg:text-[54px] xl:text-[68px]">{product.headline}</h1>
                {/* Phones: the proof (code, creation) comes right under the headline, inside the first screen. */}
                {proof && <div className="lg:hidden">{productId === 'sceneview' ? <SceneCode onSelect={select} compact /> : proof}</div>}
                <p className="mt-5 max-w-[34rem] text-[16px] leading-relaxed sm:text-[18px]" style={{ color: PAPER.textMuted }}>
                  {product.subheadline}
                </p>
                <div className="mt-7">
                  <Actions productId={productId} proof={proof} />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <figure className="order-1 m-0 min-w-0 lg:order-2 lg:col-span-7 lg:-mr-8">
            <div
              className={`stage-fade relative w-full sm:h-[520px] lg:h-[min(78svh,760px)] ${productId === 'sceneview' ? 'h-[40svh] min-h-[300px]' : 'h-[52svh] min-h-[340px]'}`}
              data-stage={productId}
            >
              <StagePoster onSelect={select} />
              {show3D && <Suspense fallback={null}>
                <AtelierStage focus={productId} angle={cameraAngle} sway={sway} qa={QA} extras={extras} onSelect={select} onMeasured={onMeasured} />
              </Suspense>}

              {productId === 'willitfit' && (
                <div className="pointer-events-none absolute top-4 left-4 z-20 hidden sm:block lg:top-10 lg:left-6">
                  <FitVerdict size={sizes?.willitfit ?? null} units={units} />
                </div>
              )}
              {productId === 'shopify' && (
                <div className="pointer-events-none absolute bottom-20 left-4 z-20 hidden sm:block lg:bottom-24 lg:left-6">
                  <ProductCard variant={variant} height={sizes?.shopify.y ?? null} />
                </div>
              )}

              {!show3D && <button type="button" className="poster-launch" onClick={() => setRequested3D(true)}>Voir en 3D</button>}
              {show3D && <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
                <div className="dock pointer-events-auto flex items-center gap-1 rounded-full p-1">
                  {(['hero', 'detail', 'profile'] as const).map((a, n) => {
                    const on = cameraAngle === a;
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setCameraAngle(a)}
                        aria-pressed={on}
                        className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
                        style={on ? { backgroundColor: PAPER.text, color: PAPER.bg } : { color: PAPER.text }}
                      >
                        {product.views[n]}
                      </button>
                    );
                  })}
                  <span className="mx-0.5 h-4 w-px" style={{ backgroundColor: PAPER.border }} />
                  <button
                    type="button"
                    onClick={() => setSway((v) => !v)}
                    className="cursor-pointer rounded-full p-2"
                    style={{ color: PAPER.text }}
                    aria-label={sway ? 'Stop the camera' : 'Move the camera'}
                  >
                    {sway ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>
                  <span className="mx-0.5 h-4 w-px" style={{ backgroundColor: PAPER.border }} />
                  <DockExtra
                    productId={productId}
                    wireframe={wireframe}
                    setWireframe={setWireframe}
                    light={light}
                    setLight={setLight}
                    units={units}
                    setUnits={setUnits}
                    variant={variant}
                    setVariant={setVariant}
                  />
                </div>
              </div>}
            </div>
            {/* Phones: the verdict and the product page sit under the stage, the object stays clear. */}
            {productId === 'willitfit' && (
              <div className="sm:hidden">
                <FitVerdict size={sizes?.willitfit ?? null} units={units} compact />
              </div>
            )}
            {productId === 'shopify' && (
              <div className="sm:hidden">
                <ProductCard variant={variant} height={sizes?.shopify.y ?? null} compact />
              </div>
            )}
            <figcaption className="mt-1 flex items-baseline gap-3 px-1 text-[13px] leading-snug lg:pr-8" style={{ color: PAPER.textMuted }}>
              <span className="font-display shrink-0 italic" style={{ color: PAPER.text }}>
                Fig. {PRODUCT_ORDER.indexOf(productId) + 1}
              </span>
              <span>{CAPTIONS[productId]}</span>
            </figcaption>
          </figure>
        </section>

        <Family active={productId} onSelect={select} />

        <InteractiveLab productId={productId} variant={variant} setVariant={setVariant} measured={sizes?.[productId] ?? null} />

        <section className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-8 lg:pb-24">
          {productId === 'sceneview' && <UsedIn />}
          <div className="grid gap-px overflow-hidden rounded-[20px] md:grid-cols-3" style={{ backgroundColor: PAPER.border, border: `1px solid ${PAPER.border}` }}>
            {product.highlights.map((item, n) => {
              const l = product.links[n];
              return (
                <a
                  key={item.title}
                  href={l.href}
                  {...(external(l.href) ? { target: '_blank', rel: 'noopener' } : {})}
                  className="group flex flex-col justify-between gap-8 p-6 transition-colors sm:p-7"
                  style={{ backgroundColor: PAPER.surface }}
                >
                  <span>
                    <span className="font-display block text-[22px] leading-tight">{item.title}</span>
                    <span className="mt-2 block text-sm leading-relaxed" style={{ color: PAPER.textMuted }}>
                      {item.detail}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-4">
                    <span>
                      <span className="block text-sm font-semibold" style={{ color: theme.accentOnBg }}>
                        {l.label}
                      </span>
                      <span className="block text-xs" style={{ color: PAPER.textMuted }}>
                        {l.note}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" style={{ color: theme.accentOnBg }} />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t py-10 text-xs" style={{ borderColor: PAPER.border, color: PAPER.textMuted }}>
        <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5 text-sm" style={{ color: PAPER.text }}>
              <img src="/assets/avatar.webp" alt="" width={24} height={24} className="h-6 w-6 rounded-full object-cover" />
              <span>
                <span className="font-semibold">Thomas Gorisse</span> · maker of SceneView and the tools built on it
              </span>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <a href="https://sceneview.dev/" className="hover:underline">sceneview.dev</a>
              <a href="/arcamera/" className="hover:underline">3D AR Viewer</a>
              <a href="/willitfit/" className="hover:underline">Will It Fit</a>
              <a href="https://sceneview.dev/shopify/" className="hover:underline">Shopify 3D</a>
              <a href="https://github.com/ThomasGorisse" className="inline-flex items-center gap-1.5 hover:underline">
                <GitHubMark className="h-3.5 w-3.5" title="" />
                GitHub
              </a>
              <a href="mailto:hello@sceneview.dev" className="hover:underline">hello@sceneview.dev</a>
            </nav>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <span>Privacy:</span>
            <a href="/arcamera/privacy/" className="hover:underline">3D AR Viewer</a>
            <a href="/willitfit/privacy/" className="hover:underline">Will It Fit</a>
          </div>
          <p className="leading-relaxed">
            3D models and studio lighting: Poly Haven (CC0) — Modern Wooden Cabinet, Camera 01, Potted Plant 04; Brown
            Photostudio 02. Store badges, GitHub, Shopify and client logos belong to their owners.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** The house in one row: four tools, one scene, one engine. */
function Family({ active, onSelect }: { active: ProductId; onSelect: (id: ProductId) => void }) {
  return (
    <section aria-labelledby="family-title" className="mx-auto max-w-[1440px] px-4 pb-14 sm:px-8 lg:pb-20">
      <div className="border-t pt-10" style={{ borderColor: PAPER.border }}>
        <h2 id="family-title" className="font-display max-w-3xl text-[30px] leading-[1.08] sm:text-[40px]">
          One scene, four tools. <span style={{ color: PAPER.textMuted }}>Each object you see above belongs to one of them.</span>
        </h2>
        <ol className="m-0 mt-8 grid list-none grid-cols-2 gap-px overflow-hidden rounded-[20px] p-0 lg:grid-cols-4" style={{ backgroundColor: PAPER.border, border: `1px solid ${PAPER.border}` }}>
          {PRODUCT_ORDER.map((id, n) => {
            const p = PRODUCTS[id];
            const on = id === active;
            return (
              <li key={id} className="transition-colors duration-500" style={{ backgroundColor: on ? PAPER.surface : PRODUCTS[active].theme.bg }}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-current={on ? 'true' : undefined}
                  className="flex h-full w-full cursor-pointer flex-col gap-4 p-4 text-left sm:gap-6 sm:p-7"
                >
                  <span className="flex items-center justify-between">
                    <span className="font-display text-[15px] italic" style={{ color: PAPER.textMuted }}>
                      0{n + 1}
                    </span>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.theme.accent }} />
                  </span>
                  <span>
                    <span className="flex items-center gap-2.5">
                      <img src={p.icon} alt="" width={28} height={28} className="h-6 w-6 rounded-[7px] sm:h-7 sm:w-7 sm:rounded-[8px]" loading="lazy" />
                      <span className="text-[13px] font-semibold sm:text-[15px]">{p.name}</span>
                    </span>
                    <span className="font-display mt-3 block text-[24px] leading-none sm:mt-4 sm:text-[28px]" style={{ color: p.theme.accentOnBg }}>
                      {p.verb}
                    </span>
                    <span className="mt-2 block text-[13px] leading-snug sm:mt-3 sm:text-sm sm:leading-relaxed" style={{ color: PAPER.textMuted }}>
                      {p.role}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Actions({ productId, proof }: { productId: ProductId; proof: ReactNode }) {
  const p = PRODUCTS[productId];
  const ext = (href: string) => (external(href) ? { target: '_blank', rel: 'noopener' } : {});
  const base = 'inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-transform hover:-translate-y-0.5 sm:h-[52px] sm:px-6';
  const primary = { backgroundColor: PAPER.text, color: PAPER.bg };
  const secondary = { backgroundColor: 'transparent', border: `1.5px solid ${PAPER.borderStrong}`, color: PAPER.text };
  const stores = p.stores;
  return (
    <div>
      {stores ? (
        <div className="flex flex-wrap items-center gap-3">
          {stores.play && <StoreBadge store="play" href={stores.play} />}
          {stores.appStore && <StoreBadge store="appStore" href={stores.appStore} />}
          {!stores.appStore && (
            <a href={p.secondaryCta.href} {...ext(p.secondaryCta.href)} className={base} style={secondary}>
              <span className="truncate sm:hidden">{p.secondaryCta.short}</span>
              <span className="hidden sm:inline">{p.secondaryCta.label}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </a>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <a href={p.primaryCta.href} {...ext(p.primaryCta.href)} className={base} style={primary}>
            {productId === 'shopify' && <ShopifyMark className="h-4 w-4 shrink-0" />}
            <span className="truncate sm:hidden">{p.primaryCta.short}</span>
            <span className="hidden sm:inline">{p.primaryCta.label}</span>
            {productId !== 'shopify' && <ArrowUpRight className="h-4 w-4 shrink-0" />}
          </a>
          <a href={p.secondaryCta.href} {...ext(p.secondaryCta.href)} className={base} style={secondary}>
            {productId === 'sceneview' && <GitHubMark className="h-4 w-4 shrink-0" />}
            <span className="truncate sm:hidden">{p.secondaryCta.short}</span>
            <span className="hidden sm:inline">{p.secondaryCta.label}</span>
            {productId !== 'sceneview' && <ArrowUpRight className="h-4 w-4 shrink-0" />}
          </a>
        </div>
      )}
      {productId === 'sceneview' || productId === 'armv' ? (
        <>
          <div className="hidden lg:block">{proof}</div>
          <p className="font-mono-tech m-0 mt-3 px-1 text-[12px]" style={{ color: PAPER.textMuted }}>
            {p.specs.map((s) => s.value).join('  ·  ')}
          </p>
        </>
      ) : (
      <dl className={`m-0 mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-4 lg:grid-cols-2`} style={{ borderColor: PAPER.border }}>
        {p.specs.map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="text-xs" style={{ color: PAPER.textMuted }}>
              {s.label}
            </dt>
            <dd className="m-0 mt-0.5 truncate text-[14px] font-medium" style={{ color: PAPER.text }}>
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
      )}
    </div>
  );
}

interface DockExtraProps {
  productId: ProductId;
  wireframe: boolean;
  setWireframe: (v: boolean) => void;
  light: LightMood;
  setLight: (v: LightMood) => void;
  units: 'cm' | 'in';
  setUnits: (v: 'cm' | 'in') => void;
  variant: VariantId;
  setVariant: (v: VariantId) => void;
}

const MOODS: LightMood[] = ['soft', 'rim', 'warm'];

/** The one control that belongs to each product: mesh, light, units or glaze. */
function DockExtra(p: DockExtraProps) {
  const { theme } = PRODUCTS[p.productId];
  const pill = 'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors';
  const on = { backgroundColor: PAPER.text, color: PAPER.bg };
  const off = { color: PAPER.text };
  if (p.productId === 'sceneview') {
    return (
      <button type="button" aria-pressed={p.wireframe} onClick={() => p.setWireframe(!p.wireframe)} className={pill} style={p.wireframe ? on : off}>
        <Grid3x3 className="h-3.5 w-3.5" />
        Mesh
      </button>
    );
  }
  if (p.productId === 'armv') {
    const next = MOODS[(MOODS.indexOf(p.light) + 1) % MOODS.length];
    return (
      <button type="button" onClick={() => p.setLight(next)} className={pill} style={off} aria-label={`Lighting: ${p.light}. Switch to ${next}`}>
        <Sun className="h-3.5 w-3.5" style={{ color: theme.accentOnBg }} />
        <span className="capitalize">{p.light}</span>
      </button>
    );
  }
  if (p.productId === 'willitfit') {
    return (
      <span className="inline-flex items-center" role="group" aria-label="Units">
        {(['cm', 'in'] as const).map((u) => (
          <button key={u} type="button" aria-pressed={p.units === u} onClick={() => p.setUnits(u)} className={pill} style={p.units === u ? on : off}>
            {u}
          </button>
        ))}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-1 sm:gap-2 sm:px-1.5" role="radiogroup" aria-label="Glaze">
      {VASE_VARIANTS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="radio"
          aria-checked={p.variant === v.id}
          aria-label={v.name}
          title={v.name}
          onClick={() => p.setVariant(v.id)}
          className="h-[18px] w-[18px] cursor-pointer rounded-full transition-transform hover:scale-110 sm:h-6 sm:w-6"
          style={{
            backgroundColor: v.swatch,
            boxShadow: p.variant === v.id ? `0 0 0 2px ${PAPER.surface}, 0 0 0 3.5px ${PAPER.text}` : 'inset 0 0 0 1px rgba(27,26,23,0.2)',
          }}
        />
      ))}
    </span>
  );
}

const USED_IN = [
  ['volkswagen-logo', 'Volkswagen', 'h-7'],
  ['audi-logo', 'myAudi', 'h-6'],
  ['porsche-logo', 'My Porsche', 'h-3'],
  ['cupra-logo', 'My CUPRA', 'h-3.5'],
  ['philips-hue-logo', 'Philips Hue', 'h-7'],
  ['ikea-wordmark-black', 'IKEA', 'h-5'],
  ['medal-logo-black', 'Medal', 'h-5'],
  ['bitkey-logo-black', 'Bitkey', 'h-5'],
] as const;

/** Apps whose Android builds ship SceneView, as listed on sceneview.dev/production.html. */
function UsedIn() {
  return (
    <div className="mb-12">
      <p className="text-[13px]" style={{ color: PAPER.textMuted }}>
        In the Android builds of
      </p>
      <ul className="m-0 mt-5 flex list-none flex-wrap items-center gap-x-10 gap-y-6 p-0">
        {USED_IN.map(([file, name, h]) => (
          <li key={file}>
            <img
              src={`/assets/hub-2026-media/brands/used-in/${file}.svg`}
              alt={name}
              width={100}
              height={28}
              className={`${h} logo-ink w-auto max-w-[140px] opacity-70`}
              loading="eager"
            />
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs" style={{ color: PAPER.textMuted }}>
        Dependency observations from Google Play builds and public build files, not endorsements.{' '}
        <a href="https://sceneview.dev/production.html" className="underline underline-offset-2" style={{ color: PRODUCTS.sceneview.theme.accentOnBg }}>
          See the list and dates
        </a>
      </p>
    </div>
  );
}

function StagePoster({ onSelect }: { onSelect: (id: ProductId) => void }) {
  return <div className="stage-poster">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet="/assets/hub-2026/atelier-dark.webp" />
      <img src="/assets/hub-2026/atelier-light.webp" alt="A wooden sideboard with a carved owl and a potted succulent" width={840} height={718} fetchPriority="high" />
    </picture>
    <nav aria-label="Tools in the scene" className="poster-tags">
      {PRODUCT_ORDER.map(id => <button key={id} type="button" className="scene-tag" onClick={() => onSelect(id)}>
        <span className="scene-tag-dot" style={{ backgroundColor: PRODUCTS[id].theme.accent }} />{PRODUCTS[id].name}
      </button>)}
    </nav>
  </div>;
}
