import { useState } from 'react'
import type { ProductImage as ProductImageModel } from '../../lib/types'
import { cn } from '../../lib/utils'
import { ProductImage } from './ProductImage'

interface ProductGalleryProps {
  images: ProductImageModel[]
  productName: string
  categorySlug?: string | null
  categoryName?: string | null
}

export function ProductGallery({
  images,
  productName,
  categorySlug,
  categoryName,
}: ProductGalleryProps) {
  const [selectedId, setSelectedId] = useState<number | null>(images[0]?.id ?? null)
  const selected = images.find((image) => image.id === selectedId) ?? images[0] ?? null

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_24px_60px_-42px_rgba(23,22,20,0.4)]">
        <ProductImage
          key={selected?.id ?? 'placeholder'}
          src={selected?.url ?? null}
          alt={selected?.alt_text ?? productName}
          categorySlug={categorySlug}
          categoryName={categoryName}
          className="aspect-square w-full"
          eager
        />
      </div>

      {images.length > 1 ? (
        <ul className="flex gap-2.5 overflow-x-auto pb-1" aria-label="Product images">
          {images.map((image, index) => {
            const isSelected = selected?.id === image.id
            return (
              <li key={image.id} className="shrink-0">
                <button
                  type="button"
                  aria-label={`Show image ${index + 1}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(image.id)}
                  className={cn(
                    'block h-20 w-20 overflow-hidden rounded-xl border-2 bg-surface transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 sm:h-24 sm:w-24',
                    isSelected ? 'border-accent-600' : 'border-transparent hover:border-line',
                  )}
                >
                  <img
                    src={image.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
