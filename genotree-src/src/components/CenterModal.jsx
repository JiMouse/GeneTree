import { useState, useEffect } from "react";
import { useAuth } from "../auth/AuthContext";
import { getCenterMembers, removeMember, getMyCenter } from "../auth/apiClient";
import { X, Copy, Check } from "lucide-react";

function CopyBadge({ value }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 rounded px-2 py-0.5 text-xs font-mono text-slate-700 transition-colors"
    >
      {value}
      {copied ? <Check size={11} className="text-green-600" /> : <Copy size={11} />}
    </button>
  );
}

export default function CenterModal({ open, onClose }) {
  const auth = useAuth();
  const [center, setCenter] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [centerName, setCenterName] = useState("");
  const [createError, setCreateError] = useState("");
  const [createLoading, setCreateLoading] = useState(false);
  const [newCenterId, setNewCenterId] = useState(null);

  const isAdmin = auth.currentUser?.is_admin;
  const hasCenter = !!auth.currentUser?.center_id;

  useEffect(() => {
    if (!open || !hasCenter) return;
    setLoading(true);
    Promise.all([
      getMyCenter(),
      isAdmin ? getCenterMembers() : Promise.resolve([]),
    ])
      .then(([c, m]) => { setCenter(c); setMembers(m); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, hasCenter, isAdmin]);

  if (!open) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError(""); setCreateLoading(true);
    try {
      const c = await auth.createCenter(centerName.trim());
      setNewCenterId(c.center_id);
      setCenter(c);
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleRemove = async (userId) => {
    if (!window.confirm("Remove this member from your center?")) return;
    try {
      await removeMember(userId);
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
    } catch (err) {
      alert(err.message);
    }
  };

  const formatDate = (iso) =>
    new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800">
            {!hasCenter ? "Create a Center" : isAdmin ? "Manage Center" : "My Center"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5">
          {loading && <p className="text-sm text-slate-400">Loading…</p>}

          {/* CREATE CENTER */}
          {!hasCenter && !newCenterId && (
            <form onSubmit={handleCreate} className="flex flex-col gap-3">
              <p className="text-sm text-slate-500">
                Create a center to share pedigrees with your colleagues.
              </p>
              <input
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="Center name (e.g. CHU Lyon Genetics)"
                value={centerName}
                onChange={(e) => setCenterName(e.target.value)}
                autoFocus
                required
              />
              {createError && (
                <p className="text-xs text-red-600">{createError}</p>
              )}
              <button
                type="submit"
                disabled={createLoading}
                className="bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {createLoading ? "Creating…" : "Create Center"}
              </button>
            </form>
          )}

          {/* AFTER CREATION — show generated ID */}
          {newCenterId && (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-green-700 font-medium">Center created!</p>
              <p className="text-sm text-slate-600">
                Share this ID with colleagues so they can join:
              </p>
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-500">Center ID:</span>
                <CopyBadge value={newCenterId} />
              </div>
              <button
                onClick={onClose}
                className="mt-2 bg-slate-100 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          )}

          {/* MEMBER VIEW (no admin) */}
          {hasCenter && !isAdmin && center && (
            <div className="flex flex-col gap-2 text-sm text-slate-700">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Center:</span>
                <span className="font-medium">{center.center_name}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Center ID:</span>
                <CopyBadge value={center.center_id} />
              </div>
            </div>
          )}

          {/* ADMIN VIEW */}
          {hasCenter && isAdmin && center && !newCenterId && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
                <span className="font-medium text-base">{center.center_name}</span>
                <div className="flex items-center gap-1.5 text-slate-500">
                  ID: <CopyBadge value={center.center_id} />
                </div>
              </div>

              {members.length > 0 && (
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-400 border-b border-slate-100">
                        <th className="pb-2 font-medium">Username</th>
                        <th className="pb-2 font-medium">Name</th>
                        <th className="pb-2 font-medium">Joined</th>
                        <th className="pb-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m) => (
                        <tr key={m.user_id} className="border-b border-slate-50">
                          <td className="py-2 text-slate-700">{m.username}</td>
                          <td className="py-2 text-slate-600">{m.first_name} {m.last_name}</td>
                          <td className="py-2 text-slate-400 text-xs">{formatDate(m.created_at)}</td>
                          <td className="py-2">
                            {m.user_id !== auth.currentUser?.user_id && (
                              <button
                                onClick={() => handleRemove(m.user_id)}
                                className="text-xs text-red-500 hover:text-red-700 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
