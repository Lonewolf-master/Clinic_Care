/** API shape of a user (data-model.md §1). Never includes passwordHash or mfaSecret. */
export function toUser(row) {
  return {
    userId: row.user_id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    isActive: row.is_active,
    isLocked: row.locked_at !== null,
    lockedAt: row.locked_at?.toISOString() ?? null,
    failedLoginCount: row.failed_login_count,
    mfaEnabled: row.mfa_enabled,
    mfaEnrolled: row.mfa_enrolled_at != null,
    mustChangePassword: row.must_change_password,
    lastLoginAt: row.last_login_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
