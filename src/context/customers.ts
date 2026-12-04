import { createContext, useContext } from 'react';
import type { CustomerInput, CustomerRecord } from '../types/customer';

export interface CustomerContextType {
  customers: CustomerRecord[];
  loading: boolean;
  getCustomer: (id: string) => CustomerRecord | undefined;
  createCustomer: (input: CustomerInput) => Promise<CustomerRecord>;
  updateCustomer: (id: string, input: CustomerInput) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  importCustomers: (inputs: CustomerInput[]) => Promise<number>;
}

export const CustomerContext = createContext<CustomerContextType | undefined>(undefined);

export const useCustomers = () => {
  const context = useContext(CustomerContext);
  if (!context) throw new Error('useCustomers must be used within a CustomerProvider');
  return context;
};

