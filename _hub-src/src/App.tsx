import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Pause, Play, RotateCcw } from 'lucide-react';
import { TopNav } from './components/TopNav';
import { InteractiveLab } from './components/InteractiveLab';
import { PRODUCTS, PRODUCT_ORDER, type CameraAngle, type ProductId } from './data/products';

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
    document.documentElement.style.backgroundColor = theme.bg;
    document.body.style.backgroundColor = theme.bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  }, [productId, theme.bg]);

  const dock = {
    backgroundColor: 'rgba(18,20,25,0.80)',
    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.36), 0 0 0 1px rgba(0,0,0,0.75)',
  };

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
                  <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: theme.accentOnBg }}>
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
                    <StudioStage3D productId={productId} cameraAngle={cameraAngle} autoRotate={autoRotate} qa={QA} />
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
                            className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors"
                            style={{ backgroundColor: on ? theme.accent : 'transparent', color: on ? theme.onAccent : '#FFFFFF' }}
                          >
                            {a === 'hero' ? 'Front' : a === 'detail' ? 'Close-up' : 'Side'}
                          </button>
                        );
                      })}
                      <span className="mx-0.5 h-4 w-px bg-white/30" />
                      <button
                        type="button"
                        onClick={() => setAutoRotate((v) => !v)}
                        className="cursor-pointer rounded-full p-2 text-white/80 transition-colors hover:text-white"
                        aria-label={autoRotate ? 'Pause rotation' : 'Play rotation'}
                      >
                        {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCameraAngle('hero')}
                        className="cursor-pointer rounded-full p-2 text-white/80 transition-colors hover:text-white"
                        aria-label="Reset view"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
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

        <InteractiveLab productId={productId} />

        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:pb-20" aria-label={`${product.name} screenshots`}>
          <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: theme.accentOnBg }}>
            In the app
          </p>
          <div className="-mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {product.screens.map((sc) => (
              <img
                key={sc.src}
                src={sc.src}
                alt={sc.alt}
                width={540}
                height={960}
                loading="lazy"
                decoding="async"
                className="aspect-[9/16] w-[62%] shrink-0 snap-center rounded-[20px] object-cover sm:w-full"
                style={{ border: `1px solid ${theme.border}`, backgroundColor: theme.surface }}
              />
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
          <div className="grid gap-x-10 gap-y-8 border-t pt-10 md:grid-cols-3" style={{ borderColor: theme.border }}>
            {product.highlights.map((item) => (
              <article key={item.title}>
                <h3 className="text-base font-semibold tracking-tight">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: theme.textMuted }}>
                  {item.detail}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-12 grid gap-3 sm:grid-cols-3">
            {product.links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                {...(external(l.href) ? { target: '_blank', rel: 'noopener' } : {})}
                className="group flex items-center justify-between gap-4 rounded-[20px] px-5 py-4 transition-colors"
                style={{ backgroundColor: theme.surface, border: `1px solid ${theme.border}` }}
              >
                <span>
                  <span className="block text-sm font-semibold">{l.label}</span>
                  <span className="block text-xs" style={{ color: theme.textMuted }}>
                    {l.note}
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5" style={{ color: theme.accentOnBg }} />
              </a>
            ))}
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
              <a href="https://github.com/ThomasGorisse" className="hover:underline">GitHub</a>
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
            Modern Wooden Cabinet; Lythwood Lounge, Photo Studio Loft Hall, Lebombo.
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
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
        <a href={p.primaryCta.href} {...ext(p.primaryCta.href)} className={base} style={{ backgroundColor: theme.accent, color: theme.onAccent }}>
          <span className="truncate sm:hidden">{p.primaryCta.short}</span>
          <span className="hidden sm:inline">{p.primaryCta.label}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" />
        </a>
        <a
          href={p.secondaryCta.href}
          {...ext(p.secondaryCta.href)}
          className={base}
          style={{ backgroundColor: theme.surfaceHigh, border: `1px solid ${theme.border}`, color: theme.text }}
        >
          <span className="truncate sm:hidden">{p.secondaryCta.short}</span>
          <span className="hidden sm:inline">{p.secondaryCta.label}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" style={{ color: theme.accentOnBg }} />
        </a>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:grid-cols-2">
        {p.specs.map((s) => (
          <div key={s.label} className="min-w-0">
            <dt className="text-[11px] uppercase tracking-[0.12em]" style={{ color: theme.textMuted }}>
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
