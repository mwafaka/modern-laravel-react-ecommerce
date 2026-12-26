import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../lib/query-keys'
import { fetchCategories } from './api'

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: fetchCategories,
    staleTime: 5 * 60_000,
  })
}
