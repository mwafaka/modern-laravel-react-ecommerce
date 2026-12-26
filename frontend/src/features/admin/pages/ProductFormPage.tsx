import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, PackageOpen } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Skeleton } from '../../../components/ui/Skeleton'
import { Textarea } from '../../../components/ui/Textarea'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import type { Category, Product } from '../../../lib/types'
import { AdminSwitch } from '../components/AdminSwitch'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { ProductImagesManager } from '../components/ProductImagesManager'
import {
  useAdminCategoryOptions,
  useAdminProduct,
  useCreateAdminProduct,
  useUpdateAdminProduct,
} from '../hooks'
import {
  EMPTY_PRODUCT_FORM,
  PRODUCT_SERVER_FIELD_MAP,
  productFormSchema,
  productFormValuesToPayload,
  productToFormValues,
  type ProductFormValues,
} from '../schemas'

function ProductFormSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading product form…</span>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <Skeleton className="h-5 w-32" />
            <div className="mt-5 space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <Skeleton className="h-5 w-40" />
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  )
}

interface ProductFormProps {
  product?: Product
  categories: Category[]
}

function ProductForm({ product, categories }: ProductFormProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { notify } = useToast()
  const createProduct = useCreateAdminProduct()
  const updateProduct = useUpdateAdminProduct()
  const [formError, setFormError] = useState<string | null>(null)

  const isEdit = Boolean(product)
  const isSaving = createProduct.isPending || updateProduct.isPending

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: product ? productToFormValues(product) : { ...EMPTY_PRODUCT_FORM },
  })

  const isActive = useWatch({ control, name: 'is_active' })
  const isFeatured = useWatch({ control, name: 'is_featured' })

  const handleServerError = (error: unknown) => {
    if (!isApiError(error)) {
      setFormError('Something unexpected happened while saving this product. Please try again.')
      return
    }

    if (error.status === 401) {
      void navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, { replace: true })
      return
    }

    let mapped = false

    for (const [serverField, formField] of PRODUCT_SERVER_FIELD_MAP) {
      const message = error.firstError(serverField)

      if (message) {
        setError(formField, { type: 'server', message }, { shouldFocus: !mapped })
        mapped = true
      }
    }

    const knownServerFields = new Set<string>(
      PRODUCT_SERVER_FIELD_MAP.map(([serverField]) => serverField),
    )
    const unmappedMessages = Object.entries(error.fieldErrors).flatMap(([field, messages]) =>
      knownServerFields.has(field) ? [] : messages,
    )

    if (unmappedMessages.length > 0) {
      setFormError(unmappedMessages.join(' '))
    } else if (error.status !== 422 || !mapped) {
      setFormError(error.message)
    }
  }

  const onSubmit = (values: ProductFormValues) => {
    setFormError(null)
    const payload = productFormValuesToPayload(values)

    if (product) {
      updateProduct.mutate(
        { id: product.id, payload },
        {
          onSuccess: (saved) => {
            notify({
              tone: 'success',
              title: 'Product updated',
              message: `Changes to "${saved.name}" have been saved.`,
            })
          },
          onError: handleServerError,
        },
      )
      return
    }

    createProduct.mutate(payload, {
      onSuccess: (created) => {
        notify({
          tone: 'success',
          title: 'Product created',
          message: `"${created.name}" has been added to the catalog.`,
        })
        void navigate(`/admin/products/${created.id}/edit`, { replace: true })
      },
      onError: handleServerError,
    })
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event)
        }}
        noValidate
        aria-label={isEdit ? 'Edit product' : 'New product'}
      >
        {formError ? (
          <Alert tone="error" title="We could not save this product" className="mb-6">
            {formError}
          </Alert>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-6">
            <section
              aria-labelledby="product-details-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <h2
                id="product-details-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Product details
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                The name, SKU, and description customers see on the product page.
              </p>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Input
                  label="Product name"
                  placeholder="Aria Desk Lamp"
                  containerClassName="sm:col-span-2"
                  error={errors.name?.message}
                  required
                  maxLength={160}
                  {...register('name')}
                />

                <Input
                  label="SKU"
                  placeholder="VY-LGT-001"
                  hint="Letters, numbers, dots, dashes, and underscores. Saved in uppercase."
                  className="uppercase"
                  error={errors.sku?.message}
                  required
                  maxLength={64}
                  {...register('sku')}
                />

                <div aria-hidden="true" className="hidden sm:block" />

                <Textarea
                  label="Description"
                  placeholder="Describe the materials, craft, and everyday use of this piece…"
                  rows={7}
                  containerClassName="sm:col-span-2"
                  error={errors.description?.message}
                  required
                  maxLength={20000}
                  {...register('description')}
                />
              </div>
            </section>

            <section
              aria-labelledby="product-pricing-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <h2
                id="product-pricing-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Pricing and inventory
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Prices are entered in US dollars and stored as cents.
              </p>

              <div className="mt-5 grid gap-5 sm:grid-cols-3">
                <Input
                  label="Price ($)"
                  type="text"
                  inputMode="decimal"
                  placeholder="129"
                  hint="Example: 49 or 49.99"
                  error={errors.price?.message}
                  required
                  {...register('price')}
                />

                <Input
                  label="Compare-at price ($)"
                  type="text"
                  inputMode="decimal"
                  placeholder="Optional"
                  hint="Must be at least the price."
                  error={errors.compare_at_price?.message}
                  {...register('compare_at_price')}
                />

                <Input
                  label="Stock quantity"
                  type="text"
                  inputMode="numeric"
                  placeholder="20"
                  hint="Whole number, 0 or more."
                  error={errors.stock_quantity?.message}
                  required
                  {...register('stock_quantity')}
                />
              </div>
            </section>
          </div>

          <aside className="space-y-5">
            <section
              aria-labelledby="product-organization-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <h2
                id="product-organization-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Organization
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Choose where this product appears and how it is merchandised.
              </p>

              <Select
                label="Category"
                containerClassName="mt-5"
                error={errors.category_id?.message}
                required
                {...register('category_id')}
              >
                <option value="">Choose a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>

              <div className="mt-5 space-y-3">
                <AdminSwitch
                  label="Active"
                  description="Customers can see and buy this product on the storefront."
                  checked={isActive}
                  onChange={(checked) =>
                    setValue('is_active', checked, { shouldDirty: true, shouldValidate: true })
                  }
                  disabled={isSaving}
                />
                <AdminSwitch
                  label="Featured"
                  description="Include this product in featured collections on the home page."
                  checked={isFeatured}
                  onChange={(checked) =>
                    setValue('is_featured', checked, { shouldDirty: true, shouldValidate: true })
                  }
                  disabled={isSaving}
                />
              </div>
            </section>

            <div className="flex flex-col-reverse gap-2 sm:flex-row lg:flex-col">
              <Button
                type="submit"
                size="lg"
                fullWidth
                isLoading={isSaving}
                loadingLabel={isEdit ? 'Saving changes…' : 'Creating product…'}
              >
                {isEdit ? 'Save changes' : 'Create product'}
              </Button>
              <Link
                to="/admin/products"
                className={buttonClasses({ variant: 'outline', size: 'lg', fullWidth: true })}
              >
                Cancel
              </Link>
            </div>
          </aside>
        </div>
      </form>

      {product ? (
        <ProductImagesManager key={product.id} productId={product.id} images={product.images} />
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-4 text-sm text-slate-500">
          Save the product first, then upload images from this page.
        </p>
      )}
    </div>
  )
}

