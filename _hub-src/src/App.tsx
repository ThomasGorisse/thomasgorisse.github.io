import { Component, type ReactNode, lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react';
import { TopNav } from './components/TopNav';
import { GitHubMark } from './components/BrandMarks';
import type { StageExtras } from './components/AtelierStage';
import { asset, type CameraAngle, type ProductId } from './data/products';

const AtelierStage = lazy(() => import('./components/AtelierStage').then((m) => ({ default: m.AtelierStage })));

class StageErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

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
  return 'dark';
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
    name: 'SceneView 3D for Shopify',
    meta: 'In review · Shopify App Store',
    description:
      'A theme block for viewing product models in 3D and AR on a Shopify product page.',
    href: 'https://sceneview.dev/shopify/',
    external: true,
    cta: 'View project',
    icon: asset('icons/shopify3d.svg'),
  },
];

const BROWSER_TOOLS = [
  {
    title: 'Car boot & doorway 3D simulator',
    detail: 'Compare your dimensions with a vehicle preset, doorway, hallway turn or elevator.',
    href: '/willitfit/',
    cta: 'Launch Will It Fit simulator',
  },
  {
    title: 'STL, OBJ & GLB real-size inspector',
    detail: 'Open an STL, OBJ or GLB file to inspect its bounds and compare its footprint with a print bed.',
    href: '/arcamera/#inspector',
    cta: 'Open 3D file inspector',
  },
  {
    title: 'STL filament calculator',
    detail: 'Estimate filament weight and length from an STL mesh.',
    href: '/arcamera/stl-filament-calculator/',
    cta: 'Open filament calculator',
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
  const [unavailable, setUnavailable] = useState(false);
  const show3D = !unavailable && (automatic3D || requested3D);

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

  const extras: StageExtras = { wireframe: false, light: 'soft', units: 'cm', tint: '#ffffff' };

  return (
    <div className="hub-shell">
      <TopNav theme={theme} onToggleTheme={toggleTheme} />

      <main>
        <section className="hub-hero">
          <div>
            <p className="hub-eyebrow">
              <span className="hub-eyebrow-dot" aria-hidden="true" />
              <span>Android engineer · Open-source 3D &amp; AR</span>
            </p>
            <h1>Android developer building 3D and AR tools.</h1>
            <p className="hub-lead">
              Mobile SDKs and the AI agent pipeline behind them · Creator of SceneView, open-source 3D &amp; AR.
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
                <StageErrorBoundary onError={() => setUnavailable(true)}>
                  <Suspense fallback={null}>
                    <AtelierStage
                      focus="sceneview"
                      angle={cameraAngle}
                      sway={sway}
                      extras={extras}
                    />
                  </Suspense>
                </StageErrorBoundary>
              )}
            </div>

            <div className="hub-stage-bar">
              <figcaption className="hub-caption">
                One 3D scene: the sideboard (Will It Fit), the carved owl (3D AR Viewer), and the potted plant (SceneView 3D for Shopify).
              </figcaption>
              {unavailable ? (
                <span className="hub-caption" role="status">3D preview unavailable.</span>
              ) : !show3D ? (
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
                    className="hub-camera-motion"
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
            <p>Explore the SDK, mobile apps and browser tools.</p>
          </div>
          <ol className="hub-products">
            {HUB_PRODUCTS.map((p) => (
              <li key={p.id}>
                <a
                  href={p.href}
                  className="hub-card"
                  data-product={p.id}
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
            <h2 id="studio-title">Studio rendering &amp; SceneView 3D for Shopify</h2>
            <p>
              A lighting study for product models in 3D.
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
                alt="A dark cube, a metal ring around a round lens, and a blue glass prism, rendered in a 3D studio"
                width={1600}
                height={900}
                loading="lazy"
              />
              <figcaption>PBR material study rendered in light studio paper and dark studio modes.</figcaption>
            </figure>
            <div className="hub-merchant-card">
              <div>
                <span className="hub-merchant-eyebrow">Shopify App Store · In review</span>
                <h3>SceneView 3D for Shopify</h3>
                <p>
                  I built a theme block for exploring a product model on a store page and viewing it in AR on a compatible phone.
                </p>
              </div>
              <div className="hub-merchant-actions">
                <a
                  href="https://sceneview.dev/shopify/"
                  target="_blank"
                  rel="noopener"
                  className="hub-btn-primary"
                >
                  <span>View project details</span>
                  <ArrowUpRight className="hub-icon-sm" />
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
          <a href="https://sceneview.dev/shopify/">SceneView 3D for Shopify</a>
          <a href="/arcamera/privacy/">Privacy</a>
        </nav>
      </footer>
    </div>
  );
}
