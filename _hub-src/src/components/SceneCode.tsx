import { Kotlin } from './InteractiveLab';
import { PRODUCTS, type ProductId } from '../data/products';

/** The code panel: ink on paper, a raised ink surface on the dark page. */
const CODE = { backgroundColor: 'var(--code)', boxShadow: 'inset 0 0 0 1px var(--code-edge)' };

/** The Compose code for the still life on the right, with the scene's real numbers. Each object opens the tool that uses it. */
const BLOCKS: Array<{ product: ProductId | null; lines: string[] }> = [
  { product: null, lines: ['SceneView(modifier = Modifier.fillMaxSize()) {'] },
  {
    product: 'willitfit',
    lines: ['    rememberModelInstance(modelLoader, "sideboard.glb")', '        ?.let { ModelNode(it) }  // 244 × 52 × 68 cm'],
  },
  {
    product: 'armv',
    lines: ['    rememberModelInstance(modelLoader, "camera.glb")', '        ?.let { ModelNode(it, position = Position(-0.6f, 0.68f)) }'],
  },
  {
    product: 'shopify',
    lines: ['    rememberModelInstance(modelLoader, "plant.glb")', '        ?.let { ModelNode(it, position = Position(0.72f, 0.68f)) }'],
  },
  { product: null, lines: ['}'] },
];

/** `compact` (phones): two-space indent and tighter gutters, so every model's file name fits a 375 px screen. */
export function SceneCode({ onSelect, compact = false }: { onSelect: (id: ProductId) => void; compact?: boolean }) {
  const indent = (l: string) => (compact ? l.replace(/^( +)/, (m) => ' '.repeat(m.length / 2)) : l);
  const pad = compact ? 'px-2' : 'px-3';
  const dot = compact ? 'mr-1.5' : 'mr-2.5';
  return (
    <figure className={`m-0 overflow-hidden rounded-[16px] ${compact ? '-mx-2 mt-5' : 'mt-5 lg:mt-8'}`} style={CODE}>
      <figcaption className="flex items-center justify-between gap-3 px-4 pt-3 pb-1 text-[12px]" style={{ color: '#a8a296' }}>
        <span className="font-mono-tech">StillLife.kt</span>
        <span className="font-display italic">
          the scene <span className="lg:hidden">above</span>
          <span className="hidden lg:inline">on the right</span>, in Compose
        </span>
      </figcaption>
      <pre className={`font-mono-tech m-0 overflow-x-auto px-1 pt-1 pb-3 ${compact ? 'text-[10px]' : 'text-[10.5px]'} leading-[1.7] sm:text-[12px]`} style={{ color: '#f2efe8' }}>
        <code className="block min-w-max">
          {BLOCKS.map((b, i) =>
            b.product ? (
              <button
                key={i}
                type="button"
                onClick={() => onSelect(b.product as ProductId)}
                className={`scene-code-line block w-full cursor-pointer rounded-[8px] ${pad} text-left`}
                aria-label={`Open ${PRODUCTS[b.product].name}`}
              >
                {b.lines.map((l, j) => (
                  <span key={j} className="flex items-center">
                    <span
                      aria-hidden="true"
                      className={`${dot} inline-block h-1.5 w-1.5 shrink-0 rounded-full`}
                      style={{ backgroundColor: j === 0 ? PRODUCTS[b.product as ProductId].theme.accent : 'transparent' }}
                    />
                    <span>
                      <Kotlin source={indent(l)} />
                    </span>
                  </span>
                ))}
              </button>
            ) : (
              <span key={i} className={`block ${pad}`}>
                {b.lines.map((l, j) => (
                  <span key={j} className="flex items-center">
                    <span aria-hidden="true" className={`${dot} inline-block h-1.5 w-1.5 shrink-0`} />
                    <Kotlin source={indent(l)} />
                  </span>
                ))}
              </span>
            ),
          )}
        </code>
      </pre>
    </figure>
  );
}
