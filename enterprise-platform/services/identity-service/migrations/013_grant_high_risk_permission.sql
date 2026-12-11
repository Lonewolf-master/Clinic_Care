-- ClinicCare M9 — migration 013: high-risk grant authority (IDENTITY_GRANT_HIGH_RISK).
--
-- The unified-portal README (access-control Scenario F) requires that assigning high-risk permissions be
-- limited to specifically authorized administrators. The authority is itself a permission: it lives in the
-- ADMIN bundle (it is an IDENTITY_ code) and a deployment can withhold it from specific administrators by
-- listing it in their denied_permissions. Must match GRANT_HIGH_RISK in src/permissions/catalog.js.
--
-- 1. The default-profile trigger (latest version: 012) gives legacy inserts the authority code with the
--    other IDENTITY_ codes.
-- 2. Existing accounts that hold the ADMIN bundle gain the authority code unless it is explicitly denied to
--    them, so current administrators keep their ability to assign the ADMIN profile until the deployment
--    revokes it. Access tokens pick the change up at next login or refresh.
--
-- Repeat-safe: CREATE OR REPLACE; the backfill only appends a code that is missing.
-- Rollback / forward recovery: do not subtract the code from accounts that hold other IDENTITY_ codes only
-- through their ADMIN bundle: an account's grants are derived from profiles minus denials on every admin
-- edit. To roll back, deploy the previous identity-svc code, restore 012's function body, then remove the
-- code explicitly: UPDATE users SET permissions = array_remove(permissions, 'IDENTITY_GRANT_HIGH_RISK');
-- (denied_permissions entries, if any, may be left in place: they are inert without the grant.)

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
                'IDENTITY_RESEND_INVITATION', 'IDENTITY_VIEW_AUDIT', 'IDENTITY_GRANT_HIGH_RISK',
                'READ_SCHEDULE_CONFIG', 'CONFIGURE_SCHEDULE',
                'VIEW_FORMULARY', 'MANAGE_FORMULARY', 'VIEW_CATALOGUE', 'MANAGE_CATALOGUE',
                'BILLING_VIEW_TARIFFS', 'BILLING_CREATE_TARIFF', 'BILLING_UPDATE_TARIFF',
                'REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_FINANCIAL_REVENUE',
                'REPORT_LAB_TAT', 'REPORT_PHARMACY', 'REPORT_WAIT_TIMES', 'REPORT_EXPORT',
                'UNLOCK_ENCOUNTER'
            ]
            WHEN 'DOCTOR' THEN ARRAY[
                'VIEW_CALENDAR', 'VIEW_APPOINTMENT_HISTORY', 'VIEW_QUEUE', 'CALL_NEXT',
                'READ_SCHEDULE_CONFIG', 'get', 'search', 'photoDownload', 'history',
                'VIEW_CATALOGUE', 'VIEW_LAB_REQUESTS',
                'REPORT_DASHBOARD', 'REPORT_CLINICAL_ATTENDANCE', 'REPORT_CLINICAL_MORBIDITY', 'REPORT_EXPORT',
                'CREATE_ENCOUNTER', 'VIEW_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'SEARCH_ICD10', 'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER',
                'VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'
            ]
            WHEN 'NURSE' THEN ARRAY[
                'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CANCEL_APPOINTMENT', 'MODIFY_APPOINTMENT',
                'VIEW_APPOINTMENT_HISTORY', 'MARK_NO_SHOW', 'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN',
                'CANCEL_QUEUE_ENTRY', 'READ_SCHEDULE_CONFIG',
                'register', 'update', 'photoUpload', 'barcode', 'offlineSync', 'get', 'search',
                'photoDownload', 'history',
                'VIEW_ENCOUNTER', 'RECORD_VITALS', 'SEARCH_ICD10',
                'VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR'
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
   SET permissions = u.permissions || ARRAY['IDENTITY_GRANT_HIGH_RISK']::text[]
 WHERE 'ADMIN' = ANY(u.profiles)
   AND NOT 'IDENTITY_GRANT_HIGH_RISK' = ANY(u.permissions)
   AND NOT 'IDENTITY_GRANT_HIGH_RISK' = ANY(u.denied_permissions);
