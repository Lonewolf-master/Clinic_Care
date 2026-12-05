-- Preserve the existing database/test integration contract for callers that insert a user with
-- only its original single `role` column. New account-management writes set these fields explicitly.
CREATE FUNCTION set_user_default_access_profile()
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
        END;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_default_access_profile
BEFORE INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION set_user_default_access_profile();
