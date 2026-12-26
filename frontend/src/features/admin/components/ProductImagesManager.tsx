import { ImagePlus, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { ProductImage } from '../../../components/product/ProductImage'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { Input } from '../../../components/ui/Input'
import { useToast } from '../../../components/ui/useToast'
import { isApiError } from '../../../lib/errors'
import type { ProductImage as ProductImageModel } from '../../../lib/types'
import { useDeleteAdminProductImage, useUploadAdminProductImage } from '../hooks'

const MAX_PRODUCT_IMAGES = 5
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

function isAllowedImageType(type: string): boolean {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type)
}

function sortImages(images: ProductImageModel[]): ProductImageModel[] {
  return [...images].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
}

interface ProductImagesManagerProps {
  productId: number
  images: ProductImageModel[]
}

export function ProductImagesManager({ productId, images }: ProductImagesManagerProps) {
  const upload = useUploadAdminProductImage()
  const deleteImage = useDeleteAdminProductImage()
  const { notify } = useToast()

  const [file, setFile] = useState<File | null>(null)
  const [altText, setAltText] = useState('')
  const [inputKey, setInputKey] = useState(0)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ image?: string; alt_text?: string }>({})
  const [imageToDelete, setImageToDelete] = useState<ProductImageModel | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const orderedImages = sortImages(images)
  const atLimit = orderedImages.length >= MAX_PRODUCT_IMAGES

  const previewUrl = useMemo(() => {
    if (!file || typeof URL.createObjectURL !== 'function') {
      return null
    }

    return URL.createObjectURL(file)
  }, [file])

  useEffect(() => {
    return () => {
      if (previewUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const resetSelection = () => {
    setFile(null)
    setInputKey((current) => current + 1)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    setUploadError(null)
    setFieldErrors({})

    if (!selected) {
      resetSelection()
      return
    }

    if (atLimit) {
      setFieldErrors({
        image: `This product already has the maximum of ${MAX_PRODUCT_IMAGES} images. Delete one to upload another.`,
      })
      resetSelection()
      return
    }

    if (!isAllowedImageType(selected.type)) {
      setFieldErrors({ image: 'Choose a JPEG, PNG, or WebP image.' })
      resetSelection()
      return
    }

    if (selected.size > MAX_IMAGE_BYTES) {
      setFieldErrors({ image: 'Image must be 2 MB or smaller.' })
      resetSelection()
      return
    }

    setFile(selected)
  }

  const handleUpload = () => {
    setUploadError(null)
    setFieldErrors({})

    if (atLimit) {
      setUploadError(
        `This product already has the maximum of ${MAX_PRODUCT_IMAGES} images. Delete one to upload another.`,
      )
      return
    }

    if (!file) {
      setFieldErrors({ image: 'Choose an image to upload.' })
      return
    }

    const trimmedAlt = altText.trim()

    if (trimmedAlt.length > 150) {
      setFieldErrors({ alt_text: 'Alt text must be 150 characters or fewer.' })
      return
    }

    upload.mutate(
      {
        productId,
        file,
        altText: trimmedAlt,
        onProgress: setUploadProgress,
      },
      {
        onSuccess: (image) => {
          notify({
            tone: 'success',
            title: 'Image uploaded',
            message: image.alt_text
              ? `Added "${image.alt_text}" to the product gallery.`
              : 'The image has been added to the product gallery.',
          })
          setAltText('')
          setUploadProgress(0)
          setFieldErrors({})
          setUploadError(null)
          resetSelection()
        },
        onError: (error) => {
          setUploadProgress(0)

          if (!isApiError(error)) {
            setUploadError(
              'Something unexpected happened while uploading the image. Please try again.',
            )
            return
          }

          const nextFieldErrors: { image?: string; alt_text?: string } = {}
          const imageMessage = error.firstError('image')
          const altMessage = error.firstError('alt_text')

          if (imageMessage) {
            nextFieldErrors.image = imageMessage
          }
          if (altMessage) {
            nextFieldErrors.alt_text = altMessage
          }

          if (Object.keys(nextFieldErrors).length > 0) {
            setFieldErrors(nextFieldErrors)
            return
          }

          setUploadError(error.message)
        },
      },
    )
  }

  const openDeleteDialog = (image: ProductImageModel) => {
    setDeleteError(null)
    setImageToDelete(image)
  }

  const closeDeleteDialog = () => {
    if (!deleteImage.isPending) {
      setImageToDelete(null)
      setDeleteError(null)
    }
  }

  const confirmDeleteImage = () => {
    if (!imageToDelete) {
      return
    }

    const image = imageToDelete
    setDeleteError(null)

    deleteImage.mutate(
      { productId, imageId: image.id },
      {
        onSuccess: () => {
          notify({
            tone: 'success',
            title: 'Image deleted',
            message: 'The image has been removed from the product gallery.',
          })
          setImageToDelete(null)
          setDeleteError(null)
        },
        onError: (error) => {
          setDeleteError(
            isApiError(error)
              ? error.message
              : 'We could not delete this image right now. Please try again.',
          )
        },
      },
    )
  }

  return (
    <section
      aria-labelledby="product-images-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="product-images-heading" className="text-lg font-bold tracking-tight text-ink">
            Product images
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
            Upload up to {MAX_PRODUCT_IMAGES} images. The first image in the gallery is used as the
            product cover across the storefront.
          </p>
        </div>
        <p className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">
          {orderedImages.length} of {MAX_PRODUCT_IMAGES} used
        </p>
      </div>

      {orderedImages.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm">
            <ImagePlus className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">No images yet</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            Add a clear, well-lit photo so customers can see the details of this piece.
          </p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {orderedImages.map((image, index) => (
            <li
              key={image.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60"
            >
              <div className="relative">
                <ProductImage
                  src={image.url}
                  alt={image.alt_text ?? `Product image ${index + 1}`}
                  className="aspect-[4/3] w-full"
                />
                {index === 0 ? (
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-ink/85 px-2.5 py-1 text-[0.65rem] font-bold tracking-wide text-white uppercase backdrop-blur-sm">
                    Cover
                  </span>
                ) : null}
              </div>
              <div className="flex items-start justify-between gap-3 p-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Image {index + 1}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {image.alt_text ?? 'No alt text'}
                  </p>
                </div>
                <Button
                  variant="danger-outline"
                  size="sm"
                  aria-label={`Delete image ${index + 1}`}
                  onClick={() => openDeleteDialog(image)}
                  className="shrink-0 px-3"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {atLimit ? (
        <Alert tone="info" className="mt-5">
          This product has the maximum of {MAX_PRODUCT_IMAGES} images. Delete an image to upload a
          replacement.
        </Alert>
      ) : null}

      <div className="mt-6 border-t border-slate-200 pt-6">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px] md:items-start">
          <div className="space-y-4">
            <Input
              key={inputKey}
              label="Image file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={atLimit || upload.isPending}
              error={fieldErrors.image}
              hint="JPEG, PNG, or WebP, up to 2 MB."
              required
            />

            {file ? (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Selected image preview"
                    className="size-16 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200">
                    <ImagePlus className="size-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {file.size >= 1024 * 1024
                      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(file.size / 1024))} KB`}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetSelection}
                  disabled={upload.isPending}
                  className="shrink-0 px-3"
                >
                  Clear
                </Button>
              </div>
            ) : null}
          </div>

          <Input
            label="Alt text (optional)"
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
            maxLength={150}
            disabled={upload.isPending}
            error={fieldErrors.alt_text}
            hint={`${altText.length}/150 characters`}
            placeholder="Warm brass desk lamp on a walnut table"
          />
        </div>

        {uploadError ? (
          <Alert tone="error" className="mt-4">
            {uploadError}
          </Alert>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            onClick={handleUpload}
            isLoading={upload.isPending}
            loadingLabel={uploadProgress > 0 ? `Uploading… ${uploadProgress}%` : 'Uploading image…'}
            disabled={atLimit || !file}
          >
            <Upload className="size-4" aria-hidden="true" />
            Upload image
          </Button>
          <p className="text-xs text-slate-500">Images are stored securely with the product.</p>
        </div>
      </div>

      <ConfirmDialog
        open={imageToDelete !== null}
        title="Delete this image?"
        description="This removes the image from the product gallery. If it is the cover, the next image becomes the cover."
        confirmLabel="Delete image"
        cancelLabel="Keep image"
        loadingLabel="Deleting image…"
        onConfirm={confirmDeleteImage}
        onCancel={closeDeleteDialog}
        isLoading={deleteImage.isPending}
        error={deleteError}
      />
    </section>
  )
}
