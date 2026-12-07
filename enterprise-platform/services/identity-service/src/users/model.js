/** API shape of a user (data-model.md §1). Never includes passwordHash or mfaSecret. */
export function toUser(row) {
  return {
    userId: row.user_id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    roles: row.roles,
    profiles: row.profiles,
    permissions: row.permissions,
    deniedPermissions: row.denied_permissions,
    isActive: row.is_active,
    activatedAt: row.activated_at?.toISOString() ?? null,
    activationStatus: activationStatus(row),
    isLocked: row.locked_at !== null,
    lockedAt: row.locked_at?.toISOString() ?? null,
    failedLoginCount: row.failed_login_count,
    mfaEnabled: row.mfa_enabled,
    mfaEnrolled: row.mfa_enrolled_at != null,
    mustChangePassword: row.must_change_password,
    lastLoginAt: row.last_login_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    avatarUrl: row.avatar_url ?? null,
  };
}

function activationStatus(row) {
  if (row.activated_at) return row.is_active ? 'ACTIVE' : 'DEACTIVATED';
  if (!row.invitation_expires_at) return 'NOT_INVITED';
  if (row.invitation_consumed_at) return 'ACTIVATED';
  if (row.invitation_revoked_at) return 'REVOKED';
  if (row.invitation_expires_at <= new Date()) return 'EXPIRED';
  return 'PENDING';
}
