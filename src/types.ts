import type { Context } from 'hono';
import { z } from 'zod';

export type AppContext = Context<{ Bindings: Env }>;
export const MAX_MINOR = 1_000_000_000_000;
export const Money = z
  .number()
  .min(0)
  .max(MAX_MINOR / 100)
  .refine(
    (value) => Number(value.toFixed(2)) === value,
    'Amounts must have at most two decimal places',
  );
const Text = z.string().trim().min(1).max(2000);
const OptionalBulgarian = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => value || null)
  .nullish();
export const BilingualText = z.object({ bg: OptionalBulgarian, en: Text });
const AddressText = z.string().max(2000);
export const BilingualAddress = z.object({
  bg: AddressText.transform((value) => (value.trim() ? value : null)).nullish(),
  en: AddressText.refine((value) => value.trim().length > 0).nullish(),
});
export const ProductCurrency = z.enum(['USD', 'EUR']);
const ProductPrice = z.strictObject({ price: Money, currency: ProductCurrency });
const ProductPrices = z
  .array(ProductPrice)
  .min(1)
  .max(2)
  .refine(
    (prices) => new Set(prices.map(({ currency }) => currency)).size === prices.length,
    'Provide one price per currency',
  );
export const ProductInput = z.union([
  z.strictObject({ name: BilingualText, prices: ProductPrices }),
  z.strictObject({ name: BilingualText, price: Money, currency: ProductCurrency }),
]);
export const Product = z.object({
  name: BilingualText,
  prices: ProductPrices,
  price: Money,
  currency: ProductCurrency,
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const ProductPatch = z
  .object({
    name: BilingualText.partial()
      .refine((value) => Object.keys(value).length > 0)
      .optional(),
    prices: ProductPrices.optional(),
    price: Money.optional(),
    currency: ProductCurrency.optional(),
  })
  .refine(
    (v) => !v.prices || (v.price === undefined && v.currency === undefined),
    'Use prices or legacy price fields',
  )
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field');
export const CustomerInput = z.object({
  name: BilingualText,
  address: BilingualAddress.optional(),
  number: z.string().trim().max(200).nullish(),
});
export const Customer = CustomerInput.extend({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const CustomerPatch = z
  .object({
    name: BilingualText.partial()
      .refine((value) => Object.keys(value).length > 0)
      .optional(),
    address: BilingualAddress.refine((value) => Object.keys(value).length > 0).optional(),
    number: CustomerInput.shape.number,
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field');
export const InvoiceItemInput = z.object({
  description: BilingualText,
  quantity: z
    .number()
    .min(0.000001)
    .max(1_000_000)
    .refine(
      (value) => Number(value.toFixed(6)) === value,
      'Quantity must have at most six decimal places',
    ),
  unitPrice: Money,
  taxRate: z.number().min(0).max(100).multipleOf(0.01).default(0),
});
const lineFields = {
  quantity: InvoiceItemInput.shape.quantity.default(1),
  taxRate: InvoiceItemInput.shape.taxRate,
};
const lineOverrides = {
  name: BilingualText.partial().optional(),
  price: Money.optional(),
};
export const InvoiceProductInput = z.union([
  z.strictObject({ productId: z.string().min(1), ...lineOverrides, ...lineFields }),
  z.strictObject({ newProduct: ProductInput, ...lineOverrides, ...lineFields }),
  z.strictObject({ name: BilingualText, price: Money, ...lineFields }),
]);
const BankTransfer = z.object({
  id: z.uuid(),
  bankBg: z.string().trim().max(200).optional(),
  bank: z.string().trim().min(1).max(200),
  iban: z.string().trim().min(1).max(64),
  bic: z.string().trim().min(1).max(20),
});
const PaymentMethodId = z.union([z.literal('cash'), BankTransfer.shape.id]);
export const PaymentMethods = z
  .object({
    bankTransfers: z.array(
      BankTransfer.extend({ nickname: z.string().trim().max(200).optional() }),
    ),
    defaultId: PaymentMethodId,
  })
  .refine(({ bankTransfers, defaultId }) => {
    const ids = new Set(bankTransfers.map(({ id }) => id));
    return ids.size === bankTransfers.length && (defaultId === 'cash' || ids.has(defaultId));
  }, 'Use unique bank transfer IDs and choose an available default payment method.');
export const PaymentMethod = z.discriminatedUnion('type', [
  z.object({ type: z.literal('cash') }),
  BankTransfer.extend({ type: z.literal('bankTransfer') }),
]);
const InvoiceFields = z.object({
  currency: ProductCurrency.optional(),
  paymentMethodId: PaymentMethodId.optional(),
  customerId: z.string().min(1),
  // Accepted for existing clients, but verified against server-calculated totals.
  total: Money.optional(),
  products: z.array(InvoiceProductInput).min(1).max(100).optional(),
  // Compatibility for clients that create custom line items without a catalog.
  items: z.array(InvoiceItemInput).min(1).max(100).optional(),
  issueDate: z.iso.date().optional(),
  dueDate: z.iso.date().nullish(),
  notes: z.string().max(10000).nullish(),
});
export const InvoiceInput = InvoiceFields.refine(
  (value) => Boolean(value.products) !== Boolean(value.items),
  'Provide products or items, but not both',
);
export const InvoicePatch = InvoiceFields.partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field')
  .refine(
    (v) => !v.currency || v.items || v.products,
    'Supply replacement lines when choosing a currency',
  )
  .refine((value) => !(value.products && value.items), 'Provide products or items, but not both');
export const InvoiceItem = InvoiceItemInput.extend({
  id: z.string(),
  position: z.number().int(),
  subtotal: Money,
  tax: Money,
  total: Money,
  productId: z.string().nullable(),
  currency: z.string(),
});
export const InvoiceProduct = z.object({
  id: z.string(),
  productId: z.string().nullable(),
  position: z.number().int(),
  name: BilingualText,
  price: Money,
  currency: z.string(),
  quantity: InvoiceItemInput.shape.quantity,
  taxRate: InvoiceItemInput.shape.taxRate,
  subtotal: Money,
  tax: Money,
  total: Money,
});
const PartySnapshot = z.object({
  name: BilingualText,
  address: BilingualAddress,
  number: z.string().nullable(),
});
export const Invoice = z.object({
  paymentMethod: PaymentMethod.nullable(),
  id: z.string(),
  customerId: z.string(),
  status: z.enum(['draft', 'issued', 'paid']),
  invoiceNumber: z.string().nullable(),
  currency: z.string(),
  issueDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  notes: z.string().nullable(),
  subtotal: Money,
  tax: Money,
  total: Money,
  paidTotal: Money,
  outstandingTotal: Money,
  items: z.array(InvoiceItem),
  products: z.array(InvoiceProduct),
  customer: PartySnapshot.nullable(),
  company: PartySnapshot.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  revision: z.number().int(),
});
export const PaymentInput = z.object({
  amount: Money.refine((value) => value > 0, 'Amount must be positive'),
  paidAt: z.iso.datetime().optional(),
  reference: z.string().trim().max(500).nullish(),
});
export const Payment = PaymentInput.extend({
  id: z.string(),
  invoiceId: z.string(),
  paidAt: z.string(),
  reference: z.string().nullable(),
  createdAt: z.string(),
});
export const MAX_INVOICE_NUMBER = 9_999_999_999;
export const SettingsInput = z.object({
  paymentMethods: PaymentMethods.optional(),
  nextInvoiceNumber: z.number().int().min(1).max(MAX_INVOICE_NUMBER).optional(),
  companyName: BilingualText,
  companyAddress: BilingualAddress.optional(),
  companyNumber: z.string().trim().max(200).nullish(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter uppercase currency code'),
});
export const Settings = SettingsInput.extend({
  paymentMethods: PaymentMethods,
  nextInvoiceNumber: z.number().int().positive(),
});
export const Dashboard = z.object({
  customerCount: z.number(),
  invoiceCount: z.number(),
  outstandingTotal: z.number(),
  // Never sum amounts in different currencies into one figure.
  currency: z.string().nullable(),
  outstandingByCurrency: z.array(z.object({ currency: z.string(), outstandingTotal: z.number() })),
});
export const IdParams = z.object({ id: z.string().min(1) });
export const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export const ErrorResponse = z.object({ error: z.string() });
const ValidationErrorResponse = z
  .object({
    success: z.literal(false),
    errors: z.array(z.object({ message: z.string() }).passthrough()),
  })
  .passthrough();
export const ErrorResponses = Object.fromEntries(
  [400, 404, 409, 422, 500].map((status) => [
    String(status),
    {
      description: 'Request failed',
      content: {
        'application/json': {
          schema:
            status === 400 || status === 422
              ? z.union([ErrorResponse, ValidationErrorResponse])
              : ErrorResponse,
        },
      },
    },
  ]),
);
