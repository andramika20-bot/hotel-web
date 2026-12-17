import "server-only";

export function isPublicRegistrationEnabled() {
  const setting = process.env.ALLOW_PUBLIC_REGISTRATION;
  if (setting === "true") return true;
  if (setting === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function isAdminApprovalRequired() {
  return process.env.REQUIRE_ADMIN_APPROVAL === "true";
}
