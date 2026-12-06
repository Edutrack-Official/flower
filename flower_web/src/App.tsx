import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { AppShell } from "@/components/layout/AppShell";
import { LoginPage } from "@/pages/auth/LoginPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { CustomersPage, VendorsPage } from "@/pages/PartiesPage";
import { ProductsPage } from "@/pages/ProductsPage";
import { OrderFormPage } from "@/pages/OrderFormPage";
import { OrdersPage } from "@/pages/OrdersPage";
import { PurchaseFormPage } from "@/pages/PurchaseFormPage";
import { PurchasesPage } from "@/pages/PurchasesPage";
import { PaymentsPage } from "@/pages/PaymentsPage";
import { AddExpensePage, ExpensesPage } from "@/pages/ExpensesPage";
import { SalesReportPage, PurchaseReportPage } from "@/pages/reports/BillReportPage";
import { OutstandingReportPage } from "@/pages/reports/OutstandingReportPage";
import { ProfitReportPage } from "@/pages/reports/ProfitReportPage";
import { AccountPage } from "@/pages/AccountPage";

function RequireUser({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />

      <Route path="/" element={<RequireUser><AppShell /></RequireUser>}>
        <Route index element={<DashboardPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="vendors" element={<VendorsPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="sales" element={<OrdersPage />} />
        <Route path="sales/new" element={<OrderFormPage />} />
        <Route path="sales/:id/edit" element={<OrderFormPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="purchases/new" element={<PurchaseFormPage />} />
        <Route path="payments/customers" element={<PaymentsPage party="customer" />} />
        <Route path="payments/vendors" element={<PaymentsPage party="vendor" />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="expenses/new" element={<AddExpensePage />} />
        <Route path="reports/sales" element={<SalesReportPage />} />
        <Route path="reports/purchases" element={<PurchaseReportPage />} />
        <Route path="reports/outstanding" element={<OutstandingReportPage />} />
        <Route path="reports/profit" element={<ProfitReportPage />} />
        <Route path="account" element={<AccountPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
