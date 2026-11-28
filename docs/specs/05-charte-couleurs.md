# Spec — Charte de couleurs « bleu nuit et pastels chauds » (Paie Assmat)

2026-11-28 · Bilel SAID · Copie du document d'origine [Spec — Charte de couleurs](https://claude.ai/artifact/1wXQoWY3Bf1TMk3C3Aqzvr) (révision 13), faite le 2026-11-28. Version de départ : 1.6.0. Étude source : [Étude — Couleurs et charte graphique](https://claude.ai/artifact/R39CCQYEqAE6bfpfZAkpTp). **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `C1` (ex. FR-C1-4).

## Résumé

- **Quoi :** une nouvelle charte de couleurs « bleu nuit et pastels chauds », en mode clair et en mode sombre, pour le web, Android et iOS.
- **Pourquoi :** l'appli est lisible mais froide, et 3 éléments (bordures, cases du calendrier) sont trop pâles. En mode sombre, le bouton « validé » (3,5:1) et le contour de focus (2,9:1) sont aussi sous les seuils.
- **Approche :** changer seulement les valeurs des variables CSS existantes, en gardant le bleu nuit pour les montants et les actions. Un test automatique vérifie chaque contraste.
- **Effort :** S, environ 1 jour, plus un test auprès de 5 à 8 parents.
- **Risque principal :** une appli perçue comme moins sérieuse. Parade : rien ne change sur les montants et les boutons.

## Contexte, objectifs, non-objectifs, personas

L'[étude couleurs du 2026-11-28](https://claude.ai/artifact/R39CCQYEqAE6bfpfZAkpTp) conclut qu'il faut garder le bleu nuit pour tout ce qui touche aux montants et réchauffer le reste avec des pastels doux. Elle relève aussi 3 éléments trop pâles (contraste 1,3 à 1,5:1 au lieu de 3:1). La palette est entièrement portée par des variables CSS dans `style.css`, en mode clair et en mode sombre.

**Personas**

- **Parent employeur :** saisit les jours et lit les montants plusieurs fois par mois, surtout sur téléphone. Il a besoin d'avoir confiance dans les chiffres.
- **Assistante maternelle :** voit seulement les récapitulatifs partagés (PDF, image).

**Objectifs**

- Une appli plus chaleureuse, dans l'univers de la petite enfance, sans perdre le sérieux.
- **0** paire de couleurs sous les seuils WCAG 2.2 AA, en mode clair comme en mode sombre.
- Une identité identique sur le web, Android et iOS.

**Non-objectifs**

