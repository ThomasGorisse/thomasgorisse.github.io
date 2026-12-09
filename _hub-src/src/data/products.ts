export type ProductId = 'sceneview' | 'armv' | 'willitfit' | 'shopify';
export type CameraAngle = 'hero' | 'detail' | 'profile';

/** Models and HDRIs are plain static files, committed once in /assets/hub-2026-media/. */
export const asset = (path: string) => `/assets/hub-2026-media/${path}`;

export interface Preset {
  daz: number;
  el: number;
  k: number;
}

export interface StageSpec {
  model: string;
  hdri: string;
  /** Background blur of the real HDRI (0 = sharp, 1 = fully blurred). */
  blur: number;
  exposure: number;
  envIntensity: number;
  bgIntensity: number;
  /** Rotation of the HDRI around Y, radians: picks the part of the room behind the object. */
  envRotation: number;
  /** Starting azimuth / elevation of the camera, degrees. */
  azimuth: number;
  elevation: number;
  /** Model yaw, radians, so the product faces the camera. */
  yaw: number;
  shadowOpacity: number;
  /** Intensity of the shadow-casting key light added on top of the HDRI. */
  keyLight: number;
  /** Tonemapped JPG of the same HDRI, projected on a ground (GroundedSkybox). */
  bg: string;
  /** Height of the HDRI camera above its floor, metres, and radius of the projected dome. */
  groundHeight: number;
  groundRadius: number;
  /** Multiplier on the roughness of metallic parts (tames burnt chrome). */
  metalRoughness?: number;
  /** Optional studio plinth the product rests on (metres). */
  plinth?: { radius: number; height: number; color: string; roughness: number; texture?: string };
  /** Optional piece of furniture the product rests on, with the height of its top (metres). */
  support?: { model: string; top: number; /** Framed part of the top: half width, front and back edges (metres). */ pad?: [number, number, number] };
  /** Only meshes whose name contains this take the variant tint (e.g. the pot, not the plant). */
  tintMesh?: string;
  /** Camera presets 2 and 3 (detail, profile): azimuth offset, absolute elevation, distance factor. */
  presets?: { detail?: Preset; profile?: Preset };
  /** Strength of the dark contact core under the feet (1 = default). */
  shadowCore?: number;
  /**
   * Main light of the HDRI (sun, window, softbox), as a direction in the HDRI's own frame.
   * A shadow-casting key is placed there, so the cast shadow agrees with the light in the room.
   */
  sun?: { dir: [number, number, number]; opacity: number; softness: number };
  /** Opacity of the wide soft halo around the footprint (0.35 = default). */
  penumbra?: number;
  usage: string;
}

export interface ProductSpec {
  id: ProductId;
  name: string;
  /** Tab label on phones. */
  short: string;
  /** What this module does with the shared scene: one verb. */
  verb: string;
  /** One line for the family index. */
  role: string;
  /** Labels of the three camera presets in the viewer dock. */
  views: [string, string, string];
  eyebrow: string;
  headline: string;
  subheadline: string;
  icon: string;
  stage: StageSpec;
  theme: {
    isLight: boolean;
    bg: string;
    surface: string;
    surfaceHigh: string;
    border: string;
    /** Border of outlined controls: at least 3:1 against bg (WCAG 1.4.11). */
    borderStrong: string;
    text: string;
    textMuted: string;
    paperHex: string;
    accent: string;
    accentOnBg: string;
    onAccent: string;
  };
  /** Official store badges, shown instead of text buttons. */
  stores?: { play?: string; appStore?: string };
  primaryCta: { label: string; short: string; href: string };
  secondaryCta: { label: string; short: string; href: string };
  specs: Array<{ label: string; value: string }>;
  highlights: Array<{ title: string; detail: string }>;
  links: Array<{ label: string; href: string; note: string }>;
}

