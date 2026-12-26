import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { resetMockState, server } from './server'

configure({ asyncUtilTimeout: 3_000 })

// Vitest's jsdom Blob implementation cannot be read by its object-URL helpers,
// which throws when a selected file preview is created. A stable stub keeps
// upload components deterministic in tests.
URL.createObjectURL = () => 'blob:test-preview'
URL.revokeObjectURL = () => {}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMockState()
})

afterAll(() => {
  server.close()
})
