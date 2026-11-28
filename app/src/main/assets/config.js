/* Configuration des comptes (spec docs/specs/08-comptes-utilisateurs.md).
   apiBase vide = comptes désactivés : l'appli fonctionne comme la 1.8.0, sans aucun appel réseau.
   À remplir quand le domaine est choisi (Q2), par exemple 'https://api.<domaine>/v1', et ajouter alors
   l'origine de l'API à connect-src dans la CSP de index.html (vérifié par tests/account.test.js).
   webCookie : true seulement si l'appli web est sur le même domaine que l'API (Q3), pour « Rester connecté » sur le web. */
window.PAIE_CONFIG = window.PAIE_CONFIG || { apiBase: '', webCookie: false, pbkdf2Iterations: 600000 };