- Changer la disposition, les textes, la typographie ou le logo (hors couleurs de l'icône).
- Mettre de la couleur dans les récapitulatifs PDF et image : ils restent en niveaux de gris, pour l'impression. C'est un écart assumé avec l'étude (DR-5), à revoir si les assistantes maternelles le demandent.
- Ajouter un choix de thème ou des couleurs personnalisables.

## Besoins classés

| # | Besoin | Priorité | Base | Métrique de succès |
| --- | --- | --- | --- | --- |
| B1 | Garder la confiance dans les montants | P0 | Étude, DR-1 | Montants, boutons d'action et barre restent en bleu nuit ; test parents : au moins 5 sur 8 font autant ou plus confiance à la nouvelle palette |
| B2 | Une ambiance plus chaleureuse, « petite enfance » | P1 | Étude, DR-2 | Test parents : au moins 5 sur 8 trouvent la nouvelle palette plus chaleureuse |
| B3 | Tout lire facilement, en clair comme en sombre | P0 | WCAG 2.2 AA, LR-1 et LR-2 | 0 paire sous 4,5:1 (texte) ou 3:1 (bordures, cases, focus) |
| B4 | Ne jamais dépendre de la couleur seule | P0 | WCAG 1.4.1, LR-3 | Chaque état du calendrier a un libellé, un motif ou une position |
| B5 | La même identité partout | P2 | DR-5 | Icône Android, couleurs du manifeste web et de la barre identiques à la palette |
| B6 | Ne pas dégrader l'existant | P0 | Non-régression | Tous les tests actuels passent ; poids sous 110 Ko (TR1) |

## Exigences fonctionnelles

**FR-1 Palette claire (B1, B2, B3).** Les variables CSS du mode clair prennent les valeurs du tableau « Palette de référence » (fond crème, bleu nuit inchangé, calendrier en pastels).

- Given l'appli en mode clair, When j'ouvre l'écran Mois, Then le fond de page est `#FFF8F1` et le bouton « Enregistrer le mois » est `#1F3864` avec texte blanc.

**FR-2 Palette sombre (B3).** Les variables du mode sombre prennent les valeurs du même tableau. Elles s'appliquent dans les deux cas existants : préférence système `prefers-color-scheme: dark`, et `data-theme="dark"`.

- Given le système en thème sombre, When j'ouvre l'appli, Then le bouton « validé » (`--go`) est `#347A4E` avec texte blanc (5,2:1).

**FR-3 Une seule source pour chaque couleur (B3, B6).** Les couleurs écrites en dur dans `style.css` (erreur `#B3261E`, `#C0392B`, `#FF8A80`) deviennent des variables (`--err`, `--err-ink`). Hors `:root`, aucune autre valeur de couleur n'est écrite en dur.

- Given `style.css`, When je cherche une couleur hexadécimale hors des blocs `:root`, Then je n'en trouve aucune, sauf le style d'impression.

**FR-4 Calendrier sans dépendre de la couleur (B4).** Les libellés existants restent dans les cases (CP, férié, abs, CPO). Les cases ont un contour `--line` d'au moins 3:1. La case CP garde sa bordure : `border-color: transparent` est supprimé.

- Given un jour en CP, When je regarde la case, Then je lis « CP » et la case a un contour visible (3,6:1 sur blanc).
- Given la légende du calendrier, When je la regarde, Then chaque pastille a un contour d'au moins 3:1.

**FR-5 Absence en sable (B2).** Le fond des jours d'absence passe du gris (`#E3E6EC`) au sable (`#ECE6DE`). Le texte barré et le libellé « abs » restent.

**FR-6 Accent chaleureux (B2).** Une nouvelle variable `--warm` (pêche) colore uniquement des éléments décoratifs ou des badges avec texte foncé. Elle ne sert jamais aux montants ni aux boutons d'action.

**FR-7 Identité sur les plateformes (B5).** `theme-color` (`index.html`), `background_color` et `theme_color` (`manifest.webmanifest`) et les couleurs de `ic_launcher.xml` suivent la palette : bleu nuit `#1F3864` et pastels du calendrier, fond `#FFF8F1`.

- Given le manifeste, When je lis `background_color`, Then sa valeur est `#FFF8F1`.

**FR-8 Focus visible (B3).** Le contour de focus du clavier utilise `--focus`, d'au moins 3:1 avec le fond dans les deux modes. Aujourd'hui, il utilise `--accent`, qui n'atteint pas ce seuil sur le fond sombre.

## Exigences non fonctionnelles

| # | Exigence | Cible |
| --- | --- | --- |
| NFR-1 | Contraste du texte (WCAG 2.2 §1.4.3) | ≥ 4,5:1 pour toutes les paires texte/fond du tableau, dans les deux modes |
| NFR-2 | Contraste des éléments d'interface (§1.4.11) | ≥ 3:1 pour bordures, cases, pastilles de légende et focus, contre la couleur voisine |
| NFR-3 | Couleur jamais seule (§1.4.1) | 100 % des états du calendrier ont un libellé ou une position |
| NFR-4 | Poids | Budget global TR1 tenu (< 110 Ko ; 106,0 Ko aujourd'hui) ; la charte n'ajoute pas plus de 1 Ko |
| NFR-5 | Compatibilité | Rendu identique dans Chrome, Edge et Firefox sur PC, la WebView Android et WKWebView iOS : variables CSS seulement, pas de fonction de couleur récente (`color-mix`, `oklch`) |
| NFR-6 | Aucun impact sur les données | 0 changement dans IndexedDB, la sauvegarde JSON et les calculs |
| NFR-7 | Vérifiable automatiquement | Un test unitaire lit `style.css` et échoue si une paire du tableau passe sous son seuil |

## Palette de référence

Toutes les valeurs sont mesurées avec la formule de luminance relative WCAG. La colonne « Paire contrôlée » est celle que vérifie le test NFR-7. 0 échec dans les deux modes.

| Variable | Rôle | Clair (actuel → nouveau) | Sombre (actuel → nouveau) | Paire contrôlée : clair / sombre |
| --- | --- | --- | --- | --- |
| `--bg` | Fond de page | `#F3F5F9` → **`#FFF8F1`** | `#0F1626` inchangé | texte 15,2 / 15,3 |
| `--surface` | Cartes | `#FFFFFF` inchangé | `#172036` inchangé | texte 16,0 / 13,7 |
| `--ink` | Texte, montants | `#14213D` inchangé | `#E8ECF5` inchangé | — |
| `--muted` | Texte secondaire | `#5B6580` → **`#545E78`** | `#9AA6C0` → **`#A3AEC6`** | sur carte 6,5 / 7,3 ; sur fond 6,1 / 8,1 |
| `--line` | Bordures, cases, légende | `#D9DFEA` → **`#7E879D`** | `#2A3654` → **`#6E7A99`** | sur carte 3,6 / 3,8 ; sur fond 3,4 / 4,2 |
| `--accent` | Boutons, barre, icône | `#1F3864` inchangé | `#3C5FA8` inchangé | texte blanc 11,6 / 6,2 |
| `--focus` | Liens, contour de focus | `#2F6FDB` → **`#2B57B8`** | `#7FA8FF` → **`#8DB1FF`** | sur carte 6,7 / 7,6 ; sur fond 6,3 / 8,5 |
| `--go` | Validé, déclaré, réglé | `#3F7A38` → **`#2E6B47`** | `#4E9A46` → **`#347A4E`** | texte blanc 6,3 / 5,2 (était 3,5 en sombre) |
| `--cp` / `--on-cp` | Jour CP | `#FFE45C` → **`#FFE07A`** / texte `#14213D` | `#E6CC3A` → **`#E8CF6A`** / `#1B1700` | texte 12,3 / 11,6 |
| `--hol` / `--on-hol` | Jour férié | `#FFC000` → **`#FFC48A`** / texte `#14213D` | `#E0A800` → **`#E9A877`** / `#1B1400` | texte 10,3 / 9,0 |
| `--sat` | Samedi | `#BDD7EE` → **`#CFE5FA`** | `#2B4764` → **`#2C4A6B`** | texte 12,4 / 7,7 |
| `--sun` | Dimanche | `#F4B6B6` → **`#F8D2DA`** | `#6A3441` → **`#6B3A4A`** | texte 11,6 / 7,6 |
| `--abs` | Absence | `#E3E6EC` → **`#ECE6DE`** sable | `#2A3350` → **`#3A3530`** | texte secondaire 5,2 / 5,4 |
| `--total` | Ligne de total | `#E4EAF6` → **`#F3E9DD`** | `#22305A` → **`#2A2F45`** | texte 13,3 / 11,2 |
| `--warm` (nouvelle) | Badges, décor | **`#FFD3BD`** pêche | **`#7A4A38`** | texte 11,6 / 6,2 |
| `--err` (nouvelle) | Erreurs, suppression | **`#B3261E`** (déjà utilisé en dur) | **`#FF8A80`** (déjà utilisé en dur) | sur carte 6,5 / 7,1 |

**Plateformes (FR-7) :** `theme-color` et `theme_color` = `#1F3864` (inchangé) ; `background_color` = `#FFF8F1`. Dans `ic_launcher.xml`, les carrés pastel prennent `--cp`, `--sat`, `--sun`, `--hol` et `--abs` en clair, et la bande verte `#548235` devient `#2E6B47`.

## Architecture et décisions techniques

Tout passe par les variables CSS existantes : aucun nouveau fichier ni outil, et aucune ligne de JavaScript, sauf la légende du calendrier.

| Décision | Options | Choix | Compromis | À revoir si |
| --- | --- | --- | --- | --- |
| D1 Porteur de la palette | a) variables CSS existantes ; b) fichier de jetons JSON généré ; c) framework CSS | **a** | Pas d'outillage ; le test NFR-7 lit `style.css` directement | Plus de 2 thèmes, ou les couleurs partagées avec le PDF |
| D2 Mode sombre | a) le définir maintenant ; b) le garder tel quel | **a** | Un peu plus de travail ; corrige 2 défauts existants (bouton validé 3,5:1, focus 2,9:1) | — |
| D3 Duplication `prefers-color-scheme` / `data-theme="dark"` | a) garder les deux blocs ; b) factoriser | **a** | Deux blocs à tenir à jour ; le test NFR-7 vérifie qu'ils sont identiques | Le CSS dépasse le budget de poids |
| D4 Récapitulatifs PDF et image | a) niveaux de gris ; b) couleurs de la charte | **a** | Écart avec l'étude (DR-5) ; garde l'impression et le code PDF intacts | Les assistantes maternelles le demandent |
| D5 Test des contrastes | a) test unitaire Node qui lit `style.css` ; b) axe-core en e2e | **a** | Rapide et en CI ; ne voit pas les combinaisons créées par le JS | Une nouvelle couleur apparaît hors variables |

