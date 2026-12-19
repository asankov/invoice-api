import type { z } from 'zod';
import type * as schemas from '../../src/types';

export type Customer = z.infer<typeof schemas.Customer>;
export type CustomerInput = z.infer<typeof schemas.CustomerInput>;
export type Invoice = z.infer<typeof schemas.Invoice>;
export type Settings = z.infer<typeof schemas.Settings>;
export type SettingsInput = z.infer<typeof schemas.SettingsInput>;
export type InvoiceDraft = {
  paymentMethodId: string;
  customerId: string;
  items: {
    description: { en: string; bg: string };
    quantity: number;
    unitPrice: number;
    taxRate?: number;
    productId?: string;
  }[];
};
export type Page = 'invoices' | 'customers' | 'settings';
