import { useState, useRef, useEffect } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { ChevronDown, User, LogOut, BookOpen, Building2, UserPlus } from "lucide-react";
import AuthModal from "./AuthModal";
import CenterModal from "./CenterModal";

export default function Navbar({ onOpenLibrary, onOpenBiometricTool, onBack, rightOffset = 16 }) {
  const { t, lang } = useLanguage();
  const auth = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState("login");
  const [centerModalOpen, setCenterModalOpen] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joinLoading, setJoinLoading] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
        setShowProfile(false);
        setJoinError("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (auth.isLoading) return null;

  const openLogin = () => {
    setAuthModalTab("login");
    setAuthModalOpen(true);
  };

  const handleJoinCenter = async (e) => {
    e.preventDefault();
    setJoinError(""); setJoinLoading(true);
    try {
      await auth.joinCenter(joinInput.trim().toUpperCase());
      setJoinInput("");
      setDropdownOpen(false);
    } catch (err) {
      setJoinError(err.message);
    } finally {
      setJoinLoading(false);
    }
  };

  const centerLabel = !auth.currentUser?.center_id
    ? "Create Center"
    : auth.currentUser?.is_admin
    ? "Manage Center"
    : "My Center";

  return (
    <>
      {/* Home button */}
      {onBack && (
        <button
          onClick={onBack}
          style={{ position: "fixed", top: 14, left: 16, zIndex: 9999 }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-full bg-white border border-slate-300 shadow-sm hover:bg-slate-50 text-slate-600 transition-colors"
          title={lang === 'fr' ? 'Accueil' : 'Home'}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M11 4L7 1L3 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M3 5V11C3 11.6 3.4 12 4 12H10C10.6 12 11 11.6 11 11V5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M6 12V9H8V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="hidden sm:inline">{lang === 'fr' ? 'Accueil' : 'Home'}</span>
        </button>
      )}

      <div style={{ position: "fixed", top: 12, right: rightOffset, zIndex: 9999, transition: "right 0.3s ease" }} ref={dropdownRef}>
        {/* Guest: just Log In button */}
        {!auth.currentUser ? (
          <button
            onClick={openLogin}
            className="bg-white border border-slate-300 rounded-full px-4 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            Log In
          </button>
        ) : (
          <>
            {/* Logged-in pill */}
            <button
              onClick={() => setDropdownOpen((v) => !v)}
              className="bg-white border border-slate-300 rounded-full px-4 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors flex items-center gap-2"
            >
              <User size={14} />
              {auth.currentUser.first_name} {auth.currentUser.last_name}
              <ChevronDown size={14} className={`transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Dropdown */}
            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 py-1 overflow-hidden">

                {/* My Pedigrees */}
                <button
                  onClick={() => { setDropdownOpen(false); onOpenLibrary(); }}
                  className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <BookOpen size={14} />
                  My Pedigrees
                </button>

                <div className="border-t border-slate-100 my-1" />

                {/* My Profile */}
                <button
                  onClick={() => setShowProfile((v) => !v)}
                  className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <User size={14} />
                  My Profile
                </button>
                {showProfile && (
                  <div className="mx-3 mb-2 bg-slate-50 rounded-lg px-3 py-2 text-xs text-slate-600 space-y-1">
                    <div><span className="font-medium">Username:</span> {auth.currentUser.username}</div>
                    <div>
                      <span className="font-medium">Center:</span>{" "}
                      {auth.currentUser.center_id || <span className="italic text-slate-400">none</span>}
                    </div>
                    <button
                      onClick={() => {
                        setDropdownOpen(false);
                        setAuthModalTab("reset");
                        setAuthModalOpen(true);
                      }}
                      className="mt-1 text-blue-600 hover:underline"
                    >
                      Change Password
                    </button>
                  </div>
                )}

                {/* Center */}
                <button
                  onClick={() => { setDropdownOpen(false); setCenterModalOpen(true); }}
                  className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Building2 size={14} />
                  {centerLabel}
                </button>

                {/* Join a Center (only if not in one) */}
                {!auth.currentUser.center_id && (
                  <div className="px-3 pb-2">
                    <form onSubmit={handleJoinCenter} className="flex gap-2 items-center mt-1">
                      <input
                        className="flex-1 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-400"
                        placeholder="Center ID"
                        value={joinInput}
                        onChange={(e) => { setJoinInput(e.target.value); setJoinError(""); }}
                      />
                      <button
                        type="submit"
                        disabled={joinLoading || !joinInput.trim()}
                        className="bg-blue-600 text-white rounded-lg px-2 py-1 text-xs hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
                      >
                        <UserPlus size={12} />
                        Join
                      </button>
                    </form>
                    {joinError && <p className="text-red-500 text-xs mt-1">{joinError}</p>}
                  </div>
                )}

                <div className="border-t border-slate-100 my-1" />

                {/* Log Out */}
                <button
                  onClick={() => { auth.logout(); setDropdownOpen(false); }}
                  className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                >
                  <LogOut size={14} />
                  Log Out
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        onClose={() => setAuthModalOpen(false)}
      />
      <CenterModal
        open={centerModalOpen}
        onClose={() => setCenterModalOpen(false)}
      />
    </>
  );
}
