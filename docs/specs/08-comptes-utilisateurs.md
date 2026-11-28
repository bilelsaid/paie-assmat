# Spec — Comptes utilisateurs : inscription, connexion, dossier chiffré (U1, Paie Assmat)

2026-11-28 · Bilel SAID · Copie du document d'origine [Spec — Comptes utilisateurs](https://claude.ai/artifact/3fxPrzLbo2fLCBQGpyuYEZ) (révision 13), faite le 2026-11-28. Étude légale : [Étude — Comptes utilisateurs](https://claude.ai/artifact/LNgDnQnNMaShxvPPcufW4P). Version cible : 2.0.0 (phase 1). **La copie du dépôt est la référence pour l'implémentation.** Préfixe des identifiants dans les tests : `U1` (ex. FR-U1-5). Les deux schémas du document d'origine (parcours, feuille de route) sont décrits par le texte qui les suit.

## Résumé

- **Quoi** : comptes Paie Assmat. Inscription par e-mail avec lien d'activation, choix du mot de passe sur deux champs, connexion avec « Rester connecté », puis l'assistant existant avec l'e-mail prérempli. Le dossier (profil, enfant, contrat, mois) est chiffré sur l'appareil et synchronisé (niveau B).
- **Pourquoi** : retrouver ses données sur un autre téléphone ou sur le PC sans export manuel, sans que l'éditeur puisse lire les données des enfants et des salaires.
- **Approche** : petite API Node.js et PostgreSQL hébergées dans l'UE, empreintes Argon2id, jetons opaques révocables. Le mot de passe ne quitte jamais l'appareil : il en dérive une clé de connexion et une clé de chiffrement distinctes.
- **Effort** : L (3 phases, environ 4 à 6 semaines pour une personne). Version cible **2.0.0**.
- **Risque principal** : mot de passe oublié sans autre appareil = dossier en ligne illisible. Parade : la copie locale, l'export JSON et un code de secours.

