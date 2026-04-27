import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import TouristDetail from './pages/TouristDetail';
import TouristDashboard from './pages/TouristDashboard';

function App() {
  const { user, loading, role } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p style={{ color: 'var(--color-text-secondary)' }}>Loading TourHelp...</p>
      </div>
    );
  }

  const defaultRoute = role === 'tourist' ? '/tourist-portal' : '/';

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to={defaultRoute} replace /> : <Login />}
      />
      {/* Admin Dashboard */}
      <Route
        path="/"
        element={
          user && role === 'admin'
            ? <Dashboard />
            : user
              ? <Navigate to={defaultRoute} replace />
              : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/tourist/:id"
        element={user ? <TouristDetail /> : <Navigate to="/login" replace />}
      />
      {/* Tourist Portal */}
      <Route
        path="/tourist-portal"
        element={
          user && role === 'tourist'
            ? <TouristDashboard />
            : user
              ? <Navigate to={defaultRoute} replace />
              : <Navigate to="/login" replace />
        }
      />
      <Route path="*" element={<Navigate to={user ? defaultRoute : '/login'} replace />} />
    </Routes>
  );
}

export default App;
