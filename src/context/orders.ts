import { createContext, useContext } from 'react';
import type { OrderImport, OrderProblem, OrderSheet, OrderSheetInput, SheetOrder } from '../types/order';

export interface OrderContextType {
  /** The app has a Google client ID, so a sheet can be connected. */
  configured: boolean;
  canConnect: boolean;
  canImport: boolean;
  loading: boolean;
  sheet: OrderSheet | null;
  /** Handled orders, newest first. */
  imports: OrderImport[];
  /** Orders of the last check that cannot be billed as written. */
  problems: OrderProblem[];
  /** Google access is still valid, so new orders are picked up without a click. */
  hasAccess: boolean;
  checking: boolean;
  lastCheckedAt: Date | null;
  /** Why the last check failed, ready to show. */
  error: string | null;
  /** Reads the sheet and makes drafts of new orders. From a click: it may open Google's popup. */
  check: () => Promise<void>;
  /** Saves the connection, makes drafts of the chosen orders and never offers the others again. */
  connect: (input: OrderSheetInput, chosen: SheetOrder[], skipped: SheetOrder[]) => Promise<void>;
  disconnect: () => Promise<void>;
  /** Handles an order again that was skipped, or whose invoice was deleted. */
  redo: (importId: string) => Promise<void>;
}

export const OrderContext = createContext<OrderContextType | undefined>(undefined);

export const useOrders = () => {
  const context = useContext(OrderContext);
  if (!context) throw new Error('useOrders must be used within an OrderProvider');
  return context;
};
