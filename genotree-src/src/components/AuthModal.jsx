import { useState, useEffect, useRef } from "react";
import { useAuth } from "../auth/AuthContext";
import { checkUsername, centerExists } from "../auth/apiClient";
import { X } from "lucide-react";

export default function AuthModal({ open, initialTab = "login", onClose }) {
  const auth = useAuth();
  const [tab, setTab] = useState(initialTab);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  // Login
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");

  // Register
  const [regFirst, setRegFirst] = useState("");
  const [regLast, setRegLast] = useState("");
  const [regUser, setRegUser] = useState("");
  const [regPass, setRegPass] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [regCenter, setRegCenter] = useState("");
  const [usernameTaken, setUsernameTaken] = useState(null); // null | true | false
  const [centerValid, setCenterValid] = useState(null);     // null | true | false
  const usernameTimer = useRef(null);
  const centerTimer = useRef(null);

  // Reset password
  const [resetUser, setResetUser] = useState("");
  const [resetOldPass, setResetOldPass] = useState("");
  const [resetPass, setResetPass] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError("");
      setSuccess("");
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await auth.login(loginUser.trim(), loginPass);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (regPass !== regConfirm) { setError("Passwords do not match"); return; }
    if (usernameTaken) { setError("Username is already taken"); return; }
    if (regCenter && centerValid === false) { setError("Center ID not found"); return; }
    setLoading(true);
    try {
      await auth.register({
        username: regUser.trim(),
        password: regPass,
        first_name: regFirst.trim(),
        last_name: regLast.trim(),
        center_id: regCenter.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError(""); setSuccess("");
    if (resetPass !== resetConfirm) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      await auth.resetPassword(resetUser.trim(), resetOldPass, resetPass);
      setSuccess("Password updated. You can now log in.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const onUsernameBlur = () => {
    clearTimeout(usernameTimer.current);
    if (!regUser.trim()) { setUsernameTaken(null); return; }
    usernameTimer.current = setTimeout(async () => {
      try {
        const { taken } = await checkUsername(regUser.trim());
        setUsernameTaken(taken);
      } catch { setUsernameTaken(null); }
    }, 300);
  };

  const onCenterChange = (val) => {
    setRegCenter(val);
    setCenterValid(null);
    clearTimeout(centerTimer.current);
    if (!val.trim()) return;
    centerTimer.current = setTimeout(async () => {
      try {
        const { exists } = await centerExists(val.trim());
        setCenterValid(exists);
      } catch { setCenterValid(null); }
    }, 400);
  };

  const tabs = ["login", "register", "reset"];
  const tabLabels = { login: "Log In", register: "Create Account", reset: "Forgot Password" };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-slate-100">
          <div className="flex gap-4">
            {tabs.map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setError(""); setSuccess(""); }}
                className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                  tab === t
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                {tabLabels[t]}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5">
          {error && (
            <div className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              {success}
            </div>
          )}

          {/* LOG IN */}
          {tab === "login" && (
            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <input
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Username"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                autoFocus
                required
              />
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="mt-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? "Logging in…" : "Log In"}
              </button>
            </form>
          )}

          {/* REGISTER */}
          {tab === "register" && (
            <form onSubmit={handleRegister} className="flex flex-col gap-3">
              <div className="flex gap-2">
                <input
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  placeholder="First name"
                  value={regFirst}
                  onChange={(e) => setRegFirst(e.target.value)}
                  required
                />
                <input
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  placeholder="Last name"
                  value={regLast}
                  onChange={(e) => setRegLast(e.target.value)}
                  required
                />
              </div>
              <div className="relative">
                <input
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  placeholder="Username"
                  value={regUser}
                  onChange={(e) => { setRegUser(e.target.value); setUsernameTaken(null); }}
                  onBlur={onUsernameBlur}
                  required
                />
                {usernameTaken === true && (
                  <span className="absolute right-3 top-2.5 text-red-500 text-xs">✗ taken</span>
                )}
                {usernameTaken === false && (
                  <span className="absolute right-3 top-2.5 text-green-600 text-xs">✓ available</span>
                )}
              </div>
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Password (min 8 chars)"
                value={regPass}
                onChange={(e) => setRegPass(e.target.value)}
                required
              />
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Confirm password"
                value={regConfirm}
                onChange={(e) => setRegConfirm(e.target.value)}
                required
              />
              <div className="relative">
                <input
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                  placeholder="Center ID (optional)"
                  value={regCenter}
                  onChange={(e) => onCenterChange(e.target.value)}
                />
                {regCenter && centerValid === true && (
                  <span className="absolute right-3 top-2.5 text-green-600 text-xs">✓</span>
                )}
                {regCenter && centerValid === false && (
                  <span className="absolute right-3 top-2.5 text-red-500 text-xs">✗ not found</span>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="mt-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? "Creating account…" : "Create Account"}
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {tab === "reset" && (
            <form onSubmit={handleReset} className="flex flex-col gap-3">
              <input
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Username"
                value={resetUser}
                onChange={(e) => setResetUser(e.target.value)}
                required
              />
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Current password"
                value={resetOldPass}
                onChange={(e) => setResetOldPass(e.target.value)}
                required
              />
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="New password (min 8 chars)"
                value={resetPass}
                onChange={(e) => setResetPass(e.target.value)}
                required
              />
              <input
                type="password"
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Confirm new password"
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="mt-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? "Updating…" : "Reset Password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