**Points d'implémentation**

1. `style.css` : nouvelles valeurs dans les 3 blocs `:root`, ajout de `--warm`, `--err`, `--err-ink`, remplacement des couleurs en dur des lignes `.err`, `.badge.bad`, `.alert.bad`, `.meter i.bad` et `.danger`.
2. `.day.cp` : retirer `border-color: transparent` (FR-4). `:focus-visible` : `outline-color: var(--focus)` (FR-8).
3. `app.js` : rien à changer pour la légende, qui utilise déjà les variables ; sa bordure suit `--line`.
4. `index.html`, `manifest.webmanifest`, `ic_launcher.xml` : valeurs de FR-7.
5. `tests/palette.test.js` : parse les 3 blocs `:root`, calcule chaque paire du tableau et vérifie que les blocs sombres sont identiques (NFR-7).

## Sécurité, vie privée, conformité

La charte ne touche ni aux données, ni au réseau, ni aux permissions. Il n'y a donc rien à changer côté sécurité et RGPD : la CSP `default-src 'self'` reste inchangée, et aucune police ni ressource externe n'est ajoutée.

**Accessibilité :** l'étude a conclu qu'aucune obligation légale ne s'applique (RGAA hors champ, European Accessibility Act hors champ et exemption des micro-entreprises). WCAG 2.2 AA est retenu comme référence de qualité (NFR-1 à NFR-3).