/**
 * One house, four products: every page shares the same paper, ink and hairlines.
 * A product only brings its signature colour (graphics) and a darker cut of it for text (AA on paper).
 * Colours are CSS variables (src/index.css): on a dark system the paper turns to AtelierTheme's ink,
 * never to a night blue. PAPER_HEX keeps the raw values for WebGL and <meta name="theme-color">.
 */
export const PAPER = {
  isLight: true,
  bg: 'var(--page)',
  surface: 'var(--surface)',
  surfaceHigh: 'var(--surface-raised)',
  border: 'var(--hairline)',
  borderStrong: 'var(--outline)',
  text: 'var(--text)',
  textMuted: 'var(--text-dim)',
} as const;

export const PAPER_HEX = {
  light: { bg: '#EEEBE5', ink: '#1B1A17' },
  dark: { bg: '#1B1A17', ink: '#F2EFE8' },
} as const;

/** Signature colours as raw hex, for WebGL (Will It Fit's dimension lines). */
export const ACCENT_HEX: Record<ProductId, string> = {
  sceneview: '#1346D1',
  armv: '#B86A3C',
  willitfit: '#C64220',
  shopify: '#0B6E41',
};

/** Each universe tints the paper a little (cool, warm, stone, gallery): four climates, one family. */
function paperTheme(id: ProductId, light: string) {
  const brandKey = id === 'willitfit' ? 'wif' : id;
  return {
    ...PAPER,
    bg: 'var(--page)',
    accent: `var(--brand-${brandKey})`,
    accentOnBg: `var(--brand-${brandKey}-text)`,
    onAccent: 'var(--on-primary)',
    /** Raw paper of this universe in light mode (theme-color). */
    paperHex: light,
  };
}

