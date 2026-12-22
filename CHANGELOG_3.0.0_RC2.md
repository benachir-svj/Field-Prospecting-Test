# CHANGELOG — Field Prospecting 3.0.0-RC2 (corrective)

Date : 22 décembre 2026  
Statut : **Release Candidate 2 — Tests locaux uniquement (NO GO publication immédiate)**

## Corrections apportées depuis RC1

1. **Nettoyage confidentialité (`data/b2b_review.json`)** : suppression de l'unique motif e-mail corrompu détecté dans le champ `postal_code` de la fiche `8509149f-a874-453b-ba1d-95b0fe6e3b82` (`Bon prix`). Vérification confirmée : **0 motif e-mail** sur l'ensemble des 1 368 fiches (`b2b_casablanca.json` et `b2b_review.json`). Empreinte SHA-256 et taille mises à jour dans `data/b2b_manifest.json` avec mention `sanitization_note`.
2. **Compatibilité `normalizeDb()` pour la priorité CRM (`b2b-discovery.js`)** : la création de fiche depuis *Découverte B2B* utilise désormais `'A'` / `'B'` au lieu de `'Haute'` / `'Moyenne'`, afin que `normalizeDb()` dans `index.html` (`['A','B','C'].includes(c.priority)`) conserve intacte la priorité après rechargement ou restauration.
3. **Robustesse `renderDashboardB2B()` (`b2b-discovery.js`)** : ajout d'un garde `c.overtureId && flags.addedCrm[c.overtureId]` pour éviter toute correspondance sur `undefined`.
4. **Détection `file://` (`b2b-discovery.js`)** : message explicite si l'utilisateur tente d'ouvrir l'application directement sans serveur HTTP/HTTPS local.
5. **Alignement des identifiants RC2** : `3.0.0-RC2` dans `index.html`, `b2b-discovery.js` et cache `isuzu-terrain-v3.0.0-rc2` dans `sw.js`.

## Inchangé

- Logo (`icon-192.png`, `icon-512.png`), `manifest.webmanifest`, `leaflet-loader.js`, clés `localStorage` 2.9.2, `#bottomNav` à 5 boutons, `b2b_casablanca.json` (811 fiches intactes), aucune API payante, aucune modification GitHub et aucune publication.
