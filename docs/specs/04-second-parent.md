# Spec — Second parent employeur (Paie Assmat)

2026-11-27 · Bilel SAID · Copie du document d'origine [Spec — Second parent employeur](https://claude.ai/artifact/XjY1s4pjNjJUCPsJmhy4WH) (révision 22), faite le 2026-11-27. Version de départ : 1.5.0. **La copie du dépôt est la référence pour l'implémentation.**

## Résumé

- **Quoi :** une étape « Second parent » dans l'assistant de premier lancement, juste après le premier parent, avec les mêmes champs. On peut la passer. On la retrouve dans Réglages.
- **Pourquoi :** aujourd'hui le profil ne connaît qu'un parent. Le foyer réel en a souvent deux, et selon justice.fr (à confirmer) chaque parent en résidence alternée peut toucher son propre CMG depuis le 1er décembre 2025.
- **Approche :** un champ `parent2` facultatif dans l'enregistrement `profile` existant, avec le même formulaire et les mêmes validations. Pas de nouveau magasin IndexedDB, `schemaVersion` reste 2.
- **Effort :** S, environ 1,5 jour avec les tests.
- **Risque principal :** une sauvegarde exportée avec `parent2` puis importée dans une version 1.5.0 perd ce champ à la prochaine modification du profil.

## Contexte, objectifs, non-objectifs

L'assistant de premier lancement (F0, v1.1.0) compte 3 étapes : parent employeur, enfant, contrat. Le profil est un seul enregistrement `profile` (clé `main`) : nom, prénom, naissance, adresse, code postal, ville, e-mail, téléphone, lien avec l'enfant, « les deux parents vivent avec l'enfant ». Le formulaire `parentForm()` sert à la fois à l'assistant et à Réglages.

**Personas**

- **Parent employeur (déclarant)** : saisit tout, déclare chaque mois sur Pajemploi. Utilisateur principal.
- **Second parent** : ne se sert pas forcément de l'appli, mais ses coordonnées servent au foyer (contact, séparation, résidence alternée).
- **Assistante maternelle** : ne voit que les récapitulatifs partagés.

**Objectifs**

- Saisir les coordonnées du second parent dans le même parcours, en moins de 90 secondes de plus.
- Ne rien changer pour un parent seul : une action suffit pour passer l'étape.

**Non-objectifs**

- Deux employeurs déclarants, ni répartition du salaire entre deux foyers en résidence alternée : c'est un autre chantier (contrats séparés).
- Synchronisation entre les téléphones des deux parents : l'export JSON reste le seul moyen.
- Faire apparaître le second parent sur les récapitulatifs PDF/image ou les messages partagés.

## Besoins classés

| # | Besoin | Priorité | Qui | Base | Métrique de succès |
| --- | --- | --- | --- | --- | --- |
| B1 | Saisir le second parent juste après le premier, avec les mêmes champs | P0 | Parent employeur | Demande explicite | 100 % des champs de `parentForm` disponibles pour le parent 2 |
| B2 | Passer l'étape quand il n'y a pas de second parent | P0 | Parent seul | Hypothèse | 1 action, aucun champ obligatoire affiché en erreur |
| B3 | Modifier ou supprimer le second parent plus tard | P0 | Parent employeur | Parité avec le parent 1 | Disponible dans Réglages, enregistré en moins de 1 s |
| B4 | Garder les données existantes et les sauvegardes | P0 | Tous | Contrat de F4 | 0 perte à la mise à jour ; un export 1.5.0 s'importe tel quel |
| B5 | Ne pas recopier l'adresse quand les parents vivent ensemble | P1 | Couple | Hypothèse | Bouton « Même adresse », 1 action |
| B6 | Ne pas exposer le second parent dans ce qui est partagé | P0 | Second parent | RGPD, minimisation | 0 donnée du parent 2 dans messages, PDF et images |

## Exigences fonctionnelles

**FR-1 Étape dédiée (B1).** L'assistant passe à 4 étapes : 1 Ton profil (parent employeur), 2 Second parent, 3 L'enfant gardé, 4 Le contrat. La barre de progression et le titre « Étape n sur 4 » suivent.

- Given l'étape 1 valide, When je touche Suivant, Then l'étape 2 « Second parent » s'affiche.

