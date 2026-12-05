import { createContext, useContext, useState, useEffect } from "react";
import * as api from "./apiClient";
import { STATIC } from "../config/staticMode.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = api.getToken();
    if (!token || STATIC) { setIsLoading(false); return; }
    api.getMe()
      .then(setCurrentUser)
      .catch(() => api.setToken(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (username, password) => {
    const { access_token } = await api.login(username, password);
    api.setToken(access_token);
    const user = await api.getMe();
    setCurrentUser(user);
  };

  const logout = () => {
    api.setToken(null);
    setCurrentUser(null);
  };

  const register = async (fields) => {
    await api.register(fields);
    await login(fields.username, fields.password);
  };

  const resetPassword = (username, oldPassword, newPassword) =>
    api.resetPassword(username, oldPassword, newPassword);

  const joinCenter = async (center_id) => {
    const user = await api.updateMe({ center_id });
    setCurrentUser(user);
  };

  const leaveCenter = async () => {
    const user = await api.updateMe({ center_id: null });
    setCurrentUser(user);
  };

  const createCenter = async (center_name) => {
    const center = await api.createCenter(center_name);
    const user = await api.getMe();
    setCurrentUser(user);
    return center;
  };

  return (
    <AuthContext.Provider value={{
      currentUser, isLoading,
      login, logout, register, resetPassword,
      joinCenter, leaveCenter, createCenter,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
