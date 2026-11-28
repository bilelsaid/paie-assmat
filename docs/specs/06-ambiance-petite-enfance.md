# Spec — Ambiance « petite enfance » (C2, Paie Assmat)

2026-11-28 · Bilel SAID · Copie du document d'origine [Spec — Ambiance « petite enfance »](https://claude.ai/artifact/VebkBh2VNz1wpFXY5LqLAo) (révision 13), faite le 2026-11-28. Version de départ : 1.7.0. Complète [05-charte-couleurs.md](05-charte-couleurs.md). **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `C2` (ex. FR-C2-1).

## Résumé

- **Quoi :** rendre l'ambiance « petite enfance » nettement visible, avec un bandeau pêche en tête de chaque écran, des titres et un onglet actif pêche, des formes rondes (boutons pilule), 3 petites illustrations et des boutons principaux en bleu plus doux.
- **Pourquoi :** la charte C1 (1.7.0) est restée trop discrète.
- **Approche :** variables CSS et 3 fichiers SVG locaux. Les montants restent en texte foncé, et la couleur de marque (`#1F3864`) ne change pas.
- **Effort :** S, environ 1,5 jour, version 1.8.0.
- **Risque principal :** un aspect « jouet » qui ferait douter des montants. Parades : montants inchangés, illustrations limitées à 3 endroits, test auprès des parents.

## Contexte, objectifs, non-objectifs, personas

La charte C1 (v1.7.0, [`05-charte-couleurs.md`](05-charte-couleurs.md)) a réchauffé les couleurs, mais le changement est discret : la disposition, les formes et les boutons sont restés les mêmes. Le propriétaire du produit demande une ambiance « petite enfance » **nettement visible**, avec 5 leviers choisis le 2026-11-28 : en-tête coloré, accent pêche visible, formes plus rondes, petites illustrations, et boutons principaux adoucis.

**Personas :** les mêmes que C1. Le parent employeur lit les montants et doit leur faire confiance ; l'assistante maternelle ne voit que les récapitulatifs.

**Objectifs**

- Chaque écran montre au moins 2 marqueurs « petite enfance » visibles sans défiler : bandeau pêche, titres pêche, formes rondes ou illustration.
- Les montants restent en texte foncé, sur fond clair ou blanc, et lisibles comme aujourd'hui.
- **0** paire de couleurs sous les seuils WCAG 2.2 AA, en clair et en sombre.

**Non-objectifs**

- Changer les textes, la navigation, les calculs ou les données.
- Mettre de la couleur ou des illustrations dans les récapitulatifs PDF et image (décision D4 de C1, inchangée).
- Changer l'icône de l'appli ou sa couleur de marque (`theme-color` reste `#1F3864`).
- Ajouter des animations, une mascotte ou une police externe.

## Besoins classés

