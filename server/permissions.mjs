/**
 * The single place that says which role may do what. Routes ask `can(role, permission)`;
 * the admin console receives the same list through the session and hides what is not allowed.
 */
export const ROLES = Object.freeze(["user", "support", "admin", "superadmin"]);
const STAFF = ["support", "admin", "superadmin"];
const MANAGERS = ["admin", "superadmin"];
const OWNER = ["superadmin"];

export const PERMISSIONS = Object.freeze({
  "admin.access": STAFF,
  "users.read": STAFF,
  "users.progress": STAFF,
  // Help a learner back in: a new activation link, or ending their sessions.
  "users.reset": STAFF,
  "orders.read": STAFF,
  "feedback.manage": STAFF,
  "plans.read": STAFF,
  "overview.read": MANAGERS,
  "users.manage": MANAGERS,
  "orders.manage": MANAGERS,
  "audit.read": MANAGERS,
  "settings.read": MANAGERS,
  "users.delete": OWNER,
  "roles.assign": OWNER,
  "plans.manage": OWNER,
  "settings.manage": OWNER,
});

export const can = (role, permission) =>
  Boolean(PERMISSIONS[permission]?.includes(role));

export const permissionsOf = (role) =>
  Object.keys(PERMISSIONS).filter((permission) => can(role, permission));
