'use strict';
/* Démarrage de l'API des comptes. Configuration par variables d'environnement (secrets chez l'hébergeur, jamais dans le dépôt).
   DATABASE_URL     postgres://… (PostgreSQL hébergé dans l'UE)
   PORT             port d'écoute (défaut 8080), derrière un proxy HTTPS de l'hébergeur (NFR-U1-9)
   WEB_BASE         adresse de l'appli web qui ouvre les liens (ex. https://app.<domaine>) — obligatoire
   ALLOWED_ORIGINS  origines autorisées, séparées par des virgules (appli web, https://app.local pour Android, capacitor://localhost pour iOS)
   WEB_ORIGIN       origine de l'appli web pour le cookie « Rester connecté » (même domaine que l'API, Q3) ; vide = pas de cookie
   TRUST_PROXY      1 si l'hébergeur ajoute X-Forwarded-For
   MAIL             smtp (défaut) ou log (développement uniquement)
   SMTP_URL, MAIL_FROM  prestataire d'envoi dans l'UE (Q2) */
const http = require('http');
const { pgPool, migrate } = require('./db');
const { smtpMailer, logMailer } = require('./mailer');
const { createApp } = require('./app');

async function main(env) {
  const need = (k) => { if (!env[k]) throw new Error('Variable ' + k + ' manquante'); return env[k]; };
  const db = pgPool(need('DATABASE_URL'));
  await migrate(db);
  const mailer = env.MAIL === 'log' ? logMailer() : smtpMailer(need('SMTP_URL'), need('MAIL_FROM'));
  const list = (s) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
  const app = createApp({ db, mailer, onError: (e) => console.error('[erreur]', e && e.message),
    config: { webBase: need('WEB_BASE').replace(/\/$/, ''), allowedOrigins: list(env.ALLOWED_ORIGINS), webOrigin: env.WEB_ORIGIN || '', trustProxy: env.TRUST_PROXY === '1' } });
  const srv = http.createServer(app.handler);
  srv.requestTimeout = 15e3; srv.headersTimeout = 10e3;
  await new Promise(r => srv.listen(Number(env.PORT) || 8080, r));
  console.log('API Paie Assmat à l\'écoute sur le port ' + srv.address().port);
  const stop = () => srv.close(async () => { await app.idle(); await db.close(); process.exit(0); });
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  return srv;
}

if (require.main === module) main(process.env).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { main };