## Tests et acceptation

| Besoin | Exigences | Test |
| --- | --- | --- |
| B3 | FR-1, FR-2, NFR-1, NFR-2, NFR-7 | `tests/palette.test.js` : chaque paire du tableau ≥ son seuil, en clair et en sombre ; les blocs `prefers-color-scheme` et `data-theme="dark"` sont identiques |
| B3, B6 | FR-3 | `palette.test.js` : aucune couleur hexadécimale hors `:root` et hors `@media print` |
| B4 | FR-4, NFR-3 | e2e : un jour CP affiche « CP » et a un contour calculé ≥ 3:1 ; un jour férié affiche « férié » |
| B3 | FR-8 | e2e : focus clavier sur un bouton, couleur du contour = `--focus`, en clair et en sombre (émulation `prefers-color-scheme`) |
| B2 | FR-5, FR-6 | e2e : fond d'un jour d'absence = `#ECE6DE` ; texte barré conservé |
| B5 | FR-7 | Test unitaire : valeurs du manifeste et de `theme-color` ; vérification visuelle de l'icône |
| B6 | NFR-4, NFR-6 | Suite existante inchangée (unitaires, e2e regression, phase1, phase23, f6, f10, parent2) ; TR1 < 110 Ko |
| B1, B2 | Succès métier | Test de préférence auprès de 5 à 8 parents : captures avant / après de l'écran Mois, en clair |

