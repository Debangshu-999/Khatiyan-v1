import { TenancyProfile } from "./owner-active-tenancy-detail";

/**
 * The tenant's own view of their tenant profile (user, 2026-11-15), opened from
 * Your profile: what the property sees about their stay, read-only.
 */
export default function TenantProfileScreen() {
  return <TenancyProfile viewer="tenant" />;
}
