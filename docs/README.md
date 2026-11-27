# Documentation du projet

## Spécifications (`docs/specs/`)

| Fichier | Contenu | Livré |
|---|---|---|
| [01-evolutions-F0-F12.md](specs/01-evolutions-F0-F12.md) | Évolutions fonctionnelles F0 à F12 (profil, droits à congés, écran Pajemploi, paiements, sauvegarde…) | F0 à F4 en 1.1.0 |
| [02-multiplateforme.md](specs/02-multiplateforme.md) | Livrer sur web PC, AppGallery et iOS (FR-1 à FR-13, NFR-1 à NFR-10, décisions D1 à D7) | Phases 1 à 3 en 1.2.0 et 1.3.0, voir les réserves du README |
| [03-F6-F10-F12.md](specs/03-F6-F10-F12.md) | Vue annuelle (F6), récapitulatif PDF et image (F10) ; F12 (CMG) écartée | F6 en 1.4.0, F10 en 1.5.0 |
| [04-second-parent.md](specs/04-second-parent.md) | Second parent dans l'assistant et Réglages ; ne redemander que ce qui manque (FR-1 à FR-12, NFR-1 à NFR-8 ; préfixe `P2` dans les tests) | 1.6.0 |

Ces fichiers sont des exports du 1er novembre 2026 des documents d'origine (liens en tête de chaque fichier). **À partir de maintenant, la copie du dépôt est la référence** : toute évolution de spec se fait par PR, avec le code correspondant.

Les exigences sont encodées dans les tests (`tests/`) : les identifiants FR/NFR y apparaissent dans les noms de test.

## Autres documents
- Fiche et politique de confidentialité AppGallery : [`store/appgallery/`](../store/appgallery/)
- Historique par version : [`README.md`](../README.md)
