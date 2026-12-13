-- User-approved 2026-12-13: the default DOCTOR profile may read the pharmacy formulary (VIEW_FORMULARY), so the
-- prescribing screen can search approved medicines by name instead of asking for a drug ID. Read only:
-- MANAGE_FORMULARY, inventory, prescriptions and dispensing stay with PHARMACY (and ADMIN where approved).
-- Must match DOCTOR in VIEW_FORMULARY's roles in src/permissions/catalog.js and in
-- services/pharmacy-service/src/auth/roles.js (pharmacy-svc checks the signed code AND the role).
--
-- 1. A legacy-insert trigger appends the code to new DOCTOR rows (after the default-profile trigger).
-- 2. Existing accounts holding the DOCTOR profile gain it unless they already have it or it is explicitly denied.
-- Repeat-safe. Existing doctor tokens must be renewed (refresh or sign in again) to carry the code.
-- Rollback: restore the previous catalogue, drop the trigger, and recompute grants from profiles minus denials;
-- never subtract VIEW_FORMULARY blindly (another profile such as PHARMACY or ADMIN may grant it).

CREATE OR REPLACE FUNCTION append_doctor_formulary_permission()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF 'DOCTOR' = ANY(COALESCE(NEW.profiles, ARRAY[]::text[])) THEN
        NEW.permissions := COALESCE(NEW.permissions, ARRAY[]::text[]) || ARRAY(
            SELECT code
              FROM unnest(ARRAY['VIEW_FORMULARY']::text[]) AS code
             WHERE NOT code = ANY(COALESCE(NEW.permissions, ARRAY[]::text[]))
               AND NOT code = ANY(COALESCE(NEW.denied_permissions, ARRAY[]::text[]))
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_z_doctor_formulary_permission ON users;
CREATE TRIGGER trg_users_z_doctor_formulary_permission
BEFORE INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION append_doctor_formulary_permission();

UPDATE users u
   SET permissions = u.permissions || ARRAY(
         SELECT code
           FROM unnest(ARRAY['VIEW_FORMULARY']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'DOCTOR' = ANY(u.profiles);
