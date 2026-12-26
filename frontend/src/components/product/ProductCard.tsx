import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import type { Product } from '../../lib/types'
import { PriceTag } from './PriceTag'
import { ProductImage } from './ProductImage'

interface ProductCardProps {
  product: Product
  priority?: boolean
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  return (
    <article className="group relative flex flex-col">
      <Link
        to={`/products/${product.slug}`}
        className="rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
      >
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-line/80 bg-sand">
          <ProductImage
            src={product.primary_image_url}
            alt=""
            categorySlug={product.category.slug}
            categoryName={product.category.name}
            className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            compactPlaceholder
            eager={priority}
          />

          <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
            {!product.in_stock ? (
              <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[0.68rem] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
                Out of stock
              </span>
            ) : product.discount_percentage !== null ? (
              <span className="rounded-full bg-clay-600 px-2.5 py-1 text-[0.68rem] font-bold tracking-wide text-white uppercase">
                −{product.discount_percentage}%
              </span>
            ) : null}
          </div>

          {product.is_featured ? (
            <span className="absolute top-3 right-3 rounded-full bg-white/85 px-2.5 py-1 text-[0.65rem] font-bold tracking-[0.14em] text-ink-soft uppercase backdrop-blur-sm">
              Featured
            </span>
          ) : null}
        </div>

        <div className="mt-3.5 space-y-1">
          <p className="text-[0.68rem] font-bold tracking-[0.16em] text-muted uppercase">
            {product.category.name}
          </p>
          <h3 className="flex items-start justify-between gap-2 text-[0.95rem] leading-snug font-semibold text-ink transition-colors group-hover:text-accent-700">
            <span>{product.name}</span>
            <ArrowUpRight
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-600 group-hover:opacity-100"
            />
          </h3>
        </div>
      </Link>

      <PriceTag
        className="mt-1.5"
        priceCents={product.price_cents}
        compareAtPriceCents={product.compare_at_price_cents}
        currency={product.currency}
        size="sm"
      />
    </article>
  )
}
