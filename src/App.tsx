import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { InvoiceProvider } from './context/InvoiceContext';
import { AuthProvider } from './context/AuthContext';
import { OrgProvider } from './context/OrgContext';
import { ToastProvider } from './context/ToastContext';
import { CustomerProvider } from './context/CustomerContext';
import { ProductProvider } from './context/ProductContext';
import { OrderProvider } from './context/OrderContext';
import Dashboard from './pages/Dashboard';
import InvoiceList from './pages/InvoiceList';
import CreateInvoice from './pages/CreateInvoice';
import EditInvoice from './pages/EditInvoice';
import InvoiceView from './pages/InvoiceView';
import Login from './pages/Login';
import Settings from './pages/Settings';
import Onboarding from './pages/Onboarding';
import Customers from './pages/Customers';
import CustomerDetail from './pages/CustomerDetail';
import Products from './pages/Products';
import Orders from './pages/Orders';
import PublicInvoice from './pages/PublicInvoice';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { ROUTES } from './config/navigation';
import { PageSpinner } from './components/ui';

// Only visitors who are not signed in see it, so it loads on its own.
const Landing = lazy(() => import('./pages/Landing'));

/** Old /edit/:id links keep working. */
const LegacyEditRedirect = () => {
  const { id = '' } = useParams();
  return <Navigate to={ROUTES.editInvoice(id)} replace />;
};

function App() {
  return (
    <Router>
      <AuthProvider>
        <ToastProvider>
          <OrgProvider>
            <InvoiceProvider>
              <CustomerProvider>
              <ProductProvider>
              <OrderProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
                {/* Shared invoice links: open to anyone with the link (F5-03). */}
                <Route path="/i/:token" element={<PublicInvoice />} />
                <Route
                  path="/onboarding"
                  element={
                    <ProtectedRoute>
                      <Onboarding />
                    </ProtectedRoute>
                  }
                />
                <Route
                  element={
                    <ProtectedRoute
                      guestHome={
                        <Suspense fallback={<PageSpinner label="Memuat" />}>
                          <Landing />
                        </Suspense>
                      }
                    >
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Dashboard />} />
                  <Route path="invoices" element={<InvoiceList />} />
                  <Route path="invoices/new" element={<CreateInvoice />} />
                  <Route path="invoices/:id" element={<InvoiceView />} />
                  <Route path="invoices/:id/edit" element={<EditInvoice />} />
                  <Route path="customers" element={<Customers />} />
                  <Route path="customers/:id" element={<CustomerDetail />} />
                  <Route path="products" element={<Products />} />
                  <Route path="orders" element={<Orders />} />
                  <Route path="settings" element={<Settings />} />
                </Route>
                <Route path="/create" element={<Navigate to={ROUTES.newInvoice} replace />} />
                <Route path="/edit/:id" element={<LegacyEditRedirect />} />
                <Route path="*" element={<Navigate to={ROUTES.dashboard} replace />} />
              </Routes>
              </OrderProvider>
              </ProductProvider>
              </CustomerProvider>
            </InvoiceProvider>
          </OrgProvider>
        </ToastProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
