DO $$
DECLARE
  db_has_objects boolean;
  svc_has_objects boolean;
  obj record;
BEGIN
  -- Land the legacy patient_db schema's objects in the canonical patient_svc.
  -- The platform bootstrap pre-creates the *_svc placeholder schemas complete
  -- with grants and ownership, so when the placeholder exists the objects are
  -- MOVED into it (keeping those grants) rather than renaming over it. Two
  -- populated schemas remain fatal - that state is ambiguous and only an
  -- administrator can resolve it.
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_db') THEN
    SELECT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'patient_db') INTO db_has_objects;
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_svc') THEN
      SELECT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'patient_svc') INTO svc_has_objects;
      IF db_has_objects AND svc_has_objects THEN
        RAISE EXCEPTION 'Both patient_db and patient_svc schemas exist';
      END IF;
      IF NOT db_has_objects THEN
        DROP SCHEMA patient_db;
      ELSE
        FOR obj IN
          SELECT c.relname, c.relkind FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'patient_db' AND c.relkind IN ('r','p','S','v','m','f')
        LOOP
          IF obj.relkind = 'S' THEN
            EXECUTE format('ALTER SEQUENCE patient_db.%I SET SCHEMA patient_svc', obj.relname);
          ELSIF obj.relkind = 'v' THEN
            EXECUTE format('ALTER VIEW patient_db.%I SET SCHEMA patient_svc', obj.relname);
          ELSIF obj.relkind = 'm' THEN
            EXECUTE format('ALTER MATERIALIZED VIEW patient_db.%I SET SCHEMA patient_svc', obj.relname);
          ELSIF obj.relkind = 'f' THEN
            EXECUTE format('ALTER FOREIGN TABLE patient_db.%I SET SCHEMA patient_svc', obj.relname);
          ELSE
            EXECUTE format('ALTER TABLE patient_db.%I SET SCHEMA patient_svc', obj.relname);
          END IF;
        END LOOP;
        FOR obj IN
          SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'patient_db'
        LOOP
          EXECUTE format('ALTER FUNCTION patient_db.%I(%s) SET SCHEMA patient_svc', obj.proname, obj.args);
        END LOOP;
        DROP SCHEMA patient_db;
      END IF;
    ELSE
      ALTER SCHEMA patient_db RENAME TO patient_svc;
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_db') THEN
    SELECT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'patient_auth_db') INTO db_has_objects;
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_svc') THEN
      SELECT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'patient_auth_svc') INTO svc_has_objects;
      IF db_has_objects AND svc_has_objects THEN
        RAISE EXCEPTION 'Both patient_auth_db and patient_auth_svc schemas exist';
      END IF;
      IF NOT db_has_objects THEN
        DROP SCHEMA patient_auth_db;
      ELSE
        FOR obj IN
          SELECT c.relname, c.relkind FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'patient_auth_db' AND c.relkind IN ('r','p','S','v','m','f')
        LOOP
          IF obj.relkind = 'S' THEN
            EXECUTE format('ALTER SEQUENCE patient_auth_db.%I SET SCHEMA patient_auth_svc', obj.relname);
          ELSIF obj.relkind = 'v' THEN
            EXECUTE format('ALTER VIEW patient_auth_db.%I SET SCHEMA patient_auth_svc', obj.relname);
          ELSIF obj.relkind = 'm' THEN
            EXECUTE format('ALTER MATERIALIZED VIEW patient_auth_db.%I SET SCHEMA patient_auth_svc', obj.relname);
          ELSIF obj.relkind = 'f' THEN
            EXECUTE format('ALTER FOREIGN TABLE patient_auth_db.%I SET SCHEMA patient_auth_svc', obj.relname);
          ELSE
            EXECUTE format('ALTER TABLE patient_auth_db.%I SET SCHEMA patient_auth_svc', obj.relname);
          END IF;
        END LOOP;
        FOR obj IN
          SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'patient_auth_db'
        LOOP
          EXECUTE format('ALTER FUNCTION patient_auth_db.%I(%s) SET SCHEMA patient_auth_svc', obj.proname, obj.args);
        END LOOP;
        DROP SCHEMA patient_auth_db;
      END IF;
    ELSE
      ALTER SCHEMA patient_auth_db RENAME TO patient_auth_svc;
    END IF;
  END IF;
END $$;
