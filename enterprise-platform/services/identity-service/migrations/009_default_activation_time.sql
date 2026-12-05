CREATE FUNCTION set_user_default_activation_time()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.is_active AND NEW.activated_at IS NULL THEN
        NEW.activated_at := NOW();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_default_activation_time
BEFORE INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION set_user_default_activation_time();
