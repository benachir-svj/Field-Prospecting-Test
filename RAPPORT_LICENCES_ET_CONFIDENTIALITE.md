# RAPPORT LICENCES ET CONFIDENTIALITÉ — Field Prospecting 3.0.0-RC1

Date : 22 décembre 2026  
Source des données : Lab Overture v2.2.1 (release `2026-12-16.0`, thème `places`, périmètre `[-7.75, 33.45, -7.45, 33.68]`).

> **Condition préalable à toute publication** : ce rapport documente les faits techniques observés dans les métadonnées. Il ne constitue **pas** un avis juridique. La validation juridique définitive reste obligatoire avant tout déploiement public.

## 1. Licences réellement observées dans les métadonnées sources

Comptage brut des occurrences dans `sources.license` (extrait de `b2b_manifest.json`) :

- **`CDLA-Permissive-2.0`** : `58 047` occurrences.
- **`Apache-2.0`** (Foursquare) : `424` occurrences.
- **`CC0-1.0`** (AllThePlaces) : `250` occurrences.

Aucune donnée OpenStreetMap (`ODbL`) n'est incluse dans la base B2B statique `data/b2b_*.json` (l'application conserve en revanche son fond de carte Leaflet/OSM existant avec son attribution dédiée dans `leaflet-loader.js`).

## 2. Obligations d'attribution et de redistribution

- Mention intégrée dans l'écran **Sources & licences** de l'application (`#page-settings`) :
  > `Contains data from Overture Maps Foundation (release: 2026-12-16.0).`
- Les licences permissives observées (`CDLA-Permissive-2.0`, `Apache-2.0`, `CC0-1.0`) autorisent généralement la réutilisation et la redistribution avec conservation des notices d'attribution et sans obligation de partage à l'identique (`share-alike`), sous réserve de validation juridique définitive.

## 3. Analyse des données personnelles potentielles (Loi 09-08 / CNDP Maroc)

Contrôles automatisés effectués sur `data/b2b_casablanca.json` (811 fiches) et `data/b2b_review.json` (557 fiches) :

- **Adresses e-mail** : le champ `emails` est absent des exports. Toutefois, un contrôle regex plein texte a détecté **1 motif ressemblant à une adresse e-mail** incrusté dans un champ texte de `b2b_review.json` (fiche `8509149f-a874-453b-ba1d-95b0fe6e3b82`, `Bon prix`). Il n'est pas reproduit dans ce rapport et devra être vérifié/nettoyé lors du prochain passage avant toute publication publique.
- **Téléphones (811 pistes retenues)** :
  - `327` lignes fixes marocaines au format valide (`+2125...`).
  - `412` numéros mobiles marocains au format valide (`+2126...` / `+2127...`) — susceptibles, dans le cas de petites structures ou entrepreneurs individuels, de correspondre à une ligne personnelle utilisée à titre professionnel.
  - `72` fiches sans numéro ou avec numéro invalide non exporté.
- **Réseaux sociaux** : aucun domaine de réseau social (`facebook.com`, `instagram.com`, etc.) n'est exporté comme site web exploitable.
- **Données CRM privées** : les clients ajoutés, notes, visites, opportunités, masquages (`non pertinent`) et signalements d'erreurs restent **strictement locaux sur l'appareil** (`localStorage` / sauvegardes exportées par l'utilisateur) et ne sont jamais transmis vers un serveur ni inclus dans `data/b2b_*.json`.

## 4. Points à valider juridiquement avant déploiement public

1. Confirmation des conditions d'hébergement actuelles (dépôt/hébergeur) vis-à-vis de la politique d'usage commercial et de la visibilité des fichiers statiques `data/b2b_*.json`.
2. Vérification de la conformité au titre de la loi marocaine **09-08** (traitement de numéros mobiles professionnels/personnels et conservation des signalements locaux).
3. Vérification de la fiche `8509149f-a874-453b-ba1d-95b0fe6e3b82` contenant un motif email dans `b2b_review.json`.
4. Rappel : **aucun scraping** de Télécontact, Kerix, Charika ou Kompass n'est intégré dans l'application.
