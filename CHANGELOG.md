# CHANGELOG — Field Prospecting 3.0.0-RC1

Date : 22 décembre 2026  
Base : Field Prospecting 2.9.2 (`Isuzu-terrain-main/`)  
Données intégrées : Lab Overture v2.2.1 (release `2026-12-16.0`, non modifiées)

## Nouveautés principales

- **Module autonome Découverte B2B (`b2b-discovery.js` + `b2b-discovery.css`)** intégré dans l'onglet existant **Prospects (`page-map`)** via un sélecteur de mode (`Découverte B2B` / `Google / Import`).
- **Navigation principale préservée** : toujours exactement **5 boutons** dans `#bottomNav` (aucun 6e bouton).
- **Intégration intacte des données du Lab v2.2.1** dans `data/` (`b2b_manifest.json`, `b2b_casablanca.json` : 811 fiches, `b2b_review.json` : 557 fiches) avec vérification **SHA-256**, schéma, unicité des `overture_id` et périmètre GPS `[-7.75, 33.45, -7.45, 33.68]`.
- **Stockage hors ligne via IndexedDB (`fp3-b2b-cache`)** avec mise à jour atomique et conservation de la dernière version valide (`previous`). La base complète n'est jamais stockée dans `localStorage`.
- **Recherche instantanée multilingue (FR / AR / EN)** : normalisation des accents latins, recomposition `NFC` arabe, suppression des voyelles diacritiques/tatweel et normalisation `أ/إ/آ → ا`.
- **12 filtres compacts horizontaux** : Transport & logistique, Industrie, BTP & matériaux, Agro & froid, Distribution gros, Série N, Série F, Potentiel élevé, Téléphone dispo, À proximité (< 5 km), À vérifier (masqué par défaut), Concurrents (masqué par défaut).
- **Tri** par pertinence, distance à vol d'oiseau (position commercial distincte de la position entreprise), potentiel Isuzu et qualité des coordonnées.
- **Cartographie Leaflet réutilisée** (`leaflet-loader.js`) avec regroupement grille selon le zoom et marqueurs colorés par secteur.
- **Panneau inférieur (bottom sheet) iPhone** : fiche complète + 7 actions manuelles (Appeler, WhatsApp uniquement si numéro MA valide, Ouvrir le site pro, Itinéraire Google Maps gratuit, Ajouter au CRM avec contrôle doublon + statut initial `À qualifier` + prochaine action optionnelle, Marquer non pertinent, Signaler une erreur en local).
- **Surcouche d'audit non destructive (`AUDIT_NOTES`)** signalant les 7 cas identifiés (Victoria Design, Dynamic Logistic -DL, DFM medical dermo-esthetic, Ads DFM Amincissement, Hino hind, FedEx World Service Center, Ups Express Casablanca) sans altérer les JSON d'origine ni inventer d'informations.
- **Dashboard B2B local** dans `#page-dashboard` (calculé uniquement sur les actions enregistrées localement, sans synchronisation simulée).
- **Rubrique Sources et licences** dans `#page-settings` avec export JSON des signalements locaux.
- **Sauvegarde/restauration** étendue de façon rétrocompatible avec `_b2bFlags` (clés 2.9.2 et `schema: 6` inchangés).

## Inchangé

- Logo (`icon-192.png`, `icon-512.png`), `manifest.webmanifest`, `leaflet-loader.js` et toutes les clés de stockage existantes (`isuzu-terrain-local-v7`, `isuzu-terrain-local-3.0`, `fieldprospecting-last-backup`, `isuzu-google-maps-demo-key`, `fp-recent`).
- Les 29 colonnes CSV `COMPANY_COLUMNS` et les moteurs Google Places / Overpass / OCR existants.
- Aucune nouvelle API payante, aucune clé API intégrée au code, coût de fonctionnement cible : **0 DH**.


---

# Field Prospecting 2.9.2 (version corrective)

## Corrections
1. **Probabilité** : la probabilité de l’étape s’applique seulement si aucune valeur valide (0 à 100) n’existe. Les valeurs saisies sont conservées. Un 0 % ancien, ambigu, reste à 0 % et est signalé « à vérifier » (boutons « Appliquer » ou « Garder 0 % »).
2. **Prospects Google** : saisie facultative d’un nom confirmé par l’utilisateur après l’ajout. Aucun nom, téléphone, adresse ni position Google n’est enregistré par l’application. La position du commercial n’est jamais copiée sur une entreprise.
3. **Appeler / WhatsApp** : même préparation de note depuis les fiches, les résultats et la carte. Résultat « Non précisé » par défaut ; rien n’est enregistré sans validation. Pour un résultat non ajouté, « Ajouter prospect et noter » est proposé après le contact. Le message WhatsApp prérempli s’applique aussi aux résultats.
4. **Recherches récentes** : la ville est conservée.
5. **Mes comptes proches** : ne remplace plus la position de l’utilisateur.
6. **Requêtes Google** : plus d’appel de détails à l’ouverture d’une fiche (bouton « Voir les coordonnées Google ») ; le filtre de carte ne relance plus la recherche ; pas de second appel de détails pour un repère de la recherche affichée.
7. **CSV entreprises** : 8 colonnes ajoutées à la fin (favori et découverte), reprises à l’import. Les 21 colonnes d’origine ne changent pas.

## Inchangé
Logo, identité visuelle, clés de stockage, schéma de données (6). Fichiers modifiés : index.html, sw.js, README.txt ; ajout de CHANGELOG.md.

Les fonctions retirées volontairement ne sont pas rétablies.
