# Spec — Sections repliables (C3, Paie Assmat)

2026-12-02 · Bilel SAID · Mini-spec écrite à partir de la demande du 2026-12-02 (captures des onglets Mois, Année et Réglages), sans document d'origine. Version cible : 2.3.0. **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `C3` (ex. FR-C3-2).

## But

Les onglets Mois, Année et Réglages sont longs sur téléphone. Chaque bloc à titre se replie pour que l'écran tienne en une liste de titres, et l'utilisateur déplie seulement ce qu'il veut voir. Le contenu d'un bloc déplié reste identique à la version 2.2.1.

## Exigences

- **FR-C3-1** Dans les onglets **Mois**, **Année** et **Réglages**, chaque bloc à titre est repliable : les panneaux à titre (`section.panel` et son `h2` : Mois, Calendrier du mois, Mois enregistrés, Partager le résultat, Congés, Profil du parent, Second parent, Enfant, Contrat et tarifs, Options, Sauvegarde et restauration, Compte, Stockage et confidentialité, Zone sensible) et les tableaux à titre (`.tbl` et son `.th` : Récapitulatif, Calcul de la paie du mois, Mois de l'année, Total).
- **FR-C3-2** Par défaut, chaque bloc est replié : seul son titre est visible, suivi d'un chevron (▸ replié, ▾ déplié).
- **FR-C3-3** Toucher le titre (ou Entrée / Espace au clavier) déplie le bloc ; le toucher de nouveau le replie. Le titre est un bouton avec `aria-expanded`.
- **FR-C3-4** Un bloc déplié le reste pendant la session, même quand l'écran se recalcule (saisie d'un jour, changement de mois) ; au prochain lancement de l'appli, tout est de nouveau replié.
- **FR-C3-5** Une fois déplié, le contenu est le même qu'en 2.2.1 (aucun champ, bouton ni texte retiré).
- **Hors périmètre** : les onglets À saisir, Congés et Paiements ; l'intertitre « Résultat » de l'onglet Mois (il regroupe les tableaux Récapitulatif et Calcul, qui eux sont repliables, et les boutons Enregistrer, PDF et image, qui restent visibles) ; l'assistant de démarrage et les écrans de compte.

## Exigences non fonctionnelles

- **NFR-C3-1** Accessibilité WCAG 2.2 AA : titre-bouton atteignable au clavier, focus visible, cible ≥ 24 px, état annoncé (`aria-expanded`).
- **NFR-C3-2** Poids : supprimée le 2026-12-02 : plus de budget de poids pour l'appli (décision du demandeur).

## Tests

- **TC3-1** e2e (`tests/e2e/sections.e2e.js`) : après l'assistant, onglet Mois : tous les titres sont des boutons `aria-expanded="false"`, le calendrier et le calcul sont masqués ; toucher « Calendrier du mois » le déplie ; toucher un jour recalcule sans replier ; « Calcul de la paie du mois » se déplie et reste déplié après un nouveau calcul ; Année et Réglages sont repliés par défaut ; Entrée au clavier déplie ; après rechargement, tout est replié.
- **Non-régression** : les suites e2e existantes vérifient les contenus ; elles posent `window.PAIE_UNFOLD = true` (sections dépliées) pour garder leurs parcours, et `sections.e2e.js` vérifie le comportement par défaut sans ce drapeau.
