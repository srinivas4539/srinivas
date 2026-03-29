import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import StudentLogin from './pages/StudentLogin';
import AdminLogin from './pages/AdminLogin';
import ChangePassword from './pages/ChangePassword';
import VerifyPage from './pages/VerifyPage';
import PortfolioPage from './pages/PortfolioPage';
import { Spinner } from './components/UI';

// Protected route — redirects to /login if not authenticated
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-[#060911]">
      <div className="flex flex-col items-center gap-4">
        <Spinner size="lg" />
        <p className="text-slate-500 text-sm">Loading ATC Portal…</p>
      </div>
    </div>
  );
  return user ? children : <Navigate to="/login" replace />;
}

// Public route — redirects to /dashboard if already authenticated
function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/dashboard" replace /> : children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/student/login" element={<StudentLogin />} />
      <Route path="/admin/login" element={<PublicRoute><AdminLogin /></PublicRoute>} />
      <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
      <Route path="/verify/:uid" element={<VerifyPage />} />
      <Route path="/portfolio/:uid" element={<PortfolioPage />} />

      {/* Role-specific Dashboard catch-alls */}
      <Route path="/admin/dashboard" element={<ProtectedRoute><Dashboard defaultTab="home" /></ProtectedRoute>} />
      <Route path="/student/dashboard" element={<ProtectedRoute><Dashboard defaultTab="home" /></ProtectedRoute>} />
      <Route path="/contributor/dashboard" element={<ProtectedRoute><Dashboard defaultTab="home" /></ProtectedRoute>} />
      <Route path="/core/dashboard" element={<ProtectedRoute><Dashboard defaultTab="home" /></ProtectedRoute>} />

      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
