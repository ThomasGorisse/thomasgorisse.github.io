import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react';
import { TopNav } from './components/TopNav';
import { GitHubMark } from './components/BrandMarks';
import type { StageExtras } from './components/AtelierStage';
import { asset, type CameraAngle, type ProductId } from './data/products';

const AtelierStage = lazy(() => import('./components/AtelierStage').then((m) => ({ default: m.AtelierStage })));

const STATIC_SCENE_QUERY = '(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)';

function allowsAutomatic3D(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !window.matchMedia(STATIC_SCENE_QUERY).matches && !conn?.saveData;
}

function readInitialTheme(): 'light' | 'dark' {
  const attr = document.documentElement.dataset.theme;
  if (attr === 'light' || attr === 'dark') return attr;
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* Storage is optional. */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface HubProductCard {
  id: ProductId;
  name: string;
  meta: string;
  description: string;
  href: string;
  external: boolean;
  cta: string;
  icon: string;
}

const HUB_PRODUCTS: HubProductCard[] = [
  {
    id: 'sceneview',
    name: 'SceneView',
    meta: 'Open-source Android SDK',
    description:
      'Open-source 3D and AR SDK for Jetpack Compose, powered by Google Filament PBR rendering and ARCore.',
    href: 'https://sceneview.dev/',
    external: true,
    cta: 'Open sceneview.dev',
    icon: asset('icons/sceneview.png'),
  },
  {
    id: 'armv',
    name: '3D AR Viewer',
    meta: 'Android · iOS · Browser inspector',
    description:
      'Turn a photo or a sentence into a 3D model, check its real size in mm or inches, and place it 1:1 in AR.',
    href: '/arcamera/',
    external: false,
    cta: 'Open 3D AR Viewer',
    icon: asset('icons/armv.png'),
  },
  {
    id: 'willitfit',
    name: 'Will It Fit',
    meta: 'Android · iOS · Free browser simulator',
    description:
      'Check whether furniture or a TV box fits in a car boot, through a doorway, or around a hallway corner.',
    href: '/willitfit/',
    external: false,
    cta: 'Open Will It Fit',
    icon: asset('icons/willitfit.png'),
  },
  {
    id: 'shopify',
    name: 'Shopify 3D',
    meta: 'Shopify theme app',
    description:
      'Theme app block adding Android WebXR and iOS Quick Look to product pages, plus photo-to-3D generation for merchants.',
    href: 'https://sceneview.dev/shopify/',
    external: true,
    cta: 'Explore Shopify 3D',
    icon: asset('icons/shopify3d.svg'),
  },
];

const BROWSER_TOOLS = [
  {
    title: 'Car boot & doorway 3D simulator',
    detail: 'Test 20 measured car boots, doorways, 90° hallway turns and elevators before you lift.',
    href: '/willitfit/',
    cta: 'Launch Will It Fit simulator',
  },
  {
    title: 'STL, OBJ & GLB real-size inspector',
    detail: 'Drop any 3D file locally in browser memory to read its exact bounding box, volume and build plate fit.',
    href: '/arcamera/#inspector',
    cta: 'Open 3D file inspector',
  },
  {
    title: 'Filament & scale calculators',
    detail: 'Estimate PLA, PETG or resin mass from an STL mesh and compute exact miniature slicer percentages.',
    href: '/arcamera/stl-filament-calculator/',
    cta: 'Open printing tools',
  },
] as const;

const VIEWS: Array<{ angle: CameraAngle; label: string }> = [
  { angle: 'hero', label: 'Room' },
  { angle: 'detail', label: 'Detail' },
  { angle: 'profile', label: 'Side' },
];

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [automatic3D, setAutomatic3D] = useState(allowsAutomatic3D);
  const [requested3D, setRequested3D] = useState(false);
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('hero');
  const [sway, setSway] = useState(true);
  const show3D = automatic3D || requested3D;

  useEffect(() => {
    const query = window.matchMedia(STATIC_SCENE_QUERY);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    const sync3D = () => setAutomatic3D(allowsAutomatic3D());
    query.addEventListener('change', sync3D);
    conn?.addEventListener('change', sync3D);
    return () => {
      query.removeEventListener('change', sync3D);
      conn?.removeEventListener('change', sync3D);
    };
  }, []);

  useEffect(() => {
    const onThemeEvent = (e: Event) => {
      const next = (e as CustomEvent<{ theme?: 'light' | 'dark' }>).detail?.theme;
      if (next === 'light' || next === 'dark') setTheme(next);
    };
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystem = () => {
      try {
        const saved = localStorage.getItem('theme');
        if (saved === 'light' || saved === 'dark') return;
      } catch {
        /* Optional. */
      }
      const next = mq.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    document.addEventListener('eco:themechange', onThemeEvent);
    mq.addEventListener('change', onSystem);
    return () => {
      document.removeEventListener('eco:themechange', onThemeEvent);
      mq.removeEventListener('change', onSystem);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* Optional. */
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
      if (bg) meta.setAttribute('content', bg);
    }
    setTheme(next);
    document.dispatchEvent(new CustomEvent('eco:themechange', { detail: { theme: next } }));
  }, [theme]);

  const noopSelect = useCallback((_id: ProductId) => {}, []);
  const extras: StageExtras = { wireframe: false, light: 'soft', units: 'cm', tint: 'var(--on-ar)' };

  return (
    <div className="hub-shell">
      <TopNav theme={theme} onToggleTheme={toggleTheme} />

      <main>
        <section className="hub-hero">
          <div>
            <p className="hub-identity">
              <img src="/assets/avatar.webp" width={32} height={32} alt="" />
              <span>
                <strong>Thomas Gorisse</strong> · Android engineer
              </span>
            </p>
            <h1>Android developer building 3D and AR tools.</h1>
            <p className="hub-lead">
              I create open-source 3D and AR software for Android — starting with SceneView — and practical apps built on
              top of it for inspecting models, checking real-world fit, and showing products in AR.
            </p>
            <div className="hub-hero-actions">
              <a href="#products" className="hub-btn-primary">
                Explore products
              </a>
              <a href="https://github.com/ThomasGorisse" target="_blank" rel="noopener" className="hub-btn-secondary">
                <GitHubMark className="hub-icon-sm" title="" />
                GitHub
              </a>
              <a href="mailto:hello@sceneview.dev" className="hub-contact-link">
                hello@sceneview.dev
              </a>
            </div>
          </div>

          <figure className="hub-figure">
            <div className="hub-stage">
              <div className="stage-poster">
                <img
                  src={theme === 'dark' ? '/assets/hub-2026/atelier-dark.webp' : '/assets/hub-2026/atelier-light.webp'}
                  alt="A wooden sideboard with a carved owl and a potted succulent rendered in 3D"
                  width={840}
                  height={718}
                  fetchPriority="high"
                />
              </div>
              {show3D && (
                <Suspense fallback={null}>
                  <AtelierStage
                    focus="sceneview"
                    angle={cameraAngle}
                    sway={sway}
                    qa={true}
                    extras={extras}
                    onSelect={noopSelect}
                  />
                </Suspense>
              )}
            </div>

            <div className="hub-stage-bar">
              <figcaption className="hub-caption">
                One 3D scene: the sideboard (Will It Fit), the carved owl (3D AR Viewer), and the potted plant (Shopify 3D).
              </figcaption>
              {!show3D ? (
                <button type="button" className="hub-3d-btn" onClick={() => setRequested3D(true)}>
                  View in 3D
                </button>
              ) : (
                <div className="hub-dock" role="group" aria-label="3D view controls">
                  {VIEWS.map((v) => (
                    <button
                      key={v.angle}
                      type="button"
                      aria-pressed={cameraAngle === v.angle}
                      onClick={() => setCameraAngle(v.angle)}
                    >
                      {v.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSway((s) => !s)}
                    aria-label={sway ? 'Pause camera motion' : 'Resume camera motion'}
                  >
                    {sway ? <Pause className="hub-icon-sm" /> : <Play className="hub-icon-sm" />}
                  </button>
                </div>
              )}
            </div>
          </figure>
        </section>

        <section id="products" aria-labelledby="products-title" className="hub-section">
          <div className="hub-section-head">
            <h2 id="products-title">Products</h2>
            <p>Four focused tools sharing one 3D and AR pipeline across Android, iOS, and the web.</p>
          </div>
          <ol className="hub-products">
            {HUB_PRODUCTS.map((p) => (
              <li key={p.id}>
                <a
                  href={p.href}
                  className="hub-card"
                  {...(p.external ? { target: '_blank', rel: 'noopener' } : {})}
                >
                  <div>
                    <div className="hub-card-top">
                      <img src={p.icon} width={32} height={32} alt="" />
                      <div>
                        <span className="hub-card-name">
                          {p.name}
                        </span>
                        <span className="hub-card-meta">{p.meta}</span>
                      </div>
                    </div>
                    <p className="hub-card-desc">{p.description}</p>
                  </div>
                  <span className="hub-card-cta">
                    <span>{p.cta}</span>
                    {p.external ? <ArrowUpRight className="hub-icon-sm" /> : <ArrowRight className="hub-icon-sm" />}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>

        <section id="studio" aria-labelledby="studio-title" className="hub-section">
          <div className="hub-section-head">
            <h2 id="studio-title">Studio rendering &amp; Shopify 3D</h2>
            <p>
              Physically based product scenes rendered with the same glTF and Filament pipeline used in SceneView and
              merchant storefronts.
            </p>
          </div>
          <div className="hub-studio-grid">
            <figure className="hub-studio-visual">
              <img
                src={
                  theme === 'dark'
                    ? '/assets/hub-2026-media/hub-studio-dark.webp'
                    : '/assets/hub-2026-media/hub-studio-light.webp'
                }
                alt="Ceramic bowl, anodized aluminum cylinder, and oak studio block lit in physically based 3D"
                width={1600}
                height={900}
                loading="lazy"
              />
              <figcaption>PBR material study rendered in light studio paper and dark studio modes.</figcaption>
            </figure>
            <div className="hub-merchant-card">
              <div>
                <span className="hub-merchant-eyebrow">For Shopify store owners</span>
                <h3>Add interactive 3D and AR to product pages</h3>
                <p>
                  Drop the SceneView theme block into any Shopify storefront to restore native Android WebXR and iOS
                  Quick Look without custom code, or generate clean glTF models from product photos.
                </p>
              </div>
              <div className="hub-merchant-actions">
                <a
                  href="https://sceneview.dev/shopify/"
                  target="_blank"
                  rel="noopener"
                  className="hub-btn-primary"
                >
                  <span>Open Shopify 3D</span>
                  <ArrowUpRight className="hub-icon-sm" />
                </a>
                <a href="mailto:hello@sceneview.dev" className="hub-btn-secondary">
                  Contact for a store setup
                </a>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="tools-title" className="hub-section">
          <div className="hub-section-head">
            <h2 id="tools-title">Free browser tools</h2>
            <p>Local-first calculators and 3D inspectors that run in your browser with no account and no file upload.</p>
          </div>
          <div className="hub-tools">
            {BROWSER_TOOLS.map((tool) => (
              <a key={tool.href} href={tool.href} className="hub-tool-card">
                <div>
                  <h3>{tool.title}</h3>
                  <p>{tool.detail}</p>
                </div>
                <span className="hub-tool-link">
                  <span>{tool.cta}</span>
                  <ArrowRight className="hub-icon-sm" />
                </span>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="eco-footer">
        <a className="eco-footer-brand" href="/">
          <img src="/assets/avatar.webp" width={22} height={22} alt="" />
          <span>Thomas Gorisse</span>
        </a>
        <nav className="eco-footer-nav" aria-label="Footer">
          <a href="https://sceneview.dev/">SceneView</a>
          <a href="/arcamera/">3D AR Viewer</a>
          <a href="/willitfit/">Will It Fit</a>
          <a href="https://sceneview.dev/shopify/">Shopify 3D</a>
          <a href="/arcamera/privacy/">Privacy</a>
        </nav>
      </footer>
    </div>
  );
}
