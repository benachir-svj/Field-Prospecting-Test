# RAPPORT DE TESTS — Field Prospecting 3.0.0-RC3

Date : 22 décembre 2026  
Environnement d'exécution : sandbox Linux (Python 3 + Node.js `v18.20.4`).

> **Aucune publication GitHub et aucune manipulation technique requise de Ben.** Les tests sur véritable iPhone/Safari restent à exécuter après validation de Dot.

## 1. Trois corrections RC3 vérifiées

| Correction demandée par Dot | Implémentation | Preuve de test exécuté |
|---|---|---|
| **Taux de conversion par entreprise distincte** | `oppsCompanyIds = new Set(b2bOpps.map(o => o.companyId))` dans `renderDashboardB2B()` (`b2b-discovery.js`) ; libellé `Conversion (ent. distinctes)`. | **Réussi** (Node.js) : simulation `3` opportunités sur `1` entreprise parmi `2` ajoutées au CRM → **`50 %`** (et non `150 %`), compteur d'opportunités brutes conservé à **`3`**. |
| **Vérification SHA-256 obligatoire sans contournement** | `sha256Hex()` lève une erreur explicite si `crypto.subtle.digest` est indisponible ; `fetchVerifiedJson()` exige un hash hexadécimal de 64 caractères pour tout fichier de données (seul `b2b_manifest.json` est lu en premier pour obtenir les empreintes attendues). | **Réussi** (Node.js) : rejet explicite lorsque `crypto` est absent, lorsque le hash attendu est vide (`''`) ou invalide (`'abc'`). |
| **Contrôle global des identifiants entre les deux bases JSON** | Nouvelle fonction `validateNoCrossDatasetDuplicates(retenus, review)` appelée systématiquement au chargement réseau **et** au rechargement depuis le cache IndexedDB. | **Réussi** (Node.js) : **0 doublon** entre `b2b_casablanca.json` (811 fiches) et `b2b_review.json` (557 fiches) ; rejet explicite d'un doublon synthétique inter-bases. |

## 2. Contrôles de non-régression exécutés et réussis

- `node --check` : `b2b-discovery.js`, `sw.js`, `leaflet-loader.js` et le script inline de `index.html` (**0 erreur**).
- Intégrité SHA-256 et tailles exactes de `data/b2b_casablanca.json` et `data/b2b_review.json` conformes à `data/b2b_manifest.json`.
- **0 motif e-mail** dans les deux bases JSON (`1 368` fiches).
- Logo (`icon-192.png`, `icon-512.png`), `manifest.webmanifest` et `leaflet-loader.js` strictement inchangés (SHA-256 identique à 2.9.2).
- `#bottomNav` conservé à exactement **5 boutons**.
- Version et cache alignés sur **`3.0.0-RC3`** / **`isuzu-terrain-v3.0.0-rc3`**.

## 3. Tests restant à effectuer sur iPhone / Safari (après validation de Dot)

- Chargement en mode PWA (HTTPS/hébergement de test sans serveur local demandé à Ben).
- Ergonomie une main, recherche FR/AR/EN, 12 filtres, carte Leaflet et géolocalisation GPS.
- Panneau inférieur (*bottom sheet*), Appeler, WhatsApp, Itinéraire Maps, Ajout CRM (priorité `A`/`B` et statut `À qualifier`), Dashboard B2B.
- Mode hors ligne (IndexedDB `fp3-b2b-cache`), sauvegarde/restauration `.enc` / JSON avec `_b2bFlags` et vérification de migration depuis 2.9.2.
