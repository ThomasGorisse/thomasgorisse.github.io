import { motion } from 'framer-motion';
import { PAPER, PRODUCTS, PRODUCT_ORDER, type ProductId } from '../data/products';

interface TopNavProps {
  activeId: ProductId;
  onSelect: (id: ProductId) => void;
}

/** The house name on the left, its four tools on the right. Only a small dot carries each product's colour. */
export function TopNav({ activeId, onSelect }: TopNavProps) {
  const chrome = { backgroundColor: 'rgba(247,245,241,0.86)', border: `1px solid ${PAPER.border}` };
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-2.5 pt-3 sm:px-8 sm:pt-4">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2">
        <a
          href="/"
          aria-label="SceneView, by Thomas Gorisse: home"
          className="inline-flex shrink-0 items-center gap-2.5 rounded-full p-[5px] backdrop-blur-xl sm:p-1.5 md:pr-4"
          style={{ ...chrome, color: PAPER.text }}
        >
          <img src={PRODUCTS.sceneview.icon} alt="" width={28} height={28} className="h-6 w-6 rounded-full sm:h-7 sm:w-7" />
          <span className="hidden items-baseline gap-1.5 md:inline-flex">
            <span className="text-[15px] font-semibold tracking-tight">SceneView</span>
            <span className="font-display text-[14px] italic" style={{ color: PAPER.textMuted }}>
              by Thomas Gorisse
            </span>
          </span>
        </a>

        <nav aria-label="Products" role="tablist" className="flex min-w-0 items-center gap-0.5 rounded-full p-1 backdrop-blur-xl" style={chrome}>
          {PRODUCT_ORDER.map((id) => {
            const p = PRODUCTS[id];
            const selected = id === activeId;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-product={id}
                aria-selected={selected}
                onClick={() => onSelect(id)}
                className="relative flex cursor-pointer items-center gap-1.5 rounded-full px-[9px] py-2 text-[12px] font-medium tracking-[-0.01em] transition-colors duration-200 sm:px-3.5 sm:text-[13px] sm:tracking-normal"
                style={{ color: selected ? PAPER.bg : PAPER.text }}
              >
                {selected && (
                  <motion.span
                    layoutId="tab-pill"
                    transition={{ type: 'tween', duration: 0.24, ease: [0.2, 0, 0, 1] }}
                    className="absolute inset-0 rounded-full"
                    style={{ backgroundColor: PAPER.text }}
                  />
                )}
                <span className="relative z-10 hidden h-1.5 w-1.5 rounded-full sm:inline-block" style={{ backgroundColor: p.theme.accent }} />
                <span className="relative z-10 whitespace-nowrap sm:hidden">{p.short}</span>
                <span className="relative z-10 hidden whitespace-nowrap sm:inline">{p.name}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
