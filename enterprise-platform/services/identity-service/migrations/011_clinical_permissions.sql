-- ClinicCare M9 — migration 011: clinical-svc action codes in the role bundles.
--
-- clinical-svc (M3) now enforces the signed `permissions` allow-list and `deniedPermissions` veto like the
-- other services. Its action codes join the catalogue (src/permissions/catalog.js, which must match
-- services/clinical-service/src/auth/roles.js):
--   DOCTOR  CREATE_ENCOUNTER, VIEW_ENCOUNTER, WRITE_SOAP, RECORD_VITALS, MANAGE_DIAGNOSES, SEARCH_ICD10, CREATE_PRESCRIPTION, CREATE_LAB_REQUEST, CREATE_REFERRAL, FINALISE_ENCOUNTER
--   NURSE   VIEW_ENCOUNTER, RECORD_VITALS, SEARCH_ICD10
--   ADMIN   UNLOCK_ENCOUNTER (correction only; reading encounters needs an explicit DOCTOR or NURSE profile)
-- RECEPTION (NURSE role, restricted bundle) gets none.
--
-- 1. The default-profile trigger (latest version: 010) gives legacy inserts the extended bundles.
-- 2. Existing accounts gain the codes of the profiles they hold, except codes they already have or that are
--    in their denied_permissions. Without this, every existing doctor and nurse would be refused by
--    clinical-svc once it enforces the allow-list.
--
-- Deployment: see docs/05-operations/migrations.md "Rolling out 011". Run before the clinical-svc version that
-- enforces the allow-list. Once this commits, existing access tokens of DOCTOR, NURSE and ADMIN accounts no longer
-- match their stored grants: identity-svc's protected routes refuse them, and clinical-svc refuses tokens without the
-- clinical codes (403), until the holder refreshes (POST /api/v1/auth/refresh) or signs in again.
-- Do not run pre-011 identity-svc code against this database: its account edits drop clinical grants and clinical
-- denials (see the doc for the rollback procedure).
-- Repeat-safe: CREATE OR REPLACE; the backfill only appends missing, non-denied codes.
-- Rollback / forward recovery: do not subtract codes. Deploy the previous identity-svc and clinical-svc code,
-- restore 010's function body, and recompute affected accounts from profiles minus denials with that code.
-- Extra clinical codes are inert for a clinical-svc that does not enforce the allow-list.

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
                'CREATE_ENCOUNTER', 'VIEW_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'SEARCH_ICD10', 'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER'
            ]
            WHEN 'NURSE' THEN ARRAY[
                'BOOK_APPOINTMENT', 'VIEW_CALENDAR', 'CANCEL_APPOINTMENT', 'MODIFY_APPOINTMENT',
                'VIEW_APPOINTMENT_HISTORY', 'MARK_NO_SHOW', 'CHECK_IN', 'VIEW_QUEUE', 'ADD_WALK_IN',
                'CANCEL_QUEUE_ENTRY', 'READ_SCHEDULE_CONFIG',
                'register', 'update', 'photoUpload', 'barcode', 'offlineSync', 'get', 'search',
                'photoDownload', 'history',
                'VIEW_ENCOUNTER', 'RECORD_VITALS', 'SEARCH_ICD10'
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
         SELECT code FROM unnest(ARRAY['CREATE_ENCOUNTER', 'VIEW_ENCOUNTER', 'WRITE_SOAP', 'RECORD_VITALS', 'MANAGE_DIAGNOSES', 'SEARCH_ICD10', 'CREATE_PRESCRIPTION', 'CREATE_LAB_REQUEST', 'CREATE_REFERRAL', 'FINALISE_ENCOUNTER']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'DOCTOR' = ANY(u.profiles);

UPDATE users u
   SET permissions = u.permissions || ARRAY(
         SELECT code FROM unnest(ARRAY['VIEW_ENCOUNTER', 'RECORD_VITALS', 'SEARCH_ICD10']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'NURSE' = ANY(u.profiles);

UPDATE users u
   SET permissions = u.permissions || ARRAY(
         SELECT code FROM unnest(ARRAY['UNLOCK_ENCOUNTER']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'ADMIN' = ANY(u.profiles);