Étude légale de référence : [Étude — Comptes utilisateurs](https://claude.ai/artifact/LNgDnQnNMaShxvPPcufW4P) (exigences LR-1 à LR-17).

## Contexte, objectifs, non-objectifs, personas

**Aujourd'hui** (v1.8.0) : appli 100 % locale. Données dans IndexedDB (Android WebView, PWA) ou SQLite (iOS, Capacitor). Aucune permission réseau Android, CSP `default-src 'self'`. Un appareil vers un autre seulement par export et import JSON (F4, `schemaVersion` 2). Au démarrage, `missingSteps` n'ouvre que les étapes manquantes de l'assistant (spec 04, NFR-8). Cette spec **remplace la décision D7** de la spec 02 (« sans serveur ») pour les seuls comptes et la synchronisation.

**Objectifs**

1. Un parent crée un compte et arrive dans l'assistant en moins de 3 minutes, e-mail compris.
2. Sur un second appareil, après connexion, il retrouve son dossier sans rien ressaisir.
3. Le serveur ne détient ni mot de passe ni dossier lisible.

**Non-objectifs** : connexion Google ou Apple ; double authentification ; partage d'un dossier entre les deux parents ou avec l'assistante maternelle ; espace web d'administration des dossiers ; paiement. L'appli reste utilisable **sans compte**, comme aujourd'hui (voir Q1).

**Personas**

| Persona | Situation | Ce qu'il attend |
| --- | --- | --- |
| Parent nouveau | Installe l'appli, aucune donnée | S'inscrire vite, ne saisir qu'une fois |
| Parent existant | v1.x avec des mois enregistrés | Ne rien perdre, ne rien ressaisir en créant son compte |
| Parent multi-appareils | Téléphone et PC | Même dossier sur les deux |
| Éditeur (ta société) | Opère le serveur | Peu de maintenance, aucune donnée sensible lisible |

## Besoins classés

| Id | Besoin | Priorité | Indicateur de succès |
| --- | --- | --- | --- |
| N1 | Créer un compte par e-mail validé | P0 | 95 % des liens d'activation cliqués le sont en moins de 24 h |
| N2 | Se connecter (e-mail, mot de passe, afficher ou masquer) | P0 | Connexion en moins de 2 s (p95) hors temps de saisie |
| N3 | Rester connecté sans ressaisir le mot de passe | P0 | Aucune demande de connexion pendant 30 jours d'usage |
| N4 | Première connexion : assistant avec e-mail prérempli, puis la suite normale | P0 | Aucune donnée déjà connue redemandée (0 champ) |
| N5 | Retrouver son dossier sur un autre appareil | P0 | Dossier identique (empreinte du JSON égale) après connexion sur l'appareil 2 |
| N6 | Mot de passe oublié | P0 | Réinitialisation possible sans contacter le support |
| N7 | Supprimer son compte et ses données | P0 (stores, RGPD) | Suppression totale sous 30 jours, déclenchée depuis l'appli |
| N8 | Garder l'appli utilisable hors ligne et sans compte | P1 | Tous les écrans de calcul marchent en mode avion |
| N9 | Faibles coûts et maintenance pour l'éditeur | P1 | Moins de 2 h par mois d'entretien ; mises à jour de dépendances par la CI |

## Parcours

Schéma (texte) : Écran Compte → Créer un compte (e-mail) → Lien par e-mail (usage unique, 24 h) → Mot de passe (2 champs) → Identiques ? non : retour au mot de passe ; oui : Se connecter (rester connecté ?). Depuis l’Écran Compte, « déjà inscrit » mène directement à Se connecter. Se connecter → Dossier connu ? oui : dossier récupéré, déchiffré sur l’appareil → Écran Mois ; non : Assistant (Parent avec e-mail prérempli, second parent, enfant, contrat) → Écran Mois.

Un nouveau parent passe par l'inscription, le lien et le mot de passe, puis se connecte. Sans dossier connu, l'assistant s'ouvre avec l'e-mail prérempli ; avec un dossier en ligne, il est déchiffré et l'écran Mois s'ouvre directement. « Continuer sans compte », depuis l'écran Compte, garde le fonctionnement actuel.

## Exigences fonctionnelles

Chaque exigence se teste ; entre crochets, le besoin et l'exigence légale couverts.

### Accueil

- **FR-U1-1** \[N1, N2, N8\] Sans session valide, l'appli ouvre l'écran **Compte** : « Se connecter », « Créer un compte », et le lien « Continuer sans compte » (fonctionnement d'aujourd'hui, Q1).
  - Given une session valide When l'appli démarre Then elle va directement à l'écran habituel (`missingSteps`), sans réseau.

### Inscription et activation

- **FR-U1-2** \[N1, LR-10\] L'écran Créer un compte a un champ e-mail, le lien vers la politique de confidentialité et les mentions légales, et le bouton « Recevoir le lien ».
  - Given un e-mail mal formé When on valide Then « Adresse e-mail invalide » sous le champ, rien n'est envoyé.
- **FR-U1-3** \[N1, LR-6\] Après envoi, l'appli affiche toujours : « Si cette adresse peut être utilisée, un lien vient d'y être envoyé. Il est valable 24 h. », avec « Renvoyer le lien » (au plus 1 par minute).
  - Given une adresse déjà inscrite When on s'inscrit Then même message et même délai ; l'e-mail reçu propose de se connecter ou de réinitialiser.
- **FR-U1-4** \[N1, LR-5\] Le lien ouvre l'appli (Android, iOS) ou la page web sur l'écran **Choisir le mot de passe**. Lien expiré, déjà utilisé ou remplacé : « Ce lien n'est plus valable » et « Recevoir un nouveau lien ».
- **FR-U1-5** \[N1, LR-3, LR-17\] Choisir le mot de passe : champs « Mot de passe » et « Confirmer le mot de passe », chacun avec son bouton « Afficher » / « Masquer » indépendant. Règles affichées avant la saisie : 12 à 128 caractères, pas un mot de passe courant. Coller est permis.
  - Given deux saisies différentes When on valide Then « Les deux mots de passe ne sont pas identiques » sous le second champ.
  - Given deux saisies identiques et conformes When on valide Then le compte est activé et l'appli ouvre **Se connecter**, e-mail prérempli, avec « Compte activé, connecte-toi. »

### Connexion

- **FR-U1-6** \[N2, LR-17\] Se connecter : e-mail, mot de passe avec « Afficher » / « Masquer », case **« Rester connecté »** (décochée par défaut), « Mot de passe oublié ? ». Les champs portent `autocomplete="email"` et `"current-password"` (`"new-password"` à l'activation) pour le gestionnaire de mots de passe du téléphone.
- **FR-U1-7** \[N2, LR-4\] Échec : « E-mail ou mot de passe incorrect », sans dire lequel. Après 5 échecs : « Trop d'essais, réessaie dans N min », N venant du serveur.
- **FR-U1-8** \[N3, LR-7\] Case cochée : la session survit à la fermeture pendant 30 jours après le dernier usage. Décochée : rien n'est gardé après fermeture de l'appli. Le mot de passe n'est jamais enregistré par l'appli.

### Première connexion et existant

- **FR-U1-9** \[N4, LR-16\] Première connexion sur un appareil sans dossier local, et dossier en ligne vide : l'assistant s'ouvre à l'étape Parent, champ E-mail prérempli avec l'e-mail du compte (modifiable), puis Second parent, Enfant, Contrat comme aujourd'hui.
- **FR-U1-10** \[N4, N5\] Dossier local déjà rempli (parent existant), dossier en ligne vide : rien n'est redemandé ; le dossier local est envoyé chiffré ; l'appli ouvre l'écran habituel. Si le profil n'a pas d'e-mail, celui du compte y est ajouté.
- **FR-U1-11** \[N5\] Dossier en ligne présent, appareil vide : il est téléchargé, déchiffré, importé (comme F4 « remplacement »), puis `missingSteps` décide de l'écran.
- **FR-U1-12** \[N5\] Dossier en ligne et dossier local tous deux remplis et différents : l'appli les fusionne avec la règle de F4 « fusion », puis envoie le résultat.

### Synchronisation

- **FR-U1-13** \[N5, LR-12\] Après chaque enregistrement, et au démarrage si le réseau est là, l'appli envoie le dossier chiffré (regroupement de 5 s). Hors ligne, l'envoi attend le retour du réseau ; un indicateur dans Réglages montre « Synchronisé le … » ou « En attente de réseau ».
- **FR-U1-14** \[N5\] Si le serveur a une version plus récente (autre appareil), l'appli la télécharge, fusionne (FR-U1-12) et renvoie ; jamais d'écrasement silencieux.

### Mot de passe et compte

- **FR-U1-15** \[N6, LR-5, LR-6\] Mot de passe oublié : e-mail, même message quel que soit le compte, lien valable 1 h vers Choisir le mot de passe. Après réinitialisation, toutes les sessions sont fermées.
- **FR-U1-16** \[N6\] Après réinitialisation, l'ancien dossier en ligne est illisible. Un appareil connecté qui a le dossier le renvoie avec la nouvelle clé. Sinon : saisir le code de secours (FR-U1-19) ou importer un export JSON, sinon repartir de l'assistant. L'appli explique ce choix avant la réinitialisation.
- **FR-U1-17** \[LR-8, LR-13\] Réglages → Compte : e-mail du compte, « Changer le mot de passe » (ancien + 2 champs), « Se déconnecter », « Se déconnecter de tous les appareils ». Un changement de mot de passe envoie un e-mail d'information.
- **FR-U1-18** \[N7, LR-8, LR-9\] « Supprimer mon compte » : saisie du mot de passe et confirmation ; supprime le compte, le dossier en ligne, les jetons ; propose de garder ou non les données locales. Une page web `https://<domaine>/supprimer-mon-compte` permet la même demande (par lien e-mail).
- **FR-U1-19** \[N6\] À l'activation, l'appli propose un **code de secours** (24 caractères, à noter ou imprimer) qui déchiffre aussi le dossier. Facultatif.
- **FR-U1-20** \[LR-11\] Compte non activé effacé après 7 jours ; compte inactif 3 ans effacé, avec un e-mail 30 jours avant.

## Exigences non fonctionnelles

| Id | Exigence | Cible |
| --- | --- | --- |
| NFR-U1-1 | Temps de réponse de l'API (hors envoi d'e-mail) | p95 < 500 ms ; connexion complète p95 < 2 s sur 4G, dérivation de clé comprise |
| NFR-U1-2 | Dérivation de clé sur l'appareil | PBKDF2-HMAC-SHA256, 600 000 itérations ; < 1,5 s sur un Android d'entrée de gamme de 2022 |
| NFR-U1-3 | Empreinte serveur | Argon2id, m = 19 456 Kio, t = 2, p = 1 au minimum ; sel 128 bits |
| NFR-U1-4 | Disponibilité de l'API | 99,5 % par mois ; panne = connexion impossible, mais l'appli déjà connectée et le mode sans compte marchent |
| NFR-U1-5 | Hors ligne | Session valide : 100 % des écrans de calcul sans réseau ; envoi différé sans perte |
| NFR-U1-6 | Taille du dossier chiffré | Limite 5 Mo par compte (un dossier de 10 ans fait moins de 1 Mo) ; au-delà, refus 413 et message |
| NFR-U1-7 | Limites d'essais | Par compte : délai > 1 min après 5 échecs, doublé ensuite, 25 essais par 24 h ; par IP : 10 connexions et 5 inscriptions par heure |
| NFR-U1-8 | Jetons | Accès : 15 min ; renouvellement : 30 jours glissants, changé à chaque usage ; activation 24 h ; réinitialisation 1 h ; 256 bits aléatoires ; seule l'empreinte SHA-256 est stockée |
| NFR-U1-9 | Transport | HTTPS uniquement, TLS 1.2 minimum, HSTS ; aucun appel en clair |
| NFR-U1-10 | Accessibilité | WCAG 2.2 AA sur les 6 nouveaux écrans : boutons Afficher annoncent leur état (`aria-pressed`), erreurs liées au champ (`aria-describedby`), cibles ≥ 24 × 24 px |
| NFR-U1-11 | Compatibilité | Android 7+ (cible actuelle), iOS 15+, navigateurs PWA actuels ; une v1.8.0 non mise à jour continue à marcher sans compte |
| NFR-U1-12 | Journalisation | Événements de compte gardés 12 mois, sans mot de passe, clé ni jeton ; IP tronquée après 30 jours |
| NFR-U1-13 | Sauvegarde serveur | Base sauvegardée chaque jour, 30 jours de rétention, restauration testée une fois par trimestre |
| NFR-U1-14 | Maintenance | Serveur dans le dépôt (`server/`), tests dans la CI, dépendances épinglées ; moins de 2 h par mois |

## Modèle de données et API

### Base serveur (PostgreSQL, migrations versionnées)

| Table | Champs | Notes |
| --- | --- | --- |
| `accounts` | `id` (UUID), `email` (unique, minuscules), `auth_hash` (Argon2id encodé, paramètres inclus), `enc_salt` (128 bits), `status` (pending, active), `created_at`, `activated_at`, `last_seen_at` | Aucun mot de passe, aucune clé de chiffrement |
| `tokens` | `id`, `account_id`, `kind` (activate, reset, refresh, access, delete), `hash` (SHA-256), `expires_at`, `used_at`, `family` (chaîne des jetons de renouvellement) | Un jeton de renouvellement réutilisé révoque toute sa famille |
| `vaults` | `account_id` (clé), `version` (entier), `ciphertext` (≤ 5 Mo), `iv`, `wrapped_key`, `wrapped_key_recovery` (facultatif), `updated_at` | Contenu illisible par le serveur |
| `attempts` | `key` (compte ou IP), `count`, `window_start`, `blocked_until` | Limites d'essais |
| `audit` | `account_id`, `event`, `ip` (tronquée après 30 j), `at` | 12 mois |

### Clés côté appareil

- `cle_connexion` = PBKDF2(mot de passe, sel = SHA-256("paie-assmat/auth/" + e-mail en minuscules)). Seule cette valeur part au serveur, qui en garde l'empreinte Argon2id. Le sel déterministe évite une requête qui révélerait l'existence du compte.
- `cle_coffre` = PBKDF2(mot de passe, `enc_salt` reçu après connexion). Ne quitte jamais l'appareil.
- `cle_dossier` = 256 bits aléatoires, chiffrée par `cle_coffre` (AES-GCM) → `wrapped_key` ; et par une clé tirée du code de secours → `wrapped_key_recovery`.
- Dossier = le JSON d'export actuel (`schemaVersion` 2, F4), chiffré AES-GCM 256 par `cle_dossier` avec un IV de 96 bits neuf à chaque envoi.
- Stockage local avec « Rester connecté » : jeton de renouvellement et `cle_dossier`, chiffrés par une clé du Keystore Android (nouvelles méthodes du pont `Android`), du Trousseau iOS (greffon Capacitor) ou, sur le web, `cle_dossier` en `CryptoKey` non exportable dans IndexedDB et jeton en cookie `HttpOnly; Secure; SameSite=Strict`.
- Nouvelle clé locale `settings.account` = { e-mail, `vaultVersion`, `lastSyncAt` }, exclue de l'export JSON. Format de sauvegarde inchangé.

### API (JSON sur HTTPS, `https://api.<domaine>/v1`)

| Route | Corps | Réponse |
| --- | --- | --- |
| `POST /signup` | `{email}` | 202 toujours (FR-U1-3) |
| `POST /activate` | `{token, authKey}` | 204 ; 410 si lien invalide |
| `POST /login` | `{email, authKey, remember}` | 200 `{access, refresh?, encSalt}` ; 401 ; 429 + `retryAfter` |
| `POST /refresh` | `{refresh}` ou cookie | 200 nouveaux jetons ; 401 |
| `POST /logout`, `POST /logout-all` | — | 204 |
| `POST /password/forgot` | `{email}` | 202 toujours |
| `POST /password/reset` | `{token, authKey}` | 204 ; ferme toutes les sessions, vide `wrapped_key` |
| `POST /password/change` | `{oldAuthKey, newAuthKey, wrappedKey}` | 204 ; dossier inchangé (seule la clé enveloppe change) |
| `GET /vault` | — | 200 `{version, ciphertext, iv, wrappedKey, wrappedKeyRecovery}` ; 404 si vide |
| `PUT /vault` | `{version attendue, ciphertext, iv, wrappedKey, …}` | 200 `{version}` ; 409 si version différente (FR-U1-14) ; 413 au-delà de 5 Mo |
| `DELETE /account` | `{authKey}` | 204 ; tout est effacé |

Erreurs : `{code, message}` en français, sans détail interne. Versionnage par préfixe `/v1`.

## Architecture et décisions techniques

Trois blocs : l'appli (inchangée pour le calcul, plus un module `account.js`), une API Node.js avec sa base PostgreSQL, un service d'envoi d'e-mails. Le schéma d'ensemble est dans l'[étude](https://claude.ai/artifact/LNgDnQnNMaShxvPPcufW4P) (section Solution technique).

| Décision | Retenu | Options écartées | Compromis | À revoir quand |
| --- | --- | --- | --- | --- |
| D1 Identité | API maison Node.js LTS (\~12 routes), bibliothèque `argon2` | Keycloak hébergé ; fournisseur géré (Auth0, Firebase, Supabase) | Code de sécurité à notre charge, couvert par les tests ; en échange aucun fournisseur ni transfert hors UE | Connexion Google/Apple ou double authentification demandées |
| D2 Mot de passe jamais envoyé | L'appli envoie une `cle_connexion` dérivée (PBKDF2), le serveur en garde l'Argon2id | Envoyer le mot de passe ; protocole PAKE (OPAQUE) | Le serveur ne peut pas contrôler la longueur : l'appli applique LR-3 ; OPAQUE serait plus fort mais sans bibliothèque web mature et simple | Bibliothèque OPAQUE stable en JS |
| D3 Dérivation côté appareil | PBKDF2-SHA256 600 000 itérations via WebCrypto | Argon2id en WebAssembly | Moins résistant au matériel spécialisé qu'Argon2 ; mais natif, sans `wasm-unsafe-eval` dans la CSP ; le serveur rajoute Argon2id | WebCrypto propose Argon2 |
| D4 Chiffrement du dossier | AES-GCM 256, clé de dossier enveloppeée (mot de passe, code de secours) | Chiffrer directement par le mot de passe | Changer de mot de passe ne rechiffre pas le dossier | — |
| D5 Sessions | Jetons opaques aléatoires, empreintes en base, renouvellement tournant | JWT signés | Une lecture en base par appel ; révocation immédiate | Plus de 1 000 appels par seconde |
| D6 Synchronisation | Dossier entier chiffré, version optimiste, fusion F4 côté appareil | Synchro par enregistrement | Envoi de tout le dossier (< 1 Mo) ; réutilise la fusion existante | Dossier > 2 Mo ou plusieurs enfants (F8) |
| D7 Hébergement | PaaS ou conteneur chez un hébergeur français ou européen, PostgreSQL géré | VPS géré à la main | Un peu plus cher, mais sauvegardes et correctifs assurés | — |
| D8 E-mail | Service transactionnel hébergé dans l'UE, domaine signé SPF, DKIM, DMARC | SMTP maison | Dépendance à un prestataire, contrat art. 28 | — |
| D9 Liens d'activation | `https://<domaine>/activer#<jeton>` : App Links Android, Universal Links iOS, sinon page web | Schéma `paieassmat://` | Demande un domaine à nous et les fichiers d'association ; le fragment `#` n'apparaît pas dans les journaux du serveur web | — |

**Changements dans l'existant**

- `AndroidManifest.xml` : permission `INTERNET`, filtre d'intention App Links ; pont `Android` : `secretSave`, `secretLoad`, `secretClear` (Keystore).
- `index.html` : CSP + `connect-src 'self' https://api.<domaine>` ; `sw.js` ne met jamais en cache les appels à l'API.
- iOS : greffon Capacitor de Trousseau (Q4), Associated Domains.
- `app.js` : écrans Compte avant `missingSteps` ; `engine.js` inchangé ; nouveau `account.js` (clés, jetons, synchro) testé seul.
- Fiches des stores (données collectées, suppression de compte), politique de confidentialité et mentions légales.

## Sécurité, vie privée, conformité

### Menaces (STRIDE court)

| Menace | Exemple | Parade |
| --- | --- | --- |
| Usurpation | Essais de mots de passe en masse | NFR-U1-7, refus des mots de passe courants, e-mail à chaque changement |
| Altération | Dossier modifié sur le serveur | AES-GCM authentifie le contenu : un dossier altéré est refusé à l'ouverture |
| Répudiation | « Je n'ai pas supprimé mon compte » | Table `audit` (NFR-U1-12) |
| Fuite d'information | Vol de la base | Pas de mot de passe ni de clé ; empreintes Argon2id ; dossier chiffré ; e-mails seuls lisibles |
| Déni de service | Blocage volontaire d'un compte | Délai croissant sans blocage définitif, limites par IP |
| Élévation de privilèges | Lire le dossier d'un autre | Chaque route lit `account_id` du jeton seul, jamais d'un paramètre ; tests dédiés |
| Vol de jeton | Téléphone perdu | Jeton dans le Keystore ou le Trousseau ; « Se déconnecter de tous les appareils » ; réutilisation détectée |

### Secrets et chaîne logicielle

- Secrets (base, clé d'API e-mail) dans les variables de l'hébergeur, jamais dans le dépôt ; accès base réservé à l'API.
- Dépendances épinglées (`package-lock.json`), alertes Dependabot, `npm audit` bloquant en CI pour les failles hautes.

### Exigences légales reprises de l'étude

| LR | Couvert par |
| --- | --- |
| LR-1 empreinte Argon2id, rien en clair | D2, NFR-U1-3 |
| LR-2 HTTPS | NFR-U1-9 |
| LR-3 12 à 128 caractères, coller permis | FR-U1-5 |
| LR-4 limite d'essais | FR-U1-7, NFR-U1-7 |
| LR-5 liens 24 h et 1 h, usage unique | FR-U1-4, FR-U1-15, NFR-U1-8 |
| LR-6 pas d'énumération | FR-U1-3, FR-U1-15 |
| LR-7 rester connecté par jeton | FR-U1-8 |
| LR-8, LR-9 suppression dans l'appli et par le web | FR-U1-17, FR-U1-18 |
| LR-10 information avant inscription | FR-U1-2 |
| LR-11 durées | FR-U1-20 |
| LR-12 dossier chiffré | D4, FR-U1-13 |
| LR-13 journal, e-mail au changement | FR-U1-17, NFR-U1-12 |
| LR-14 procédure de violation | Livrable documentaire de la phase 1 |
| LR-15 aucun traceur hors authentification | Aucune mesure d'audience ajoutée |
| LR-16 e-mail prérempli, rien de redemandé | FR-U1-9, FR-U1-10 |
| LR-17 accessibilité | NFR-U1-10 |

**Livrables non logiciels de la phase 1** : politique de confidentialité, mentions légales, CGU, registre des traitements, contrats art. 28 (hébergeur, e-mail), procédure de violation, AIPD si le DPO la juge requise.

## Tests et acceptation

**Pyramide** : tests unitaires `node --test` pour `account.js` (clés, chiffrement, fusion) et pour chaque route de l'API sur une base PostgreSQL de test (service de la CI) ; e2e Playwright contre l'API locale et un faux service d'e-mail qui capture les liens ; vérification manuelle sur Android et iOS pour le Keystore, le Trousseau et les liens d'activation.

| Test | Couvre | Niveau | Scénario et attendu |
| --- | --- | --- | --- |
| TU1 | FR-U1-3, LR-6 | API | Inscription d'une adresse connue et inconnue : 202, même corps, écart de durée < 50 ms en médiane sur 20 essais |
| TU2 | FR-U1-4, NFR-U1-8 | API | Lien utilisé deux fois → 410 ; lien de 24 h 1 min → 410 ; nouveau lien → l'ancien 410 |
| TU3 | FR-U1-5 | e2e | Saisies différentes → message sous le 2e champ ; chaque bouton Afficher bascule son seul champ (`type` text/password, `aria-pressed`) |
| TU4 | FR-U1-5, LR-3 | unit | 11 caractères refusé, 12 accepté, 129 refusé, « motdepasse123 » refusé (liste courante), collage accepté |
| TU5 | D2, LR-1 | API | Après activation, la base ne contient ni le mot de passe ni `cle_connexion` en clair ; `auth_hash` commence par `$argon2id$` avec m=19456,t=2,p=1 |
| TU6 | FR-U1-7, NFR-U1-7 | API | 5 échecs → 429 avec `retryAfter` ≥ 60 ; 26e essai en 24 h → 429 ; 11e connexion par IP en 1 h → 429 |
| TU7 | FR-U1-8 | e2e | Case cochée : relance de l'appli → connecté ; décochée → écran Compte ; aucune trace du mot de passe dans IndexedDB, localStorage ni les préférences |
| TU8 | NFR-U1-8 | API | Jeton de renouvellement réutilisé → 401 et toute la famille révoquée |
| TU9 | FR-U1-9, LR-16 | e2e | Première connexion appareil vide : étape Parent, champ E-mail = e-mail du compte ; puis Second parent, Enfant, Contrat |
| TU10 | FR-U1-10 | e2e | Base v1.8.0 remplie (jeu de données de non-régression) + inscription : aucune étape affichée, dossier en ligne déchiffré = export JSON local octet pour octet |
| TU11 | FR-U1-11, N5 | e2e | Appareil 2 vide, connexion : dossier identique à l'appareil 1 (empreinte SHA-256 du JSON normalisé) |
| TU12 | FR-U1-12, FR-U1-14 | unit + API | Deux appareils modifient deux mois différents hors ligne : 409 puis fusion, les deux mois présents, version +2 |
| TU13 | FR-U1-13, NFR-U1-5 | e2e | Mode avion : saisie d'un mois, « En attente de réseau » ; retour réseau → envoyé en moins de 10 s |
| TU14 | D4 | unit | Un octet du chiffré modifié → déchiffrement refusé, message, données locales intactes |
| TU15 | FR-U1-15, FR-U1-16 | e2e | Réinitialisation : sessions fermées ; appareil 1 reconnecté renvoie le dossier ; appareil 2 le relit |
| TU16 | FR-U1-19 | unit | Code de secours déchiffre `wrapped_key_recovery` ; code faux refusé |
| TU17 | FR-U1-17 | API | Changement de mot de passe : ancien refusé ensuite, dossier lisible, e-mail d'information capturé |
| TU18 | FR-U1-18, LR-9 | API | Suppression : plus aucune ligne pour le compte dans `accounts`, `tokens`, `vaults` ; e-mail recréable |
| TU19 | Élévation de privilèges | API | Jeton du compte A sur `GET /vault` ne renvoie jamais le coffre de B |
| TU20 | FR-U1-1, N8 | e2e | « Continuer sans compte » : comportement v1.8.0, aucun appel réseau (journal Playwright vide) |
| TU21 | NFR-U1-2 | manuel | Connexion sur Android d'entrée de gamme : dérivation < 1,5 s |
| TU22 | NFR-U1-10 | e2e | axe-core sans violation AA sur les 6 écrans |
| TU23 | Non-régression | e2e | Suites existantes (regression, phase1, phase23, f6, f10, parent2, charte) au moins aussi vertes qu'avant |

**Définition de fini** : tous les tests ci-dessus verts en CI, sauf TU21 (manuel, consigné) ; livrables légaux de la phase 1 relus ; ligne U1 « Livré » dans `SPEC.md`.

## Feuille de route

Schéma (texte) : Phase 1 — Comptes (2.0.0, L) : serveur, inscription, lien, connexion, rester connecté, mot de passe oublié, assistant avec e-mail prérempli, suppression, textes légaux. Porte : relecture sécurité, fiches stores, textes relus, TU1–TU10 et TU17–TU23 verts. Phase 2 — Synchro (2.1.0, M) : dossier chiffré AES-GCM, envoi et fusion F4, nouvel appareil, code de secours, réinitialisation guidée. Porte : TU11–TU16 verts, essai réel sur 2 appareils Android et iOS. Phase 3 — Exploitation (2.2.0, S) : effacements automatiques, IP tronquée à 30 jours, sauvegardes testées, alertes. Porte : restauration testée, effacements vérifiés, AIPD tranchée (DPO).

Chaque phase se livre seule ; L ≈ 3 semaines, M ≈ 2, S ≈ 1 pour une personne. Phase 1 = FR-U1-1 à 10 (sans envoi du dossier), 15, 17, 18 et les livrables légaux ; phase 2 = FR-U1-10 (envoi), 11 à 14, 16, 19 ; phase 3 = FR-U1-20, NFR-U1-12 et 13. Préalables à la phase 1 : Q2 (domaine, hébergeur, e-mail) et Q6 (mentions légales).

## Risques, hypothèses, questions ouvertes

| Risque | Probabilité × impact | Parade |
| --- | --- | --- |
| Mot de passe oublié sans autre appareil ni code de secours : dossier en ligne perdu | Moyenne × moyen | Copie locale, export JSON (F4), code de secours proposé à l'activation, avertissement avant réinitialisation |
| Erreur de cryptographie maison | Faible × élevé | Seulement WebCrypto et `argon2`, aucun algorithme écrit à la main ; relecture sécurité externe avant la 2.0.0 |
| E-mails classés indésirables | Moyenne × moyen | SPF, DKIM, DMARC ; « Renvoyer le lien » ; texte sans lien raccourci |
| Refus d'un store (suppression de compte, fiche de données) | Moyenne × élevé | FR-U1-18 et page web livrés en phase 1 ; fiches mises à jour avant soumission |
| Conflits de synchronisation mal fusionnés | Faible × moyen | Fusion F4 déjà testée ; TU12 ; version optimiste |
| Dérivation trop lente sur vieux téléphones | Faible × faible | TU21 ; ajustable par configuration |
| Charge d'exploitation | Moyenne × moyen | Hébergement géré, alertes, sauvegardes testées (NFR-U1-13) |

**Hypothèses** : public majeur en France ; service gratuit ; un dossier par compte (un enfant, F8 non fait) ; l'éditeur dispose d'un nom de domaine.

**Questions ouvertes**

| Id | Question | Proposé par défaut | Qui décide |
| --- | --- | --- | --- |
| Q1 | Garder « Continuer sans compte » ? | Oui : respecte les utilisateurs actuels et la minimisation | Toi |
| Q2 | Nom de domaine, hébergeur et service d'e-mail | Prestataires français ou européens, données dans l'UE | Toi |
| Q3 | Où est hébergée la PWA ? Le cookie de session exige qu'elle soit sur le même domaine que l'API | Sous-domaine du même domaine ; sinon pas de « Rester connecté » sur le web | Toi |
| Q4 | Greffon Capacitor pour le Trousseau iOS | À choisir au développement (maintenu, compatible Capacitor 7) | Développement |
| Q5 | AIPD obligatoire ? Durées (7 jours, 3 ans, 12 mois) | Voir l'étude | DPO |
| Q6 | Raison sociale et coordonnées pour les mentions légales | — | Toi |

## Sources

Consultées le 28 novembre 2026.

- [Étude légale — Comptes utilisateurs (Paie Assmat)](https://claude.ai/artifact/LNgDnQnNMaShxvPPcufW4P) : LR-1 à LR-17 et leurs textes (CNIL 2022-100, RGPD, LCEN, stores).
- [OWASP, Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) : Argon2id m=19456, t=2, p=1 ; PBKDF2-HMAC-SHA256 600 000 itérations.
- [OWASP, Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) : message et durée identiques, jetons aléatoires à usage unique.
- [Android, App Links](https://developer.android.com/training/app-links) : liens vérifiés vers son propre site, Android 6 et plus.
- [CNIL, délibération 2022-100](https://www.cnil.fr/sites/cnil/files/atoms/files/deliberation-2022-100-du-21-juillet-2022_recommandation-aux-mots-de-passe.pdf) : § 32, 35, 43, 48-51, 58.
- Code du projet : `app.js` (assistant, `missingSteps`), `db.js`, `index.html` (CSP), `AndroidManifest.xml`, `build.gradle` (minSdk 24), specs 02, 04 et F4.
