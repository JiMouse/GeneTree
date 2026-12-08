import { useState, useEffect } from "react";
import { useAuth } from "../auth/AuthContext";
import { getMyPedigrees, savePedigree, deletePedigree, searchPedigrees } from "../auth/apiClient";
import { X, Save, FolderOpen, Search, Trash2, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";

const PATIENT_REASONS = [
  'Connaître mon risque personnel de cancer',
  'Assurer un suivi médical',
  'Questions au sujet des hormones / pilule contraceptive',
  'Questions au sujet de la chirurgie préventive',
  'Pour ma famille',
  "Parce que mon médecin m'a référé",
  'Faire une analyse génétique',
  "Questions au sujet de l'analyse génétique",
  'Autre raison',
];

function PatientMetaPanel({ meta }) {
  if (!meta) return null;
  const rows = [
    meta.submittedAt && ['Soumis le', new Date(meta.submittedAt).toLocaleString()],
    meta.patientPhone && ['Téléphone', meta.patientPhone],
    meta.patientCity && ['Ville', meta.patientCity],
    meta.doctorName && ['Médecin', meta.doctorName],
    meta.centreCode && ['Code centre', meta.centreCode],
  ].filter(Boolean);

  const reasons = (meta.reasonsForConsult || [])
    .map((i) => PATIENT_REASONS[i])
    .filter(Boolean);

  const prev = meta.prevConsultation;

  return (
    <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-slate-700 space-y-1.5">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <span className="font-medium text-slate-500 w-24 shrink-0">{label}</span>
          <span>{value}</span>
        </div>
      ))}
      {reasons.length > 0 && (
        <div className="flex gap-2">
          <span className="font-medium text-slate-500 w-24 shrink-0">Raisons</span>
          <span>{reasons.join(', ')}</span>
        </div>
      )}
      {meta.extendedFamily && (
        <div className="flex gap-2">
          <span className="font-medium text-slate-500 w-24 shrink-0">Fam. éloignée</span>
          <span className="italic">{meta.extendedFamily}</span>
        </div>
      )}
      {prev?.had && (
        <div className="flex gap-2">
          <span className="font-medium text-slate-500 w-24 shrink-0">Consult. ant.</span>
          <span>{[prev.who, prev.where].filter(Boolean).join(' — ') || 'Oui'}</span>
        </div>
      )}
    </div>
  );
}