| # | Besoin | Priorité | Métrique de succès |
| --- | --- | --- | --- |
| B1 | Une ambiance « petite enfance » qui se voit au premier coup d'œil | P0 | ≥ 2 marqueurs visibles sans défiler sur chacun des 6 onglets ; test parents : au moins 5 sur 8 la jugent « chaleureuse, pour les tout-petits » |
| B2 | Garder la confiance dans les montants | P0 | Montants en texte foncé sur fond blanc ou crème ; test parents : au moins 5 sur 8 font autant ou plus confiance qu'en 1.7.0 |
| B3 | Rester lisible pour tous, en clair et en sombre | P0 | 0 paire sous 4,5:1 (texte) ou 3:1 (éléments d'interface) |
| B4 | Rester léger et hors ligne | P0 | Budget TR1 < 110 Ko tenu ; illustrations locales, aucun appel réseau |
| B5 | Ne rien casser | P0 | Tous les tests existants passent (le test de palette mis à jour seulement pour les valeurs que cette spec change) |

## Exigences fonctionnelles

**FR-1 En-tête coloré (B1).** Sur chaque écran (Mois, À saisir, Congés, Paiements, Année, Réglages) et dans l'assistant de premier lancement, le bloc `<header>` (titre et sous-titre) est affiché dans un bandeau `--head`, avec des coins arrondis (`--r-card`) et une marge intérieure de 16 px.

- Given l'écran Paiements en mode clair, When je l'ouvre, Then le titre « Paiements » est sur un bandeau `#FFE6D6`, en texte `#14213D`.

**FR-2 Titres de section pêche (B1).** Les titres de section (`h2`, en majuscules) passent en `--warm-ink` au lieu de `--muted`.

**FR-3 Onglet actif pêche (B1).** Dans la barre d'onglets, l'onglet actif a son libellé en `--warm-ink` et une barre de repère de 3 px en `--warm-line` (au lieu de `--accent`). Le gras et `aria-current="page"` restent.

- Given l'onglet Congés ouvert, When je regarde la barre, Then « Congés » est en `#A3462B`, en gras, avec une barre `#D9703F`.

**FR-4 Badges et alertes doux (B1).** Les badges neutres (`.badge` sans état, ex. « brouillon ») prennent le fond `--warm`. Les badges d'état (`ok`, `warn`, `bad`) gardent leurs couleurs de sens.

**FR-5 Formes plus rondes (B1).** Rayons d'angle selon le tableau « Formes » : cartes et tableaux 16 px, champs 12 px, cases du calendrier 12 px, boutons en pilule (999 px). Les cases restent carrées dans leur grille, sans déborder.

- Given l'écran Mois sur un écran de 360 px de large, When j'affiche le calendrier, Then les 7 colonnes tiennent sans défilement horizontal.

**FR-6 Boutons principaux adoucis (B1, B2).** `--accent` passe du bleu nuit `#1F3864` à un bleu plus doux, `#3A62A8` en clair et `#4A6FB5` en sombre, texte blanc. Les montants ne changent pas : texte `--ink` sur `--surface` ou `--total`.

- Given le bouton « Enregistrer ce mois » en mode clair, When je le regarde, Then son fond est `#3A62A8` et son texte blanc (6,0:1).

**FR-7 Illustrations (B1, B4).** 3 illustrations SVG locales, décoratives, dans `assets/` :

1. `illu-bienvenue.svg` (maison et soleil) en haut de l'assistant de premier lancement ;
2. `illu-vide.svg` (nuage et hochet) au-dessus de chaque état vide (`.empty` et `#y-empty`) ;
3. `illu-sauvegarde.svg` (doudou et coffre) dans la section Sauvegarde de Réglages.

Chaque image a `alt=""` et `aria-hidden="true"`, une largeur maximale de 120 px, et n'apparaît pas à l'impression.

- Given aucun mois enregistré, When j'ouvre Paiements, Then je vois l'illustration au-dessus de « Enregistre d'abord un mois… », et un lecteur d'écran ne lit que le texte.

**FR-8 Hors ligne (B4).** Les 3 fichiers SVG sont ajoutés à la liste de pré-cache du service worker (`FILES` dans `sw.js`) et embarqués par `build-www.js` pour iOS.

## Exigences non fonctionnelles

| # | Exigence | Cible |
| --- | --- | --- |
| NFR-1 | Contraste du texte (WCAG 2.2 §1.4.3) | ≥ 4,5:1 pour chaque paire du tableau, en clair et en sombre |
| NFR-2 | Contraste des éléments d'interface (§1.4.11) | ≥ 3:1 : boutons contre le fond, barre de l'onglet actif, bordures |
| NFR-3 | Poids des illustrations | Chaque SVG ≤ 1,5 Ko, les 3 ensemble ≤ 4 Ko ; SVG simple, sans script, texte ni police |
| NFR-4 | Poids du code | TR1 < 110 Ko (106 072 octets aujourd'hui) ; `style.css` augmente de 1,5 Ko au plus |
| NFR-5 | Sécurité | CSP inchangée (`default-src 'self'; img-src 'self' data:`) ; 0 requête réseau ajoutée |
| NFR-6 | Mise en page | 0 défilement horizontal à 360 px et à 1280 px de large, sur les 6 onglets |
| NFR-7 | Mouvement | Aucune animation ajoutée |
| NFR-8 | Données | 0 changement dans IndexedDB, la sauvegarde JSON et les calculs |

## Palette et formes de référence

Toutes les valeurs ont été mesurées avec la formule WCAG le 2026-11-28 : 0 échec. Les variables de C1 que ce tableau ne cite pas restent inchangées.

**Couleurs**

| Variable | Rôle | Clair | Sombre | Paire contrôlée : clair / sombre |
| --- | --- | --- | --- | --- |
| `--accent` (modifiée) | Boutons principaux, en-tête des tableaux | `#1F3864` → **`#3A62A8`** | `#3C5FA8` → **`#4A6FB5`** | texte blanc 6,0 / 5,0 ; contre le fond 5,7 / 3,6 |
| `--head` (nouvelle) | Bandeau d'en-tête | **`#FFE6D6`** | **`#3A2B2E`** | titre 13,3 / 11,3 ; sous-titre `--muted` 5,4 / 6,0 |
| `--warm-ink` (nouvelle) | Titres de section, onglet actif | **`#A3462B`** terre cuite | **`#FFB599`** | sur carte 6,1 / 9,5 ; sur fond 5,8 / 10,6 |
| `--warm-line` (nouvelle) | Barre de l'onglet actif | **`#D9703F`** | **`#E8916A`** | sur carte 3,3 / 6,7 |
| `--warm` (existante, enfin utilisée) | Badges neutres | `#FFD3BD` | `#7A4A38` | texte 11,6 / 6,2 |

`theme-color`, `theme_color` et l'icône gardent `#1F3864` : la couleur de marque ne change pas, seul le bouton s'adoucit.

**Formes**

| Variable | Utilisation | Avant | Après |
| --- | --- | --- | --- |
| `--r-card` | `.panel`, `.tbl`, `.hrow`, bandeau `header`, `.alert` | 8–10 px | **16 px** |
| `--r-field` | `input`, `select`, `textarea` | 6 px | **12 px** |
| `--r-day` | `.day` (cases du calendrier) | 6 px | **12 px** |
| `--r-pill` | `button`, `.seg`, `.share a` | 6–8 px | **999 px** (pilule) |

## Architecture et décisions techniques

On reste sur le socle de C1 : variables CSS, aucun outil ni dépendance. Le JavaScript ne change que pour insérer les 3 images.

| Décision | Options | Choix | Compromis | À revoir si |
| --- | --- | --- | --- | --- |
| D1 Illustrations | a) fichiers `.svg` dans `assets/` + `<img>` ; b) SVG en ligne dans `app.js` ; c) images PNG | **a** | Hors du budget TR1 (qui ne compte que le code) ; mises en cache et servies par Android (type `image/svg+xml` déjà géré) ; une requête locale par image | Plus de 5 illustrations : regrouper en un sprite |
| D2 Bandeau | a) style CSS du `<header>` existant ; b) nouveau composant | **a** | 0 changement de HTML ; tous les écrans d'un coup | Un écran a besoin d'un en-tête différent |
| D3 Bouton principal adouci | a) bleu doux ; b) corail avec texte foncé | **a** | Garde le repère « bleu = action » et le texte blanc ; le corail ferait concurrence aux alertes | Le test parents trouve les boutons trop discrets |
| D4 Formes | a) variables de rayon ; b) valeurs en dur | **a** | Un seul endroit à régler | — |
| D5 Test de palette | Mettre à jour `tests/palette.test.js` (référence `--accent`, nouvelles variables et paires) | **Oui** | Changement voulu par la spec, à signaler dans la PR | — |

