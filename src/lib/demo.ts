// Seeded accounts have public passwords and must never authenticate in production.
export function isSeededDemoAccount(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@svm.demo") || normalized.endsWith("@nalanda.demo") || normalized === "admin@schoolos.local";
}

export function isDisabledDemoAccount(email: string): boolean {
  return process.env.NODE_ENV === "production" && isSeededDemoAccount(email);
}
