import type {
  Customer,
  CustomerInput,
  Invoice,
  InvoiceDraft,
  Settings,
  SettingsInput,
} from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: 'same-origin',
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  if (response.status === 401) {
    window.location.assign('/login');
  }
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new ApiError(
      data.error ||
        data.errors?.map((error: { message: string }) => error.message).join(', ') ||
        `Request failed (${response.status}). Please try again.`,
      response.status,
    );
  }
  return data;
}

async function collection<K extends string, T>(path: K): Promise<T[]> {
  const records: T[] = [];
  let offset = 0;
  while (true) {
    const page = await request<Record<K, T[]> & { total: number }>(
      `${path}?limit=100&offset=${offset}`,
    );
    records.push(...page[path]);
    offset += page[path].length;
    if (!page[path].length || offset >= page.total) {
      return records;
    }
  }
}

export const api = {
  invoices: () => collection<'invoices', Invoice>('invoices'),
  customers: () => collection<'customers', Customer>('customers'),
  settings: async () => {
    try {
      return (await request<{ settings: Settings }>('settings')).settings;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  },
  saveSettings: async (body: SettingsInput) =>
    (await request<{ settings: Settings }>('settings', body, 'PUT')).settings,
  createCustomer: async (body: CustomerInput) =>
    (await request<{ customer: Customer }>('customers', body)).customer,
  createInvoice: async (body: InvoiceDraft) =>
    (await request<{ invoice: Invoice }>('invoices', body)).invoice,
};
