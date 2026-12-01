# Spec — Absences en heures et déduction officielle (F5, Paie Assmat)

2026-12-01 · Bilel SAID · Copie du document d'origine [Spec — Absences en heures et déduction officielle](https://claude.ai/artifact/2uFEYeipizuXmMCnrHmamU) (révision 16), faite le 2026-12-01 ; FR-F5-13 et Q1 ajoutés le 2026-12-01 (version 2.1.1) ; FR-F5-14 ajouté le 2026-12-01 (version 2.2.0, révision 17) ; FR-F5-15 ajouté le 2026-12-02 (version 2.2.1, révision 18). Version cible : 2.1.0. **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `F5` (ex. FR-F5-4). Questions Q1 à Q3 : défauts de la spec retenus (fériés payés sans condition, arrondi au centime le plus proche, heures en plus fixes).

## Résumé

- **Quoi** : saisir une absence datée, en heures (une matinée, une journée), avec son type, et déduire le salaire selon l'article 111 de la convention collective (IDCC 3239) pour un contrat de 52 semaines.
- **Pourquoi** : l'appli ne sait retirer que des journées entières non datées, au taux « jours × 9 h » ; une matinée d'absence ne se calcule pas, et le salaire de base n'est pas le salaire mensualisé exigé par l'article 109-1.
- **Approche** : salaire mensualisé fixe (heures par semaine × 52 ÷ 12 × taux), puis déduction = salaire mensualisé × heures d'absence non payées ÷ heures prévues du mois ; indemnité d'entretien par heure de présence, au moins 2,65 € par jour (article 114-1).
- **Effort** : M (environ 1 semaine). Version cible **2.1.0**.
- **Risque principal** : le passage au vrai salaire mensualisé change le montant de chaque mois futur (par exemple novembre 2026 : 1 001,00 € aujourd'hui, 1 083,50 € avec la règle) ; les mois déjà enregistrés ne bougent pas.

Cette spec détaille la fonctionnalité **F5 « Types d'absence et minoration officielle »** de la [spec 01](https://github.com/bilelsaid/paie-assmat/blob/main/docs/specs/01-evolutions-F0-F12.md). Outil de calcul indicatif, pas un avis juridique.

## Contexte, objectifs, non-objectifs

**Aujourd'hui** (`engine.js`, `computeMonth`) :

- heures du mois = (jours ouvrés du mois − jours non rémunérés) × heures par jour + heures en plus par mois ; salaire = heures × taux horaire net ;
- les jours fériés sont exclus des jours ouvrés, donc non payés ; le salaire varie d'un mois à l'autre (20 à 23 jours) ;
- « Jours ouvrés non rémunérés (ce mois) » est un simple nombre de jours entiers, sans date ni type ;
- l'absence de l'enfant (`abs`) retire seulement l'indemnité d'entretien du jour, ce qui est juste (article 105 : une absence non prévue de l'enfant est payée) ;
- entretien = jours d'accueil × indemnité par jour.

**Ce que dit la convention** (IDCC 3239, socle assistant maternel) :

- **Article 109-1** : sur 52 semaines, salaire mensuel = heures par semaine × 52 ÷ 12 × salaire horaire ; versé chaque mois, congés payés compris.
- **Article 111** : pour une absence non payée, déduction = salaire mensualisé × heures non travaillées dans le mois ÷ heures qui auraient été réellement travaillées dans le mois ; les absences, semaines sans accueil et jours fériés chômés tombant un jour habituellement travaillé comptent dans ces heures ; on se réfère au contrat ou au planning.
- **Article 114-1** : indemnité d'entretien par heure de travail effectif, au montant prévu au contrat, jamais moins de 2,65 € par jour travaillé.

**Objectifs**

1. Saisir une matinée d'absence en moins de 20 secondes, depuis le calendrier du mois.
2. Obtenir au centime les montants des exemples de cette spec, dont celui de la fiche DREETS (866,66 × 24 ÷ 168).
3. Ne modifier aucun mois déjà enregistré.

**Non-objectifs** : contrats de 46 semaines ou moins (déduction en jours) ; planning variable d'une semaine à l'autre ; condition d'ancienneté pour le paiement des jours fériés ; maintien de salaire pendant la maladie de l'assistante maternelle (annexe 3) ; contrôle du minimum de 90 % du minimum garanti sur l'indemnité d'entretien ; plusieurs contrats (F8).

**Personas** : le parent employeur qui déclare chaque mois sur Pajemploi ; l'assistante maternelle qui vérifie son bulletin.

## Besoins classés

| Id | Besoin | Priorité | Indicateur |
| --- | --- | --- | --- |
| N1 | Salaire de base conforme : vrai salaire mensualisé sur 52 semaines | P0 | Même montant chaque mois sans absence ; total sur 12 mois = heures par semaine × 52 × taux |
| N2 | Saisir une absence datée, en heures (matinée, journée), avec son type | P0 | Matinée saisie en moins de 20 s |
| N3 | Déduction calculée selon l'article 111 | P0 | Exemples de la section suivante justes au centime |
| N4 | Entretien ajusté aux heures de présence du jour | P0 | Jour de 5 h sur 9 h : 3,89 € ; jamais moins de 2,65 € un jour travaillé |
| N5 | Écran Pajemploi à jour : heures, jours d'activité, salaire, entretien | P0 | Valeurs égales au calcul du mois |
| N6 | Données existantes gardées : mois enregistrés, anciens jours non rémunérés | P0 | 0 montant enregistré modifié par la mise à jour |
| N7 | Montrer le détail du calcul (formule et chiffres) | P1 | Le parent peut refaire le calcul à la main |
| N8 | Absence de l'enfant pour maladie justifiée, non payée dans les limites de l'article 105 | P2 | Phase 2 |

## Calcul réglementé

**Formules** (contrat de 52 semaines, accueil du lundi au vendredi) :

```latex
H_{mens} = \frac{J_{sem} \times H_{jour} \times 52}{12} + H_{plus} \qquad S_{mens} = H_{mens} \times T_h
```

```latex
H_{prévues} = J_{mois} \times H_{jour} + H_{plus} \qquad D = S_{mens} \times \frac{H_{abs}}{H_{prévues}} \qquad S = \max(0,\ S_{mens} - D)
```

```latex
E_{jour} = \max\Bigl(2{,}65,\ \frac{I_{jour}}{H_{jour}} \times H_{présence}\Bigr) \text{ si } H_{présence} > 0,\ \text{sinon } 0
```

- J\_sem = jours d'accueil par semaine (5) ; H\_jour = heures par jour ; H\_plus = heures en plus par mois du contrat ; T\_h = taux horaire net.
- J\_mois = jours du lundi au vendredi du mois, à partir de la date de début du contrat, **jours fériés, congés et absences compris** (article 111).
- H\_abs = heures d'absence non payées du mois ; pour le premier mois, les jours avant le début du contrat comptent comme heures non travaillées.
- Arrondi : D et chaque E\_jour au centime le plus proche ; S = S\_mens − D.

**Exemples** (contrat de l'appli par défaut : 9 h par jour, 5 jours, 2 h en plus, 5,50 € net de l'heure, entretien 7 € par jour ; H\_mens = 197 h, S\_mens = 1 083,50 €)

| Cas | H\_prévues | Déduction | Salaire du mois |
| --- | --- | --- | --- |
| Décembre 2026, aucune absence (25 décembre férié payé) | 23 × 9 + 2 = 209 h | 0 € | 1 083,50 € |
| Décembre 2026, une matinée de 4 h | 209 h | 1 083,50 × 4 ÷ 209 = 20,74 € | 1 062,76 € |
| Décembre 2026, une journée de 9 h | 209 h | 46,66 € | 1 036,84 € |
| Décembre 2026, une journée et une matinée (13 h) | 209 h | 67,39 € | 1 016,11 € |
| Novembre 2026, une matinée de 4 h (11 novembre compté) | 21 × 9 + 2 = 191 h | 22,69 € | 1 060,81 € |
| Septembre 2026, contrat commencé le lundi 7 (4 jours avant, 36 h) | 22 × 9 + 2 = 200 h | 195,03 € | 888,47 € |
| Mois entier d'absence | 209 h | 1 083,50 € | 0 € |
| Fiche DREETS : 40 h par semaine, 5 € brut, octobre 2021, 3 jours de 8 h | 21 × 8 = 168 h | 866,67 × 24 ÷ 168 = 123,81 € | 742,86 € |

La fiche DREETS écrit 123,80 € (centime tronqué) ; l'appli arrondit au centime le plus proche, d'où 123,81 € et le même salaire à verser à un centime près (Q2).

**Entretien du jour** (7 € pour 9 h, soit 0,78 € de l'heure) : 9 h de présence = 7,00 € ; 5 h (matinée absente) = 3,89 € ; 2 h = 2,65 € (minimum) ; journée entière d'absence = 0 €.

**Pajemploi du mois** : heures = H\_mens − H\_abs (197 − 4 = 193 h pour la matinée de décembre) ; jours d'activité = jours avec au moins une heure de présence ; salaire net = S ; entretien = somme des E\_jour.

## Exigences fonctionnelles

- **FR-F5-1** \[N1\] Le salaire de base d'un mois sans absence est S\_mens = (5 × heures par jour × 52 ÷ 12 + heures en plus) × taux, identique tous les mois, fériés et congés payés compris.
  - Given le contrat par défaut When on ouvre novembre puis décembre 2026 Then les deux affichent 1 083,50 €.
- **FR-F5-2** \[N2\] Dans le calendrier du mois, le mode **Absence** ouvre, au toucher d'un jour du lundi au vendredi, un panneau : type d'absence, heures d'absence (choix rapides « Journée » = heures par jour, « Matinée » et « Après-midi » = moitié, ou nombre libre par pas de 0,25 h), boutons Enregistrer et Retirer.
  - Given une saisie de 0 h ou de plus que les heures du jour When on enregistre Then « Entre 0,25 h et 9 h » sous le champ.
- **FR-F5-3** \[N2\] Types proposés : **Absence de l'enfant (payée)** (comportement actuel), **Absence de l'assistante maternelle (non payée)**, **Congé sans solde (non payé)**. Seuls les deux derniers entrent dans H\_abs.
- **FR-F5-4** \[N3\] La déduction du mois est D = S\_mens × H\_abs ÷ H\_prévues (section Calcul), arrondie au centime ; salaire = S\_mens − D, jamais négatif.
- **FR-F5-5** \[N3\] Mois de début de contrat : les jours du lundi au vendredi avant la date de début comptent dans H\_prévues et dans H\_abs (exemple de septembre 2026).
- **FR-F5-6** \[N4\] Entretien du jour = max(2,65 € ; indemnité par jour ÷ heures par jour × heures de présence) si l'enfant a été accueilli au moins une heure, sinon 0 ; congés et fériés : 0.
- **FR-F5-7** \[N5\] L'écran « À saisir dans Pajemploi » affiche : heures = H\_mens − H\_abs, jours d'activité = jours avec présence, salaire net = S, entretien = somme des E\_jour.
- **FR-F5-8** \[N7\] L'écran Mois montre le détail : « 1 083,50 € × 4 h ÷ 209 h = 20,74 € déduits », la liste des absences du mois (date, type, heures) et un lien vers l'article 111.
- **FR-F5-9** \[N6\] Un mois déjà enregistré garde ses montants ; seul un nouvel enregistrement les recalcule, après le message « Ce mois a été enregistré avec l'ancienne règle (X €). Le recalculer donne Y €. » et un choix Garder / Recalculer.
- **FR-F5-10** \[N6\] Un ancien « jours non rémunérés » non nul d'un mois non enregistré devient H\_abs = jours × heures par jour, affiché « N h d'absence non datées (ancienne saisie) » avec un bouton pour les placer sur des jours ; le champ « Jours ouvrés non rémunérés » disparaît pour les mois sans ancienne saisie.
- **FR-F5-11** \[N2\] Un jour de congé payé ou férié ne peut pas recevoir d'absence : « Ce jour est déjà un congé » ou « Jour férié ».
- **FR-F5-12** \[N3\] Le récapitulatif PDF et image (F10) et la vue Année (F6) utilisent ces montants ; le message partagé indique « Absences non payées : 4 h (20,74 €) ».
- **FR-F5-13** \[N3, ajouté le 2026-12-01, version 2.1.1\] Un jour férié ordinaire chômé tombant du lundi au vendredi est déduit (heures par jour ajoutées à H\_abs) quand l'assistante maternelle n'a pas travaillé le dernier jour de travail qui le précède ou le premier qui le suit, sauf absence autorisée à l'avance (convention, socle commun, art. 47-2). Le 1er mai est toujours payé (art. 47-1). « N'a pas travaillé » = absence de l'assistante maternelle ou congé sans solde sur toute la journée et non autorisée ; un congé payé, une absence de l'enfant, une absence partielle ou un jour avant le début du contrat ne font pas perdre le férié. Le panneau d'absence a une case « Absence autorisée à l'avance », cochée par défaut pour un congé sans solde, décochée pour une absence de l'assistante maternelle ; le détail du calcul liste les « Fériés non payés (art. 47-2) ».
  - TF15 : décembre 2026, absence non autorisée d'une journée le jeudi 24 : le 25 est déduit, 18 h d'absence, 1 083,50 × 18 ÷ 209 = 93,32 €.
  - TF16 : même absence autorisée, ou de 4 h seulement, ou un congé payé le 24 : le 25 reste payé.
  - TF17 : absence non autorisée le jeudi 31 décembre 2026 : le 1er janvier 2027 est déduit en janvier ; absence non autorisée le jeudi 30 avril 2026 : le 1er mai reste payé.
- **FR-F5-14** \[N3, ajouté le 2026-12-01, version 2.2.0\] Un jour de congé payé (du lundi au vendredi) pris au-delà des droits acquis à sa date n'est pas payé : ses heures s'ajoutent à H_abs (convention, socle assistant maternel, art. 109-1 : salaire versé pendant les congés « sous réserve des droits acquis »). Un jour est au-delà des droits quand le nombre de jours ouvrables de congé (CPO) pris depuis le début de la période de référence, ce jour compris, dépasse les droits acquis à cette date (même calcul que l'onglet Congés : mode d'acquisition, enfants à charge, correction manuelle). Un samedi compté en CPO consomme des droits mais n'est jamais déduit. L'onglet Congés, en cas de dépassement, propose pour la période de référence : « Jours au-delà des droits non payés » (par défaut) ou « Pris par anticipation, avec accord écrit (payés) » ; le détail du calcul du mois liste les « Congés au-delà des droits (non payés) ».
  - TF18 : contrat commencé le 7 septembre 2026, congés du lundi 19 au vendredi 23 octobre 2026 : droits acquis 4 jours ; le 23 est le 5e jour, donc déduit : 1 083,50 × 9 ÷ 200 = 48,76 €.
  - TF19 : même cas avec « anticipation accordée » : rien n'est déduit ; congés dans les droits : rien n'est déduit.
- **FR-F5-15** [N7, ajouté le 2026-12-02, version 2.2.1] Dans « Calcul de la paie du mois », les lignes « Heures prévues du mois », « Déduction (art. 111) » et « Heures normales (Pajemploi) » ont chacune un bouton « i » (nom accessible « Comment c'est calculé ? », `aria-expanded`). Le toucher affiche ou masque sous la ligne la formule avec les chiffres du mois et le nom de chaque article en lien direct vers sa page Légifrance : « Article 111 – Déduction des périodes d'absence » (KALIARTI000043942296) ; pour les heures normales, aussi « Article 109-1 – Calcul du salaire mensuel brut de base (accueil sur 52 semaines) » (KALIARTI000043942289).
  - TF20 : novembre 2026, absence de 3 h : « 21 jours × 9 h + 2 h = 191 h », « 1 083,50 € × 3 h ÷ 191 h = 17,02 € », « 197 h − 3 h = 194 h » ; chaque bouton bascule son seul texte.

## Exigences non fonctionnelles

| Id | Exigence | Cible |
| --- | --- | --- |
| NFR-F5-1 | Exactitude | 100 % des exemples de la section Calcul justes au centime (tests unitaires) |
| NFR-F5-2 | Saisie | Matinée enregistrée en 3 touchers au plus depuis l'écran Mois |
| NFR-F5-3 | Performance | Recalcul du mois < 50 ms après une saisie, sur le poste de test |
| NFR-F5-4 | Poids | HTML + CSS + JS < 150 Ko (test TR1, spec 03 NFR-X-2) et tous les fichiers < 160 Ko (test T5, spec 02 NFR-1) ; budgets relevés le 2026-12-01 (140 et 150 Ko avant), décision du demandeur |
| NFR-F5-5 | Accessibilité | WCAG 2.2 AA : panneau d'absence au clavier, focus piégé puis rendu au jour, champs nommés, cibles ≥ 24 px, pas de défilement horizontal à 320 px |
| NFR-F5-6 | Hors ligne | Aucun appel réseau ajouté |
| NFR-F5-7 | Compatibilité | Sauvegarde 2.0.0 (schéma 2) importée sans perte ; une version ≤ 2.0.0 refuse une sauvegarde 2.1.0 (schéma 3) avec son message actuel |

## Données, migration et écrans

**Store `days`** (clé `contrat|date`) : champ `type` étendu et champ `hours` ajouté.

| type | Sens | Payé | Entretien | `hours` |
| --- | --- | --- | --- | --- |
| `cp` | Congé payé (inchangé) | oui | 0 | — |
| `abs` | Absence de l'enfant (inchangé) | oui | 0 si journée, sinon au prorata | facultatif, défaut = journée |
| `am` | Absence de l'assistante maternelle | non | au prorata des heures de présence | obligatoire, 0,25 à heures par jour |
| `sans-solde` | Congé sans solde | non | au prorata | obligatoire |

- **Store `months`** : chaque mois enregistré garde ses montants ; on ajoute `rule: 'art111'` aux nouveaux enregistrements, `hAbs`, `hPrevues`, `deduction`. Absence de `rule` = ancienne règle (FR-F5-9).
- **Sauvegarde** : `schemaVersion` 3. Les versions ≤ 2.0.0 refusent déjà un schéma plus récent (`parseExport`), ce qui évite qu'un type `am` soit lu comme un congé par l'ancien code. Import d'un schéma 2 : inchangé.
- **Ancien champ `unpaid`** : conservé en lecture, converti à l'affichage (FR-F5-10), jamais réécrit.

**Écrans**

- **Mois** : un 4e mode « Absence » à côté des modes existants ; le jour porte un badge (« 4 h ») et une couleur de la charte C1 pour l'absence ; le panneau de FR-F5-2 s'ouvre en dessous du calendrier.
- **Détail du calcul** (tableau « Calcul de la paie du mois ») : S\_mens, H\_prévues, H\_abs, déduction, salaire, entretien jour par jour replié.
- **À saisir dans Pajemploi** : valeurs de FR-F5-7.
- **Réglages → Contrat** : texte d'aide « Salaire mensualisé : 197 h × 5,50 € = 1 083,50 € par mois ».

## Décisions techniques

| Décision | Retenu | Options écartées | Compromis | À revoir quand |
| --- | --- | --- | --- | --- |
| D1 Base du salaire | Vrai salaire mensualisé (article 109-1), dès la 2.1.0 pour les mois non enregistrés | Garder « jours ouvrés × heures » et n'ajouter que les heures | Les montants futurs changent (fériés désormais payés) ; sans ce changement, la formule de l'article 111 n'a pas de base juste | — |
| D2 Granularité | Absence par jour, en heures (pas de 0,25 h) | Créneaux horaires début-fin | Suffit pour « une matinée » sans saisir d'horaires | Planning variable (hors périmètre) |
| D3 Lieu du calcul | `engine.js`, fonction pure `computeMonth` étendue | Calcul dans `app.js` | Testable sous Node, comme aujourd'hui | — |
| D4 Arrondi | Centime le plus proche sur D et sur chaque E\_jour | Tronquer comme la fiche DREETS | Écart d'un centime possible avec la fiche (Q2) | Si la DREETS ou Pajemploi précise l'arrondi |
| D5 Ancien format | Schéma 3, lecture du schéma 2, refus par les anciennes versions | Garder le schéma 2 avec des types nouveaux | Deux téléphones doivent passer en 2.1.0 ensemble, comme pour le second parent | — |
| D6 Heures en plus | Incluses dans H\_mens et dans H\_prévues | Les payer à part chaque mois | Cohérent avec le contrat actuel (« heures en plus par mois » fixes) | Si elles deviennent variables (Q3) |

## Tests et acceptation

| Test | Couvre | Niveau | Scénario et attendu |
| --- | --- | --- | --- |
| TF1 | FR-F5-1 | unit | Contrat par défaut : novembre et décembre 2026 = 1 083,50 € ; 12 mois de 2027 sans absence = 13 002,00 € |
| TF2 | FR-F5-4, NFR-F5-1 | unit | Les 8 lignes du tableau d'exemples, au centime, dont la fiche DREETS (123,81 € et 742,86 €) |
| TF3 | FR-F5-5 | unit | Septembre 2026, début le 7 : 195,03 € déduits, 888,47 € |
| TF4 | FR-F5-6 | unit | Entretien : 9 h = 7,00 € ; 5 h = 3,89 € ; 2 h = 2,65 € ; 0 h = 0 € ; congé = 0 € |
| TF5 | FR-F5-3 | unit | Absence de l'enfant de 4 h : salaire inchangé, entretien 3,89 € |
| TF6 | FR-F5-2, FR-F5-11 | e2e | Mode Absence, décembre, mardi 1er : « Matinée » + « Absence de l'assistante maternelle » → badge « 4,5 h », salaire mis à jour ; 0 h et 10 h refusés ; 25 décembre refusé |
| TF7 | FR-F5-7 | e2e | À saisir dans Pajemploi : heures, jours d'activité, salaire, entretien égaux au calcul |
| TF8 | FR-F5-8 | e2e | Le détail affiche la formule avec les chiffres du mois |
| TF9 | FR-F5-9, N6 | e2e | Sauvegarde 2.0.0 avec un mois enregistré importée : montants inchangés ; « Recalculer » propose l'ancien et le nouveau montant |
| TF10 | FR-F5-10 | e2e | Mois brouillon avec 2 jours non rémunérés : « 18 h d'absence non datées », déduction calculée sur 18 h |
| TF11 | NFR-F5-7 | unit | Export en schéma 3 ; import schéma 2 sans perte ; `parseExport` d'une version 2.0.0 refuse le schéma 3 |
| TF12 | FR-F5-12 | unit + e2e | Récapitulatif PDF, vue Année et message partagé reprennent salaire et déduction |
| TF13 | NFR-F5-4, NFR-F5-5 | unit + e2e | TR1 < 150 Ko, T5 < 160 Ko ; panneau au clavier, 320 px sans défilement |
| TF14 | Non-régression | e2e | Suites regression, phase1, phase23, f6, f10, parent2, charte, account au moins aussi vertes ; les tests qui vérifient l'ancien montant sont mis à jour un par un, avec la raison (D1) |

**Définition de fini** : TF1 à TF14 verts en CI ; README, section 2.1.0 ; ligne F5 « Livré » dans `SPEC.md`.

## Feuille de route, risques, questions ouvertes

**Phases**

1. **Phase 1 (2.1.0, M)** : FR-F5-1 à 12. Dépend de la fusion de U1 dans `main` (mêmes fichiers `engine.js`, `app.js`) : la branche `feature/absences-heures` part de `main` après cette fusion.
2. **Phase 2 (S à M)** : absence de l'enfant pour maladie justifiée (article 105) : non payée dans la limite de 5 jours de courtes absences, ou de 14 jours calendaires consécutifs, par 12 mois glissants à partir de l'embauche ; alerte et paiement au-delà. Interprétation à confirmer (Q4).

**Risques**

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| Le parent est surpris par le nouveau montant (fériés payés) | Élevée × moyen | Note dans l'appli au premier mois recalculé, détail du calcul (FR-F5-8), README |
| Budget de poids dépassé (135,4 Ko sur 140) | Moyenne × faible | Code du panneau compact ; mesurer TR1 à chaque tranche |
| Tests existants qui fixent l'ancien montant | Élevée × faible | Mise à jour explicite, test par test, avec la référence D1 |
| Deux téléphones sur des versions différentes | Moyenne × moyen | Schéma 3 refusé par les anciennes versions ; consigne de mise à jour dans les notes de version |

**Questions ouvertes**

| Id | Question | Proposé par défaut | Qui décide |
| --- | --- | --- | --- |
| Q1 | Tranchée le 2026-12-01 après lecture de l'article 47-2 : le férié est payé si l'assistante maternelle a travaillé le dernier jour de travail avant et le premier après, sauf absence autorisée à l'avance ; le 1er mai toujours (art. 47-1) | Appliqué en 2.1.1 : FR-F5-13 | Toi, après lecture de l'article 47.2 |
| Q2 | Arrondi : centime le plus proche (123,81 €) ou tronqué comme la fiche (123,80 €) ? | Centime le plus proche | Toi |
| Q3 | Les « heures en plus par mois » sont-elles fixes chaque mois ? | Oui, incluses dans le salaire mensualisé | Toi |
| Q4 | Lecture des limites de l'article 105 (5 jours, 14 jours) | À étudier en phase 2 | Juriste ou relais petite enfance |
| Q5 | Version de la convention : texte de décembre 2021 lu ici ; un avenant a-t-il modifié les articles 109, 111 ou 114 ? | Vérifier sur Légifrance avant la phase 1 | Développement |

## Sources

Consultées le 1er décembre 2026.

- [Convention collective IDCC 3239, version intégrée de décembre 2021 (département des Bouches-du-Rhône)](https://departement13.fr/sites/default/files/media/downloads/2021-12-20_ccn-de-la-branche-du-secteur-des-pe-et-de-lead-_integration-des-reserves-et-exclusion_os_bd.pdf) : socle assistant maternel, articles 105, 108-1, 109-1, 111, 114-1, 114-2.
- [DREETS Occitanie, fiche « Accueil sur 52 semaines », version du 19 janvier 2023](https://occitanie.dreets.gouv.fr/sites/occitanie.dreets.gouv.fr/IMG/pdf/2023-01-19-fiche-accueil-en-annee-complete-version-definitive-2.pdf) : mensualisation (866,66 €) et exemple de déduction (24 h sur 168 h).
- [DIRECCTE Limousin, questions-réponses « Salaire et absences », janvier 2015](https://nouvelle-aquitaine.dreets.gouv.fr/sites/nouvelle-aquitaine.dreets.gouv.fr/IMG/pdf/QR_ASSMAT_SALAIRE_ABSENCES_3-2.pdf) : taux horaire réel du mois, Cour de cassation (soc., 11 février 1982, n° 80-40.359 ; 20 janvier 1999, n° 96-45.042).
- Code du projet : `engine.js` (`computeMonth`, `parseExport`), `app.js` (écran Mois, « Jours ouvrés non rémunérés »), spec 01 (F5).
