import { cn } from '../../lib/utils'
import { ProductPlaceholder } from './ProductPlaceholder'

interface ProductImageProps {
  src?: string | null
  alt: string
  categorySlug?: string | null
  categoryName?: string | null
  className?: string
  imageClassName?: string
  eager?: boolean
  compactPlaceholder?: boolean
}

export function ProductImage({
  src,
  alt,
  categorySlug,
  categoryName,
  className,
  imageClassName,
  eager = false,
  compactPlaceholder = false,
}: ProductImageProps) {
  return (
    <div className={cn('relative overflow-hidden bg-sand', className)}>
      {src ? (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={cn('h-full w-full object-cover', imageClassName)}
        />
      ) : (
        <ProductPlaceholder
          categorySlug={categorySlug}
          categoryName={categoryName}
          compact={compactPlaceholder}
        />
      )}
    </div>
  )
}