function formatRelative(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

// Every top-level key of the full pedigree state except individuals/partnerships
// (familyId, _layout, _settings, _patientMeta, ...), sent to the server as "extra".
function getExtra(fullState) {
  if (!fullState) return {};
  const { individuals: _i, partnerships: _p, ...extra } = fullState;
  return extra;
}

export default function PedigreeLibrary({ open, onClose, currentPedigree, onLoad }) {
  const auth = useAuth();
  const [tab, setTab] = useState("save");

  // Save tab
  const [familyName, setFamilyName] = useState("");
  const [description, setDescription] = useState("");
  const [sharedWithCenter, setSharedWithCenter] = useState(true);
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  // My Pedigrees tab
  const [myList, setMyList] = useState(null);
  const [myListLoading, setMyListLoading] = useState(false);
  const [expandedMeta, setExpandedMeta] = useState(null); // pedigree_id or null

  // Search tab
  const [searchFamilyName, setSearchFamilyName] = useState("");
  const [searchIndividual, setSearchIndividual] = useState("");
  const [searchDob, setSearchDob] = useState("");
  const [searchScope, setSearchScope] = useState("mine");
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");

  // Pre-fill family name from proband
  useEffect(() => {
    if (!open) return;
    const proband = currentPedigree?.individuals?.find((i) => i.proband);
    const surname = proband?.last_name || proband?.surname || "";
    setFamilyName(currentPedigree?.familyName || surname || "");
    setSaveError(""); setSaveSuccess("");
  }, [open]);

  // Load my pedigrees whenever the tab becomes active
  useEffect(() => {
    if (tab === "mine" && open && auth.currentUser) {
      setMyListLoading(true);
      getMyPedigrees()
        .then(setMyList)
        .catch(() => setMyList([]))
        .finally(() => setMyListLoading(false));
    }
  }, [tab, open, auth.currentUser]);

  if (!open) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError(""); setSaveSuccess(""); setSaveLoading(true);
    try {
      const result = await savePedigree({
        pedigree_id: currentPedigree?.pedigreeId || null,
        family_name: familyName.trim(),
        description,
        shared_with_center: sharedWithCenter && !!auth.currentUser?.center_id,
        individuals: currentPedigree?.individuals || [],
        partnerships: currentPedigree?.partnerships || [],
        extra: getExtra(currentPedigree?.getFullState?.()),
      });
      setSaveSuccess(`Saved as "${result.family_name}"`);
      // Update pedigreeId in parent without closing
      onLoad({
        individuals: result.individuals,
        partnerships: result.partnerships,
        extra: result.extra,
        pedigreeId: result.pedigree_id,
        readOnly: false,
        keepOpen: true,
      });
      // Refresh cached list so My Pedigrees tab is up to date
      getMyPedigrees().then(setMyList).catch(() => {});
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaveLoading(false);
    }
  };

  const handleLoad = (ped, readOnly = false) => {
    const hasWork = (currentPedigree?.individuals?.length || 0) > 0;
    if (hasWork && currentPedigree?.pedigreeId !== ped.pedigree_id) {
      if (!window.confirm("Load this pedigree? Any unsaved changes will be lost.")) return;
    }
    onLoad({
      individuals: ped.individuals,
      partnerships: ped.partnerships,
      extra: ped.extra,
      pedigreeId: ped.pedigree_id,
      readOnly,
    });
  };

  const handleDelete = async (pedId) => {
    if (!window.confirm("Delete this pedigree permanently?")) return;
    try {
      await deletePedigree(pedId);
      setMyList((prev) => prev.filter((p) => p.pedigree_id !== pedId));
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchFamilyName && !searchIndividual && !searchDob) {
      setSearchError("Enter at least one search criterion.");
      return;
    }
    setSearchError(""); setSearchLoading(true);
    try {
      const results = await searchPedigrees({
        scope: searchScope,
        family_name: searchFamilyName || undefined,
        individual_name: searchIndividual || undefined,
        birth_date: searchDob || undefined,
      });
      setSearchResults(results);
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  const tabs = [
    { key: "save", label: "Save", icon: <Save size={13} /> },
    { key: "mine", label: "My Pedigrees", icon: <FolderOpen size={13} /> },
    { key: "search", label: "Search", icon: <Search size={13} /> },
  ];

  const loginPrompt = (
    <div className="flex flex-col items-center gap-3 py-10 text-slate-400 text-sm">
      <p>Log in to use this feature.</p>
    </div>
  );

  return (
    <div
      className="fixed top-0 right-0 h-full z-40 flex"
      style={{ width: 420 }}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/20"
        style={{ zIndex: -1 }}
        onClick={onClose}
      />

      <div className="ml-auto w-full bg-white shadow-2xl flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
          <div className="flex gap-1">
            {tabs.map(({ key, label, icon }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === key
                    ? "bg-blue-600 text-white"
                    : "text-slate-500 hover:bg-slate-100"
                }`}
              >
                {icon} {label}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 ml-2">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">

          {/* ── SAVE TAB ── */}
          {tab === "save" && (
            !auth.currentUser ? loginPrompt : (
              <form onSubmit={handleSave} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Family Name *</span>
                  <input
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Description</span>
                  <textarea
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-400"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>
                <label className={`flex items-center gap-2 text-sm ${!auth.currentUser.center_id ? "opacity-40" : ""}`}>
                  <input
                    type="checkbox"
                    checked={sharedWithCenter && !!auth.currentUser.center_id}
                    onChange={(e) => setSharedWithCenter(e.target.checked)}
                    disabled={!auth.currentUser.center_id}
                  />
                  Share with my center
                  {!auth.currentUser.center_id && (
                    <span className="text-xs text-slate-400">(join a center first)</span>
                  )}
                </label>
                {saveError && <p className="text-xs text-red-600">{saveError}</p>}
                {saveSuccess && <p className="text-xs text-green-700">{saveSuccess}</p>}
                <button
                  type="submit"
                  disabled={saveLoading}
                  className="bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Save size={14} />
                  {saveLoading ? "Saving…" : currentPedigree?.pedigreeId ? "Update Pedigree" : "Save Pedigree"}
                </button>
              </form>
            )
          )}

          {/* ── MY PEDIGREES TAB ── */}
          {tab === "mine" && (
            !auth.currentUser ? loginPrompt : (
              <div>
                {myListLoading && <p className="text-sm text-slate-400">Loading…</p>}
                {myList !== null && myList.length === 0 && (
                  <p className="text-sm text-slate-400 py-6 text-center">No saved pedigrees yet.</p>
                )}
                {myList !== null && myList.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {myList.map((ped) => (
                      <div
                        key={ped.pedigree_id}
                        className="border border-slate-200 rounded-lg px-4 py-3 hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-sm text-slate-800 truncate">{ped.family_name}</p>
                              {ped.patient_meta && (
                                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                                  Patient
                                </span>
                              )}
                            </div>
                            {ped.description && (
                              <p className="text-xs text-slate-400 truncate mt-0.5">{ped.description}</p>
                            )}
                            <p className="text-xs text-slate-400 mt-1">{formatRelative(ped.updated_at)}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {ped.patient_meta && (
                              <button
                                onClick={() => setExpandedMeta(expandedMeta === ped.pedigree_id ? null : ped.pedigree_id)}
                                className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
                                title="Patient info"
                              >
                                {expandedMeta === ped.pedigree_id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              </button>
                            )}
                            <button
                              onClick={() => handleLoad(ped, false)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                              title="Load"
                            >
                              <FolderOpen size={14} />
                            </button>
                            <button
                              onClick={() => handleDelete(ped.pedigree_id)}
                              className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg"
                              title="Delete"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {expandedMeta === ped.pedigree_id && <PatientMetaPanel meta={ped.patient_meta} />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {/* ── SEARCH TAB ── */}
          {tab === "search" && (
            !auth.currentUser ? loginPrompt : (
              <div className="flex flex-col gap-4">
                <form onSubmit={handleSearch} className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-slate-600">Family Name</span>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      value={searchFamilyName}
                      onChange={(e) => setSearchFamilyName(e.target.value)}
                      placeholder="e.g. Smith"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-slate-600">Individual Name</span>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      value={searchIndividual}
                      onChange={(e) => setSearchIndividual(e.target.value)}
                      placeholder="First or last name"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-slate-600">Date of Birth</span>
                    <input
                      type="date"
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                      value={searchDob}
                      onChange={(e) => setSearchDob(e.target.value)}
                    />
                  </label>

                  {/* Scope */}
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-xs font-medium text-slate-600">Search in:</span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="scope"
                        value="mine"
                        checked={searchScope === "mine"}
                        onChange={() => setSearchScope("mine")}
                      />
                      My pedigrees
                    </label>
                    <label className={`flex items-center gap-1.5 cursor-pointer ${!auth.currentUser.center_id ? "opacity-40" : ""}`}>
                      <input
                        type="radio"
                        name="scope"
                        value="center"
                        checked={searchScope === "center"}
                        onChange={() => setSearchScope("center")}
                        disabled={!auth.currentUser.center_id}
                      />
                      My center
                    </label>
                  </div>

                  {searchError && <p className="text-xs text-red-600">{searchError}</p>}

                  <button
                    type="submit"
                    disabled={searchLoading}
                    className="bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Search size={14} />
                    {searchLoading ? "Searching…" : "Search"}
                  </button>
                </form>

                {searchResults !== null && (
                  <div>
                    {searchResults.length === 0 && (
                      <p className="text-sm text-slate-400 text-center py-4">No results found.</p>
                    )}
                    {searchResults.map(({ pedigree: ped, matched_individuals: matched }) => (
                      <div key={ped.pedigree_id} className="border border-slate-200 rounded-lg mb-2 overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2 bg-slate-50">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm text-slate-800">{ped.family_name}</span>
                            {ped.patient_meta && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                                Patient
                              </span>
                            )}
                            <span className="text-xs text-slate-400">by {ped.owner_username}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            {ped.patient_meta && (
                              <button
                                onClick={() => setExpandedMeta(expandedMeta === ped.pedigree_id ? null : ped.pedigree_id)}
                                className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
                                title="Patient info"
                              >
                                {expandedMeta === ped.pedigree_id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              </button>
                            )}
                            <button
                              onClick={() => handleLoad(ped, ped.owner_user_id !== auth.currentUser.user_id)}
                              className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg"
                              title={ped.owner_user_id !== auth.currentUser.user_id ? "View (read-only)" : "Load"}
                            >
                              {ped.owner_user_id !== auth.currentUser.user_id
                                ? <ExternalLink size={14} />
                                : <FolderOpen size={14} />}
                            </button>
                          </div>
                        </div>
                        {expandedMeta === ped.pedigree_id && (
                          <div className="px-4 py-2">
                            <PatientMetaPanel meta={ped.patient_meta} />
                          </div>
                        )}
                        {matched.length > 0 && (
                          <div className="px-4 py-2 flex flex-col gap-1">
                            {matched.map((ind, i) => (
                              <div key={i} className="text-xs text-slate-600 flex gap-3">
                                <span>{ind.display_name || ind.name || `ID: ${ind.id}`}</span>
                                {ind.dob && <span className="text-slate-400">{ind.dob}</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
