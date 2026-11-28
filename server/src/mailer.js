'use strict';
/* Envoi des e-mails (spec 08, D8). Le prestataire reste à choisir (Q2) : tout service SMTP de l'UE convient.
   - smtp   : SMTP_URL (ex. smtps://utilisateur:motdepasse@smtp.exemple.eu:465), MAIL_FROM
   - memory : garde les messages en mémoire (tests)
   - log    : affiche seulement le destinataire et le sujet (développement ; jamais le lien en production) */

function memoryMailer() {
  const sent = [];
  return { sent, send: async (m) => { sent.push(m); }, last: (to) => [...sent].reverse().find(m => m.to === to) };
}

function smtpMailer(url, from) {
  const nodemailer = require('nodemailer');
  const t = nodemailer.createTransport(url);
  return { send: (m) => t.sendMail({ from, to: m.to, subject: m.subject, text: m.text }) };
}

function logMailer(out) {
  out = out || console;
  return { send: async (m) => { out.log('[mail] à ' + m.to.replace(/^(.).*@/, '$1…@') + ' : ' + m.subject + (process.env.MAIL_LOG_BODY === '1' ? '\n' + m.text : '')); } };
}

// Textes des e-mails (français, sans lien raccourci).
const T = {
  activate: (link) => ({ subject: 'Paie Assmat : active ton compte',
    text: 'Bonjour,\n\nPour activer ton compte Paie Assmat et choisir ton mot de passe, ouvre ce lien (valable 24 heures, une seule fois) :\n\n' + link +
      '\n\nSi tu n\'as pas demandé de compte, ignore ce message : rien ne sera créé.\n' }),
  already: (loginHint) => ({ subject: 'Paie Assmat : tu as déjà un compte',
    text: 'Bonjour,\n\nQuelqu\'un a demandé à créer un compte Paie Assmat avec cette adresse, mais un compte existe déjà.\n\n' +
      'Connecte-toi dans l\'appli avec ton mot de passe. Si tu l\'as oublié, choisis « Mot de passe oublié ? » sur l\'écran de connexion.\n' + (loginHint || '') +
      '\nSi ce n\'est pas toi, ignore ce message.\n' }),
  reset: (link) => ({ subject: 'Paie Assmat : choisir un nouveau mot de passe',
    text: 'Bonjour,\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable 1 heure, une seule fois) :\n\n' + link +
      '\n\nToutes tes sessions seront fermées. Si tu n\'as rien demandé, ignore ce message : ton mot de passe ne change pas.\n' }),
  changed: () => ({ subject: 'Paie Assmat : ton mot de passe a changé',
    text: 'Bonjour,\n\nLe mot de passe de ton compte Paie Assmat vient d\'être changé.\n\nSi ce n\'est pas toi, choisis tout de suite « Mot de passe oublié ? » dans l\'appli pour en définir un nouveau.\n' }),
  deleteLink: (link) => ({ subject: 'Paie Assmat : confirmer la suppression de ton compte',
    text: 'Bonjour,\n\nPour supprimer ton compte Paie Assmat et ses données sur notre serveur, ouvre ce lien (valable 1 heure) :\n\n' + link +
      '\n\nLes données enregistrées sur tes appareils ne sont pas touchées. Si tu n\'as rien demandé, ignore ce message.\n' }),
  deleted: () => ({ subject: 'Paie Assmat : ton compte est supprimé',
    text: 'Bonjour,\n\nTon compte Paie Assmat et ses données sur notre serveur ont été supprimés. Seul un journal de sécurité (dates et événements, sans contenu) est gardé 12 mois.\n' })
};

module.exports = { memoryMailer, smtpMailer, logMailer, T };
