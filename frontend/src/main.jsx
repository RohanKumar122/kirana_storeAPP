import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Spinner, Toaster } from './components/ui.jsx';
import CustomerApp from './pages/Customer.jsx';

// Seller and admin code is only downloaded by those who open it.
const SellerApp = lazy(() => import('./pages/seller/index.jsx'));
const AdminApp = lazy(() => import('./pages/Admin.jsx'));
const StaffApp = lazy(() => import('./pages/Staff.jsx'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Toaster />
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/seller/*" element={<SellerApp />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/staff/*" element={<StaffApp />} />
          <Route path="/*" element={<CustomerApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
