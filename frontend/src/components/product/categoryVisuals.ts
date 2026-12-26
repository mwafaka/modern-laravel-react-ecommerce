import {
  BookOpen,
  Coffee,
  Lightbulb,
  Package,
  ShoppingBag,
  Sofa,
  type LucideIcon,
} from 'lucide-react'

interface CategoryVisual {
  Icon: LucideIcon
  gradient: string
  iconColor: string
}

const VISUALS: Record<string, CategoryVisual> = {
  lighting: {
    Icon: Lightbulb,
    gradient: 'from-[#f3e4cc] via-[#ecd9bb] to-[#dcc29b]',
    iconColor: 'text-[#7a5a2e]',
  },
  workspace: {
    Icon: BookOpen,
    gradient: 'from-[#e2ebe4] via-[#d3e2d7] to-[#bfd3c5]',
    iconColor: 'text-accent-700',
  },
  'home-textiles': {
    Icon: Sofa,
    gradient: 'from-[#f1e3dd] via-[#ead5cb] to-[#dcc0b2]',
    iconColor: 'text-clay-700',
  },
  'kitchen-dining': {
    Icon: Coffee,
    gradient: 'from-[#f4ead9] via-[#ecdcc3] to-[#dfc8a5]',
    iconColor: 'text-[#87602f]',
  },
  accessories: {
    Icon: ShoppingBag,
    gradient: 'from-[#e7e8e1] via-[#dadcd2] to-[#c8cbbc]',
    iconColor: 'text-[#4f5a45]',
  },
}

const DEFAULT_VISUAL: CategoryVisual = {
  Icon: Package,
  gradient: 'from-sand via-[#e9e2d5] to-[#ded4c3]',
  iconColor: 'text-ink-soft',
}

export function getCategoryVisual(slug?: string | null): CategoryVisual {
  if (!slug) {
    return DEFAULT_VISUAL
  }

  return VISUALS[slug] ?? DEFAULT_VISUAL
}
