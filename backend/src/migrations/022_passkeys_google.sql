-- Passkeys: sign in with fingerprint, face or device lock (WebAuthn). One row per registered device.
CREATE TABLE IF NOT EXISTS user_passkeys (
  id            TEXT PRIMARY KEY,                 -- credential id (base64url)
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key    BYTEA NOT NULL,
  counter       BIGINT NOT NULL DEFAULT 0,
  transports    TEXT[] NOT NULL DEFAULT '{}',
  label         TEXT NOT NULL DEFAULT 'This device',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS user_passkeys_user_idx ON user_passkeys (user_id);

-- Google sign-in: the Google account ("sub") linked to a user, set on first Google sign-in.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_uq ON users (google_sub) WHERE google_sub IS NOT NULL;