**Points d'implémentation**

1. `style.css` : nouvelles variables dans les 3 blocs `:root` ; style de `header` (bandeau) ; `h2` en `--warm-ink` ; onglet actif ; badges neutres ; rayons.
2. `app.js` : un petit assistant `illu(nom)` qui renvoie `<img src="illu-….svg" alt="" aria-hidden="true" class="illu">`, appelé dans l'assistant, dans les 4 états vides et dans Réglages.
3. `assets/illu-*.svg` : 3 dessins au trait, 2 à 3 couleurs de la palette, `viewBox` sans dimensions fixes.
4. `sw.js` : les 3 fichiers dans `FILES`.
5. `style.css` `@media print` : `.illu{display:none}`.

## Sécurité, vie privée, conformité

Rien ne change côté données, réseau ou permissions. La CSP actuelle autorise déjà les images du même site (`img-src 'self'`) : on ne l'élargit pas. Les fichiers SVG ne contiennent ni script, ni lien externe, ni police, et un test le vérifie (NFR-3, NFR-5). L'accessibilité reste au niveau WCAG 2.2 AA de C1 : illustrations décoratives ignorées par les lecteurs d'écran, contrastes contrôlés par le test de palette.

## Tests et acceptation

| Exigences | Test |
| --- | --- |
| FR-6, NFR-1, NFR-2 | `tests/palette.test.js` mis à jour : nouvelles valeurs de référence et nouvelles paires du tableau, en clair et en sombre |
| FR-1, FR-2, FR-3, FR-4 | e2e `charte.e2e.js` étendu : couleur du bandeau sur les 6 onglets, couleur d'un `h2`, couleur et barre de l'onglet actif, fond du badge « brouillon » |
| FR-5, NFR-6 | e2e : rayon calculé d'une carte, d'un bouton et d'une case ; 0 défilement horizontal à 360 et 1280 px sur les 6 onglets |
| FR-7 | e2e : l'illustration est présente dans l'assistant, dans les états vides (Paiements sans mois, Année vide) et dans Réglages ; `alt=""` et `aria-hidden="true"` ; masquée à l'impression |
| FR-8, NFR-3, NFR-5 | Test unitaire : les 3 SVG existent, sont listés dans `FILES` de `sw.js`, pèsent ≤ 1,5 Ko chacun et ≤ 4 Ko ensemble, et ne contiennent ni `<script`, ni `href="http`, ni `<text` |
| NFR-4, NFR-8 | Suite existante (unitaires, e2e) inchangée ; TR1 < 110 Ko |
| B1, B2 | Test parents (5 à 8) : captures 1.7.0 / 1.8.0 de l'écran Mois et de Paiements |

