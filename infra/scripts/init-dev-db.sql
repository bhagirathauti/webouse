-- Creates separate least-privilege runtime and migration roles for local dev
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'niventra_migrator') THEN
    CREATE ROLE niventra_migrator WITH LOGIN PASSWORD 'local_migrator_password_change_me' CREATEDB;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'niventra_app') THEN
    CREATE ROLE niventra_app WITH LOGIN PASSWORD 'local_app_password_change_me';
  END IF;
END $$;

GRANT ALL PRIVILEGES ON DATABASE niventra_dev TO niventra_migrator;
\connect niventra_dev
GRANT ALL ON SCHEMA public TO niventra_migrator;
ALTER DEFAULT PRIVILEGES FOR ROLE niventra_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO niventra_app;
ALTER DEFAULT PRIVILEGES FOR ROLE niventra_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO niventra_app;
GRANT USAGE ON SCHEMA public TO niventra_app;
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION niventra_migrator;
GRANT USAGE ON SCHEMA pgboss TO niventra_app;
ALTER DEFAULT PRIVILEGES FOR ROLE niventra_migrator IN SCHEMA pgboss
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO niventra_app;
ALTER DEFAULT PRIVILEGES FOR ROLE niventra_migrator IN SCHEMA pgboss
  GRANT USAGE, SELECT ON SEQUENCES TO niventra_app;
