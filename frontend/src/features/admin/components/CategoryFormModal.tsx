import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { isApiError } from '../../../lib/errors'
import type { Category } from '../../../lib/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Modal } from '../../../components/ui/Modal'
import { Textarea } from '../../../components/ui/Textarea'
import { useToast } from '../../../components/ui/useToast'
import { useCreateAdminCategory, useUpdateAdminCategory } from '../hooks'
import {
  CATEGORY_SERVER_FIELDS,
  EMPTY_CATEGORY_FORM,
  categoryFormSchema,
  categoryFormValuesToPayload,
  categoryToFormValues,
  type CategoryFormValues,
} from '../schemas'

interface CategoryFormModalProps {
  category: Category | null
  onClose: () => void
  onSaved: (category: Category, mode: 'created' | 'updated') => void
}

export function CategoryFormModal({ category, onClose, onSaved }: CategoryFormModalProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { notify } = useToast()
  const createCategory = useCreateAdminCategory()
  const updateCategory = useUpdateAdminCategory()
  const [formError, setFormError] = useState<string | null>(null)

  const isSaving = createCategory.isPending || updateCategory.isPending

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: category ? categoryToFormValues(category) : { ...EMPTY_CATEGORY_FORM },
  })

  const requestClose = () => {
    if (!isSaving) {
      onClose()
    }
  }

  const handleServerError = (error: unknown) => {
    if (!isApiError(error)) {
      setFormError('Something unexpected happened while saving this category. Please try again.')
      return
    }

    if (error.status === 401) {
      void navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, { replace: true })
      return
    }

    let mapped = false

    for (const field of CATEGORY_SERVER_FIELDS) {
      const message = error.firstError(field)

      if (message) {
        setError(field, { type: 'server', message }, { shouldFocus: !mapped })
        mapped = true
      }
    }

    const knownFields = new Set<string>(CATEGORY_SERVER_FIELDS)
    const unmappedMessages = Object.entries(error.fieldErrors).flatMap(([field, messages]) =>
      knownFields.has(field) ? [] : messages,
    )

    if (unmappedMessages.length > 0) {
      setFormError(unmappedMessages.join(' '))
    } else if (error.status !== 422 || !mapped) {
      setFormError(error.message)
    }
  }

  const onSubmit = (values: CategoryFormValues) => {
    setFormError(null)
    const payload = categoryFormValuesToPayload(values)

    if (category) {
      updateCategory.mutate(
        { id: category.id, payload },
        {
          onSuccess: (saved) => {
            notify({
              tone: 'success',
              title: 'Category updated',
              message: `Changes to "${saved.name}" have been saved.`,
            })
            onSaved(saved, 'updated')
          },
          onError: handleServerError,
        },
      )
      return
    }

    createCategory.mutate(payload, {
      onSuccess: (saved) => {
        notify({
          tone: 'success',
          title: 'Category created',
          message: `"${saved.name}" is now available for products.`,
        })
        onSaved(saved, 'created')
      },
      onError: handleServerError,
    })
  }

  return (
    <Modal
      open
      onClose={requestClose}
      title={category ? 'Edit category' : 'New category'}
      description={
        category
          ? 'Update how this category appears across the storefront and admin.'
          : 'Group related products together so customers can browse by collection.'
      }
      size="md"
      closeLabel="Close category dialog"
    >
      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event)
        }}
        noValidate
        aria-label={category ? 'Edit category' : 'New category'}
        className="space-y-5"
      >
        {formError ? (
          <Alert tone="error" title="We could not save this category">
            {formError}
          </Alert>
        ) : null}

        <Input
          label="Category name"
          placeholder="Lighting"
          error={errors.name?.message}
          hint="The URL slug is created automatically and stays fixed."
          required
          maxLength={100}
          {...register('name')}
        />

        <Textarea
          label="Description (optional)"
          placeholder="Warm light for quiet corners…"
          rows={4}
          error={errors.description?.message}
          hint="Up to 2,000 characters."
          maxLength={2000}
          {...register('description')}
        />

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={requestClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={isSaving}
            loadingLabel={category ? 'Saving changes…' : 'Creating category…'}
          >
            {category ? 'Save changes' : 'Create category'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
