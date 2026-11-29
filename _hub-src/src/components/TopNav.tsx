import { motion } from 'framer-motion';
import { PRODUCTS, PRODUCT_ORDER, type ProductId } from '../data/products';

interface TopNavProps {
  activeId: ProductId;
  onSelect: (id: ProductId) => void;
}

export function TopNav({ activeId, onSelect }: TopNavProps) {
  const active = PRODUCTS[activeId];
  const { theme } = active;
  const chrome = {
    backgroundColor: theme.isLight ? 'rgba(253,252,250,0.92)' : 'rgba(18,20,25,0.86)',
    border: `1px solid ${theme.border}`,
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
        <a
          href="/"
          aria-label="Thomas Gorisse, home"
          className="inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-2 backdrop-blur-xl transition-colors duration-300"
          style={{ ...chrome, color: theme.text }}
        >
          <img src="/assets/avatar.webp" alt="" width={20} height={20} className="h-5 w-5 rounded-full object-cover" />
          <span className="text-[13px] font-semibold tracking-tight md:hidden">TG</span>
          <span className="hidden text-sm font-semibold tracking-tight md:inline">Thomas Gorisse</span>
        </a>

        <nav
          aria-label="Products"
          role="tablist"
          className="flex min-w-0 items-center gap-0.5 rounded-full p-1 backdrop-blur-xl transition-colors duration-300 sm:gap-1"
          style={chrome}
        >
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
                className="relative flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-2 text-[12px] font-semibold transition-colors duration-200 sm:px-3.5 sm:text-[13px]"
                style={{ color: selected ? p.theme.onAccent : theme.textMuted }}
              >
                {selected && (
                  <motion.span
                    layoutId="tab-pill"
                    transition={{ type: 'tween', duration: 0.22, ease: [0.2, 0, 0, 1] }}
                    className="absolute inset-0 rounded-full"
                    style={{ backgroundColor: p.theme.accent }}
                  />
                )}
                <img
                  src={p.icon}
                  alt=""
                  width={18}
                  height={18}
                  className="relative z-10 hidden h-[18px] w-[18px] shrink-0 rounded-[5px] object-cover sm:block"
                />
                <span className="relative z-10 whitespace-nowrap">{p.name}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
