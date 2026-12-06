import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';
import { MetaProvider } from './hooks/useMeta.jsx';
import { RealtimeProvider } from './hooks/useRealtime.jsx';
import Layout from './components/Layout.jsx';
import RequireRole from './components/RequireRole.jsx';
import { Loading } from './components/ui.jsx';
import Home from './pages/Home.jsx';

// Every page except the landing page is loaded on demand, so the first visit downloads less.
const SearchResults = lazy(() => import('./pages/SearchResults.jsx'));
const ProviderPage = lazy(() => import('./pages/ProviderPage.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const ForgotPassword = lazy(() => import('./pages/PasswordReset.jsx').then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./pages/PasswordReset.jsx').then((m) => ({ default: m.ResetPassword })));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Bookings = lazy(() => import('./pages/Bookings.jsx'));
const BookingDetail = lazy(() => import('./pages/BookingDetail.jsx'));
const Dashboard = lazy(() => import('./pages/provider/Dashboard.jsx'));
const Profile = lazy(() => import('./pages/provider/Profile.jsx'));
const Services = lazy(() => import('./pages/provider/Services.jsx'));
const Schedule = lazy(() => import('./pages/provider/Schedule.jsx'));
const AdminLayout = lazy(() => import('./components/admin/AdminLayout.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/Overview.jsx'));
const AdminProviders = lazy(() => import('./pages/admin/Providers.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/Users.jsx'));
const AdminBookings = lazy(() => import('./pages/admin/Bookings.jsx'));
const AdminIssues = lazy(() => import('./pages/admin/Issues.jsx'));
const AdminReviews = lazy(() => import('./pages/admin/Reviews.jsx'));
const AdminRanking = lazy(() => import('./pages/admin/Ranking.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const only = (roles, page) => <RequireRole roles={roles}>{page}</RequireRole>;

export default function App() {
  return (
    <ThemeProvider>
      <MetaProvider>
        <AuthProvider>
          <RealtimeProvider>
            <BrowserRouter>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="search" element={<SearchResults />} />
                    <Route path="providers/:id" element={<ProviderPage />} />
                    <Route path="login" element={<Login />} />
                    <Route path="register" element={<Register />} />
                    <Route path="forgot-password" element={<ForgotPassword />} />
                    <Route path="reset-password" element={<ResetPassword />} />
                    <Route path="settings" element={only(['customer', 'provider', 'admin'], <Settings />)} />
                    <Route path="bookings" element={only(['customer', 'provider'], <Bookings />)} />
                    <Route path="bookings/:id" element={only(['customer', 'provider', 'admin'], <BookingDetail />)} />
                    <Route path="provider" element={only(['provider'], <Dashboard />)} />
                    <Route path="provider/profile" element={only(['provider'], <Profile />)} />
                    <Route path="provider/services" element={only(['provider'], <Services />)} />
                    <Route path="provider/schedule" element={only(['provider'], <Schedule />)} />
                    <Route path="admin" element={only(['admin'], <AdminLayout />)}>
                      <Route index element={<AdminOverview />} />
                      <Route path="providers" element={<AdminProviders />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="bookings" element={<AdminBookings />} />
                      <Route path="issues" element={<AdminIssues />} />
                      <Route path="reviews" element={<AdminReviews />} />
                      <Route path="ranking" element={<AdminRanking />} />
                    </Route>
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </RealtimeProvider>
        </AuthProvider>
      </MetaProvider>
    </ThemeProvider>
  );
}
