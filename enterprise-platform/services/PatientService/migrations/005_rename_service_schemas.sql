DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_db') THEN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_svc') THEN
      RAISE EXCEPTION 'Both patient_db and patient_svc schemas exist';
    END IF;
    ALTER SCHEMA patient_db RENAME TO patient_svc;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_db') THEN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_svc') THEN
      RAISE EXCEPTION 'Both patient_auth_db and patient_auth_svc schemas exist';
    END IF;
    ALTER SCHEMA patient_auth_db RENAME TO patient_auth_svc;
  END IF;
END $$;
