export type ProductId = 'sceneview' | 'armv' | 'willitfit';
export type CameraAngle = 'hero' | 'detail' | 'profile';

/** Models and HDRIs are plain static files, committed once in /assets/hub-2026-media/. */
export const asset = (path: string) => `/assets/hub-2026-media/${path}`;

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
  /** Optional surface the product rests on (e.g. a side table), with the height of its top. */
  support?: { model: string; top: number };
  usage: string;
}

export interface ProductSpec {
  id: ProductId;
  name: string;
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
    accent: string;
    accentOnBg: string;
    onAccent: string;
  };
  primaryCta: { label: string; short: string; href: string };
  secondaryCta: { label: string; short: string; href: string };
  specs: Array<{ label: string; value: string }>;
  highlights: Array<{ title: string; detail: string }>;
  links: Array<{ label: string; href: string; note: string }>;
}

export const PRODUCTS: Record<ProductId, ProductSpec> = {
  sceneview: {
    id: 'sceneview',
    name: 'SceneView',
    eyebrow: 'Open-source SDK · Apache 2.0',
    headline: 'Native 3D & AR for Jetpack Compose.',
    subheadline:
      'Put a real product in a real room: Filament PBR rendering and ARCore placement, written as plain Compose code.',
    icon: asset('icons/sceneview.png'),
    stage: {
      model: asset('models/lounge-chair.glb'),
      hdri: asset('hdri/lythwood_lounge_1k.hdr'),
      blur: 0.06,
      exposure: 1.0,
      envIntensity: 1.15,
      bgIntensity: 0.78,
      envRotation: 2.4,
      azimuth: 32,
      elevation: 26,
      yaw: 0,
      shadowOpacity: 0.7,
      keyLight: 0.7,
      bg: asset('hdri/lythwood_lounge_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 10,
      usage: 'Furniture placed in a living room',
    },
    theme: {
      isLight: false,
      bg: '#0B0F17',
      surface: '#151B27',
      surfaceHigh: '#212A3B',
      border: '#34415A',
      borderStrong: '#6B7A96',
      text: '#F0F3F8',
      textMuted: '#A1AAB9',
      accent: '#6EA8FF',
      accentOnBg: '#85B8FF',
      onAccent: '#061A3A',
    },
    primaryCta: { label: 'Open sceneview.dev', short: 'sceneview.dev', href: 'https://sceneview.dev/' },
    secondaryCta: { label: 'GitHub', short: 'GitHub', href: 'https://github.com/sceneview/sceneview' },
    specs: [
      { label: 'Renderer', value: 'Filament PBR' },
      { label: 'AR', value: 'ARCore' },
      { label: 'GitHub', value: '1,390+ stars' },
      { label: 'Release', value: '4.76.0' },
    ],
    highlights: [
      {
        title: 'Compose, not a game engine',
        detail:
          'SceneView { } and ARSceneView { } are composables. Models, lights and anchors follow your state.',
      },
      {
        title: 'Built for shopping and utility apps',
        detail:
          'Floor placement, contact shadows and real-scale models: the pieces a furniture or retail app needs.',
      },
      {
        title: 'Android, web and Compose Multiplatform',
        detail:
          'The same models run on Android with Filament and in the browser with sceneview-web.',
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
    eyebrow: 'Photo or text → 3D · AR at 1:1',
    headline: 'Turn a photo into a 3D model.',
    subheadline:
      'Make a 3D model from a photo or a sentence, light it like a studio shot, then see it at real size in your room.',
    icon: asset('icons/armv.png'),
    stage: {
      model: asset('models/rangefinder.glb'),
      hdri: asset('hdri/photo_studio_loft_hall_1k.hdr'),
      blur: 0.08,
      exposure: 0.95,
      envIntensity: 1.0,
      bgIntensity: 0.75,
      envRotation: 2,
      azimuth: -28,
      elevation: 28,
      yaw: 0,
      shadowOpacity: 1,
      keyLight: 0.3,
      bg: asset('hdri/photo_studio_loft_hall_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 12,
      metalRoughness: 1.5,
      support: { model: asset('models/side-table.glb'), top: 0.5507 },
      usage: 'Product shot of a film camera',
    },
    theme: {
      isLight: false,
      bg: '#0E0F12',
      surface: '#181A1F',
      surfaceHigh: '#24272F',
      border: '#363A45',
      borderStrong: '#72767F',
      text: '#F5F3EE',
      textMuted: '#ACA89E',
      accent: '#F59E0B',
      accentOnBg: '#FBBF24',
      onAccent: '#140E02',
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
        title: 'One photo, one model',
        detail: 'Shoot an object and get a textured 3D model you can turn around and inspect.',
      },
      {
        title: 'Studio light on any model',
        detail: 'Switch between real studio and room lighting to see how the material reacts.',
      },
      {
        title: 'Real size, before you print',
        detail: 'Check the bounding box in mm, cm or inches, then place it 1:1 in AR.',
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
      envRotation: -0.5,
      azimuth: 28,
      elevation: 28,
      yaw: 0,
      shadowOpacity: 1,
      keyLight: 1.0,
      bg: asset('hdri/lebombo_bg.jpg'),
      groundHeight: 1.6,
      groundRadius: 10,
      usage: 'A sideboard measured in a living room',
    },
    theme: {
      isLight: true,
      bg: '#F4F1EA',
      surface: '#FDFCFA',
      surfaceHigh: '#E7E2D8',
      border: '#D1CBC0',
      borderStrong: '#7A7468',
      text: '#191816',
      textMuted: '#55524B',
      accent: '#C2410C',
      accentOnBg: '#C2410C',
      onAccent: '#FFFFFF',
    },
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
        title: 'Footprint in your room',
        detail: 'Place the box at 1:1 on your floor in AR to see the space it takes.',
      },
    ],
    links: [
      { label: 'Fit checker', href: '/willitfit/', note: 'Car, door, hallway' },
      { label: 'TV in a car', href: '/willitfit/tv-in-car/', note: '55 to 85 inch boxes' },
      { label: 'Sofa through a door', href: '/willitfit/will-my-couch-fit-through-the-door/', note: 'Tilt and turn' },
    ],
  },
};

export const PRODUCT_ORDER: ProductId[] = ['sceneview', 'armv', 'willitfit'];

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