export const PRODUCTS: Record<ProductId, ProductSpec> = {
  sceneview: {
    id: 'sceneview',
    name: 'SceneView',
    short: 'SceneView',
    verb: 'Render',
    role: 'The open-source 3D and AR engine for Android.',
    views: ['Room', 'Detail', 'Side'],
    eyebrow: 'Open-source SDK · Apache 2.0',
    headline: 'Native 3D & AR for Jetpack Compose.',
    subheadline:
      'Filament PBR rendering and ARCore placement, written as plain Compose code.',
    icon: asset('icons/sceneview.png'),
    stage: {
      model: asset('models/lounge-chair.glb'),
      hdri: asset('hdri/brown_photostudio_02_1k.hdr'),
      blur: 0.06,
      exposure: 1.0,
      envIntensity: 1.0,
      bgIntensity: 0.92,
      envRotation: 0,
      azimuth: 32,
      elevation: 26,
      yaw: 0,
      shadowOpacity: 0.9,
      shadowCore: 2.2,
      sun: { dir: [0.662, 0.6, 0.449], opacity: 0.32, softness: 14 },
      penumbra: 0.12,
      keyLight: 0.7,
      bg: asset('hdri/brown_photostudio_02_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 10,
      usage: 'A lounge chair placed in a bright loft',
    },
    theme: paperTheme('sceneview', '#E8EAED'),
    primaryCta: { label: 'Open sceneview.dev', short: 'sceneview.dev', href: 'https://sceneview.dev/' },
    secondaryCta: { label: 'GitHub', short: 'GitHub', href: 'https://github.com/sceneview/sceneview' },
    specs: [
      { label: 'Renderer', value: 'Filament PBR' },
      { label: 'AR', value: 'ARCore' },
      { label: 'License', value: 'Apache 2.0' },
      { label: 'Platform', value: 'Jetpack Compose' },
    ],
    highlights: [
      {
        title: 'Compose, not a game engine',
        detail:
          'SceneView { } and ARSceneView { } are composables. Models, lights and anchors follow your state.',
      },
      {
        title: 'Try it before you add it',
        detail: 'The playground runs the same models in your browser, with no install and no Android Studio.',
      },
      {
        title: 'Open source, Apache 2.0',
        detail: 'Read the code, open an issue or send a pull request. Floor placement, contact shadows and real-scale models included.',
      },
    ],
    links: [
      { label: 'Documentation', href: 'https://sceneview.dev/docs.html', note: 'Quickstart and API' },
      { label: 'Playground', href: 'https://sceneview.dev/playground.html', note: 'Try it in the browser' },
      { label: 'Source code', href: 'https://github.com/sceneview/sceneview', note: 'Apache 2.0' },
    ],
  },
  armv: {
    id: 'armv',
    name: '3D AR Viewer',
    short: 'AR Viewer',
    verb: 'Create',
    role: 'A photo or a sentence becomes a real-size 3D model.',
    views: ['Hero', 'Lens', 'Top'],
    eyebrow: 'Photo or text → 3D · AR at 1:1',
    headline: 'Turn a photo into a 3D model.',
    subheadline:
      'Make a 3D model from a photo or a sentence, light it like a studio shot, then see it at real size in your room.',
    icon: asset('icons/armv.png'),
    stage: {
      model: asset('models/rangefinder.glb'),
      hdri: asset('hdri/hotel_room_1k.hdr'),
      blur: 0.08,
      exposure: 0.85,
      envIntensity: 1.0,
      bgIntensity: 0.9,
      // Curtained window and armchair behind the desk.
      envRotation: 1.2,
      azimuth: -28,
      elevation: 26,
      yaw: 0,
      shadowOpacity: 1,
      keyLight: 0.9,
      sun: { dir: [0.248, 0.894, -0.374], opacity: 0.3, softness: 12 },
      penumbra: 0.12,
      bg: asset('hdri/hotel_room_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 8,
      metalRoughness: 1.6,
      // On a real desk, at its real size: what the app shows in AR.
      support: { model: asset('models/small-desk.glb'), top: 0.5331, pad: [0.12, 0.1, -0.08] },
      presets: { profile: { daz: 20, el: 62, k: 0.95 } },
      usage: 'A film camera on a wooden desk, at its real size',
    },
    theme: paperTheme('armv', '#EDE6DD'),
    stores: {
      play: 'https://play.google.com/store/apps/details?id=com.gorisse.thomas.arcamera',
      appStore: 'https://apps.apple.com/app/id6790808866',
    },
    primaryCta: {
      label: 'Get it on Google Play',
      short: 'Google Play',
      href: 'https://play.google.com/store/apps/details?id=com.gorisse.thomas.arcamera',
    },
    secondaryCta: {
      label: 'App Store',
      short: 'App Store',
      href: 'https://apps.apple.com/app/id6790808866',
    },
    specs: [
      { label: 'Input', value: 'Photo or text' },
      { label: 'Scale', value: '1:1 in AR' },
      { label: 'Formats', value: 'GLB · STL · OBJ' },
      { label: 'Platforms', value: 'Android · iOS' },
    ],
    highlights: [
      {
        title: 'Real size, in the browser',
        detail: 'Drop an STL, OBJ or GLB and read its width, depth and height in mm, cm or inches.',
      },
      {
        title: 'Cost of a print',
        detail: 'Estimate the filament weight and cost of a 3D print from the model itself.',
      },
      {
        title: 'Scale it right',
        detail: 'Convert between mm, cm and inches, or scale a model to a target size before you print or place it.',
      },
    ],
    links: [
      { label: 'Real-size inspector', href: '/arcamera/', note: 'STL, OBJ, GLB in the browser' },
      { label: 'Filament calculator', href: '/arcamera/stl-filament-calculator/', note: 'Weight and cost of a print' },
      { label: 'Scale converter', href: '/arcamera/3d-model-scale-converter/', note: 'mm, cm, inches' },
    ],
  },
  willitfit: {
    id: 'willitfit',
    name: 'Will It Fit',
    short: 'Will It Fit',
    verb: 'Measure',
    role: 'Boot, doorway and hallway checks before you carry it.',
    views: ['Front', 'Top', 'Side'],
    eyebrow: 'Measure before you move it',
    headline: 'Know it fits before you lift.',
    subheadline:
      'Enter three sizes. Will It Fit checks the car boot, the doorway and the hallway turn, then shows it at 1:1 in AR.',
    icon: asset('icons/willitfit.png'),
    stage: {
      model: asset('models/sideboard.glb'),
      hdri: asset('hdri/lebombo_1k.hdr'),
      blur: 0.06,
      exposure: 0.95,
      envIntensity: 1.1,
      bgIntensity: 1.0,
      // The garden window behind the sideboard: the sun patch and the cast shadow agree.
      envRotation: 2.9,
      azimuth: 28,
      elevation: 28,
      yaw: 0,
      shadowOpacity: 1,
      keyLight: 1.0,
      // Low afternoon sun through the window: angle read from the light patch on the floor.
      sun: { dir: [0.806, 0.588, -0.071], opacity: 0.42, softness: 6 },
      penumbra: 0.15,
      bg: asset('hdri/lebombo_bg.jpg'),
      presets: { detail: { daz: 0, el: 68, k: 1 } },
      groundHeight: 1.6,
      groundRadius: 9,
      usage: 'A sideboard measured in a living room',
    },
    theme: paperTheme('willitfit', '#EEEBE5'),
    stores: { play: 'https://play.google.com/store/apps/details?id=com.gorisse.thomas.willitfit', appStore: 'https://apps.apple.com/app/id6843017159' },
    primaryCta: {
      label: 'Get it on Google Play',
      short: 'Google Play',
      href: 'https://play.google.com/store/apps/details?id=com.gorisse.thomas.willitfit',
    },
    secondaryCta: { label: 'Try it in the browser', short: 'Try online', href: '/willitfit/' },
    specs: [
      { label: 'Cars', value: '20 boots measured' },
      { label: 'Checks', value: 'Boot · door · turn' },
      { label: 'AR', value: '1:1 on the floor' },
      { label: 'Price', value: 'Free, no ads' },
    ],
    highlights: [
      {
        title: 'Boot openings, not litres',
        detail: 'A litre figure says nothing about a 65-inch TV box. Will It Fit compares the real opening, length and height.',
      },
      {
        title: 'Doors and hallway turns',
        detail: 'It tries the object upright, on its side and tilted, and checks the swept width around a 90° corner.',
      },
      {
        title: 'TV boxes, before the shop',
        detail: 'A 65-inch TV box is longer than most boots are wide. See which cars take 55 to 85-inch boxes.',
      },
    ],
    links: [
      { label: 'Fit checker', href: '/willitfit/', note: 'Car, door, hallway' },
      { label: 'Sofa through a door', href: '/willitfit/will-my-couch-fit-through-the-door/', note: 'Tilt and turn' },
      { label: 'TV in a car', href: '/willitfit/tv-in-car/', note: '55 to 85 inch boxes' },
    ],
  },
  shopify: {
    id: 'shopify',
    name: 'Shopify 3D',
    short: 'Shopify',
    verb: 'Sell',
    role: 'Product pages in 3D and AR, from one product photo.',
    views: ['Product', 'Detail', 'Side'],
    eyebrow: 'SceneView for Shopify',
    headline: 'Your products, in 3D and in their room.',
    subheadline:
      'A free theme block brings Android AR back to your native Shopify 3D models. No model yet? Generate one from a product photo.',
    icon: asset('icons/shopify3d.svg'),
    stage: {
      model: asset('models/potted-succulent.glb'),
      tintMesh: '_pot',
      hdri: asset('hdri/brown_photostudio_02_1k.hdr'),
      blur: 0,
      exposure: 1.0,
      envIntensity: 1.0,
      bgIntensity: 0.92,
      envRotation: 2.6,
      azimuth: 20,
      elevation: 22,
      yaw: 0,
      shadowOpacity: 0.8,
      shadowCore: 1.2,
      sun: { dir: [0.662, 0.6, 0.449], opacity: 0.28, softness: 14 },
      penumbra: 0.15,
      keyLight: 0.6,
      bg: asset('hdri/brown_photostudio_02_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 10,
      support: { model: asset('models/side-table.glb'), top: 0.5507 },
      usage: 'A succulent in a glazed pot on a side table by the window, as a shopper would place it in AR',
    },
    theme: paperTheme('shopify', '#F3F2EE'),
    primaryCta: { label: 'Shopify 3D on sceneview.dev', short: 'Shopify 3D', href: 'https://sceneview.dev/shopify/' },
    secondaryCta: { label: 'See pricing', short: 'Pricing', href: 'https://sceneview.dev/shopify/#pricing' },
    specs: [
      { label: 'Android', value: 'Chrome · WebXR AR' },
      { label: 'iOS', value: 'Quick Look' },
      { label: 'AR fix', value: 'Free, no limit' },
      { label: 'Photo-to-3D', value: '$49 / 30 days' },
    ],
    highlights: [
      {
        title: 'Android AR, back on the product page',
        detail: 'One Online Store 2.0 block restores the AR button for the native 3D models you already have.',
      },
      {
        title: 'One photo, no 3D studio',
        detail: 'Pick a photo already on the product, enter its real height or width, and get a model at 1:1.',
      },
      {
        title: 'Nothing goes live unchecked',
        detail: 'Review the shape and the material checks, then publish to native Shopify 3D media.',
      },
    ],
    links: [
      { label: 'Install the free block', href: 'https://sceneview.dev/shopify/', note: 'Android and iOS AR' },
      { label: 'Photo-to-3D plan', href: 'https://sceneview.dev/shopify/#pricing', note: '$49 / 30 days, 7-day free trial' },
      { label: 'Merchant support', href: 'https://3d.sceneview.dev/support', note: 'Setup and billing' },
    ],
  },
};

export const PRODUCT_ORDER: ProductId[] = ['sceneview', 'armv', 'willitfit', 'shopify'];

/** Glaze variants of the demo pot (Shopify tab): the viewer tints the pot. */
export const VASE_VARIANTS = [
  { id: 'porcelain', name: 'Porcelain', color: '#FFFFFF', swatch: '#F4F1EA' },
  { id: 'sage', name: 'Sage', color: '#A7BFA2', swatch: '#8FAE8A' },
  { id: 'clay', name: 'Clay', color: '#D99A78', swatch: '#C97B55' },
  { id: 'ink', name: 'Ink', color: '#4A5A70', swatch: '#334155' },
] as const;
export type VariantId = (typeof VASE_VARIANTS)[number]['id'];

/** Boot sizes in cm, copied from the live checker (willitfit/boot3d.js). */
export interface CarPreset {
  id: string;
  name: string;
  /** Opening width and height. */
  ow: number;
  oh: number;
  /** Load length with rear seats folded, interior width and height. */
  lDown: number;
  w: number;
  h: number;
}

export const CAR_PRESETS: CarPreset[] = [
  { id: 'octavia', name: 'Skoda Octavia Combi', ow: 107, oh: 75, lDown: 190, w: 101, h: 80 },
  { id: 'p308sw', name: 'Peugeot 308 SW', ow: 105, oh: 72, lDown: 185, w: 104, h: 77 },
  { id: 'modely', name: 'Tesla Model Y', ow: 109, oh: 74, lDown: 192, w: 105, h: 78 },
  { id: 'golf', name: 'VW Golf', ow: 102, oh: 71, lDown: 158, w: 100, h: 74 },
  { id: 'clio', name: 'Renault Clio', ow: 96, oh: 67, lDown: 142, w: 98, h: 70 },
  { id: 'kangoo', name: 'Renault Kangoo', ow: 118, oh: 112, lDown: 188, w: 119, h: 115 },
];
