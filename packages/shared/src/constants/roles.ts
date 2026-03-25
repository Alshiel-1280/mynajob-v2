export const USER_ROLES = ["Admin", "Employee"] as const;
export type UserRole = (typeof USER_ROLES)[number];