**FR-2 Mêmes champs (B1).** L'étape 2 affiche les champs du parent 1 : nom, prénom, date de naissance, adresse, code postal, ville, e-mail, téléphone, lien avec l'enfant. La question « Les deux parents vivent avec l'enfant » n'y figure pas : elle concerne le foyer et reste sur le parent 1.

**FR-3 Mêmes validations (B1).** Les règles de `validateProfile` s'appliquent telles quelles : e-mail, téléphone français, code postal à 5 chiffres, naissance dans le passé.

- Given un code postal « 7500 », When je touche Suivant, Then « Code postal à 5 chiffres » s'affiche sous le champ et le focus y va.

**FR-4 Étape facultative (B2).** Un bouton « Pas de second parent » passe à l'étape 3 sans rien enregistrer. Nom et prénom ne deviennent obligatoires que si au moins un champ est rempli.

- Given tous les champs vides, When je touche Suivant ou « Pas de second parent », Then l'étape 3 s'affiche sans erreur.
- Given seul l'e-mail rempli, When je touche Suivant, Then « Nom obligatoire » et « Prénom obligatoire » s'affichent.

**FR-5 Même adresse (B5).** Un bouton « Même adresse que le parent 1 » recopie adresse, code postal et ville. Il n'apparaît que si le parent 1 a une adresse.

**FR-6 Lien avec l'enfant (B1).** Le lien du parent 2 est proposé à l'opposé du parent 1 (père si mère, et inversement) mais reste modifiable. Aucune règle n'impose deux liens différents.

**FR-7 Retour sans perte (B1).** Retour depuis les étapes 2, 3 ou 4 conserve ce qui a été saisi dans chaque étape.

**FR-8 Réglages (B3).** Réglages affiche une section « Second parent » sous « Profil du parent », avec Enregistrer et « Retirer le second parent » (confirmation demandée). Sans second parent, la section propose le formulaire vide.

- Given un second parent enregistré, When je touche Retirer puis confirme, Then `profile.parent2` est supprimé et la section revient vide.

**FR-9 Pas d'écrasement croisé (B4).** Enregistrer le parent 1 garde le parent 2, et inversement.

- Given les deux parents enregistrés, When je modifie le téléphone du parent 1 et enregistre, Then `profile.parent2` est inchangé.

**FR-10 Sauvegarde (B4).** L'export JSON inclut `parent2` dans `data.profile`. L'import d'un fichier sans `parent2` (1.1.0 à 1.5.0) réussit et n'en crée pas.

**FR-11 Confidentialité du partage (B6).** Aucun champ du parent 2 n'apparaît dans le message partagé, le récapitulatif PDF ou l'image.

**FR-12 Ne redemander que ce qui manque, étape par étape (B4, NFR-8).** Au démarrage, l'appli vérifie chaque bloc de données séparément. L'assistant n'affiche que les étapes dont les données manquent ou n'ont pas pu être reprises, pré-remplies avec ce qui reste. Le compteur devient « Étape n sur m », où m est le nombre d'étapes affichées.

| Étape ou donnée | Magasin | Considérée comme présente quand | Si elle manque |
| --- | --- | --- | --- |
| 1 Parent employeur | `profile` | nom et prénom valides | Étape 1 affichée |
| 2 Second parent | `profile.parent2` | Jamais redemandée seule : affichée seulement quand l'étape 1 l'est aussi | Ajout depuis Réglages |
| 3 Enfant | `children` | nom, prénom, naissance valides | Étape 3 affichée |
| 4 Contrat | `contracts` | début, taux, indemnité valides | Étape 4 affichée |
| Options et nom de l'assistante | `settings`, `profile.nannyName` | valeur enregistrée | Valeur par défaut, aucune question |
| Jours, mois, paiements, congés | `days`, `months`, `payments`, `leave_years` | — | Jamais redemandés ; l'écran de restauration propose d'importer une sauvegarde |

Un champ nouveau et facultatif apporté par une mise à jour, comme `parent2`, ne déclenche jamais l'assistant : il s'ajoute dans Réglages.

- Given un profil 1.5.0 complet, When la 1.6.0 démarre, Then l'écran Mois s'affiche sans assistant.
- Given le contrat effacé mais le parent et l'enfant présents, When l'appli démarre, Then seule l'étape « Le contrat » s'affiche (Étape 1 sur 1) et le reste est inchangé.
- Given toutes les données perdues et une date de dernière sauvegarde connue, When l'appli démarre, Then l'écran de restauration s'affiche d'abord ; l'assistant complet (4 étapes) ne vient que si l'utilisateur l'ignore.
- Given une mise à jour incompatible qui ne reprend qu'une partie des champs, When l'appli démarre, Then seules les étapes touchées s'affichent, pré-remplies avec ce qui a été repris.

