import type { z } from 'zod';
import type * as schemas from '../../src/types';

export type Product = z.infer<typeof schemas.Product>;
export type ProductCurrency = z.infer<typeof schemas.ProductCurrency>;
export type InvoiceRequest = {
  issueDate: string;
  customerId: string;
  paymentMethodId: string;
  currency?: ProductCurrency | undefined;
  products: (
    | { productId: string; price: number; quantity: number }
    | { name: { en: string; bg: string }; price: number; quantity: number }
  )[];
};
export type Customer = z.infer<typeof schemas.Customer>;
export type CustomerInput = z.infer<typeof schemas.CustomerInput>;
export type Invoice = z.infer<typeof schemas.Invoice>;
export type Settings = z.infer<typeof schemas.Settings>;
export type SettingsInput = z.infer<typeof schemas.SettingsInput>;
export type InvoiceDraft = {
  issueDate: string;
  paymentMethodId: string;
  customerId: string;
  currency?: ProductCurrency | undefined;
  items: {
    productId?: string | undefined;
    description: { en: string; bg: string };
    quantity: number;
    unitPrice: number;
    taxRate?: number;
  }[];
};
export type Page = 'invoices' | 'customers' | 'products' | 'settings';
