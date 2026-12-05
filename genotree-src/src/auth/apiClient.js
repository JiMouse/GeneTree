const BASE = "/api";

let _token = localStorage.getItem("geno_token") || null;

export function setToken(t) {
  _token = t;
  if (t) localStorage.setItem("geno_token", t);
  else localStorage.removeItem("geno_token");
}

export function getToken() { return _token; }

async function request(method, path, body = null) {
  const headers = { "Content-Type": "application/json" };
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json();
  if (!res.ok) {
    const detail = data.detail;
    const message = Array.isArray(detail)
      ? detail.map(e => e.msg || String(e)).join("; ")
      : (detail || "Request failed");
    throw new Error(message);
  }
  return data;
}

// ---- AUTH ----
export const login = (username, password) =>
  request("POST", "/auth/token", { username, password });

export const register = (fields) =>
  request("POST", "/auth/register", fields);

export const resetPassword = (username, old_password, new_password) =>
  request("POST", "/auth/reset-password", { username, old_password, new_password });

export const getMe = () => request("GET", "/auth/me");

// ---- USERS ----
export const checkUsername = (username) =>
  request("GET", `/users/check-username/${username}`);

export const updateMe = (fields) =>
  request("PATCH", "/users/me", fields);

// ---- CENTERS ----
export const createCenter = (center_name) =>
  request("POST", "/centers", { center_name });

export const getMyCenter = () => request("GET", "/centers/me");

export const centerExists = (center_id) =>
  request("GET", `/centers/${center_id}/exists`);

export const getCenterMembers = () => request("GET", "/centers/me/members");

export const removeMember = (user_id) =>
  request("DELETE", `/centers/me/members/${user_id}`);

// ---- PEDIGREES ----
export const savePedigree = (pedigree) =>
  request("POST", "/pedigrees", pedigree);

export const getMyPedigrees = () =>
  request("GET", "/pedigrees/mine");

export const deletePedigree = (pedigree_id) =>
  request("DELETE", `/pedigrees/${pedigree_id}`);

export const searchPedigrees = ({ scope, family_name, individual_name, birth_date }) => {
  const params = new URLSearchParams({ scope });
  if (family_name) params.append("family_name", family_name);
  if (individual_name) params.append("individual_name", individual_name);
  if (birth_date) params.append("birth_date", birth_date);
  return request("GET", `/pedigrees/search?${params}`);
};
