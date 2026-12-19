/**
 * Canonical module permission identifiers for DISHA Admin RBAC.
 * Super Admins bypass module permission checks and retain full access.
 */
export const ADMIN_PERMISSIONS = Object.freeze({
  OVERVIEW: 'overview',
  COLLEGES: 'colleges',
  CATEGORIES: 'categories',
  COURSES: 'courses',
  ENTRANCE_EXAMS: 'entranceExams',
  STUDENTS: 'students',
  NOTIFICATIONS: 'notifications',
  CAREER_ASSESSMENT: 'careerAssessment',
  STUDENT_INQUIRIES: 'studentInquiries',
  SYSTEM_DIAGNOSTICS: 'systemDiagnostics',
  ADMIN_PROFILE: 'adminProfile',
  ADMIN_MANAGEMENT: 'adminManagement'
});

export const VALID_ADMIN_PERMISSIONS = Object.freeze(Object.values(ADMIN_PERMISSIONS));

/**
 * Permissions that cannot be delegated to Sub-Admins.
 * - adminProfile is always available to every authenticated admin via /api/auth/me.
 * - adminManagement is strictly reserved for Super Admins.
 */
export const RESTRICTED_SUBADMIN_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.ADMIN_MANAGEMENT,
  ADMIN_PERMISSIONS.ADMIN_PROFILE
]);

/**
 * Module permissions that a Super Admin may assign to Sub-Admins.
 */
export const ASSIGNABLE_ADMIN_PERMISSIONS = Object.freeze(
  VALID_ADMIN_PERMISSIONS.filter((p) => !RESTRICTED_SUBADMIN_PERMISSIONS.includes(p))
);

/**
 * Check whether a single permission identifier is valid.
 * @param {string} permission
 * @returns {boolean}
 */
export const isValidPermission = (permission) =>
  typeof permission === 'string' && VALID_ADMIN_PERMISSIONS.includes(permission);

/**
 * Check whether a permission identifier can be assigned to a Sub-Admin.
 * @param {string} permission
 * @returns {boolean}
 */
export const isAssignablePermission = (permission) =>
  typeof permission === 'string' && ASSIGNABLE_ADMIN_PERMISSIONS.includes(permission);

/**
 * Validate an array of module permission identifiers.
 * Rejects non-arrays, non-string entries, and unknown permission keys.
 * @param {unknown} permissions
 * @returns {{ valid: boolean, invalid: string[], normalized: string[] }}
 */
export const validatePermissions = (permissions) => {
  if (!Array.isArray(permissions)) {
    return { valid: false, invalid: ['permissions must be an array'], normalized: [] };
  }

  const invalid = [];
  const normalizedSet = new Set();

  for (const item of permissions) {
    if (typeof item !== 'string') {
      invalid.push(String(item));
      continue;
    }
    const trimmed = item.trim();
    if (!VALID_ADMIN_PERMISSIONS.includes(trimmed)) {
      invalid.push(trimmed);
    } else {
      normalizedSet.add(trimmed);
    }
  }

  return {
    valid: invalid.length === 0,
    invalid,
    normalized: Array.from(normalizedSet)
  };
};

/**
 * Validate an array of permissions intended for Sub-Admin assignment.
 * Rejects unknown permissions as well as restricted Super Admin / profile permissions.
 * @param {unknown} permissions
 * @returns {{ valid: boolean, invalid: string[], restricted: string[], normalized: string[] }}
 */
export const validateAssignablePermissions = (permissions) => {
  if (!Array.isArray(permissions)) {
    return {
      valid: false,
      invalid: ['permissions must be an array'],
      restricted: [],
      normalized: []
    };
  }

  const invalid = [];
  const restricted = [];
  const normalizedSet = new Set();

  for (const item of permissions) {
    if (typeof item !== 'string') {
      invalid.push(String(item));
      continue;
    }
    const trimmed = item.trim();
    if (RESTRICTED_SUBADMIN_PERMISSIONS.includes(trimmed)) {
      restricted.push(trimmed);
    } else if (!ASSIGNABLE_ADMIN_PERMISSIONS.includes(trimmed)) {
      invalid.push(trimmed);
    } else {
      normalizedSet.add(trimmed);
    }
  }

  return {
    valid: invalid.length === 0 && restricted.length === 0,
    invalid,
    restricted,
    normalized: Array.from(normalizedSet)
  };
};

/**
 * Filter an array down to unique valid permission identifiers.
 * @param {unknown} permissions
 * @returns {string[]}
 */
export const sanitizePermissions = (permissions) => {
  if (!Array.isArray(permissions)) {
    return [];
  }
  return Array.from(
    new Set(permissions.filter((item) => isValidPermission(item)))
  );
};
