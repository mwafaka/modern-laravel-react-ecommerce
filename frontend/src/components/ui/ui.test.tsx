import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Alert } from './Alert'
import { Button } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { Input } from './Input'
import { Modal } from './Modal'
import { Pagination } from './Pagination'
import { QuantitySelector } from './QuantitySelector'
import { ToastProvider } from './ToastProvider'
import { useToast } from './useToast'

describe('Button', () => {
  it('shows its loading label, is busy, and is disabled while loading', () => {
    render(
      <Button isLoading loadingLabel="Saving…">
        Save
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'Saving…' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByText('Save')).not.toBeInTheDocument()
  })

  it('defaults to type=button so it never submits a form accidentally', () => {
    render(<Button>Press me</Button>)
    expect(screen.getByRole('button', { name: 'Press me' })).toHaveAttribute('type', 'button')
  })
})

describe('Input', () => {
  it('associates label, hint, and error with the control', () => {
    const { rerender } = render(
      <Input label="Email" hint="We never share it." error={undefined} required />,
    )

    const input = screen.getByLabelText(/email/i)
    expect(input).toBeRequired()
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).toHaveAccessibleDescription('We never share it.')

    rerender(<Input label="Email" hint="We never share it." error="Enter a valid email." />)

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Enter a valid email.')
    expect(screen.queryByText('We never share it.')).not.toBeInTheDocument()
  })
})

describe('QuantitySelector', () => {
  it('steps within bounds and clamps typed values', async () => {
    const user = userEvent.setup()

    function QuantityHarness() {
      const [value, setValue] = useState(2)
      return (
        <>
          <QuantitySelector value={value} onChange={setValue} min={1} max={3} label="Quantity" />
          <output data-testid="quantity-value">{value}</output>
        </>
      )
    }

    render(<QuantityHarness />)
    const read = () => screen.getByTestId('quantity-value').textContent

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(read()).toBe('3')
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Decrease quantity' }))
    expect(read()).toBe('2')
    await user.click(screen.getByRole('button', { name: 'Decrease quantity' }))
    expect(read()).toBe('1')
    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled()

    await user.clear(screen.getByLabelText('Quantity'))
    expect(read()).toBe('1')

    await user.type(screen.getByLabelText('Quantity'), '9')
    expect(read()).toBe('3')
  })
})

describe('Pagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={1} lastPage={1} onPageChange={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('marks the current page and navigates with buttons', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()

    render(
      <Pagination page={1} lastPage={3} onPageChange={onPageChange} ariaLabel="Results pages" />,
    )

    const nav = screen.getByRole('navigation', { name: 'Results pages' })
    expect(within(nav).getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(within(nav).getByRole('button', { name: 'Page 1' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await user.click(within(nav).getByRole('button', { name: 'Next page' }))
    expect(onPageChange).toHaveBeenCalledWith(2)

    await user.click(within(nav).getByRole('button', { name: 'Page 3' }))
    expect(onPageChange).toHaveBeenCalledWith(3)
  })

  it('collapses long ranges with ellipses and disables next on the last page', () => {
    render(<Pagination page={5} lastPage={10} onPageChange={() => {}} />)

    expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 4' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 5' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Page 6' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 10' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Page 7' })).not.toBeInTheDocument()
    expect(screen.getAllByText('…')).toHaveLength(2)
  })

  it('disables next on the final page', () => {
    render(<Pagination page={10} lastPage={10} onPageChange={() => {}} />)

    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled()
  })
})

function ModalHarness() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Test dialog"
        description="Helpful description"
      >
        <button type="button" data-autofocus onClick={() => setOpen(false)}>
          Confirm inside
        </button>
      </Modal>
    </div>
  )
}

describe('Modal', () => {
  it('traps focus, labels itself, closes on Escape, and restores focus', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    const trigger = screen.getByRole('button', { name: 'Open dialog' })
    await user.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Test dialog' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('Helpful description')
    expect(within(dialog).getByRole('button', { name: 'Confirm inside' })).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Test dialog' })).not.toBeInTheDocument()
    })
    expect(document.body.style.overflow).toBe('')
    await waitFor(() => {
      expect(trigger).toHaveFocus()
    })
  })

  it('closes when the close button is activated', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    await user.click(screen.getByRole('button', { name: 'Open dialog' }))
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})

describe('ConfirmDialog', () => {
  it('shows an error and runs the confirm handler', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()

    render(
      <ConfirmDialog
        open
        title="Cancel this order?"
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        error="Only pending orders can be cancelled."
        isLoading={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <p>Optional note field</p>
      </ConfirmDialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Only pending orders can be cancelled.',
    )
    expect(within(dialog).getByText('Optional note field')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)

    await user.click(within(dialog).getByRole('button', { name: 'Keep order' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})

function ToastHarness() {
  const { notify } = useToast()
  return (
    <div>
      <button
        type="button"
        onClick={() =>
          notify({ tone: 'success', title: 'Saved', message: 'Your changes are live.' })
        }
      >
        Notify success
      </button>
      <button type="button" onClick={() => notify({ tone: 'error', message: 'Something failed.' })}>
        Notify error
      </button>
    </div>
  )
}

describe('ToastProvider', () => {
  it('announces success and error toasts and allows dismissing them', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Notify success' }))
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Saved')
    expect(status).toHaveTextContent('Your changes are live.')

    await user.click(screen.getByRole('button', { name: 'Notify error' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Something failed.')

    const dismissButtons = screen.getAllByRole('button', { name: 'Dismiss notification' })
    const firstDismiss = dismissButtons[0]
    if (firstDismiss) {
      await user.click(firstDismiss)
    }
    expect(screen.queryByText('Your changes are live.')).not.toBeInTheDocument()
    expect(screen.getByText('Something failed.')).toBeInTheDocument()
  })
})

describe('Alert', () => {
  it('uses alert semantics for urgent tones and status for calm ones', () => {
    const { rerender } = render(<Alert tone="warning">Careful</Alert>)
    expect(screen.getByRole('alert')).toHaveTextContent('Careful')

    rerender(<Alert tone="success">All good</Alert>)
    expect(screen.getByRole('status')).toHaveTextContent('All good')
  })
})