## Exigences non fonctionnelles

| # | Exigence | Cible |
| --- | --- | --- |
| NFR-1 | Aucune requête réseau ajoutée (N2 de la spec multiplateforme) | 0 requête |
| NFR-2 | Passage d'une étape à l'autre | < 100 ms sur S23 Ultra et PC |
| NFR-3 | Accessibilité du nouveau formulaire | WCAG 2.2 AA : chaque champ a son `label`, erreurs liées au champ, navigation clavier complète, cibles ≥ 44 px |
| NFR-4 | Identifiants DOM uniques quand les deux formulaires sont sur le même écran (Réglages) | 0 doublon d'`id` |
| NFR-5 | Compatibilité des sauvegardes | `schemaVersion` reste 2 ; 100 % des fixtures d'export existantes s'importent |
| NFR-6 | Même comportement sur les trois cibles | Web PWA, Android WebView, iOS Capacitor, sans code spécifique à une plateforme |
| NFR-7 | Poids ajouté | < 3 Ko non minifiés dans `app.js` et `engine.js`. **Écart accepté le 2026-11-27 (Bilel) :** 4,4 Ko ajoutés en 1.6.0 (app.js 3,4 Ko, engine.js 1,0 Ko) ; le budget global NFR-X-2 (< 110 Ko) reste tenu (106,6 Ko). |

**NFR-8 Ne jamais redemander une donnée enregistrée (règle générale, toutes versions).** Une donnée déjà sauvegardée n'est redemandée que dans trois cas :

1. l'utilisateur choisit lui-même de la modifier (Réglages) ;
2. les données locales sont perdues (et aucune sauvegarde n'est importée) ;
3. une mise à jour change le modèle de données de façon incompatible et ne peut pas reprendre l'ancien.

Cible : 0 écran de saisie affiché au démarrage après une mise à jour compatible. La règle vaut pour chaque étape et chaque donnée, détaillées dans FR-12. Toute future évolution du modèle doit d'abord migrer les données existantes ; ne redemander que les champs qu'elle n'a pas pu reprendre.

## Données et interfaces

Le second parent est un objet facultatif `parent2` dans l'enregistrement `profile` existant. Son absence veut dire « pas de second parent ».

```json
{
  "id": "main",
  "nom": "Martin", "prenom": "Claire", "lien": "mere", "vivents": "oui",
  "adresse": "…", "codePostal": "75011", "ville": "Paris",
  "email": "…", "telephone": "…", "naissance": "…", "nannyName": "…",
  "parent2": {
    "nom": "Martin", "prenom": "Paul", "lien": "pere",
    "naissance": "", "adresse": "…", "codePostal": "75011", "ville": "Paris",
    "email": "", "telephone": ""
  }
}
```

- **Migration :** aucune. Version IndexedDB 2 et `schemaVersion` 2 inchangées. Un profil sans `parent2` reste valide.
- **Export / import :** `parseExport` copie déjà `data.profile` tel quel, donc `parent2` passe sans changement. En mode fusion, le profil local est gardé s'il existe (comportement actuel, inchangé).
- **Suppression totale :** déjà couverte, `profile` est vidé en entier.

**Écrans touchés**

| Écran | Changement |
| --- | --- |
| Assistant (`onboarding()`) | 4 étapes ; étape 2 = formulaire parent 2 + « Pas de second parent » + « Même adresse que le parent 1 » |
| Réglages (`sReglages()`) | Nouvelle section « Second parent » : Enregistrer, Retirer le second parent |
| Mois, À saisir, Année, récapitulatifs | Aucun |

## Architecture et décisions techniques

On réutilise le formulaire et la validation du parent 1, paramétrés par un préfixe d'identifiant. Le moteur et la base ne changent pas de structure.

| Décision | Options | Choix | Compromis | À revoir si |
| --- | --- | --- | --- | --- |
| D1 Stockage | a) `profile.parent2` ; b) nouveau magasin `parents` ; c) tableau `profile.parents[]` | **a** | Pas de migration ni de nouvelle version de schéma ; limité à 2 parents | On gère deux employeurs ou plus d'un foyer |
| D2 Formulaire | a) `parentForm(p, {prefix, withNanny, withVivent})` ; b) copier le formulaire | **a** | Un seul endroit à maintenir ; signature un peu plus riche | — |
| D3 Identifiants | Préfixe `p-` pour le parent 1, `q-` pour le parent 2 | **`q-`** | Pas de doublon d'`id` dans Réglages (NFR-4) | — |
| D4 Validation | a) `validateProfile` + règle « vide = absent » dans `validateParent2` ; b) champs obligatoires toujours | **a** | Le parent seul n'est jamais bloqué (FR-4) | — |
| D5 Place de l'étape | a) étape 2 sur 4 ; b) bloc repliable dans l'étape 1 | **a** | Une étape de plus, mais c'est ce que demande le besoin et l'écran reste court sur téléphone | Les tests montrent un abandon à l'étape 2 |

