import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Shell } from './components/Shell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { ExplorePage } from './pages/ExplorePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { DashboardPage } from './pages/DashboardPage';
import { AddProductPage } from './pages/AddProductPage';
import { FarmPage } from './pages/FarmPage';
import { MessagesPage } from './pages/MessagesPage';
import { OrdersPage } from './pages/OrdersPage';
import { MarketPricesPage } from './pages/MarketPricesPage';
import { RequirementsPage } from './pages/RequirementsPage';
import { WishlistPage } from './pages/WishlistPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/home" element={<DashboardPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/add" element={<AddProductPage />} />
            <Route path="/farm" element={<FarmPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/market-prices" element={<MarketPricesPage />} />
            <Route path="/requirements" element={<RequirementsPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/farmers/:id" element={<PublicProfilePage kind="farmer" />} />
            <Route path="/buyers/:id" element={<PublicProfilePage kind="buyer" />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<SettingsPage helpOnly />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
