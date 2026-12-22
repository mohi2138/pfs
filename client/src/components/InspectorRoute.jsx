import { Navigate } from "react-router-dom";
import { getInspectorToken } from "../inspectorApi.js";

export default function InspectorRoute({ children }) {
  if (!getInspectorToken()) return <Navigate to="/inspector/login" replace />;
  return children;
}