**Points d'implémentation**

1. `engine.js` : ajouter `validateParent2(p, today)` qui renvoie `{}` si tous les champs sont vides, sinon `validateProfile` sans la règle `vivents`. L'exporter dans `Engine`.
2. `app.js` : `parentForm` et `readParent` prennent un préfixe ; `readParent2()` renvoie `null` si tout est vide.
3. `onboarding()` : `titles` passe à 4 entrées, `step` va de 0 à 3, `keep()` et `next()` gèrent l'étape 1 (parent 2). `saveProfileData` reçoit `Object.assign({}, dp, { parent2: dq || undefined })`.
4. `sReglages()` : nouvelle section ; `saveP('p')` fusionne `P.parent2` ; `saveP('q')` remplace seulement `parent2`.
5. `recap.js` et le message partagé : ne rien lire de `parent2` (garde-fou testé, FR-11).

**Point 6, démarrage (FR-12, NFR-8).** Aujourd'hui `init` lance `onboarding()` dès que le contrat manque (`if (!C)`), et l'assistant repart toujours de l'étape 1. Il faut le remplacer par `missingSteps(P, CH, C)`, qui renvoie la liste des étapes à afficher (vide = écran Mois). `onboarding(steps)` ne parcourt alors que ces étapes. La fonction est pure et va dans `engine.js` pour être testée en unitaire.

## Sécurité, confidentialité, RGPD

On ajoute les données d'un tiers, le second parent. Elles restent sur l'appareil, au même niveau de protection que celles du parent 1.

- **Usage domestique :** comme le reste du profil, le traitement reste personnel, sans serveur ni compte. Il entre donc dans l'exemption domestique du RGPD (art. 2.2.c).
- **Minimisation :** tous les champs du parent 2 sont facultatifs. On ne déclare rien sur Pajemploi à son nom.
- **Exposition :** il n'est pas dans les messages partagés ni les récapitulatifs (FR-11). En revanche il figure dans l'export JSON, qui sort de l'appareil sur demande. La page Confidentialité doit le dire en une phrase.
- **Effacement :** « Retirer le second parent » (FR-8) et « Tout supprimer » couvrent le droit à l'effacement.
- **Menaces (STRIDE court) :** fuite d'information par l'export ou le partage. Parade : FR-11 et un test qui cherche les valeurs du parent 2 dans les sorties. Pas de nouvelle surface réseau, la CSP `default-src 'self'` reste inchangée.

## Tests et acceptation

Les tests unitaires tournent avec `node --test tests/*.test.js`, et les e2e Playwright suivent le modèle de `tests/e2e/f6.e2e.js`. La CI les exécute avant le build.

| Besoin | Exigences | Élément de conception | Test |
| --- | --- | --- | --- |
| B1 | FR-1, FR-2, FR-3, FR-6, FR-7 | D2, D3, D5 | e2e `parent2.e2e.js` : parcours en 4 étapes, Retour sans perte, erreurs affichées |
| B2 | FR-4 | D4 | unitaire `validateParent2` (vide, partiel, complet) ; e2e « Pas de second parent » |
| B3 | FR-8, FR-9 | D1, D3 | e2e Réglages : modifier, retirer, enregistrer le parent 1 sans perdre le parent 2 |
| B4 | FR-10, FR-12, NFR-5 | D1 | unitaire `parseExport` sur fixtures 1.1.0 et 1.5.0 ; aller-retour export/import avec `parent2` ; e2e profil existant non renvoyé dans l'assistant |
| B5 | FR-5 | D2 | e2e « Même adresse » |
| B6 | FR-11 | point 5 | unitaire `recap.test.js` : les valeurs du parent 2 absentes du PDF, du PNG et du message |
| — | NFR-3, NFR-4 | D3 | e2e : aucun `id` en double, navigation au clavier |