export function ProductFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  useDocumentTitle(isEdit ? 'Edit product' : 'New product')

  const productQuery = useAdminProduct(isEdit ? id : undefined)
  const categoriesQuery = useAdminCategoryOptions()

  const product = isEdit ? productQuery.data : undefined
  const categories = categoriesQuery.data?.data ?? []

  const description = isEdit
    ? product
      ? `Update the details, pricing, stock, and images for ${product.name}.`
      : 'Update the details, pricing, stock, and images for this product.'
    : 'Add a new piece to the Veyra catalog. You can upload images once the product is saved.'

  const renderBody = () => {
    if (categoriesQuery.isPending || (isEdit && productQuery.isPending)) {
      return <ProductFormSkeleton />
    }

    if (categoriesQuery.isError) {
      return (
        <ErrorState
          title="We could not load categories"
          message={
            isApiError(categoriesQuery.error)
              ? categoriesQuery.error.message
              : 'Categories are needed to organize this product. Please try again.'
          }
          onRetry={() => void categoriesQuery.refetch()}
        />
      )
    }

    if (isEdit && productQuery.isError) {
      const status = isApiError(productQuery.error) ? productQuery.error.status : null

      if (status === 404) {
        return (
          <EmptyState
            icon={<PackageOpen className="size-7" />}
            title="We could not find that product"
            description="It may have been deleted, or the link might be incorrect. Head back to the product list to find what you need."
            action={
              <Link to="/admin/products" className={buttonClasses()}>
                Back to products
              </Link>
            }
          />
        )
      }

      if (status === 403) {
        return (
          <EmptyState
            icon={<Lock className="size-7" />}
            title="You do not have permission to edit this product"
            description="Only administrators can manage catalog products."
            action={
              <Link to="/admin/products" className={buttonClasses()}>
                Back to products
              </Link>
            }
          />
        )
      }

      return (
        <ErrorState
          title="We could not load this product"
          message={
            isApiError(productQuery.error)
              ? productQuery.error.message
              : 'Something went wrong while fetching this product. Please try again.'
          }
          onRetry={() => void productQuery.refetch()}
        />
      )
    }

    if (isEdit && !product) {
      return null
    }

    return (
      <ProductForm key={product ? product.id : 'new'} product={product} categories={categories} />
    )
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Catalog"
        title={isEdit ? 'Edit product' : 'New product'}
        description={description}
        backTo="/admin/products"
        backLabel="Back to products"
      />
      {renderBody()}
    </div>
  )
}
