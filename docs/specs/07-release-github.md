# Spec — Publication de l'APK dans une Release GitHub (R1, Paie Assmat)

2026-11-28 · Bilel SAID · Copie du document d'origine [Spec — Publication de l'APK dans une Release GitHub](https://claude.ai/artifact/PgQUqQH5PwDq6dLah2kv9u) (révision 13), faite le 2026-11-28. Version de l'appli : 1.8.0 (inchangée). **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `R1` (ex. FR-R1-2).

## Résumé

- **Quoi :** à chaque version, la CI crée une Release GitHub avec l'APK signé attaché directement, et un lien fixe qui donne toujours la dernière version.
- **Pourquoi :** les artefacts des Actions ne se téléchargent pas sur téléphone sans connexion (HTTP 401) ; un fichier de Release, si (vérifié le 2026-11-28).
- **Approche :** un job `release` déclenché par l'étiquette `vX.Y.Z`, avec `gh release create`, la vérification de la version et la clé réelle obligatoire.
- **Effort :** S, environ une demi-journée, puis la première Release v1.8.0.
- **Risque principal :** l'APK déjà installé sur le téléphone peut avoir une autre signature. Il faudra alors sauvegarder, désinstaller, installer, puis importer, une seule fois.

Lien à utiliser sur le téléphone une fois livré : `https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk`

## Contexte, objectifs, non-objectifs, personas

Aujourd'hui, l'APK n'existe que comme **artefact des Actions**, dans un fichier `.zip`. Le 2026-11-28, on a vérifié qu'un artefact ne se télécharge pas sans connexion (HTTP 401), ni depuis l'appli mobile GitHub. Un fichier attaché à une **Release** d'un dépôt public, lui, se télécharge sans connexion (HTTP 206 sur un dépôt public témoin). Le dépôt `bilelsaid/paie-assmat` est public.

**Personas**

- **Parent employeur (sur téléphone) :** veut installer ou mettre à jour l'appli depuis le navigateur du téléphone, sans compte GitHub ni PC.
- **Mainteneur (Bilel) :** publie une version en une commande, après la fusion dans `main`.

**Objectifs**

- L'APK signé de chaque version se télécharge en **1 toucher**, sans connexion, depuis un lien fixe.
- Une version publiée en **1 commande** (pousser une étiquette `vX.Y.Z`), la CI fait le reste en moins de 5 minutes.

**Non-objectifs**

- Publier sur un store (Google Play, AppGallery) : c'est un autre chantier.
- Publier l'APK de débogage, ou un APK signé avec la clé jetable.
- Mettre à jour l'appli toute seule sur le téléphone : l'installation reste manuelle.
- iOS : le build iOS reste manuel et hors Release.

## Besoins classés

| # | Besoin | Priorité | Métrique de succès |
| --- | --- | --- | --- |
| B1 | Télécharger l'APK depuis le téléphone, sans connexion | P0 | Le lien fixe répond HTTP 200 sans authentification ; le fichier s'ouvre directement en `.apk`, sans zip |
| B2 | N'installer que l'APK signé avec la clé du projet | P0 | 100 % des APK publiés passent `apksigner verify` avec la clé réelle ; 0 APK de test publié |
| B3 | Publier une version simplement | P1 | 1 commande ; Release créée en moins de 5 minutes après l'étiquette |
| B4 | Savoir ce qu'on installe | P1 | Chaque Release affiche sa version, ses notes (section du README) et l'empreinte SHA-256 de l'APK |
| B5 | Ne rien casser dans la CI actuelle | P0 | Les pushes sans étiquette se comportent comme avant (tests, APK, artefacts) |

## Exigences fonctionnelles

**FR-1 Déclenchement par étiquette (B3, B5).** Le workflow `build-apk.yml` publie une Release uniquement quand on pousse une étiquette `v*` (ex. `v1.8.0`). Les autres pushes et le lancement manuel gardent le comportement actuel, sans Release.

- Given un push sur une branche sans étiquette, When la CI tourne, Then les jobs `test` et `build` tournent comme avant et aucune Release n'est créée.

**FR-2 Version cohérente (B2, B4).** Avant de publier, la CI vérifie que l'étiquette sans le `v` égale `APP_VERSION` (`platform.js`) et `versionName` (`build.gradle`). Sinon, elle échoue sans rien publier.

- Given l'étiquette `v1.9.0` sur un commit en 1.8.0, When la CI tourne, Then le job de publication échoue avec « étiquette v1.9.0 ≠ version 1.8.0 » et aucune Release n'existe.

**FR-3 Clé réelle obligatoire (B2).** La Release n'est créée que si l'APK release est signé avec la clé du projet (`SIGNING=real`) et passe `apksigner verify`. Avec la clé jetable, le job échoue.

**FR-4 Contenu de la Release (B1, B4).** La Release `vX.Y.Z` s'appelle « Paie Assmat X.Y.Z » et contient :

1. `paie-assmat.apk`, l'APK release signé, avec le libellé « Paie Assmat X.Y.Z (Android) » ;
2. `paie-assmat.apk.sha256`, son empreinte SHA-256 ;
3. en notes, la section `## Version X.Y.Z` du README, puis le mode d'installation en 3 lignes (sauvegarder, télécharger, installer).

**FR-5 Lien fixe (B1).** Le nom de fichier ne change pas d'une version à l'autre. Le lien `https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk` donne donc toujours la dernière version. La Release est marquée « Latest ».

- Given la Release v1.8.0 publiée, When j'ouvre le lien fixe sur le téléphone, sans être connecté, Then le téléchargement de `paie-assmat.apk` commence.

**FR-6 Pas d'écrasement (B2).** Si la Release `vX.Y.Z` existe déjà, la CI échoue sans la modifier. Pour corriger, on publie une nouvelle version.

**FR-7 Mode d'emploi (B1, B3).** Le README remplace la section « Obtenir l'APK sans rien installer » : lien fixe pour le téléphone, rappel d'exporter la sauvegarde avant de mettre à jour, et commande de publication pour le mainteneur.

**FR-8 Première Release (B1).** Après la fusion, on publie la v1.8.0 actuelle (commit `30a2158` ou suivant) en poussant l'étiquette `v1.8.0`.

## Exigences non fonctionnelles

| # | Exigence | Cible |
| --- | --- | --- |
| NFR-1 | Accès sans compte | Lien fixe : HTTP 200 (ou redirection vers 200) sans en-tête d'authentification |
| NFR-2 | Délai | Release disponible ≤ 5 min après le push de l'étiquette (build actuel : environ 1 min 15) |
| NFR-3 | Moindre privilège | `contents: write` seulement sur le job de publication ; les jobs `test` et `build` restent en lecture |
| NFR-4 | Intégrité | L'empreinte SHA-256 publiée égale celle du fichier téléchargé |
| NFR-5 | Limites GitHub | Moins de 1 000 fichiers par Release et moins de 2 Gio par fichier (APK ≈ 50 Ko) |
| NFR-6 | Non-régression | Les pushes sans étiquette produisent les mêmes jobs et artefacts qu'avant |

## Déroulé d'une publication

1. **Fusion dans `main`** avec safe-merge, comme aujourd'hui. Le README contient une section `## Version X.Y.Z`.
2. **Le mainteneur pousse l'étiquette** depuis son PC : `git tag vX.Y.Z` puis `git push origin vX.Y.Z`. L'étiquette doit être poussée par une personne, pas par la CI : un push fait avec le jeton automatique de GitHub (`GITHUB_TOKEN`) ne déclenche pas d'autre workflow.
3. **La CI** lance `test`, puis `build` (APK release signé, `apksigner verify`), puis le nouveau job `release`.
4. **Le job `release`** vérifie la version (FR-2) et la clé (FR-3), calcule l'empreinte, extrait les notes du README, puis crée la Release avec `gh release create --verify-tag` (FR-4, FR-6). À la moindre erreur, rien n'est publié.
5. **Sur le téléphone**, on exporte d'abord la sauvegarde, puis on ouvre le lien fixe et on installe `paie-assmat.apk`.

## Architecture et décisions techniques

Un job `release` est ajouté à `build-apk.yml`. Il tourne après `build`, uniquement sur les étiquettes `v*`, et récupère l'APK release par un artefact interne au run.

| Décision | Options | Choix | Compromis | À revoir si |
| --- | --- | --- | --- | --- |
| D1 Déclencheur | a) push d'étiquette `v*` ; b) chaque push sur `main` ; c) lancement manuel | **a** | Une action volontaire par version ; pas de Release pour chaque fusion technique | Les versions deviennent très fréquentes |
| D2 Outil de publication | a) `gh release create` (déjà présent sur les machines GitHub) ; b) action tierce (`softprops/action-gh-release`) | **a** | Aucune dépendance tierce dans un job qui a les droits d'écriture | — |
| D3 Nom du fichier | a) nom fixe `paie-assmat.apk` + libellé avec la version ; b) nom versionné | **a** | Lien « latest » stable à donner une fois pour toutes ; la version reste visible dans le libellé et le titre | On veut garder plusieurs APK par Release |
| D4 Passage de l'APK entre jobs | a) artefact interne `apk-release` (1 jour) ; b) tout dans le job `build` | **a** | Les droits d'écriture restent limités au job `release` (NFR-3) | — |
| D5 Notes de version | a) section du README ; b) `--generate-notes` | **a** | Notes en français, déjà écrites à chaque version | Le README cesse de suivre les versions |

