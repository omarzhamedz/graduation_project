// ── Simple role-based auth using localStorage ──────────────────
export type Role = "hospital" | "pharmacy" | "lab";

const CREDENTIALS: Record<Role, { username: string; password: string; label: string }> = {
  hospital: { username: "admin",    password: "hospital123", label: "Hospital Admin" },
  pharmacy: { username: "pharmacy", password: "pharma123",  label: "Pharmacy Admin" },
  lab:      { username: "lab",      password: "lab123",     label: "Lab Admin" },
};

export function login(role: Role, username: string, password: string): boolean {
  const cred = CREDENTIALS[role];
  if (cred.username === username && cred.password === password) {
    localStorage.setItem("medchain_role", role);
    return true;
  }
  return false;
}

export function getRole(): Role | null {
  if (typeof window === "undefined") return null;
  return (localStorage.getItem("medchain_role") as Role) || null;
}

export function logout() {
  localStorage.removeItem("medchain_role");
}

export function requireRole(role: Role): boolean {
  return getRole() === role;
}
