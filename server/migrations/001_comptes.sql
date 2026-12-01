-- U1 phase 1 : comptes, jetons, limites d'essais, journal (spec 08, « Modèle de données et API »).
-- Aucun mot de passe ni clé de chiffrement n'est stocké : auth_hash est l'empreinte Argon2id de la clé de connexion.
CREATE TABLE accounts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  auth_hash     text,
  enc_salt      text NOT NULL,
  status        text NOT NULL CHECK (status IN ('pending', 'active')),
  created_at    timestamptz NOT NULL,
  activated_at  timestamptz,
  last_seen_at  timestamptz
);

CREATE TABLE tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('activate', 'reset', 'refresh', 'access', 'delete')),
  hash        text NOT NULL UNIQUE,
  family      uuid,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);
CREATE INDEX tokens_account ON tokens(account_id, kind);

CREATE TABLE attempts (
  key            text PRIMARY KEY,
  count          integer NOT NULL,
  window_start   timestamptz NOT NULL,
  blocked_until  timestamptz
);

CREATE TABLE audit (
  id          bigserial PRIMARY KEY,
  account_id  uuid,
  event       text NOT NULL,
  ip          text,
  at          timestamptz NOT NULL
);
CREATE INDEX audit_at ON audit(at);
