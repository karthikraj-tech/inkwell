/**
 * Application user roles.
 * Planned for Phase 2 Better Auth configuration:
 * - Default role on registration is always "USER".
 * - Client requests cannot set or change roles (configured with input: false in Better Auth).
 * - Only the CLI make-admin script promotes a user to "ADMIN".
 */
export const USER_ROLES = ["USER", "ADMIN"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const DEFAULT_USER_ROLE: UserRole = "USER";
