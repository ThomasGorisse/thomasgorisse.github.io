import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Grid3x3, Pause, Play, Sun } from 'lucide-react';
import type * as THREE from 'three';
import { TopNav } from './components/TopNav';
import { InteractiveLab } from './components/InteractiveLab';
import { GitHubMark, ShopifyMark, StoreBadge } from './components/BrandMarks';
import type { LightMood, StageExtras } from './components/StudioStage3D';
import { PRODUCTS, PRODUCT_ORDER, VASE_VARIANTS, type CameraAngle, type ProductId, type VariantId } from './data/products';

const StudioStage3D = lazy(() => import('./components/StudioStage3D').then((m) => ({ default: m.StudioStage3D })));

function readProduct(): ProductId {
  const hash = window.location.hash.replace('#', '');
  if ((PRODUCT_ORDER as string[]).includes(hash)) return hash as ProductId;
  const param = new URLSearchParams(window.location.search).get('app');
  if (param && (PRODUCT_ORDER as string[]).includes(param)) return param as ProductId;
  return 'sceneview';
}

const QA = new URLSearchParams(window.location.search).has('qa');
const external = (href: string) => /^https?:/.test(href);

export function App() {
  const [productId, setProductId] = useState<ProductId>(readProduct);
  const product = PRODUCTS[productId];
  const { theme } = product;
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('hero');
  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [light, setLight] = useState<LightMood>('soft');
  const [units, setUnits] = useState<'cm' | 'in'>('cm');
  const [variant, setVariant] = useState<VariantId>('porcelain');
  const [measured, setMeasured] = useState<{ id: ProductId; size: THREE.Vector3 } | null>(null);
  const onMeasured = useCallback((size: THREE.Vector3) => setMeasured({ id: productId, size }), [productId]);
  const tint = VASE_VARIANTS.find((v) => v.id === variant)?.color ?? '#ffffff';
  const extras: StageExtras = { wireframe, light, units, tint };

  useEffect(() => {
    const sync = () => setProductId(readProduct());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    setCameraAngle('hero');
    setWireframe(false);
    if (window.location.hash !== `#${productId}`) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${productId}`);
    }
    document.documentElement.style.backgroundColor = theme.bg;
    document.body.style.backgroundColor = theme.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  }, [productId, theme.bg]);

  const dock = theme.isLight
    ? { backgroundColor: 'rgba(253,252,250,0.90)', boxShadow: `0 0 0 1px ${theme.border}, 0 4px 16px rgba(0,0,0,0.08)` }
    : { backgroundColor: 'rgba(18,20,25,0.80)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.36), 0 0 0 1px rgba(0,0,0,0.75)' };
  const dockText = theme.isLight ? theme.text : '#FFFFFF';

  return (
    <div className="min-h-screen overflow-x-clip transition-colors duration-300" style={{ backgroundColor: theme.bg, color: theme.text }}>
      <TopNav activeId={productId} onSelect={setProductId} />

      <main>
        <section className="mx-auto flex max-w-7xl flex-col justify-center px-4 pt-20 pb-12 sm:px-6 sm:pt-24 lg:min-h-[100svh] lg:pb-16">
          <div className="grid w-full items-center gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="min-w-0 lg:col-span-5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={product.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                >
                  <p className="flex items-center gap-2.5 font-mono-tech text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: theme.accentOnBg }}>
                    <img src={product.icon} alt="" width={28} height={28} className="h-7 w-7 rounded-[8px]" />
                    {product.eyebrow}
                  </p>
                  <h1 className="mt-3 text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-5xl lg:text-[56px]">
                    {product.headline}
                  </h1>
                  <p className="mt-4 max-w-lg text-[15px] leading-relaxed sm:text-lg" style={{ color: theme.textMuted }}>
                    {product.subheadline}
                  </p>
                  <div className="hero-actions mt-6 hidden lg:block">
                    <Actions productId={productId} />
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <figure className="m-0">
                <div
                  className="relative h-[340px] w-full overflow-hidden rounded-[28px] sm:h-[480px] lg:h-[560px]"
                  style={{ backgroundColor: theme.surfaceHigh, border: `1px solid ${theme.border}` }}
                  data-stage={productId}
                >
                  <Suspense fallback={null}>
                    <StudioStage3D
                      productId={productId}
                      cameraAngle={cameraAngle}
                      autoRotate={autoRotate}
                      qa={QA}
                      extras={extras}
                      onMeasured={onMeasured}
                    />
                  </Suspense>

                  <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3">
                    <div className="pointer-events-auto flex items-center gap-1 rounded-full p-1 backdrop-blur-md" style={dock}>
                      {(['hero', 'detail', 'profile'] as const).map((a) => {
                        const on = cameraAngle === a;
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() => setCameraAngle(a)}
                            aria-pressed={on}
                            className="cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3"
                            style={{ backgroundColor: on ? theme.accent : 'transparent', color: on ? theme.onAccent : dockText }}
                          >
                            {product.views[a === 'hero' ? 0 : a === 'detail' ? 1 : 2]}
                          </button>
                        );
                      })}
                      <span className="mx-0.5 h-4 w-px" style={{ backgroundColor: theme.isLight ? theme.border : 'rgba(255,255,255,0.3)' }} />
                      <button
                        type="button"
                        onClick={() => setAutoRotate((v) => !v)}
                        className="cursor-pointer rounded-full p-2 transition-opacity hover:opacity-100"
                        style={{ color: dockText, opacity: 0.8 }}
                        aria-label={autoRotate ? 'Pause rotation' : 'Play rotation'}
                      >
                        {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <span className="mx-0.5 h-4 w-px" style={{ backgroundColor: theme.isLight ? theme.border : 'rgba(255,255,255,0.3)' }} />
                      <DockExtra
                        productId={productId}
                        text={dockText}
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
                  </div>
                </div>
                <figcaption className="sr-only">{product.stage.usage}</figcaption>
              </figure>
            </div>

            <div className="lg:hidden">
              <Actions productId={productId} />
            </div>
          </div>
        </section>

        <InteractiveLab
          productId={productId}
          variant={variant}
          setVariant={setVariant}
          measured={measured?.id === productId ? measured.size : null}
        />

        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
          {productId === 'sceneview' && <UsedIn />}
          <div className="grid gap-3 md:grid-cols-3">
            {product.highlights.map((item, n) => {
              const l = product.links[n];
              return (
                <a
                  key={item.title}
                  href={l.href}
                  {...(external(l.href) ? { target: '_blank', rel: 'noopener' } : {})}
                  className="group flex flex-col justify-between gap-6 rounded-[24px] p-6 transition-transform hover:-translate-y-0.5"
                  style={{ backgroundColor: theme.surface, border: `1px solid ${theme.border}` }}
                >
                  <span>
                    <span className="block text-base font-semibold tracking-tight">{item.title}</span>
                    <span className="mt-2 block text-sm leading-relaxed" style={{ color: theme.textMuted }}>
                      {item.detail}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-4 border-t pt-4" style={{ borderColor: theme.border }}>
                    <span>
                      <span className="block text-sm font-semibold" style={{ color: theme.accentOnBg }}>
                        {l.label}
                      </span>
                      <span className="block text-xs" style={{ color: theme.textMuted }}>
                        {l.note}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5" style={{ color: theme.accentOnBg }} />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t py-10 text-xs" style={{ borderColor: theme.border, color: theme.textMuted }}>
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="text-sm font-semibold" style={{ color: theme.text }}>
              Thomas Gorisse · 3D &amp; AR apps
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
            3D models and HDRI lighting: Poly Haven (CC0) — Mid-Century Lounge Chair, Camera 01 (brand markings removed),
            Modern Wooden Cabinet, Ceramic Vase 01, Side Table 01, Grey Plaster; Brown Photostudio 02, Monochrome Studio 02, Lebombo.
            Store badges, GitHub, Shopify and client logos belong to their owners.
          </p>
        </div>
      </footer>
    </div>
  );
}

function Actions({ productId }: { productId: ProductId }) {
  const p = PRODUCTS[productId];
  const { theme } = p;
  const ext = (href: string) => (external(href) ? { target: '_blank', rel: 'noopener' } : {});
  const base = 'inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-transform hover:-translate-y-0.5 sm:h-[52px] sm:px-6';
  const secondary = { backgroundColor: theme.surface, border: `1.5px solid ${theme.borderStrong}`, color: theme.text };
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
              <ArrowUpRight className="h-4 w-4 shrink-0" style={{ color: theme.accentOnBg }} />
            </a>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <a href={p.primaryCta.href} {...ext(p.primaryCta.href)} className={base} style={{ backgroundColor: theme.accent, color: theme.onAccent }}>
            {productId === 'shopify' && <ShopifyMark className="h-4 w-4 shrink-0" />}
            <span className="truncate sm:hidden">{p.primaryCta.short}</span>
            <span className="hidden sm:inline">{p.primaryCta.label}</span>
            {productId !== 'shopify' && <ArrowUpRight className="h-4 w-4 shrink-0" />}
          </a>
          <a href={p.secondaryCta.href} {...ext(p.secondaryCta.href)} className={base} style={secondary}>
            {productId === 'sceneview' && <GitHubMark className="h-4 w-4 shrink-0" />}
            <span className="truncate sm:hidden">{p.secondaryCta.short}</span>
            <span className="hidden sm:inline">{p.secondaryCta.label}</span>
            {productId !== 'sceneview' && <ArrowUpRight className="h-4 w-4 shrink-0" style={{ color: theme.accentOnBg }} />}
          </a>
        </div>
      )}
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:grid-cols-2">
        {p.specs.map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: theme.textMuted }}>
              {s.label}
            </dt>
            <dd className="font-mono-tech m-0 mt-0.5 truncate text-[13px] font-medium" style={{ color: theme.text }}>
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

interface DockExtraProps {
  productId: ProductId;
  text: string;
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

/** The one control that belongs to each product: mesh, light, units or colour. */
function DockExtra(p: DockExtraProps) {
  const { theme } = PRODUCTS[p.productId];
  const pill = 'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors';
  const on = { backgroundColor: theme.accent, color: theme.onAccent };
  const off = { color: p.text };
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
    <span className="inline-flex items-center gap-1 px-1" role="radiogroup" aria-label="Glaze">
      {VASE_VARIANTS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="radio"
          aria-checked={p.variant === v.id}
          aria-label={v.name}
          title={v.name}
          onClick={() => p.setVariant(v.id)}
          className="h-6 w-6 cursor-pointer rounded-full transition-transform hover:scale-110"
          style={{
            backgroundColor: v.swatch,
            boxShadow: p.variant === v.id ? `0 0 0 2px #fff, 0 0 0 4px ${theme.accent}` : `inset 0 0 0 1px rgba(15,23,42,0.18)`,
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
  const { theme } = PRODUCTS.sceneview;
  return (
    <div className="mb-12">
      <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: theme.textMuted }}>
        In the Android builds of
      </p>
      <ul className="m-0 mt-5 flex list-none flex-wrap items-center gap-x-10 gap-y-6 p-0">
        {USED_IN.map(([file, name, h]) => (
          <li key={file}>
            <img
              src={`/assets/hub-2026-media/brands/used-in/${file}.svg`}
              alt={name}
              className={`${h} w-auto opacity-80`}
              style={{ filter: 'brightness(0) invert(1)' }}
              loading="lazy"
            />
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs" style={{ color: theme.textMuted }}>
        Dependency observations from Google Play builds and public build files, not endorsements.{' '}
        <a href="https://sceneview.dev/production.html" className="underline underline-offset-2" style={{ color: theme.accentOnBg }}>
          See the list and dates
        </a>
      </p>
    </div>
  );
}
