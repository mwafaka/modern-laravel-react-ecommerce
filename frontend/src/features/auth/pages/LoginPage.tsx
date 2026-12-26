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
import { useLogin } from '../hooks'
import { loginSchema, type LoginFormValues } from '../schemas'

export function LoginPage() {
  useDocumentTitle('Sign in')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { notify } = useToast()
  const login = useLogin()
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const redirectParam = searchParams.get('redirect')
  const registerHref = redirectParam
    ? `/register?redirect=${encodeURIComponent(redirectParam)}`
    : '/register'

  const onSubmit = (values: LoginFormValues) => {
    setFormError(null)

    login.mutate(values, {
      onSuccess: (user) => {
        notify({ tone: 'success', message: `Welcome back, ${firstName(user.name)}.` })
        void navigate(safeRedirect(redirectParam), { replace: true })
      },
      onError: (error) => {
        if (!isApiError(error)) {
          setFormError('Something unexpected happened. Please try again.')
          return
        }

        let mapped = false
        for (const field of ['email', 'password'] as const) {
          const message = error.firstError(field)
          if (message) {
            setError(field, { type: 'server', message }, { shouldFocus: !mapped })
            mapped = true
          }
        }

        const unmapped = Object.keys(error.fieldErrors).some(
          (field) => field !== 'email' && field !== 'password',
        )

        if (!mapped || unmapped) {
          setFormError(error.message)
        }
      },
    })
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to Veyra"
      subtitle="Pick up where you left off — your bag and order history are waiting."
      footer={
        <>
          New to Veyra?{' '}
          <Link
            to={registerHref}
            className="font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-4 hover:decoration-accent-700"
          >
            Create an account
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
        {formError ? (
          <Alert
            tone={
              isApiError(login.error) && login.error.code === 'account_disabled'
                ? 'warning'
                : 'error'
            }
          >
            {formError}
          </Alert>
        ) : null}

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
          autoComplete="current-password"
          placeholder="Your password"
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

        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={login.isPending}
          loadingLabel="Signing in…"
        >
          Sign in
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </form>
    </AuthLayout>
  )
}
