import { setupServer } from 'msw/node'
import { handlers } from './mockBackend'

export const server = setupServer(...handlers)

export {
  mockState,
  resetMockState,
  setMockCart,
  setMockCategories,
  setMockCustomers,
  setMockOrders,
  setMockProducts,
  signInAs,
  signOut,
} from './mockBackend'
