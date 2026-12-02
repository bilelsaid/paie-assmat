# SPEC — Paie Assmat

Suivi de toutes les fonctionnalités et de leur statut. Le détail de chaque fonctionnalité (besoins, exigences, tests, décisions) est dans sa spec détaillée, dans ce dossier.

Mis à jour le 2026-12-02 · `main` = v2.3.0

## Fonctionnalités

| Id | Fonctionnalité | Statut | Version | Spec détaillée | Réserve |
|---|---|---|---|---|---|
| F0 | Profil du parent et de l'enfant, contrat de 52 semaines | Livré | 1.1.0 | [01](01-evolutions-F0-F12.md) | Étendu en 1.6.0 par P2 |
| F1 | Droits à congés : acquis, pris, solde, alertes | Livré | 1.1.0 | [01](01-evolutions-F0-F12.md) | — |
| F2 | Écran « À saisir dans Pajemploi » | Livré | 1.1.0 | [01](01-evolutions-F0-F12.md) | — |
| F3 | Registre des paiements et régularisations | Livré | 1.1.0 | [01](01-evolutions-F0-F12.md) | — |
| F4 | Sauvegarde et restauration par fichier | Livré | 1.1.0 | [01](01-evolutions-F0-F12.md) | — |
| F5 | Types d'absence et minoration officielle (absences en heures, article 111) | Livré | 2.2.1 | [09](09-absences-heures.md) | Phase 2 (enfant malade, article 105) à faire ; fériés (art. 47-2) en 2.1.1, congés au-delà des droits (art. 109-1) en 2.2.0 ; formules expliquées (bouton i) en 2.2.1 |
| F6 | Vue annuelle et cumuls | Livré | 1.4.0 | [03](03-F6-F10-F12.md) | — |
| F7 | Tarifs datés (avenants) et mois partiels | Partiel | — | [01](01-evolutions-F0-F12.md) | Seul acquis : un mois enregistré garde son tarif |
| F8 | Plusieurs contrats ou enfants | Pas commencé | — | [01](01-evolutions-F0-F12.md) | — |
| F9 | Rappels par notification locale | Pas commencé | — | [01](01-evolutions-F0-F12.md) | Le bandeau « sauvegarde de plus de 30 jours » (F4) existe |
| F10 | Récapitulatif en PDF ou image | Livré | 1.5.0 | [03](03-F6-F10-F12.md) | Pont Android et partage iOS non vérifiés sur appareil |
| F11 | Verrouillage par empreinte ou code | Pas commencé | — | [01](01-evolutions-F0-F12.md) | — |
| F12 | Estimation du reste à charge (CMG) | Écarté | — | [03](03-F6-F10-F12.md) | Écarté le 2026-11-01 : la formule exige les ressources du foyer |
| M1 | Version web PC (PWA hors ligne) | Livré | 1.2.0 | [02](02-multiplateforme.md) | — |
| M2 | APK signé pour AppGallery (Huawei) | Livré | 1.3.0 | [02](02-multiplateforme.md) | Non essayé sur téléphone Huawei ; publication en attente du compte |
| M3 | App iOS (Capacitor) | Livré | 1.3.0 | [02](02-multiplateforme.md) | Code livré ; build Xcode, TestFlight et appareil non vérifiés |
| P2 | Second parent ; ne redemander que ce qui manque | Livré | 1.6.0 | [04](04-second-parent.md) | Non vérifié sur appareil |
| C1 | Charte de couleurs « bleu nuit et pastels chauds » (clair et sombre) | Livré | 1.7.0 | [05](05-charte-couleurs.md) | Test auprès des parents et appareil non faits |
| C2 | Ambiance « petite enfance » : bandeau, accent pêche, formes rondes, illustrations | Livré | 1.8.0 | [06](06-ambiance-petite-enfance.md) | Test auprès des parents et appareil non faits |
| C3 | Sections repliables (titre et chevron) dans les onglets Mois, Année et Réglages | Livré | 2.3.0 | [10](10-sections-repliables.md) | Non vérifié sur appareil |
| R1 | APK téléchargeable par une Release GitHub (lien fixe, sans connexion) | Livré | CI (appli 1.8.0) | [07](07-release-github.md) | Première Release à publier après fusion : étiquette `v1.8.0` |
| A1 | Garde alternée avec deux employeurs | À étudier | — | — | Question ouverte de [04](04-second-parent.md) ; règles CAF à vérifier |
| U1 | Comptes : inscription, connexion, dossier chiffré synchronisé | Partiel | 2.0.0 | [08](08-comptes-utilisateurs.md) | Phase 1 livrée, désactivée tant que Q2 et Q6 ne sont pas tranchées ; phases 2 (synchro chiffrée) et 3 à faire |

## Chantiers techniques (sans spec détaillée)

| Id | Chantier | Statut | Fusionné | Réserve |
|---|---|---|---|---|
| T1 | Outils de build : Java 27, Gradle 9.9.3, plugin Android 9.5.3 | Livré | `main` a0ae3bd (2026-11-27) | APK non essayé sur téléphone |

## Statuts

- **À étudier** : idée retenue, sans spec.
- **Spécifié** : spec détaillée écrite, pas de code.
- **En cours** : branche de développement ouverte.
- **Partiel** : une partie seulement est dans `main`.
- **Livré** : dans `main`, couvert par des tests, CI verte ; la version est celle de l'appli qui l'a apporté.
- **Pas commencé** : listé dans une spec, rien de fait.
- **Écarté** : décidé de ne pas faire (date et raison dans la colonne Réserve).

## Mettre à jour ce fichier

- **Nouvelle spec :** ajouter une ligne (nouvel Id, statut « Spécifié ») et la spec détaillée `NN-<sujet>.md` dans ce dossier, numérotée à la suite.
- **Début du développement :** passer la ligne à « En cours ».
- **Livraison :** passer à « Livré » avec la version, dans le dernier commit de la branche ; mettre à jour la date et la version de `main` en tête de fichier.
- Une ligne tient en une phrase : le détail va dans la spec détaillée, jamais ici.
