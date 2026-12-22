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
