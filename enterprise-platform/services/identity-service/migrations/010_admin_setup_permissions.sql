-- ClinicCare M9 — migration 010: the ADMIN profile also holds system set-up actions.
--
-- Migrations 006-008 gave ADMIN identity/user/audit actions only. Several actions are ADMIN-only in the other
-- services (MANAGE_FORMULARY, MANAGE_CATALOGUE, CONFIGURE_SCHEDULE, billing tariffs, financial and wait-time
-- reports), so no account could ever perform them. ADMIN now also gets system set-up and aggregate reporting,
-- with the views those screens need. Patient-level data (appointments, patient records, prescriptions, lab
-- requests, invoices) stays out: it still needs an explicit, audited clinical or operational profile.
-- Must match ADMIN_SETUP_PERMISSIONS in src/permissions/catalog.js.
--
-- 1. The default-profile trigger (latest version: 008) gives new ADMIN rows the extended bundle.
-- 2. Existing ADMIN accounts gain the set-up codes they do not hold yet. A code listed in the account's
--    denied_permissions is NOT added, so the stored grants keep excluding explicit denials. Other grants are
--    kept. Access tokens pick the change up at next login or refresh.
--
-- Repeat-safe: CREATE OR REPLACE; the backfill only appends codes that are missing.
-- Rollback / forward recovery: do NOT subtract these codes from ADMIN rows: an account's other profile (e.g.
-- PHARMACY, DOCTOR) may legitimately grant some of them, and this migration records no per-row additions.
-- Instead deploy the previous identity-svc code, restore 008's function body, then recompute each ADMIN
-- account's permissions from its profiles minus its denied_permissions with that code (an Admin edit of the
-- account through PUT /api/v1/users/{id}, or a one-off script calling effectivePermissions). Issued access
-- tokens stay valid at services that verify them locally until they expire (ACCESS_TOKEN_TTL_SEC).

CREATE OR REPLACE FUNCTION set_user_default_access_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    legacy_access BOOLEAN := NEW.roles IS NULL OR NEW.profiles IS NULL;
BEGIN
    IF NEW.roles IS NULL THEN
        NEW.roles := ARRAY[NEW.role::text];
    END IF;
    IF NEW.profiles IS NULL THEN
        NEW.profiles := ARRAY[NEW.role::text];
    END IF;
    IF NEW.is_active AND NEW.activated_at IS NULL THEN
        NEW.activated_at := NOW();
    END IF;
    IF NEW.permissions IS NULL OR (legacy_access AND cardinality(NEW.permissions) = 0) THEN
        NEW.permissions := CASE NEW.role
            WHEN 'ADMIN' THEN ARRAY[
                'IDENTITY_CREATE_USER', 'IDENTITY_LIST_USERS', 'IDENTITY_EDIT_USER',
                'IDENTITY_UNLOCK_USER', 'IDENTITY_RESET_PASSWORD', 'IDENTITY_RESET_MFA',
                'IDENTITY_RESEND_INVITATION', 'IDENTITY_VIEW_AUDIT',
                'READ_SCHEDULE_CONFIG', 'CONFIGURE_SCHEDULE',
                'VIEW_FORMULARY', 'MANAGE_FORMULARY',
                'VIEW_CATALOGUE', 'MANAGE_CATALOGUE',
                'BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF',
                'REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_FINANCIAL_REVENUE',
                'REPORT_LAB_TAT', 'REPORT_PHARMACY', 'REPORT_WAIT_TIMES', 'REPORT_EXPORT'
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
        END;
    END IF;
    RETURN NEW;
END;
$$;

UPDATE users u
   SET permissions = u.permissions || ARRAY(
         SELECT code FROM unnest(ARRAY['READ_SCHEDULE_CONFIG', 'CONFIGURE_SCHEDULE', 'VIEW_FORMULARY', 'MANAGE_FORMULARY', 'VIEW_CATALOGUE', 'MANAGE_CATALOGUE', 'BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF', 'REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_FINANCIAL_REVENUE', 'REPORT_LAB_TAT', 'REPORT_PHARMACY', 'REPORT_WAIT_TIMES', 'REPORT_EXPORT']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'ADMIN' = ANY(u.profiles);
