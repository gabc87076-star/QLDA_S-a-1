/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LoginScreen } from './components/LoginScreen';
import { ChangePasswordScreen } from './components/ChangePasswordScreen';
import { TopNavbar } from './components/TopNavbar';
import { TableMap } from './components/TableMap';
import { ComboSets } from './components/ComboSets';
import { CreateOrder } from './components/CreateOrder';
import { OrderDetailAddOn } from './components/OrderDetailAddOn';
import { CheckoutPayment } from './components/CheckoutPayment';
import { PaymentSuccess } from './components/PaymentSuccess';
import { RevenueReport } from './components/RevenueReport';

const MainLayout: React.FC = () => {
  const { currentUser, isAuthLoading, activeView } = useApp();

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFF9F3] text-[#1F2937]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-4 border-[#F36C21]/30 border-t-[#F36C21] rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-[#6B7280]">
            Đang kiểm tra phiên đăng nhập...
          </p>
        </div>
      </div>
    );
  }

  // If user is not logged in, show authentic login screen
  if (!currentUser) {
    return <LoginScreen />;
  }

  // Enforce password change on first login using default password
  if (currentUser.mustChangePassword) {
    return <ChangePasswordScreen />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFE8D6] text-[#1F2937]">
      {/* Top Horizontal Navbar - Replaces Left Vertical Sidebar */}
      <TopNavbar />

      {/* Main Viewport Content Area */}
      <main className="flex-1 pb-12 bg-[#FFE8D6]">
        {activeView === 'tables' && <TableMap />}
        {activeView === 'sets' && <ComboSets />}
        {activeView === 'create-order' && <CreateOrder />}
        {activeView === 'order-detail' && <OrderDetailAddOn />}
        {activeView === 'checkout' && <CheckoutPayment />}
        {activeView === 'payment-success' && <PaymentSuccess />}
        {activeView === 'revenue' && <RevenueReport />}
      </main>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