Test ajouté pour FR-12 et NFR-8 : unitaire `missingSteps` sur 6 cas (tout présent, profil 1.5.0 sans `parent2`, enfant manquant, contrat manquant, tout manquant, reprise partielle). Plus un e2e : contrat effacé → seule l'étape « Le contrat » s'affiche, « Étape 1 sur 1 ».

**Défini comme fini :** tous ces tests passent en CI ; `regression.e2e.js` et les cas chiffrés de la spec F0-F12 restent verts ; vérification manuelle sur PC (Chrome) et sur le S23 Ultra ; README et `docs/specs` mis à jour ; version 1.6.0.

## Feuille de route

Une seule livraison, la 1.6.0, d'environ 1,5 jour. Chaque étape peut être commitée seule.

1. **Moteur (S, 0,25 j)** : `validateParent2` et ses tests unitaires, plus les fixtures d'export avec et sans `parent2`.
2. **Formulaire paramétré (S, 0,25 j)** : `parentForm` et `readParent` avec préfixe, sans changement visible. `regression.e2e.js` doit rester vert. Dépend de 1.
3. **Assistant en 4 étapes (S, 0,5 j)** : FR-1 à FR-7, avec l'e2e. Dépend de 2.
4. **Réglages (S, 0,25 j)** : FR-8 et FR-9, avec l'e2e. Dépend de 2, en parallèle de 3.
5. **Garde-fous et doc (S, 0,25 j)** : test FR-11, phrase dans Confidentialité, README, spec F0, numéro de version.

## Risques, hypothèses, questions ouvertes

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| Une version ≤ 1.5.0 qui modifie le profil après import efface `parent2` | Moyenne × faible | Mettre à jour les deux téléphones ensemble ; le signaler dans le README |
| Enregistrer le parent 1 écrase `parent2` (régression FR-9) | Moyenne × moyen | Fusion explicite dans `saveP`, test e2e dédié |
| Une étape de plus allonge le premier lancement | Faible × faible | Bouton « Pas de second parent », tous champs facultatifs |
| Le second parent est pris pour un co-déclarant Pajemploi | Faible × moyen | Phrase d'aide sur l'étape : « Pour information. La déclaration reste faite par le parent employeur. » |

**Hypothèses**

- Un seul parent déclare et paie, ce que le code fait déjà. Le second parent est enregistré pour information.
- La question « Les deux parents vivent avec l'enfant » reste rattachée au parent 1.

**Questions ouvertes**

- [ ] Décidé : pas de proposition après la mise à jour. L'étape ne revient que si les données locales sont perdues ou si une mise à jour rend le modèle de données incompatible avec l'ancien (voir FR-12).
- [ ] Ajouter une option « Autre / parent » au lien avec l'enfant, en plus de père et mère ? Décision : Bilel.
- [ ] La résidence alternée avec deux employeurs, chacun son CMG depuis le 1er décembre 2025 selon justice.fr, mérite-t-elle sa propre spec ? Elle demanderait deux contrats et une répartition des heures. À vérifier auprès de la CAF.

## Sources

- Code du dépôt `paie-assmat` (branche `main`, v1.5.0) : `app/src/main/assets/app.js` (`parentForm`, `onboarding`, `sReglages`), `engine.js` (`validateProfile`, `parseExport`), `db.js`.
- `docs/specs/01-evolutions-F0-F12.md`, F0 et modèle de données ; `docs/specs/02-multiplateforme.md`, N2 et CSP.
- [CMG emploi direct, résidence alternée : justice.fr](https://www.justice.fr/fiche/complement-libre-choix-mode-garde-cmg-emploi-direct). Vu via un résultat de recherche, page non ouverte : à confirmer.
- [CMG emploi direct : service-public.gouv.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F39152?lang=fr). Vu via un résultat de recherche, page non ouverte.
- RGPD, art. 2.2.c (exemption domestique) : règlement (UE) 2016/679, cité de mémoire.
