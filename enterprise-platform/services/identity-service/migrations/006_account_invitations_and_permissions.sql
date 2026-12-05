-- ClinicCare M9: role bundles, action denials, contact channels and one-use invitations.

ALTER TABLE users
    ADD COLUMN roles TEXT[],
    ADD COLUMN profiles TEXT[],
    ADD COLUMN permissions TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN denied_permissions TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN phone VARCHAR(32),
    ADD COLUMN activated_at TIMESTAMPTZ;

UPDATE users
   SET roles = ARRAY[role::text],
       profiles = ARRAY[role::text],
       permissions = CASE role
           WHEN 'ADMIN' THEN ARRAY[
               'IDENTITY_CREATE_USER', 'IDENTITY_LIST_USERS', 'IDENTITY_EDIT_USER',
               'IDENTITY_UNLOCK_USER', 'IDENTITY_RESET_PASSWORD', 'IDENTITY_RESET_MFA',
               'IDENTITY_RESEND_INVITATION', 'IDENTITY_VIEW_AUDIT'
           ]
           WHEN 'DOCTOR' THEN ARRAY[
               'VIEW_CALENDAR', 'VIEW_APPOINTMENT_HISTORY', 'VIEW_QUEUE', 'CALL_NEXT',
               'READ_SCHEDULE_CONFIG', 'get', 'search', 'photoDownload', 'history',
               'VIEW_CATALOGUE', 'VIEW_LAB_REQUESTS',
               'REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_EXPORT'
           ]
           WHEN 'NURSE' THEN ARRAY[
               'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CANCEL_APPOINTMENT', 'MODIFY_APPOINTMENT',
               'VIEW_APPOINTMENT_HISTORY', 'MARK_NO_SHOW', 'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN',
               'CANCEL_QUEUE_ENTRY', 'READ_SCHEDULE_CONFIG',
               'register', 'update', 'photoUpload', 'barcode', 'offlineSync', 'get', 'search',
               'photoDownload', 'history'
           ]
           WHEN 'LABORATORY' THEN ARRAY[
               'READ_SCHEDULE_CONFIG', 'get', 'search', 'VIEW_CATALOGUE', 'VIEW_LAB_REQUESTS',
               'UPDATE_LAB_STATUS', 'ENTER_RESULT', 'VALIDATE_RESULT', 'PRINT_REPORT',
               'REPORT_DASHBOARD', 'REPORT_LAB_TAT'
           ]
           WHEN 'PHARMACY' THEN ARRAY[
               'READ_SCHEDULE_CONFIG', 'get', 'search', 'VIEW_PRESCRIPTIONS', 'DISPENSE',
               'CANCEL_PRESCRIPTION', 'VIEW_FORMULARY', 'VIEW_INVENTORY', 'RECORD_STOCK_MOVEMENT',
               'REPORT_DASHBOARD', 'REPORT_PHARMACY'
           ]
           WHEN 'CASHIER' THEN ARRAY[
               'VIEW_CALENDAR', 'READ_SCHEDULE_CONFIG', 'get', 'search', 'history',
               'BILLING_VIEW_TARIFFS', 'BILLING_LIST_INVOICES', 'BILLING_GET_INVOICE',
               'BILLING_ADD_INVOICE_ITEM', 'BILLING_RECORD_PAYMENT'
           ]
       END,
       denied_permissions = CASE WHEN role = 'ADMIN' THEN ARRAY[
           'get', 'search', 'photoDownload', 'history',
           'VIEW_APPOINTMENT_HISTORY', 'VIEW_QUEUE', 'VIEW_CALENDAR',
           'VIEW_PRESCRIPTIONS', 'DISPENSE', 'CANCEL_PRESCRIPTION',
           'VIEW_LAB_REQUESTS', 'ENTER_RESULT', 'VALIDATE_RESULT', 'PRINT_REPORT'
       ] ELSE '{}'::text[] END,
       activated_at = CASE WHEN is_active THEN created_at ELSE NULL END;

ALTER TABLE users
    ALTER COLUMN roles SET NOT NULL,
    ALTER COLUMN profiles SET NOT NULL,
    ADD CONSTRAINT chk_user_roles_nonempty CHECK (cardinality(roles) > 0),
    ADD CONSTRAINT chk_user_phone_format CHECK (
        phone IS NULL OR phone ~ '^\+?[0-9][0-9() .-]{5,30}$'
    );

ALTER TABLE refresh_tokens ADD COLUMN active_role user_role;
UPDATE refresh_tokens t SET active_role = u.role FROM users u WHERE u.user_id = t.user_id;
ALTER TABLE refresh_tokens ALTER COLUMN active_role SET NOT NULL;

CREATE INDEX idx_users_roles ON users USING GIN (roles);

CREATE TABLE user_invitations (
    invitation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (user_id),
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    delivery_channel VARCHAR(5) NOT NULL CHECK (delivery_channel IN ('EMAIL', 'SMS')),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES users (user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_invitation_expiry CHECK (expires_at > created_at)
);

CREATE INDEX idx_user_invitations_user_latest
    ON user_invitations (user_id, created_at DESC);

CREATE INDEX idx_user_invitations_pending
    ON user_invitations (expires_at)
    WHERE consumed_at IS NULL AND revoked_at IS NULL;
