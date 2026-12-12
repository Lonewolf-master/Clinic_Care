-- User-approved OD-M2-18 exception: the default ADMIN profile may view queues, check in
-- scheduled appointments, and add walk-ins. Calendar access and queue progression remain excluded.
-- Preserve explicit denials and all other profile grants; existing Admin tokens must be renewed.

CREATE OR REPLACE FUNCTION append_admin_appointment_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF 'ADMIN' = ANY(COALESCE(NEW.profiles, ARRAY[]::text[])) THEN
        NEW.permissions := COALESCE(NEW.permissions, ARRAY[]::text[]) || ARRAY(
            SELECT code
              FROM unnest(ARRAY['VIEW_QUEUE', 'CHECK_IN', 'ADD_WALK_IN']::text[]) AS code
             WHERE NOT code = ANY(COALESCE(NEW.permissions, ARRAY[]::text[]))
               AND NOT code = ANY(COALESCE(NEW.denied_permissions, ARRAY[]::text[]))
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_z_admin_appointment_permissions ON users;
CREATE TRIGGER trg_users_z_admin_appointment_permissions
BEFORE INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION append_admin_appointment_permissions();

UPDATE users u
   SET permissions = u.permissions || ARRAY(
         SELECT code
           FROM unnest(ARRAY['VIEW_QUEUE', 'CHECK_IN', 'ADD_WALK_IN']::text[]) AS code
          WHERE NOT code = ANY(u.permissions)
            AND NOT code = ANY(u.denied_permissions))
 WHERE 'ADMIN' = ANY(u.profiles);
