/* eslint-disable react-refresh/only-export-components -- Route module exports the route table (not a component) alongside lazy route elements. */
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, createBrowserRouter, type RouteObject } from 'react-router'
import { AdminLayout } from '../components/layout/AdminLayout'
import { StoreLayout } from '../components/layout/StoreLayout'
import { Spinner } from '../components/ui/Spinner'
import { AdminRoute, GuestRoute, ProtectedRoute } from '../features/auth/guards'

// Route-level code splitting: the storefront shell and admin console load
// only the page chunk needed for the current route.
const HomePage = lazy(() =>
  import('../features/home/HomePage').then((module) => ({ default: module.HomePage })),
)
const CatalogPage = lazy(() =>
  import('../features/products/pages/CatalogPage').then((module) => ({
    default: module.CatalogPage,
  })),
)
const ProductDetailPage = lazy(() =>
  import('../features/products/pages/ProductDetailPage').then((module) => ({
    default: module.ProductDetailPage,
  })),
)
const LoginPage = lazy(() =>
  import('../features/auth/pages/LoginPage').then((module) => ({ default: module.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('../features/auth/pages/RegisterPage').then((module) => ({
    default: module.RegisterPage,
  })),
)
const CartPage = lazy(() =>
  import('../features/cart/pages/CartPage').then((module) => ({ default: module.CartPage })),
)
const CheckoutPage = lazy(() =>
  import('../features/checkout/pages/CheckoutPage').then((module) => ({
    default: module.CheckoutPage,
  })),
)
const OrderHistoryPage = lazy(() =>
  import('../features/orders/pages/OrderHistoryPage').then((module) => ({
    default: module.OrderHistoryPage,
  })),
)
const OrderDetailPage = lazy(() =>
  import('../features/orders/pages/OrderDetailPage').then((module) => ({
    default: module.OrderDetailPage,
  })),
)
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })),
)
const AdminDashboardPage = lazy(() =>
  import('../features/admin/pages/DashboardPage').then((module) => ({
    default: module.DashboardPage,
  })),
)
const AdminProductsPage = lazy(() =>
  import('../features/admin/pages/ProductsPage').then((module) => ({
    default: module.ProductsPage,
  })),
)
const AdminProductFormPage = lazy(() =>
  import('../features/admin/pages/ProductFormPage').then((module) => ({
    default: module.ProductFormPage,
  })),
)
const AdminCategoriesPage = lazy(() =>
  import('../features/admin/pages/CategoriesPage').then((module) => ({
    default: module.CategoriesPage,
  })),
)
const AdminOrdersPage = lazy(() =>
  import('../features/admin/pages/OrdersPage').then((module) => ({
    default: module.OrdersPage,
  })),
)
const AdminOrderDetailPage = lazy(() =>
  import('../features/admin/pages/OrderDetailPage').then((module) => ({
    default: module.OrderDetailPage,
  })),
)
const AdminCustomersPage = lazy(() =>
  import('../features/admin/pages/CustomersPage').then((module) => ({
    default: module.CustomersPage,
  })),
)
const AdminCustomerDetailPage = lazy(() =>
  import('../features/admin/pages/CustomerDetailPage').then((module) => ({
    default: module.CustomerDetailPage,
  })),
)

function PageFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center px-4">
      <Spinner className="size-6 text-accent-600" label="Loading page…" />
    </div>
  )
}

/** Wrap a lazy page element in the shared route transition fallback. */
function page(element: ReactNode): ReactNode {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>
}

export const routes: RouteObject[] = [
  {
    element: <StoreLayout />,
    children: [
      { index: true, element: page(<HomePage />) },
      { path: 'products', element: page(<CatalogPage />) },
      { path: 'products/:slug', element: page(<ProductDetailPage />) },
      {
        element: <GuestRoute />,
        children: [
          { path: 'login', element: page(<LoginPage />) },
          { path: 'register', element: page(<RegisterPage />) },
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          { path: 'cart', element: page(<CartPage />) },
          { path: 'checkout', element: page(<CheckoutPage />) },
          { path: 'account/orders', element: page(<OrderHistoryPage />) },
          { path: 'account/orders/:id', element: page(<OrderDetailPage />) },
        ],
      },
      { path: '*', element: page(<NotFoundPage />) },
    ],
  },
  {
    element: <AdminRoute />,
    children: [
      {
        path: 'admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/admin/dashboard" replace /> },
          { path: 'dashboard', element: page(<AdminDashboardPage />) },
          { path: 'products', element: page(<AdminProductsPage />) },
          { path: 'products/new', element: page(<AdminProductFormPage />) },
          { path: 'products/:id/edit', element: page(<AdminProductFormPage />) },
          { path: 'categories', element: page(<AdminCategoriesPage />) },
          { path: 'orders', element: page(<AdminOrdersPage />) },
          { path: 'orders/:id', element: page(<AdminOrderDetailPage />) },
          { path: 'customers', element: page(<AdminCustomersPage />) },
          { path: 'customers/:id', element: page(<AdminCustomerDetailPage />) },
          { path: '*', element: page(<NotFoundPage />) },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createBrowserRouter(routes)
}
