import type { AccountType } from "@/features/account/accounts";
import { OWNER_MODULES } from "@/features/owner/owner-modules";

/** One place a problem can be, as the Report a problem list shows it. */
export type BugReportArea = { key: string; label: string };

const OTHER: BugReportArea = { key: "other", label: "Other" };

/**
 * Where the problem is, fitted to the account (2026-11-28): an owner or a
 * manager picks from the tabs and every Manage module, a tenant from the tabs
 * and their own screens, and someone with no account yet from the tabs they
 * see. Other is always last.
 */
export function bugReportAreas(account: AccountType | null): BugReportArea[] {
  if (account === "owner" || account === "manager") {
    return [
      { key: "home", label: "Home" },
      { key: "discovery", label: "Discovery" },
      { key: "chat", label: "Chats" },
      { key: "owner", label: "Manage" },
      ...OWNER_MODULES.map((module) => ({ key: `module:${module.key}`, label: module.title })),
      { key: "account", label: "Account" },
      OTHER,
    ];
  }
  if (account === "tenant") {
    return [
      { key: "home", label: "Home" },
      { key: "discovery", label: "Discovery" },
      { key: "chat", label: "Chats" },
      { key: "tenancy", label: "Tenancy" },
      { key: "bills", label: "Bills" },
      { key: "concerns", label: "Concerns" },
      { key: "food", label: "Food" },
      { key: "agreement", label: "Agreement" },
      { key: "stay-outs", label: "Stay outs" },
      { key: "notices", label: "Notices" },
      { key: "move-in-checklist", label: "Move-in checklist" },
      { key: "account", label: "Account" },
      OTHER,
    ];
  }
  return [
    { key: "home", label: "Home" },
    { key: "discovery", label: "Discovery" },
    { key: "chat", label: "Chats" },
    { key: "account", label: "Account" },
    OTHER,
  ];
}
