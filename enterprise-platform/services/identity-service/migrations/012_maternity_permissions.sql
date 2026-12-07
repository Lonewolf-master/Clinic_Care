-- ClinicCare M9 — migration 012: maternity-svc action codes in the role bundles.
--
-- maternity-svc now verifies identity-svc tokens and enforces the signed `permissions` allow-list and
-- `deniedPermissions` veto like clinical-svc. Its action codes join the catalogue (src/permissions/catalog.js, which
-- must match services/maternity-service/src/permissions.js):
--   DOCTOR, NURSE  VIEW_PREGNANCY, ENROL_PREGNANCY, RECORD_ANC_VISIT, RECORD_LABOUR
-- ADMIN and RECEPTION (NURSE role, restricted bundle) get none: pregnancy and labour records are patient-level
-- clinical data, and ANC enrolment is a Nurse or Doctor action (FR-ANC-01).
--
-- 1. The default-profile trigger (latest version: 011) gives legacy inserts the extended DOCTOR and NURSE bundles.
-- 2. Existing accounts holding the DOCTOR or NURSE profile gain the codes they lack, except codes in their
--    denied_permissions. Without this, every existing doctor and nurse would be refused by the enforcing maternity-svc.
--
-- Deployment: see docs/05-operations/migrations.md "Rolling out 012". Run before the maternity-svc version that
-- enforces the allow-list. Once this commits, existing access tokens of DOCTOR and NURSE accounts no longer match their
-- stored grants: identity-svc's protected routes refuse them until the holder refreshes or signs in again.
-- Do not run pre-012 identity-svc code against this database: its account edits drop maternity grants and denials.
-- Repeat-safe: CREATE OR REPLACE; the backfill only appends missing, non-denied codes.
-- Rollback / forward recovery: do not subtract codes. Deploy the previous identity-svc and maternity-svc code, restore
-- 011's function body, recompute affected accounts from profiles minus denials with that code, and delete this file's
-- row from schema_migrations so the re-upgrade runs 012 again (repeat-safe) and reinstalls its trigger body. Leaving
-- the row would keep 011's trigger after re-upgrade: later legacy DOCTOR/NURSE inserts would miss the maternity codes.
-- Extra maternity codes are inert for a maternity-svc that does not enforce the allow-list.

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
   SET permissions = u.permissions || ARRAY(
         SELECT code FROM unnest(ARRAY['VIEW_PREGNANCY', 'ENROL_PREGNANCY', 'RECORD_ANC_VISIT', 'RECORD_LABOUR']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'DOCTOR' = ANY(u.profiles) OR 'NURSE' = ANY(u.profiles);