**Défini comme fini :** les tests ci-dessus passent en local et en CI ; captures avant / après de l'écran Mois, de Paiements et de Réglages en clair et en sombre ; vérification avec un simulateur de daltonisme sur le calendrier ; ligne de la charte « Livré » dans `SPEC.md` ; version 1.7.0.

## Feuille de route

Une seule livraison, la 1.7.0, d'environ 1 jour. Chaque étape peut être commitée seule.

1. **Test de palette d'abord (S, 0,25 j) :** `tests/palette.test.js` avec le tableau de référence. Il est rouge sur l'actuel (bordures, vert sombre, focus sombre).
2. **Variables CSS (S, 0,25 j) :** FR-1 à FR-6 et FR-8 ; le test passe au vert. Dépend de 1.
3. **Plateformes (S, 0,1 j) :** FR-7 (manifeste, `theme-color`, icône Android).
4. **Vérifications (S, 0,25 j) :** e2e, captures avant / après, simulateur de daltonisme, suite complète.
5. **Test parents (hors code, 1 à 2 semaines calendaires) :** il peut se faire avant la fusion sur les captures, ou après, sur l'APK de test.

## Risques, hypothèses, questions ouvertes

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| Les parents trouvent l'appli moins sérieuse | Faible × fort | Montants et actions inchangés (bleu nuit) ; test parents avant de communiquer |
| Les bordures plus foncées alourdissent l'écran | Moyenne × faible | Bordure de 1 px ; valeur minimale qui passe 3:1 |
| Une couleur sort du tableau sans test | Moyenne × moyen | FR-3 et le test NFR-7 refusent toute couleur hors variables |
| Mode sombre perçu différemment sur certains écrans OLED | Faible × faible | Vérification sur le S23 Ultra |

**Hypothèses**

- Les seuils WCAG 2.2 AA suffisent ; le niveau AAA (7:1) n'est pas visé.
- La position dans la grille suffit à distinguer samedi et dimanche, avec l'en-tête des jours.

**Questions ouvertes**

- [ ] Faire le test auprès des parents avant ou après la fusion ? Décision : Bilel.
- [ ] Faut-il, plus tard, mettre un accent de couleur dans les récapitulatifs PDF et image (D4) ? À demander à 1 ou 2 assistantes maternelles.

## Sources

- [Étude — Couleurs et charte graphique de Paie Assmat](https://claude.ai/artifact/R39CCQYEqAE6bfpfZAkpTp) (2026-11-28) : études sur les couleurs, cadre d'accessibilité, LR-1 à LR-4, DR-1 à DR-5.
- [W3C, WCAG 2.2](https://www.w3.org/TR/WCAG22/) : critères 1.4.1, 1.4.3 et 1.4.11.
- Code du dépôt (`main` 319042c) : `app/src/main/assets/style.css`, `app.js` (calendrier, légende), `recap.js` (niveaux de gris), `index.html`, `manifest.webmanifest`, `res/drawable/ic_launcher.xml`.
- Contrastes calculés le 2026-11-28 avec la formule de luminance relative WCAG.
