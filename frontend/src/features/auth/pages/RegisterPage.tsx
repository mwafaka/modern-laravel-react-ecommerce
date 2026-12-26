import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { firstName, safeRedirect } from '../../../lib/utils'
import { AuthLayout } from '../AuthLayout'
import { useRegister } from '../hooks'
import { registerSchema, type RegisterFormValues } from '../schemas'

const FIELD_NAMES = ['name', 'email', 'password', 'password_confirmation'] as const

export function RegisterPage() {
  useDocumentTitle('Create an account')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { notify } = useToast()
  const registerMutation = useRegister()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', password_confirmation: '' },
  })

  const redirectParam = searchParams.get('redirect')
  const loginHref = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : '/login'

  const onSubmit = (values: RegisterFormValues) => {
    setFormError(null)

    registerMutation.mutate(values, {
      onSuccess: (user) => {
        notify({
          tone: 'success',
          message: `Welcome to Veyra, ${firstName(user.name)}. Your account is ready.`,
        })
        void navigate(safeRedirect(redirectParam), { replace: true })
      },
      onError: (error) => {
        if (!isApiError(error)) {
          setFormError('Something unexpected happened. Please try again.')
          return
        }

        let mapped = false
        for (const field of FIELD_NAMES) {
          const message = error.firstError(field)
          if (message) {
            setError(field, { type: 'server', message }, { shouldFocus: !mapped })
            mapped = true
          }
        }

        const unmapped = Object.keys(error.fieldErrors).some(
          (field) => !FIELD_NAMES.includes(field as (typeof FIELD_NAMES)[number]),
        )

        if (!mapped || unmapped) {
          setFormError(error.message)
        }
      },
    })
  }

  return (
    <AuthLayout
      eyebrow="Join Veyra"
      title="Create your account"
      subtitle="Save your bag across visits, check out in moments, and follow every order from packing to doorstep."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to={loginHref}
            className="font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-4 hover:decoration-accent-700"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event)
        }}
        noValidate
        className="space-y-5"
      >
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        <Input
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Maya Collins"
          error={errors.name?.message}
          required
          {...register('name')}
        />

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          required
          {...register('email')}
        />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="Use at least 8 characters with a letter and a number."
          error={errors.password?.message}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sand hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              {showPassword ? (
                <EyeOff className="size-4.5" aria-hidden="true" />
              ) : (
                <Eye className="size-4.5" aria-hidden="true" />
              )}
            </button>
          }
          {...register('password')}
        />

        <Input
          label="Confirm password"
          type={showConfirmation ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Type your password again"
          error={errors.password_confirmation?.message}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowConfirmation((visible) => !visible)}
              aria-label={
                showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'
              }
              className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sand hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              {showConfirmation ? (
                <EyeOff className="size-4.5" aria-hidden="true" />
              ) : (
                <Eye className="size-4.5" aria-hidden="true" />
              )}
            </button>
          }
          {...register('password_confirmation')}
        />

        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={registerMutation.isPending}
          loadingLabel="Creating your account…"
        >
          Create account
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>

        <p className="text-center text-xs leading-relaxed text-muted">
          By creating an account you agree to keep your sign-in details private.
        </p>
      </form>
    </AuthLayout>
  )
}
