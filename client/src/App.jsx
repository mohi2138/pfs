import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import InspectorRoute from "./components/InspectorRoute.jsx";
import Signup from "./pages/Signup.jsx";
import Login from "./pages/Login.jsx";
import InspectorLogin from "./pages/InspectorLogin.jsx";
import InspectorDashboard from "./pages/InspectorDashboard.jsx";
import Home from "./pages/Home.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Delivery from "./pages/Delivery.jsx";
import Scan from "./pages/Scan.jsx";

// "/" normally goes to signup, but a password-reset email link arrives as /?resetToken=...
function RootRedirect() {
  const resetToken = new URLSearchParams(useLocation().search).get("resetToken");
  return resetToken
    ? <Navigate to={`/reset-password/${encodeURIComponent(resetToken)}`} replace />
    : <Navigate to="/signup" replace />;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/inspector/login" element={<InspectorLogin />} />
      <Route path="/inspector" element={<InspectorRoute><InspectorDashboard /></InspectorRoute>} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />
      <Route path="/delivery" element={<ProtectedRoute><Delivery /></ProtectedRoute>} />
      <Route path="/scan/:code" element={<Scan />} />
      <Route path="/home" element={<ProtectedRoute><Home /></ProtectedRoute>} />
    </Routes>
  );
}

export default App;
