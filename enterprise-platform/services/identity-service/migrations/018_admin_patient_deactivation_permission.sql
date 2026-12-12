-- ClinicCare M9 — migration 018: approve the Admin-only PatientService deactivation correction.
--
-- Approved by the user on 2026-12-12. Admin receives only the `deactivate` action code; patient search,
-- record reads, and other patient-level permissions remain excluded. PatientService still requires ADMIN
-- and a deactivation reason.
--
-- Keep the legacy default-profile trigger aligned with the latest permission bundle (migration 013), then
-- add the permission to existing ADMIN profiles unless it was explicitly denied. Updated tokens are picked
-- up at next login or refresh.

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
                'UNLOCK_ENCOUNTER', 'deactivate'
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
   SET permissions = u.permissions || ARRAY['deactivate']::text[]
 WHERE 'ADMIN' = ANY(u.profiles)
   AND NOT 'deactivate' = ANY(u.permissions)
   AND NOT 'deactivate' = ANY(u.denied_permissions);
