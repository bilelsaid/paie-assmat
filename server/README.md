# API des comptes Paie Assmat

Spec : [`docs/specs/08-comptes-utilisateurs.md`](../docs/specs/08-comptes-utilisateurs.md) (U1, phase 1).

Node.js 22 ou plus, PostgreSQL. Dépendances : `argon2` (empreintes), `pg` (base), `nodemailer` (SMTP). Aucun autre service.

## Ce que le serveur garde

- `accounts` : e-mail, empreinte Argon2id (m = 19 456 Kio, t = 2, p = 1) de la **clé de connexion** dérivée sur l'appareil, sel de chiffrement. Jamais le mot de passe.
- `tokens` : empreintes SHA-256 des jetons (accès 15 min, renouvellement 30 jours glissants, activation 24 h, réinitialisation et suppression 1 h).
- `attempts` : limites d'essais. `audit` : journal (événement, date, IP), sans mot de passe ni jeton.

## Lancer

```
npm ci
node --test test/*.test.js   # tests sur PostgreSQL embarqué (PGlite), sans installation
DATABASE_URL=postgres://… WEB_BASE=https://app.<domaine> SMTP_URL=smtps://… MAIL_FROM="Paie Assmat <no-reply@<domaine>>" npm start
```

Variables : voir l'en-tête de [`src/index.js`](src/index.js). Les migrations (`migrations/*.sql`) s'appliquent au démarrage.

## Avant la mise en ligne (questions ouvertes de la spec)

- **Q2** : nom de domaine, hébergeur (UE) et service d'e-mail (UE, SMTP) — puis `connect-src` de la CSP de l'appli et `apiBase` dans `app/src/main/assets/config.js`.
- **Q3** : l'appli web sur le même domaine que l'API pour le cookie « Rester connecté » (`WEB_ORIGIN`).
- **Q6** : mentions légales complètes.
- HTTPS obligatoire (TLS 1.2 ou plus) au niveau de l'hébergeur ; l'API envoie déjà `Strict-Transport-Security`.