**Défini comme fini :** tous ces tests passent en local et en CI ; captures avant / après des 6 onglets en clair et en sombre ; ligne C2 « Livré » dans `SPEC.md` ; version 1.8.0.

## Feuille de route

Une livraison, la 1.8.0, d'environ 1,5 jour. Chaque étape peut être commitée seule.

1. **Tests d'abord (S, 0,25 j) :** mise à jour de `palette.test.js`, test des SVG, extension de `charte.e2e.js`. Ils sont rouges sur la 1.7.0.
2. **Couleurs et formes (S, 0,5 j) :** FR-1 à FR-6, dans `style.css` uniquement.
3. **Illustrations (S, 0,5 j) :** les 3 SVG, l'assistant `illu()` et les 4 emplacements, `sw.js` (FR-7, FR-8).
4. **Vérifications (S, 0,25 j) :** captures des 6 onglets, suite complète, mesure des poids.
5. **Test parents (hors code) :** sur les captures 1.7.0 et 1.8.0.

## Risques, hypothèses, questions ouvertes

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| Trop de pêche et de rondeurs : l'appli paraît un jouet, la confiance baisse | Moyenne × fort | Montants inchangés ; illustrations seulement aux 3 endroits prévus ; test parents avant de communiquer |
| Les boutons pilule prennent plus de place et cassent des lignes sur petit écran | Moyenne × moyen | Test e2e à 360 px (NFR-6) |
| Illustrations plus lourdes que prévu | Faible × faible | Test de poids (NFR-3) |
| Le bleu adouci se distingue moins des liens | Faible × moyen | Liens en `--focus` `#2B57B8`, plus foncé que le bouton `#3A62A8` ; boutons pleins, liens soulignés |

**Hypothèses**

- Les illustrations sont dessinées pour le projet, sans licence tierce.
- Le bleu doux remplace le bleu nuit seulement sur les boutons et les en-têtes de tableaux ; la marque (icône, `theme-color`) garde `#1F3864`.

**Questions ouvertes**

- [ ] Valider les 3 dessins (style au trait, couleurs) sur une planche avant de les intégrer ? Décision : Bilel.
- [ ] Faire le test parents sur C1 et C2 ensemble, plutôt que deux fois ?

## Sources

- [Spec C1, charte de couleurs](05-charte-couleurs.md) (v1.7.0) et [document d'origine](https://claude.ai/artifact/1wXQoWY3Bf1TMk3C3Aqzvr).
- [Étude — Couleurs et charte graphique](https://claude.ai/artifact/R39CCQYEqAE6bfpfZAkpTp) : pastels clairs et teintes chaudes associés à la petite enfance ; prudence sur l'aspect « jouet ».
- [W3C, WCAG 2.2](https://www.w3.org/TR/WCAG22/) : critères 1.4.3 et 1.4.11.
- Code du dépôt (`main` 080a38b) : `style.css`, `app.js` (en-têtes, états vides, assistant), `index.html` (CSP), `sw.js`, `scripts/build-www.js`, `MainActivity.java` (type MIME `image/svg+xml`).
- Choix des 5 leviers par le propriétaire du produit, 2026-11-28.
