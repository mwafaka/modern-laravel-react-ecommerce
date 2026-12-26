import { z } from 'zod'

export const checkoutSchema = z.object({
  shipping_name: z
    .string()
    .trim()
    .min(1, 'Enter the recipient’s full name.')
    .max(120, 'Name must be 120 characters or fewer.'),
  shipping_phone: z
    .string()
    .trim()
    .min(1, 'Enter a phone number for delivery updates.')
    .max(30, 'Phone number must be 30 characters or fewer.')
    .regex(/^(?=.*\d)[0-9+\-().\s]+$/, 'Use only digits, spaces, and + - ( ) in the phone number.'),
  shipping_address_line1: z
    .string()
    .trim()
    .min(1, 'Enter your street address.')
    .max(180, 'Address must be 180 characters or fewer.'),
  shipping_address_line2: z
    .string()
    .trim()
    .max(180, 'Address line 2 must be 180 characters or fewer.'),
  shipping_city: z
    .string()
    .trim()
    .min(1, 'Enter your city.')
    .max(100, 'City must be 100 characters or fewer.'),
  shipping_state: z
    .string()
    .trim()
    .min(1, 'Enter your state or region.')
    .max(100, 'State must be 100 characters or fewer.'),
  shipping_postal_code: z
    .string()
    .trim()
    .min(1, 'Enter your postal code.')
    .max(20, 'Postal code must be 20 characters or fewer.'),
  shipping_country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'Enter a two-letter country code, such as US.'),
  customer_note: z.string().trim().max(500, 'Order note must be 500 characters or fewer.'),
  payment_method: z.literal('cod'),
})

export type CheckoutFormValues = z.infer<typeof checkoutSchema>

export const CHECKOUT_FIELD_NAMES = [
  'shipping_name',
  'shipping_phone',
  'shipping_address_line1',
  'shipping_address_line2',
  'shipping_city',
  'shipping_state',
  'shipping_postal_code',
  'shipping_country',
  'customer_note',
  'payment_method',
] as const
