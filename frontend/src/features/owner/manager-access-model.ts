import type { ManagerAccessLevel, ManagerResource } from "@/store/services/property-api";

/**
 * How permissions are presented to an owner: modules → sections → screens.
 *
 * The stored model is flat — one level per resource — because that is what the
 * server checks. This shape exists only in the UI, as the way an owner thinks:
 *
 * - **Module off** → not shown at all. Stored as NONE on every screen in it.
 * - **Module on** → appears in their workspace; each screen is then set.
 *
 * Sections group screens inside a module (Tenancy has tools, rules and stays).
 * A module with one unnamed section is the simple case and renders flat.
 */
export type AccessScreen = {
  /** What the item covers, one point each (user, 2026-11-27: a paragraph was hard to read). */
  covers: string[];
  /** What View & Manage adds on top. */
  manage?: string[];
  /** A line under the points, when something needs saying. */
  note?: string;
  label: string;
  // Some screens have no meaningful view-only state — creating a tenancy is the
  // clear case, since there is nothing to read on a form you cannot submit.
  // Those offer Blocked / View & manage only.
  noViewOnly?: boolean;
  // The inverse: a screen that cannot be shut off individually, only read or
  // read-and-change. The property screens are these — a manager who cannot even
  // look at the room list has no reason to open the module, and the module
  // toggle already says "none of this". Offering Blocked as well would be a
  // second off switch for the same thing.
  noBlocked?: boolean;
  // Read-only screens (the Dashboard divisions, 2026-11-27): Blocked or View
  // only, since there is nothing on them to manage.
  noManage?: boolean;
  // Set when the level is owned by ANOTHER module. The row then shows the
  // current level as a fact and points at where to change it, instead of
  // offering a second control for the same grant — two switches for one value
  // is how they end up disagreeing.
  derivedFrom?: string;
  resource: ManagerResource;
};

export type AccessSection = {
  // How a blocked screen behaves for the manager. "toast" refuses to open it;
  // "message" lets them in and explains inside. Destinations get a toast; a
  // panel they are already looking at gets a message, because refusing to open
  // something already on screen makes no sense.
  blockedBehaviour: "toast" | "message";
  // Undefined for a module whose screens need no grouping.
  label?: string;
  screens: AccessScreen[];
};

export type AccessModule = {
  description: string;
  key: string;
  label: string;
  // False until the module's backend checks have been converted. Unmanageable
  // modules are not offered — letting an owner switch off something that still
  // works everywhere would be a lie.
  manageable: boolean;
  sections: AccessSection[];
};

