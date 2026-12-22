# RAPPORT DE TESTS — Field Prospecting 3.0.0-RC1

Date : 22 décembre 2026  
Environnement d'exécution : sandbox Linux (Python 3 + Node.js `v18.20.4`).

> **Principe de sincérité** : aucun test nécessitant un véritable navigateur Safari iPhone, un GPS réel ou une action utilisateur sur écran tactile n'est déclaré réussi ici.

## 1. Tests réellement exécutés et réussis

| Test | Méthode exécutée | Résultat |
|---|---|---|
| Intégrité SHA-256 des fichiers JSON Lab v2.2.1 | `sha256sum` + vérification contre `b2b_manifest.json` | **Réussi** (`b2b_casablanca.json` : 811 fiches, `b2b_review.json` : 557 fiches, total 1 368 fiches) |
| Validation de schéma, unicité ID et périmètre GPS | `validateDatasetPayload` exécuté sur les 1 368 fiches réelles sous Node.js | **Réussi** (0 ID manquant/dupliqué, 0 GPS hors bbox `[-7.75, 33.45, -7.45, 33.68]`) |
| Séparation des concurrents | Contrôle exhaustif sur `b2b_casablanca.json` | **Réussi** (0 concurrent dans les 811 pistes retenues) |
| Syntaxe JavaScript globale | `node --check` sur `b2b-discovery.js`, `sw.js`, `leaflet-loader.js` et le script inline de `index.html` | **Réussi** (0 erreur de syntaxe) |
| Normalisation multilingue FR / AR | Tests unitaires Node.js sur `normText()` | **Réussi** après correction d'un bug réel détecté (`NFKD` décomposait `ئ` arabe ; corrigé par recomposition `NFC` + suppression tatweel/tashkeel) |
| Calcul distance `haversineKm()` | Test unitaire Node.js sur coordonnées de Casablanca | **Réussi** (≈ 1,11 km pour `Δlat = 0,01°`) |
| Validation téléphones marocains | Tests unitaires Node.js (`isValidMaPhone()`) | **Réussi** (fixes `+2125...` et mobiles `+2126/+2127...` acceptés ; numéros invalides/absents rejetés) |
| Rejet des payloads invalides | Tests unitaires Node.js (ID dupliqué, GPS hors bbox, ID manquant) | **Réussi** (exceptions levées comme attendu) |
| Présence des 7 notes d'audit ciblées | Vérification des 7 `overture_id` dans `AUDIT_NOTES` | **Réussi** (Victoria Design, Dynamic Logistic -DL, DFM medical, Ads DFM, Hino hind, FedEx, Ups Express) |
| Conservation du logo et des fichiers sensibles | Comparaison SHA-256 contre 2.9.2 (`icon-192.png`, `icon-512.png`, `manifest.webmanifest`, `leaflet-loader.js`) | **Réussi** (strictement identiques bit à bit) |
| Conservation de `#bottomNav` à 5 boutons | Analyse regex du DOM `index.html` | **Réussi** (exactement 5 boutons) |
| Conservation des clés `localStorage` et absence de clé API | Analyse statique de `index.html` et `b2b-discovery.js` | **Réussi** (5 clés historiques intactes, 0 motif `AIza...`) |
| Alignement Service Worker | Contrôle croisé `sw.js` / `index.html` | **Réussi** (`isuzu-terrain-v3.0.0`, `b2b-discovery.js` et `b2b-discovery.css` dans `SHELL`) |
| Absence de `localStorage` pour la base B2B | Audit statique de `b2b-discovery.js` | **Réussi** (base stockée dans IndexedDB `fp3-b2b-cache`) |

## 2. Tests restant à effectuer sur un véritable iPhone / Safari

Ces tests **n'ont pas été exécutés** dans le sandbox et doivent être validés par Ben lors de la recette RC1 :

- Chargement complet en mode PWA (« Sur l'écran d'accueil ») sur Safari iOS et ergonomie à une main.
- Recherche instantanée avec clavier arabe, français et anglais + fluidité des 12 filtres combinés.
- Affichage de la carte Leaflet, regroupement des marqueurs au zoom/dézoom et lisibilité des couleurs par secteur.
- Autorisation GPS iPhone (`GPS`) et vérification que la position du commercial n'est jamais copiée sur une entreprise.
- Ouverture effective du panneau inférieur (*bottom sheet*), actions **Appeler (`tel:`)**, **WhatsApp (`wa.me`)**, **Ouvrir le site**, **Itinéraire Google Maps**.
- Flux complet **Ajouter au CRM** : avertissement doublon, modification des champs préremplis, enregistrement avec statut `À qualifier`, création d'une prochaine action dans Agenda.
- Persistance après fermeture forcée de Safari et mode **hors ligne** (mode avion).
- Sauvegarde chiffrée (`.enc`) / JSON et restauration incluant `_b2bFlags`.
- Simulation d'une mise à jour B2B échouée (vérification de la conservation de la dernière base valide).
- Vérification visuelle de migration depuis une vraie sauvegarde `2.9.2` sans perte de données CRM.
- Audit réseau (Safari Web Inspector) confirmant 0 appel vers une API payante non autorisée.
