import axios from "axios";
import { API_BASE } from "./api.js";

export const INSPECTOR_TOKEN_KEY = "inspectorToken";

const inspectorApi = axios.create({ baseURL: API_BASE });

inspectorApi.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(INSPECTOR_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getInspectorToken = () => sessionStorage.getItem(INSPECTOR_TOKEN_KEY);
export const clearInspectorToken = () => sessionStorage.removeItem(INSPECTOR_TOKEN_KEY);

export default inspectorApi;
