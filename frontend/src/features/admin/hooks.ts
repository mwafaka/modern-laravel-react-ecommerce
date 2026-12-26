import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../lib/query-keys'
import { isApiError } from '../../lib/errors'
import type {
  AdminCategoryFilters,
  AdminCategoryPayload,
  AdminCustomerFilters,
  AdminOrderFilters,
  AdminProductFilters,
  AdminProductPayload,
  UpdateCustomerPayload,
  UpdateOrderStatusPayload,
} from '../../lib/types'
import {
  createAdminCategory,
  createAdminProduct,
  deleteAdminCategory,
  deleteAdminProduct,
  deleteAdminProductImage,
  fetchAdminCategories,
  fetchAdminCustomer,
  fetchAdminCustomers,
  fetchAdminDashboard,
  fetchAdminOrder,
  fetchAdminOrders,
  fetchAdminProduct,
  fetchAdminProducts,
  updateAdminCategory,
  updateAdminCustomer,
  updateAdminOrderStatus,
  updateAdminProduct,
  uploadAdminProductImage,
} from './api'

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export function useAdminDashboard(period: number) {
  return useQuery({
    queryKey: queryKeys.admin.dashboard(period),
    queryFn: () => fetchAdminDashboard(period),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export function useAdminProducts(filters: AdminProductFilters) {
  return useQuery({
    queryKey: queryKeys.admin.products.list(filters),
    queryFn: () => fetchAdminProducts(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useAdminProduct(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.admin.products.detail(id ?? ''),
    queryFn: () => fetchAdminProduct(id ?? ''),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

export function useCreateAdminProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: AdminProductPayload) => createAdminProduct(payload),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.admin.products.detail(product.id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.lists() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardAll })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateAdminProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: string | number; payload: AdminProductPayload }) =>
      updateAdminProduct(id, payload),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.admin.products.detail(product.id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.lists() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardAll })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useDeleteAdminProduct() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string | number) => deleteAdminProduct(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.admin.products.detail(id) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.lists() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardAll })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export interface UploadProductImageVariables {
  productId: string | number
  file: File
  altText: string
  onProgress?: (progress: number) => void
}

export function useUploadAdminProductImage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ productId, file, altText, onProgress }: UploadProductImageVariables) =>
      uploadAdminProductImage(productId, file, altText, onProgress),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
    },
  })
}

export function useDeleteAdminProductImage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ productId, imageId }: { productId: string | number; imageId: number }) =>
      deleteAdminProductImage(productId, imageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
    },
  })
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export function useAdminCategoryOptions() {
  return useQuery({
    queryKey: queryKeys.admin.categories.options,
    queryFn: () => fetchAdminCategories({ sort: 'name_asc', per_page: 100 }),
    staleTime: 60_000,
  })
}

export function useAdminCategories(filters: AdminCategoryFilters) {
  return useQuery({
    queryKey: queryKeys.admin.categories.list(filters),
    queryFn: () => fetchAdminCategories(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useCreateAdminCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: AdminCategoryPayload) => createAdminCategory(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateAdminCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: AdminCategoryPayload }) =>
      updateAdminCategory(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
    },
  })
}

export function useDeleteAdminCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => deleteAdminCategory(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export function useAdminOrders(filters: AdminOrderFilters) {
  return useQuery({
    queryKey: queryKeys.admin.orders.list(filters),
    queryFn: () => fetchAdminOrders(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useAdminOrder(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.admin.orders.detail(id ?? ''),
    queryFn: () => fetchAdminOrder(id ?? ''),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

export function useUpdateAdminOrderStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: string | number; payload: UpdateOrderStatusPayload }) =>
      updateAdminOrderStatus(id, payload),
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.admin.orders.detail(order.id), order)
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.orders.lists() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardAll })
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all })
    },
    onError: (error, variables) => {
      if (isApiError(error) && (error.status === 404 || error.status === 409)) {
        queryClient.removeQueries({ queryKey: queryKeys.admin.orders.detail(variables.id) })
        void queryClient.invalidateQueries({ queryKey: queryKeys.admin.orders.lists() })
        void queryClient.invalidateQueries({ queryKey: queryKeys.admin.dashboardAll })
        void queryClient.invalidateQueries({ queryKey: queryKeys.admin.products.all })
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
        void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all })
      }
    },
  })
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export function useAdminCustomers(filters: AdminCustomerFilters) {
  return useQuery({
    queryKey: queryKeys.admin.customers.list(filters),
    queryFn: () => fetchAdminCustomers(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useAdminCustomer(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.admin.customers.detail(id ?? ''),
    queryFn: () => fetchAdminCustomer(id ?? ''),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

export function useUpdateAdminCustomer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateCustomerPayload }) =>
      updateAdminCustomer(id, payload),
    onSuccess: (customer) => {
      queryClient.setQueryData(queryKeys.admin.customers.detail(customer.id), customer)
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.customers.lists() })
    },
    onError: (error, variables) => {
      if (isApiError(error) && error.status === 404) {
        queryClient.removeQueries({ queryKey: queryKeys.admin.customers.detail(variables.id) })
        void queryClient.invalidateQueries({ queryKey: queryKeys.admin.customers.lists() })
      }
    },
  })
}
