# Paie Assmat

Appli Android de calcul de la paie mensuelle d'une assistante maternelle (Pajemploi).

Appli WebView : calcul de la paie d'une assistante maternelle (jours ouvrés, CPO, salaire, entretien),
historique des mois enregistrés dans une base locale (IndexedDB) sur le téléphone, partage via la feuille de partage Android.

## Installer ou mettre à jour sur le téléphone
Lien fixe vers la dernière version, sans compte GitHub (à ouvrir dans le navigateur du téléphone) :
**https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk**

1. Avant une mise à jour : dans l'appli, Réglages → Sauvegarde et restauration → **Exporter (JSON)**, et garde le fichier.
2. Ouvre le lien ci-dessus et télécharge `paie-assmat.apk` (APK signé avec la clé du projet ; empreinte SHA-256 et notes de version sur la [page des Releases](https://github.com/bilelsaid/paie-assmat/releases)).
3. Ouvre le fichier, autorise « Installer des applications inconnues » pour l'appli qui l'a ouvert (Chrome ou Mes fichiers), puis installe. Si le téléphone refuse la mise à jour (ancienne version signée autrement), désinstalle-la, installe, puis Réglages → **Importer…** ta sauvegarde.

## Publier une version (mainteneur)
Après la fusion dans `main` (section `## Version X.Y.Z` présente ci-dessous, version identique dans `platform.js` et `build.gradle`), pousse l'étiquette depuis ton poste :

```
git tag v2.3.0
git push origin v2.3.0
```

La CI (Build APK) teste, construit l'APK signé, puis crée la Release « Paie Assmat X.Y.Z » avec `paie-assmat.apk` et son empreinte. Elle refuse de publier si l'étiquette ne correspond pas à la version, sans la clé de signature réelle, ou si la Release existe déjà. Spec : [`docs/specs/07-release-github.md`](docs/specs/07-release-github.md).

Les APK de chaque build restent aussi dans les **Artifacts** des Actions (connexion GitHub requise, sur ordinateur).

## Ou avec Android Studio
Ouvre ce dossier, laisse Gradle se synchroniser, puis **Build → Build APK(s)**. Le fichier est dans `app/build/outputs/apk/debug/`.

## Données
Stockées dans les données de l'appli (IndexedDB). Elles restent sur le téléphone, survivent à la fermeture de l'appli,
mais sont supprimées si tu désinstalles l'appli ou si tu effaces ses données.

Documentation et spécifications : voir [`docs/`](docs/README.md). Toutes les fonctionnalités et leur statut : [`docs/specs/SPEC.md`](docs/specs/SPEC.md).

## Version 2.3.0 — sections repliables (C3)
Dans les onglets **Mois**, **Année** et **Réglages**, chaque bloc à titre (Mois, Calendrier du mois, Récapitulatif, Calcul de la paie, Mois enregistrés, Partager le résultat, tableaux de l'année, Profil du parent, Second parent, Enfant, Contrat et tarifs…) est replié par défaut : seul son titre s'affiche, avec un chevron (▸ / ▾). Toucher le titre déplie le bloc, le toucher de nouveau le replie ; le contenu déplié est identique à la 2.2.1. Un bloc déplié le reste pendant la session, même quand le calcul se met à jour ; au lancement suivant, tout est replié. Les boutons Enregistrer, PDF et image restent toujours visibles. Le texte d'aide de l'écran Mois cite aussi les absences en heures et les congés au-delà des droits (déduits sauf anticipation accordée). Spec [`docs/specs/10-sections-repliables.md`](docs/specs/10-sections-repliables.md). e2e `node tests/e2e/sections.e2e.js`.

## Version 2.2.1 — formules expliquées dans le calcul de la paie (F5)
Dans « Calcul de la paie du mois », les lignes **Heures prévues du mois**, **Déduction (art. 111)** et **Heures normales (Pajemploi)** ont un bouton **i** : il affiche la formule avec les chiffres du mois (par exemple 21 jours × 9 h + 2 h = 191 h ; 1 083,50 € × 3 h ÷ 191 h = 17,02 € ; 197 h − 3 h = 194 h) et le nom de l'article de la convention collective IDCC 3239 en lien direct vers Légifrance (« Article 111 – Déduction des périodes d'absence », « Article 109-1 – Calcul du salaire mensuel brut de base »). Spec [`docs/specs/09-absences-heures.md`](docs/specs/09-absences-heures.md), FR-F5-15. e2e `node tests/e2e/absences.e2e.js`.

## Version 2.2.0 — congés pris au-delà des droits acquis (F5, art. 109-1)
Le salaire reste versé pendant les congés payés « sous réserve des droits acquis » (convention collective IDCC 3239, art. 109-1). Un jour de congé pris au-delà des droits acquis à sa date n'est donc plus payé par défaut : ses heures s'ajoutent à la déduction de l'article 111, et le détail du calcul affiche « Congés au-delà des droits (non payés) » (exemple : contrat commencé le 7 septembre 2026, congés du 19 au 23 octobre, le 23 est le 5e jour pour 4 acquis : 1 083,50 € × 9 h ÷ 200 h = 48,76 €). Dans l'onglet **Congés**, en cas de dépassement, on peut indiquer pour la période de référence que les congés ont été **pris par anticipation, avec accord écrit** : ils restent alors payés. Les droits suivent le même calcul que l'onglet Congés (mode d'acquisition, enfants à charge, correction manuelle). **À savoir** : des congés déjà posés au-delà des droits font baisser le montant des mois non enregistrés ; les mois enregistrés gardent le leur. Spec [`docs/specs/09-absences-heures.md`](docs/specs/09-absences-heures.md), FR-F5-14. Tests TF18 et TF19 (`tests/absences.test.js`), e2e `node tests/e2e/absences.e2e.js`.

## Version 2.1.1 — condition de paiement des jours fériés (F5, art. 47-2)
Un jour férié chômé reste payé si l'assistante maternelle a travaillé le dernier jour de travail avant et le premier après, sauf absence autorisée à l'avance (convention collective IDCC 3239, socle commun, art. 47-2) ; le 1er mai est toujours payé (art. 47-1). Le panneau d'absence a une case **Absence autorisée à l'avance** (cochée par défaut pour un congé sans solde, décochée pour une absence de l'assistante maternelle). Sinon, les heures du férié s'ajoutent à la déduction de l'article 111 et le détail du calcul affiche « Fériés non payés (art. 47-2) » (exemple : absence non autorisée le 24 décembre 2026, 1 083,50 € × 18 h ÷ 209 h = 93,32 €). Seule une absence d'une journée entière compte ; un congé payé ou une absence de l'enfant ne font pas perdre le férié. Spec [`docs/specs/09-absences-heures.md`](docs/specs/09-absences-heures.md), FR-F5-13. Tests TF15 à TF17 (`tests/absences.test.js`), e2e `node tests/e2e/absences.e2e.js`.

## Version 2.1.0 — absences en heures et salaire mensualisé (F5)
Le salaire est désormais le salaire mensualisé de la convention collective (IDCC 3239, art. 109-1) : 5 jours × heures par jour × 52 ÷ 12, plus les heures en plus, fois le taux. Il est identique chaque mois, jours fériés et congés payés compris (contrat par défaut : 197 h × 5,50 € = 1 083,50 €). Nouveau mode **Absence en heures** dans le calendrier du mois : journée, matinée, après-midi ou nombre d'heures, avec le type (assistante maternelle ou congé sans solde, non payés ; enfant, payé). La déduction suit l'article 111 (salaire mensualisé × heures d'absence ÷ heures prévues du mois, par exemple 1 083,50 € × 4 h ÷ 209 h = 20,74 €) et s'affiche en détail. L'indemnité d'entretien se calcule par heure de présence, au moins 2,65 € par jour travaillé (art. 114-1). Écran Pajemploi, récapitulatifs et message partagé mis à jour. Corrige aussi le changement de mois qui écrasait les « jours non rémunérés ».

**À savoir** : les mois déjà enregistrés gardent leurs montants ; à l'ouverture, l'appli affiche l'ancien et le nouveau montant et propose **Garder** ou **Recalculer**. Le montant des mois non enregistrés change (jours fériés désormais payés). Sauvegarde en `schemaVersion` 3 : une version 2.0.0 ou plus ancienne la refuse, mettre à jour les deux téléphones ensemble. Budgets de poids relevés à 150 Ko (HTML, CSS, JS) et 160 Ko (tous les fichiers). Spec [`docs/specs/09-absences-heures.md`](docs/specs/09-absences-heures.md). Tests : `node --test tests/*.test.js` (TF1 à TF5, TF11 dans `tests/absences.test.js`), e2e `node tests/e2e/absences.e2e.js`.

## Version 2.0.0 — comptes (phase 1), désactivés par défaut
Inscription par e-mail avec lien d'activation (24 h, une seule fois), choix du mot de passe sur deux champs avec « Afficher » sur chacun, connexion avec « Rester connecté », mot de passe oublié (lien 1 h), Réglages → Compte (changer le mot de passe, se déconnecter de tous les appareils, supprimer le compte) et page web « supprimer mon compte ». À la première connexion, l'assistant reprend l'e-mail du compte ; un parent qui a déjà ses données ne ressaisit rien. « Continuer sans compte » garde le fonctionnement actuel. Le mot de passe ne quitte jamais l'appareil : l'appli en dérive une clé de connexion (PBKDF2-SHA256, 600 000 itérations) et le serveur n'en garde que l'empreinte Argon2id. Nouvelle API dans [`server/`](server/README.md) (Node.js, PostgreSQL). Spec [`docs/specs/08-comptes-utilisateurs.md`](docs/specs/08-comptes-utilisateurs.md). Tests : `node --test tests/*.test.js`, `cd server && npm ci && node --test test/`, e2e `node tests/e2e/account.e2e.js`.

**Désactivé tant que `apiBase` est vide dans `config.js`** : l'appli se comporte alors comme la 1.8.0, sans permission ni appel réseau. Pour activer : domaine, hébergeur et service d'e-mail dans l'UE (Q2), mentions légales (Q6), puis `apiBase`, `connect-src` de la CSP et permission `INTERNET` Android ensemble (vérifié par `tests/account.test.js`). **Non vérifié ici** : coffre Keystore sur appareil, iOS (« Rester connecté » absent tant que le greffon Trousseau n'est pas choisi, Q4), liens d'activation ouverts dans l'appli (App Links, après Q2).

## Version 1.8.0 — ambiance « petite enfance »
Bandeau pêche en tête de chaque écran et de l'assistant, titres de section et onglet actif en terre cuite, badges « brouillon » pêche, formes rondes (cartes 16 px, champs et cases 12 px, boutons en pilule), boutons principaux en bleu plus doux (`#3A62A8`). Trois illustrations SVG locales (assistant, états vides, sauvegarde), décoratives, masquées à l'impression et pré-cachées hors ligne. Montants inchangés (texte foncé), couleur de marque inchangée (`#1F3864`), récapitulatifs PDF et image inchangés. Spec [`docs/specs/06-ambiance-petite-enfance.md`](docs/specs/06-ambiance-petite-enfance.md). Tests : `tests/palette.test.js` (TC1-TC8), e2e `node tests/e2e/charte.e2e.js`.

## Version 1.7.0 — charte de couleurs « bleu nuit et pastels chauds »
Nouvelle palette, en clair et en sombre (spec [`docs/specs/05-charte-couleurs.md`](docs/specs/05-charte-couleurs.md)) : fond crème, bleu nuit inchangé pour les montants et les actions, calendrier en pastels (jaune doux, abricot, bleu ciel, rose poudré, sable pour l'absence). Toutes les paires de couleurs respectent WCAG 2.2 AA (texte ≥ 4,5:1, bordures et cases ≥ 3:1). Corrige le bouton « validé » et le contour de focus en mode sombre, ainsi que les bordures et cases trop pâles. Icône Android et manifeste web alignés. Récapitulatifs PDF et image inchangés (niveaux de gris). Aucun changement de données. Tests : `tests/palette.test.js` (TC1-TC6), e2e `node tests/e2e/charte.e2e.js`.

## Version 1.6.0 — second parent, ne redemander que ce qui manque
Assistant en 4 étapes : **Second parent** juste après le parent employeur (mêmes champs et mêmes contrôles, sans la question du foyer), facultatif (« Pas de second parent »), avec « Même adresse que le parent 1 ». Section **Second parent** dans Réglages (Enregistrer, Retirer). Au démarrage, l'assistant n'affiche que les étapes dont les données manquent ; une donnée enregistrée n'est jamais redemandée (spec [`docs/specs/04-second-parent.md`](docs/specs/04-second-parent.md), NFR-8). Format de sauvegarde inchangé (`schemaVersion` 2, champ facultatif `profile.parent2`). Le second parent n'apparaît ni dans les messages ni dans les récapitulatifs. **À savoir** : une version ≤ 1.5.0 qui modifie le profil après import perd `parent2` ; mettre à jour les deux téléphones ensemble. Tests : `node --test tests/*.test.js` (TS1-TS7), e2e `node tests/e2e/parent2.e2e.js` (TE1-TE5). **Non vérifié ici** : Android WebView et iOS sur appareil, e2e Playwright (Node absent du poste de développement).

## Version 1.5.0 — F10 récapitulatif PDF et image
Boutons **Récapitulatif PDF** / **Récapitulatif image** sur l'écran Mois, **Récapitulatif annuel PDF / image** sur l'écran Année. PDF A4 d'une page (générateur maison, Helvetica intégrée) et PNG 1240 × 1754 issus de la même mise en page (`recap.js`). Aucune adresse, naissance ni coordonnée ; prénom de l'enfant seulement si l'option de partage est cochée ; nom de l'assistante maternelle saisi dans Réglages (facultatif). Fichier : web = téléchargement, Android = création de document (`Android.exportBinary`), iOS = feuille de partage. Format de sauvegarde inchangé (`schemaVersion` 2). **Non vérifié ici** : pont Android sur appareil, partage iOS sur appareil.

## Version 1.4.0 — F6 vue annuelle
Nouvel onglet **Année** : 12 mois de l'année civile, totaux (jours, heures, salaire, entretien, dû), versé, écart à verser, mois non enregistrés, CPO pris. Toucher un mois ouvre l'écran Mois. Aucun changement du format de sauvegarde (`schemaVersion` 2). Spécification : [`docs/specs/03-F6-F10-F12.md`](docs/specs/03-F6-F10-F12.md).

## Version 1.3.0 — multiplateforme, phases 2 (AppGallery) et 3 (iOS)

**AppGallery (Huawei)** — APK release signé par notre propre clé, sans service Google ni permission réseau.
- Signature lue dans l'environnement (`ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) ; aucune clé dans le dépôt.
- CI : secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` → artefact `paie-assmat-apk-appgallery`. Sans secret, une clé jetable prouve que la chaîne de signature fonctionne (`apksigner verify`), sans publier l'APK.
- Fiche et politique de confidentialité en anglais, icône 216 × 216 : `store/appgallery/`. **Garder la clé de signature en lieu sûr : elle sert à chaque mise à jour.**

**iOS (Capacitor)** — `platform-ios.js` : SQLite natif (table `kv(store, key, json)`), Preferences (date de dernière sauvegarde), Filesystem + feuille de partage (export), sélecteur de fichiers iOS (import).
- `node scripts/build-www.js` prépare `www/` ; `scripts/ios-ci.sh` génère le projet, fixe iOS 15 et compile sur simulateur.
- Workflow `Build iOS (simulateur)` : manuel (`workflow_dispatch`, runner macOS).

**Commun** — CSP `default-src 'self'` (NFR-8) ; la date de dernière sauvegarde déclenche l'alerte de restauration sur toutes les cibles (FR-12).

**Non vérifié ici** : plugin SQLite réel (testé avec un faux), build Xcode, TestFlight, essai sur téléphone Huawei, conservation des données iOS après 8 jours.

## Version 1.2.0 — multiplateforme, phase 1 (web PC / PWA)

- Interface `Platform` (`platform.js`) : stockage, préférences, import/export, partage, persistance ; seule couche dépendant de la cible.
- Version web installable et hors ligne (`manifest.webmanifest`, `sw.js`, cache versionné ; actif uniquement hors WebView Android).
- Mise en page deux colonnes ≥ 1024 px, impression du mois, navigation clavier, écran de restauration si les données locales ont disparu après une sauvegarde, page Confidentialité, indicateur de stockage persistant.
- Format de sauvegarde inchangé (`schemaVersion` 2) : un export Android 1.1.0 s'importe tel quel.
- Tests : `node --test tests/*.test.js` ; e2e : `node tests/e2e/regression.e2e.js`, `node tests/e2e/phase1.e2e.js` (Playwright).
- Phases 2 (AppGallery) et 3 (iOS/Capacitor) : en attente des comptes Huawei/Apple (voir la spécification).

## Version 1.1.0 (branche `feature/f0-f4-profil-conges-paiements`)
- **F0** Profil parent / enfant / contrat (52 semaines uniquement), saisi à la première ouverture, modifiable dans Réglages.
- **F1** Droits à congés : acquis (prorata ou périodes de 4 semaines, réglable), pris, posés, solde, alertes à 80 % et en cas de dépassement, correction manuelle.
- **F2** Écran « À saisir dans Pajemploi » : 5 valeurs avec copie, case « recopié », statut déclaré.
- **F3** Paiements : dû / versé / écart, versements et régularisations (« Saisir le complément »).
- **F4** Export / import JSON (fusion ou remplacement), rappel de sauvegarde après 30 jours, suppression totale confirmée.
- Migration automatique de la base v1 (les anciens congés et mois enregistrés sont conservés).

Tests : `node --test tests/*.test.js` (moteur de calcul, validations, export). Le workflow CI les exécute avant le build.
Calculs indicatifs, pas un avis juridique.