export const ACCESS_MODULES: AccessModule[] = [
  {
    // One permission per division (user, 2026-11-27): an owner can show concern
    // insights and hide billing ones, whatever the manager may do in Billing.
    key: "dashboard",
    label: "Dashboard",
    description: "Items in Home Dashboard tab.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "DASHBOARD_BILLING",
            label: "Billing insights",
            covers: ["Collections and dues", "Overdue bills by how late they are", "Bill status and bill types", "How tenants pay, and when", "Late fees and discounts"],
            noManage: true,
          },
          {
            resource: "DASHBOARD_FINANCE",
            label: "Finance insights",
            covers: ["Income against expenses, and profit margin", "Per-bed figures", "Expense categories and budgets", "Top payees and other income", "Deposits held"],
            noManage: true,
          },
          {
            resource: "DASHBOARD_TENANCY",
            label: "Tenancy insights",
            covers: ["Occupancy and vacant rooms", "Move-ins, move-outs and tenure", "Tenant profiles and ID checks", "Agreements and terms ending", "Meal preferences and food subscriptions"],
            noManage: true,
          },
          {
            resource: "DASHBOARD_CONCERNS",
            label: "Concern insights",
            covers: ["Open concerns by age", "Raised against resolved", "Response and resolution times", "Concern categories", "Escalations and reopens"],
            noManage: true,
          },
          {
            resource: "DASHBOARD_LEADS",
            label: "Leads insights",
            covers: ["Listing views and contact taps", "Enquiries, visits and bookings", "Move-ins from leads", "How quickly leads are answered"],
            noManage: true,
          },
        ],
      },
    ],
  },
  {
    key: "food",
    label: "Meal management",
    description: "Food items, profiles, weekly menus, subscribers and cooking forecasts.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "FOOD",
            label: "Food management",
            covers: ["Food items and meal profiles", "Weekly menus and meal timings", "Subscribers and cooking forecasts", "Meal attendance and the meal pass scanner"], manage: ["Add and change items, menus and timings", "Switch food on or off"],
          },
        ],
      },
    ],
  },
  {
    key: "concern",
    label: "Concerns",
    description: "The tenant concern queue.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "message",
        screens: [
          {
            resource: "CONCERNS",
            label: "Concern queue",
            covers: ["Every concern tenants raise", "Its photos and timeline"], manage: ["Take a concern up and assign it", "Change its status and resolve it"],
          },
        ],
      },
    ],
  },
  {
    key: "tenancy",
    label: "Tenancy",
    description: "Stays, tools and the rules a stay runs under.",
    manageable: true,
    sections: [
      {
        label: "Tenancy tools",
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "TENANCY_CREATE",
            label: "Create tenancy",
            covers: ["Onboarding a new tenant", "Bringing on an existing tenant", "Adding a guest stay", "Turning a confirmed booking into a stay", "The agreement each one starts"],
            noViewOnly: true,
          },
          { resource: "EXIT_REQUESTS", label: "Exit requests", covers: ["Exit requests from tenants", "Requests to withdraw an approved exit"], manage: ["Approve or reject them"] },
          { resource: "ROOM_CHANGES", label: "Room change", covers: ["Room change requests from tenants", "Scheduled moves"], manage: ["Approve or reject a request", "Schedule a move"] },
        ],
      },
      {
        label: "Tenancy rules",
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "TENANCY_RULES",
            label: "Agreement & exit policies",
            covers: ["Agreement settings and terms", "Lock-in and exit policies", "The damage schedule and amenity damage levels", "The move-out checklist", "Roll call settings"], manage: ["Change any of these"],
          },
        ],
      },
      {
        label: "Property stays",
        blockedBehaviour: "message",
        screens: [
          {
            resource: "TENANCIES",
            label: "Active & past tenancies",
            covers: ["The stay list and each tenant's profile", "Move-in checklists and their disputes", "Stay outs and roll call", "Damage records and room conditions"], manage: ["Resolve checklist disputes", "Record damage", "Take roll call", "End a stay"],
          },
        ],
      },
    ],
  },
  {
    key: "billing",
    label: "Billing",
    description: "Bills, payments and deposits.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "BILLING_CYCLES",
            label: "Bills, payments & billing tools",
            covers: ["Rent cycles, one-off bills and electricity bills", "Payment history and payment claims", "Receipts", "Upcoming cycles and the monthly report"], manage: ["Mark bills paid and send cash codes", "Answer payment claims", "Add discounts and extra charges", "Raise and cancel one-off bills", "Run electricity billing"],
          },
          {
            resource: "DEPOSITS",
            label: "Deposits & deposit manager",
            covers: ["The deposit manager and deposit history", "Balances, movements and settlements"], manage: ["Correct a deposit", "Settle it after exit"],
          },
        ],
      },
    ],
  },
  {
    key: "money",
    label: "Tools",
    description: "The utilities on their home screen.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "EXPENSES",
            label: "Expenses & budget",
            covers: ["The expense ledger and categories", "Budgets and raises", "Recurring expenses", "Adding, editing and reversing entries"],
            noViewOnly: true,
          },
          {
            resource: "PNL",
            label: "Profit & loss",
            covers: ["Income against expenses for each month", "The trend over time"],
            noViewOnly: true,
          },
          {
            resource: "VACANCY_FINDER",
            label: "Vacancy finder",
            covers: ["Matching free beds to what someone needs"], note: "This decides whether the tool appears. The rooms and stays it reads follow their own permissions.",
            noViewOnly: true,
          },
          {
            derivedFrom: "Billing",
            resource: "DEPOSITS",
            label: "Deposit manager",
            covers: ["The deposit manager"], note: "Follows Deposits in Billing. It is the same screen reached another way.",
          },
        ],
      },
    ],
  },
  {
    key: "property",
    label: "Property",
    description: "Rooms, settings, board and surroundings.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "PROPERTY_SETTINGS",
            label: "Property & listing",
            covers: ["Property details", "Visiting hours", "The public listing, its photos and contact details"], manage: ["Edit any of these"],
            noBlocked: true,
          },
          {
            resource: "ROOMS",
            label: "Rooms & beds",
            covers: ["Rooms, beds and room types", "Their photos and occupancy"], manage: ["Add rooms one at a time or in bulk", "Edit rooms and change room status", "Set up room types"],
            noBlocked: true,
          },
          {
            resource: "PROPERTY_BOARD",
            label: "Property board",
            covers: ["The board tenants browse"], manage: ["Add, edit and remove items"],
            noBlocked: true,
          },
          {
            resource: "NEARBY_PLACES",
            label: "Nearby places",
            covers: ["Nearby places on the listing and for tenants"], manage: ["Add, edit and remove places"],
            noBlocked: true,
          },
        ],
      },
    ],
  },
  {
    key: "operations",
    label: "Notices",
    description: "Announcements to tenants.",
    manageable: true,
    sections: [
      {
        blockedBehaviour: "toast",
        screens: [
          {
            resource: "NOTICES",
            label: "Notices",
            covers: ["One-off and recurring notices", "Upcoming notices and the archive"], manage: ["Publish, edit, schedule and delay notices"],
          },
        ],
      },
    ],
  },
];