**Esquisse du job (indicative)**

```yaml
  release:
    if: startsWith(github.ref, 'refs/tags/v')
    needs: build
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/download-artifact@v4
        with: { name: apk-release }
      - name: Vérifier la version, calculer l'empreinte, publier
        env: { GH_TOKEN: ${{ github.token }} }
        run: |
          V="${GITHUB_REF_NAME#v}"
          grep -q "APP_VERSION = '$V'" app/src/main/assets/platform.js
          grep -q "versionName \"$V\"" app/build.gradle
          mv app-release.apk paie-assmat.apk
          sha256sum paie-assmat.apk > paie-assmat.apk.sha256
          awk -v v="## Version $V" 'index($0,v)==1{f=1;print;next} /^## /{f=0} f' README.md > notes.md
          gh release create "$GITHUB_REF_NAME" --verify-tag --latest --title "Paie Assmat $V" \
            --notes-file notes.md "paie-assmat.apk#Paie Assmat $V (Android)" paie-assmat.apk.sha256
```

Le job `build` ajoute l'artefact interne `apk-release` (rétention 1 jour), seulement si `SIGNING=real`. Le job `release` ne trouve donc rien à publier avec la clé jetable, et échoue (FR-3).

## Sécurité : jeton, signature, secrets

- **Droits :** seul le job `release` a `contents: write`, et il ne voit pas les secrets de signature. La signature reste dans le job `build`, comme aujourd'hui.
- **Aucune dépendance tierce** dans le job qui écrit : on utilise `gh`, déjà présent sur les machines GitHub.
- **Pas d'APK de test public :** sans la clé réelle, il n'y a pas d'artefact `apk-release`, donc pas de Release (FR-3). Une personne qui installe l'APK publié peut ensuite mettre à jour avec la même clé.
- **Intégrité :** empreinte SHA-256 publiée à côté de l'APK (NFR-4).
- **Données personnelles :** aucune. La Release ne contient que l'APK et des notes de version.

