/** What a column of the order sheet is used for. */
export const ORDER_FIELDS = ['time', 'name', 'phone', 'email', 'address', 'product', 'quantity', 'price', 'status'] as const;
export type OrderField = (typeof ORDER_FIELDS)[number];

/** The workspace's connected Google Sheet: organizations/{orgId}/settings/orderSheet. */
export interface OrderSheet {
  spreadsheetId: string;
  spreadsheetName: string;
  /** Title of the tab with the orders. */
  tab: string;
  /** Column title per field; fields the sheet does not have are left out. */
  columns: Partial<Record<OrderField, string>>;
  /** Only rows with this status become invoices; empty for every row. */
  acceptedStatus: string;
  connectedAt: string;
  connectedBy: string;
}

export type OrderSheetInput = Omit<OrderSheet, 'connectedAt' | 'connectedBy'>;

export interface OrderItem {
  description: string;
  quantity: number;
  price: number;
  tax: number;
}

/** An order read from the sheet that has no invoice yet. */
export interface SheetOrder {
  /** Rows of one form submission: same time, phone and name. */
  groupId: string;
  /** YYYY-MM-DD */
  date: string;
  customer: { name: string; phone: string; email: string; address: string };
  items: OrderItem[];
}

/** An order the sheet has but that cannot be billed as written. */
export interface OrderProblem {
  /** Row number in the sheet. */
  row: number;
  name: string;
  message: string;
}

/** Record of an order that was handled: organizations/{orgId}/orderImports/{id}. */
export interface OrderImport {
  id: string;
  groupId: string;
  customerName: string;
  items: { description: string; quantity: number }[];
  /** Missing when the order was skipped on purpose. */
  invoiceId?: string;
  invoiceNumber?: string;
  createdAt: string;
  createdBy: string;
}