export function moduleScreens(module: AccessModule): AccessScreen[] {
  return module.sections.flatMap((section) => section.screens);
}

/** A module is ON when any screen inside it is granted. */
export function isModuleOn(
  module: AccessModule,
  levels: Partial<Record<ManagerResource, ManagerAccessLevel>>,
): boolean {
  return moduleScreens(module)
    .filter((screen) => !screen.derivedFrom)
    .some((screen) => (levels[screen.resource] ?? "NONE") !== "NONE");
}

/**
 * Turning a module on grants the least power that still makes it worth showing —
 * VIEW, or MANAGE for a screen that has no view-only state. The owner then
 * raises or drops individual screens.
 */
export function applyModuleToggle(
  module: AccessModule,
  on: boolean,
  levels: Partial<Record<ManagerResource, ManagerAccessLevel>>,
): Partial<Record<ManagerResource, ManagerAccessLevel>> {
  const next = { ...levels };
  for (const screen of moduleScreens(module)) {
    // A derived row belongs to another module; toggling this one must not
    // silently revoke a grant the owner made over there.
    if (screen.derivedFrom) {
      continue;
    }
    next[screen.resource] = on ? (screen.noViewOnly ? "MANAGE" : "VIEW") : "NONE";
  }
  return next;
}

export const MANAGEABLE_MODULES = ACCESS_MODULES.filter((module) => module.manageable);

/**
 * Everything an owner grants when they skip configuration at onboarding.
 *
 * <p>
 * Only the modules they were actually shown. Granting every resource in the
 * enum would hand over modules the permission screen has never listed — power
 * over deposits and settlements that the owner was never asked about — and
 * "skip" is not consent to something you were not shown.
 *
 * <p>
 * A module converted later therefore lands at NONE and waits for a deliberate
 * decision, which is the correct default for a capability that has only just
 * become governable.
 */
export function fullAccessLevels(): Partial<Record<ManagerResource, ManagerAccessLevel>> {
  const levels: Partial<Record<ManagerResource, ManagerAccessLevel>> = {};
  for (const module of MANAGEABLE_MODULES) {
    for (const screen of moduleScreens(module)) {
      levels[screen.resource] = screen.noManage ? "VIEW" : "MANAGE";
    }
  }
  return levels;
}
export const PENDING_MODULES = ACCESS_MODULES.filter((module) => !module.manageable);