## Tests et acceptation

| Exigences | Test |
| --- | --- |
| FR-1, FR-3, NFR-3, NFR-6 | Test unitaire `tests/release.test.js` sur `build-apk.yml` : déclencheur `tags: v*` ; job `release` avec `if` sur `refs/tags/v`, `needs: build`, `contents: write` seulement là ; artefact `apk-release` conditionné à `SIGNING == 'real'` ; jobs `test` et `build` inchangés |
| FR-2 | Test unitaire : le script de version accepte `v1.8.0` sur 1.8.0, refuse `v1.9.0` (exécuté en local sur des fichiers d'exemple) |
| FR-4, D5 | Test unitaire : l'extraction des notes renvoie exactement la section `## Version 1.8.0` du README |
| FR-4, FR-5, NFR-1, NFR-4 | Acceptation réelle après fusion : pousser `v1.8.0` ; vérifier la Release, le libellé, l'empreinte ; télécharger le lien fixe sans connexion (HTTP 200) et comparer le SHA-256 |
| FR-6 | Relancer le job sur `v1.8.0` : échec, Release inchangée |
| B1 | Sur le S23 Ultra : ouvrir le lien fixe dans Chrome sans être connecté, installer, voir la version 1.8.0 en bas de Réglages |
| NFR-6 | Push sans étiquette sur la branche : mêmes jobs et artefacts qu'avant, pas de job `release` |

**Défini comme fini :** les tests unitaires passent en CI ; la Release v1.8.0 existe avec `paie-assmat.apk` et son empreinte ; le lien fixe marche sans connexion sur le téléphone ; README à jour ; ligne R1 « Livré » dans `SPEC.md`.

## Feuille de route

Une livraison, environ une demi-journée. C'est un chantier de CI : la version de l'appli ne change pas, et il sera suivi comme chantier technique dans `SPEC.md`.

1. **Tests d'abord (S) :** `tests/release.test.js`, rouge sur le workflow actuel.
2. **Workflow (S) :** déclencheur sur étiquette, artefact `apk-release`, job `release`.
3. **README (S) :** lien fixe et mode d'emploi (FR-7).
4. **Fusion, puis première Release (S) :** pousser `v1.8.0` et faire l'acceptation réelle (FR-8).

## Risques, hypothèses, questions ouvertes

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| L'APK déjà installé sur le téléphone a une autre signature : la mise à jour est refusée | Moyenne × moyen | Exporter la sauvegarde, désinstaller, installer, importer (mode d'emploi FR-7) ; ensuite, toutes les versions publiées auront la même clé |
| Étiquette poussée sur un mauvais commit | Faible × moyen | Contrôle de version (FR-2) ; pas d'écrasement (FR-6) |
| Les secrets de signature disparaissent | Faible × fort | FR-3 bloque la publication ; la clé est à conserver hors de GitHub (déjà écrit dans le README 1.3.0) |

**Hypothèses**

- Le dépôt reste public. S'il devient privé, le téléchargement sans connexion ne marche plus.
- Les secrets `ANDROID_KEYSTORE_*` sont configurés. C'est le cas : l'artefact AppGallery est produit à chaque build.

**Questions ouvertes**

- [ ] Qui pousse l'étiquette : toi, à la main, ou safe-merge à la fin d'une fusion de version ? Seul un push fait avec tes identifiants déclenche la CI.
- [ ] Afficher un QR code du lien fixe dans le README ?

## Sources

Consultées le 2026-11-28.

- [GitHub Docs, Downloading workflow artifacts](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/downloading-workflow-artifacts) : accès en lecture requis ; artefacts conservés 90 jours par défaut.
- [GitHub Docs, About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) : jusqu'à 1 000 fichiers par Release, chaque fichier sous 2 Gio.
- [GitHub CLI, gh release create](https://cli.github.com/manual/gh_release_create) : `--verify-tag`, `--title`, `--notes-file`, libellé avec `#`.
- [GitHub Docs, GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token) : les événements créés avec ce jeton ne lancent pas de nouveau workflow.
- [GitHub Docs, Workflow syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions) : `on.push.tags` ; `contents: write` permet de créer une Release.
- Mesure du 2026-11-28, sans connexion : artefact du run 46134354120 → HTTP 401 ; fichier de Release d'un dépôt public témoin (`cli/cli`) → HTTP 206.
- Workflow actuel : `.github/workflows/build-apk.yml` (`main` 30a2158).
