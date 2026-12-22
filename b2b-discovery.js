/* Field Prospecting 3.0.0 — Moteur Découverte B2B (autonome, 0 DH, hors ligne) */
(function () {
  'use strict';

  const B2B_ENGINE_VERSION = '3.0.0-RC3';
  const IDB_NAME = 'fp3-b2b-cache';
  const IDB_VERSION = 1;
  const IDB_STORE = 'datasets';
  const FLAGS_KEY = 'fp3-b2b-flags-v1';
  const MANIFEST_URL = './data/b2b_manifest.json';
  const CASABLANCA_URL = './data/b2b_casablanca.json';
  const REVIEW_URL = './data/b2b_review.json';
  const BBOX = { west: -7.75, south: 33.45, east: -7.45, north: 33.68 };
  const PAGE_SIZE = 40;

  const SECTOR_COLORS = {
    'Transport, logistique et messagerie': '#b7202d',
    'Industrie': '#2c5282',
    'BTP et matériaux de construction': '#c05621',
    'Agroalimentaire et froid': '#006959',
    'Distribution de gros': '#6b46c1',
    'Concurrent Isuzu': '#4a5568',
  };

  // Surcouche d'audit documentée et non destructive (les fichiers JSON Lab v2.2.1 restent intacts)
  const AUDIT_NOTES = {
    '253a45d7-e365-4137-9eb7-0125115e5bd8': {
      badge: 'À qualifier',
      note: 'Audit : « Victoria Design » est classé via storage_facility. Son activité réelle reste à qualifier sur le terrain avant toute prospection.',
      forceReviewHint: true,
    },
    'dd5c02de-bc34-4371-93b7-7e1a88eac207': {
      badge: 'Vérifier fret/passagers',
      note: 'Audit : « Dynamic Logistic -DL » — risque de confusion entre transport de marchandises et transport de personnes / conseil. À confirmer lors de la qualification.',
    },
    '523ab0d3-9f4f-480e-9488-25f0b9945c7f': {
      badge: 'Faux positif concurrent possible',
      note: 'Audit : « DFM medical dermo-esthetic » a été signalé comme concurrent (Dongfeng) via le sigle « DFM ». Probable faux positif médical/esthétique ; à confirmer manuellement.',
      possibleFalsePositiveCompetitor: true,
    },
    '4ce078ff-2b41-4eab-8a2c-fc68f8a82e13': {
      badge: 'Faux positif concurrent possible',
      note: 'Audit : « Ads DFM Amincissement » a été signalé comme concurrent (Dongfeng) via le sigle « DFM ». Probable faux positif ; à confirmer manuellement.',
      possibleFalsePositiveCompetitor: true,
    },
    'c5e5072c-2855-41dc-8226-f5be6bc62cce': {
      badge: 'Faux positif concurrent possible',
      note: 'Audit : « Hino hind » a été signalé comme concurrent (Hino). Possible homonymie de nom propre ; à confirmer manuellement.',
      possibleFalsePositiveCompetitor: true,
    },
    '3d716a2c-9b3d-4fe7-9b6d-357011ba9e25': {
      badge: 'Point de service vs flotte',
      note: 'Audit : « FedEx World Service Center » est un point de service / dépôt client. Identifier le décideur flotte ou siège régional si prospection Isuzu.',
    },
    '166bef9a-263e-4164-ace3-8b24e79a4073': {
      badge: 'Point de service vs flotte',
      note: 'Audit : « Ups Express Casablanca » peut désigner un point de service local. Distinguer le guichet du décideur flotte national.',
    },
  };

  const CHIPS = [
    { id: 'sec_transport', label: 'Transport & log.', type: 'sector', val: 'Transport, logistique et messagerie' },
    { id: 'sec_industrie', label: 'Industrie', type: 'sector', val: 'Industrie' },
    { id: 'sec_btp', label: 'BTP & matériaux', type: 'sector', val: 'BTP et matériaux de construction' },
    { id: 'sec_agro', label: 'Agro & froid', type: 'sector', val: 'Agroalimentaire et froid' },
    { id: 'sec_distrib', label: 'Distribution gros', type: 'sector', val: 'Distribution de gros' },
    { id: 'serie_n', label: 'Série N', type: 'toggle' },
    { id: 'serie_f', label: 'Série F', type: 'toggle' },
    { id: 'pot_high', label: 'Potentiel élevé', type: 'toggle' },
    { id: 'has_phone', label: 'Téléphone dispo', type: 'toggle' },
    { id: 'near', label: 'À proximité', type: 'toggle' },
    { id: 'show_review', label: 'À vérifier', type: 'toggle', warn: true },
    { id: 'show_comp', label: 'Concurrents', type: 'toggle', warn: true },
  ];

  // État mémoire
  const state = {
    mode: 'b2b', // 'b2b' | 'classic'
    view: 'list', // 'list' | 'map'
    initialized: false,
    loading: false,
    error: '',
    manifest: null,
    retenus: [],
    review: [],
    byId: new Map(),
    userGps: null, // Position GPS DU COMMERCIAL uniquement (jamais copiée sur une entreprise)
    query: '',
    activeChips: new Set(),
    sort: 'relevance',
    limit: PAGE_SIZE,
    mapInstance: null,
    mapLayer: null,
    userMarker: null,
    lastSourceLabel: '',
    filtered: [],
  };

  // Utilitaires purs
  function esc(x) {
    return String(x ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function normText(s) {
    return String(s || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .normalize('NFC')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .toLowerCase()
      .replace(/[^\w\u0600-\u06FF\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function fmtDist(km) {
    if (!Number.isFinite(km)) return '';
    return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1).replace('.', ',') + ' km';
  }

  function isValidMaPhone(rec) {
    if (!rec || !rec.phone_e164) return false;
    return /^\+212[567]\d{8}$/.test(rec.phone_e164) &&
      String(rec.phone_format_status || '').startsWith('valide_format_');
  }

  function waDigits(e164) {
    return String(e164 || '').replace(/\D/g, '');
  }

  function googleMapsDirUrl(rec) {
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' +
      encodeURIComponent(rec.lat + ',' + rec.lon);
  }

  // Stockage séparé des qualifications / masquages / signalements (léger, dans localStorage dédié)
  function loadFlags() {
    try {
      const raw = localStorage.getItem(FLAGS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        return {
          version: 1,
          dismissed: parsed.dismissed && typeof parsed.dismissed === 'object' ? parsed.dismissed : {},
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
          addedCrm: parsed.addedCrm && typeof parsed.addedCrm === 'object' ? parsed.addedCrm : {},
        };
      }
    } catch (e) {}
    return { version: 1, dismissed: {}, reports: [], addedCrm: {} };
  }

  function saveFlags(flags) {
    try {
      localStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
      return true;
    } catch (e) {
      return false;
    }
  }

  function mergeFlags(imported) {
    if (!imported || typeof imported !== 'object') return false;
    const cur = loadFlags();
    if (imported.dismissed && typeof imported.dismissed === 'object') {
      Object.assign(cur.dismissed, imported.dismissed);
    }
    if (imported.addedCrm && typeof imported.addedCrm === 'object') {
      Object.assign(cur.addedCrm, imported.addedCrm);
    }
    if (Array.isArray(imported.reports)) {
      const seen = new Set(cur.reports.map(r => r.id));
      for (const r of imported.reports) {
        if (r && r.id && !seen.has(r.id)) cur.reports.push(r);
      }
    }
    return saveFlags(cur);
  }

  // IndexedDB pour la base B2B statique (évite localStorage ~5 Mo sur Safari iOS)
  function openIdb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB indisponible'));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = e => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains(IDB_STORE)) d.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
    });
  }

  async function idbGet(key) {
    try {
      const db = await openIdb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      return null;
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await openIdb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).put(val, key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      return false;
    }
  }

  // Vérification SHA-256 OBLIGATOIRE sans contournement (Web Crypto)
  async function sha256Hex(arrayBuffer) {
    if (!window.crypto || !crypto.subtle || typeof crypto.subtle.digest !== 'function') {
      throw new Error('Vérification SHA-256 obligatoire indisponible (Web Crypto requis).');
    }
    const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function validateDatasetPayload(payload, label, bbox) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.records)) {
      throw new Error(label + ' : format JSON invalide (records manquant)');
    }
    const seen = new Set();
    for (let i = 0; i < payload.records.length; i++) {
      const r = payload.records[i];
      if (!r || typeof r !== 'object' || !r.overture_id || typeof r.overture_id !== 'string') {
        throw new Error(label + ' : identifiant manquant à l’index ' + i);
      }
      if (seen.has(r.overture_id)) {
        throw new Error(label + ' : identifiant dupliqué (' + r.overture_id + ')');
      }
      seen.add(r.overture_id);
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) {
        throw new Error(label + ' : GPS invalide pour ' + r.overture_id);
      }
      if (r.lon < bbox.west || r.lon > bbox.east || r.lat < bbox.south || r.lat > bbox.north) {
        throw new Error(label + ' : GPS hors bbox pour ' + r.overture_id);
      }
    }
    return true;
  }

  function validateNoCrossDatasetDuplicates(retenus, review) {
    const seen = new Set();
    for (const r of retenus) {
      if (!r || !r.overture_id) continue;
      seen.add(r.overture_id);
    }
    for (const r of review) {
      if (!r || !r.overture_id) continue;
      if (seen.has(r.overture_id)) {
        throw new Error('Identifiant dupliqué entre b2b_casablanca.json et b2b_review.json : ' + r.overture_id);
      }
    }
    return true;
  }

  async function fetchVerifiedJson(url, expectedSha256, label, requireHash) {
    const shouldVerify = requireHash !== false;
    if (shouldVerify && (typeof expectedSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(expectedSha256))) {
      throw new Error(label + ' : empreinte SHA-256 attendue absente ou invalide');
    }
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(label + ' inaccessible (HTTP ' + res.status + ')');
    const buf = await res.arrayBuffer();
    if (shouldVerify) {
      const actual = await sha256Hex(buf);
      if (!actual || actual.toLowerCase() !== expectedSha256.toLowerCase()) {
        throw new Error(label + ' : empreinte SHA-256 non conforme');
      }
    }
    const text = new TextDecoder('utf-8').decode(buf);
    return JSON.parse(text);
  }

  function hydrateRecords(manifest, retenus, review) {
    state.manifest = manifest;
    state.retenus = retenus;
    state.review = review;
    state.byId.clear();

    const prep = (r, bucket) => {
      r._bucket = bucket; // 'retenu' | 'review'
      r._audit = AUDIT_NOTES[r.overture_id] || null;
      r._searchBlob = normText([
        r.name,
        r.brand_primary,
        r.sector_isuzu,
        r.taxonomy_primary,
        (r.taxonomy_alternates || []).join(' '),
        r.address,
        r.city_raw,
        r.zone_geo,
        (r.name_search_tokens || []).join(' '),
      ].join(' '));
      state.byId.set(r.overture_id, r);
    };
    for (const r of retenus) prep(r, 'retenu');
    for (const r of review) prep(r, 'review');
  }

  // Chargement avec mise à jour atomique & conservation de la dernière version valide
  async function loadDatabase(forceCheck) {
    if (location.protocol === 'file:') {
      renderStatus('Serveur HTTP/HTTPS requis pour charger data/*.json');
      const listEl = document.getElementById('b2bList');
      if (listEl) listEl.innerHTML = '<div class="b2b-alert-box">Ouvre l’application via un serveur HTTP/HTTPS local (les navigateurs bloquent <code>fetch</code> en <code>file://</code>).</div>';
      return;
    }
    if (state.loading) return;
    state.loading = true;
    state.error = '';
    renderStatus('Vérification de la base B2B…');

    const cachedActive = await idbGet('active');

    // Si on a déjà une base valide en cache et pas de vérification forcée, l'afficher immédiatement
    if (cachedActive && cachedActive.manifest && !forceCheck && !state.initialized) {
      try {
        validateDatasetPayload({ records: cachedActive.retenus }, 'cache retenus', BBOX);
        validateDatasetPayload({ records: cachedActive.review }, 'cache review', BBOX);
        validateNoCrossDatasetDuplicates(cachedActive.retenus, cachedActive.review);
        hydrateRecords(cachedActive.manifest, cachedActive.retenus, cachedActive.review);
        state.lastSourceLabel = 'Cache hors ligne';
        state.initialized = true;
        renderAll();
      } catch (e) {
        console.warn('Cache B2B invalide, rechargement réseau…', e);
      }
    }

    try {
      const manifest = await fetchVerifiedJson(MANIFEST_URL, null, 'manifest', false);
      if (!manifest || !manifest.files || !manifest.files['b2b_casablanca.json'] || !manifest.files['b2b_review.json']) {
        throw new Error('Manifeste B2B incomplet');
      }
      const sameVersion = cachedActive && cachedActive.manifest &&
        cachedActive.manifest.dataset_version === manifest.dataset_version &&
        cachedActive.manifest.files['b2b_casablanca.json']?.sha256 === manifest.files['b2b_casablanca.json'].sha256 &&
        cachedActive.manifest.files['b2b_review.json']?.sha256 === manifest.files['b2b_review.json'].sha256;

      if (sameVersion && state.initialized && !forceCheck) {
        state.loading = false;
        renderStatus('À jour (v' + manifest.overture_release + ')');
        return;
      }

      const bbox = manifest.bbox || BBOX;
      const [casaJson, revJson] = await Promise.all([
        fetchVerifiedJson(CASABLANCA_URL, manifest.files['b2b_casablanca.json'].sha256, 'b2b_casablanca.json'),
        fetchVerifiedJson(REVIEW_URL, manifest.files['b2b_review.json'].sha256, 'b2b_review.json'),
      ]);

      validateDatasetPayload(casaJson, 'b2b_casablanca.json', bbox);
      validateDatasetPayload(revJson, 'b2b_review.json', bbox);
      validateNoCrossDatasetDuplicates(casaJson.records, revJson.records);

      // Bascule atomique : sauvegarde l'ancienne version valide sous 'previous'
      if (cachedActive && cachedActive.manifest) {
        await idbSet('previous', cachedActive);
      }
      const bundle = {
        manifest,
        retenus: casaJson.records,
        review: revJson.records,
        savedAt: new Date().toISOString(),
      };
      await idbSet('active', bundle);
      hydrateRecords(manifest, casaJson.records, revJson.records);
      state.lastSourceLabel = 'Base vérifiée (SHA-256 OK)';
      state.initialized = true;
      state.loading = false;
      renderAll();
      if (forceCheck) window.FP_CORE?.flash('Base B2B vérifiée et mise à jour (' + manifest.counts.retenus + ' retenus).');
    } catch (err) {
      state.loading = false;
      if (state.initialized) {
        renderStatus('Hors ligne — dernière base valide conservée');
        if (forceCheck) window.FP_CORE?.flash('Mise à jour impossible. Dernière base valide conservée.');
        return;
      }
      if (cachedActive && cachedActive.manifest) {
        hydrateRecords(cachedActive.manifest, cachedActive.retenus, cachedActive.review);
        state.lastSourceLabel = 'Cache hors ligne (repli)';
        state.initialized = true;
        renderAll();
      } else {
        const prev = await idbGet('previous');
        if (prev && prev.manifest) {
          hydrateRecords(prev.manifest, prev.retenus, prev.review);
          state.lastSourceLabel = 'Version précédente restaurée';
          state.initialized = true;
          renderAll();
        } else {
          state.error = String(err.message || err);
          renderStatus('Base B2B indisponible : ' + state.error);
          const listEl = document.getElementById('b2bList');
          if (listEl) {
            listEl.innerHTML = '<div class="b2b-alert-box">Impossible de charger la base B2B (' + esc(state.error) + ').<br>Vérifie que l’application est servie via HTTP/HTTPS (ex. serveur local ou GitHub Pages) avec le dossier <code>data/</code>.</div>';
          }
        }
      }
    }
  }

  // Filtrage & tri
  function matchesGamme(rec, target) {
    const g = String(rec.gamme_cible_probable || '').toUpperCase();
    return target === 'N' ? g.includes('N') : g.includes('F');
  }

  function applyFilters() {
    const flags = loadFlags();
    const qNorm = normText(state.query);
    const qTokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];
    const activeSectors = [];
    for (const c of CHIPS) {
      if (c.type === 'sector' && state.activeChips.has(c.id)) activeSectors.push(c.val);
    }
    const wantReview = state.activeChips.has('show_review');
    const wantComp = state.activeChips.has('show_comp');
    const wantN = state.activeChips.has('serie_n');
    const wantF = state.activeChips.has('serie_f');
    const wantPotHigh = state.activeChips.has('pot_high');
    const wantPhone = state.activeChips.has('has_phone');
    const wantNear = state.activeChips.has('near');

    const pool = wantReview || wantComp ? state.retenus.concat(state.review) : state.retenus;
    const out = [];

    for (const r of pool) {
      // Concurrents masqués par défaut, consultables uniquement via le filtre dédié
      if (r.is_competitor && !wantComp) continue;
      // Pistes à vérifier masquées par défaut (sauf si filtre "À vérifier" ou "Concurrents" pour un concurrent)
      if (r._bucket === 'review' && !r.is_competitor && !wantReview) continue;

      if (activeSectors.length && !activeSectors.includes(r.sector_isuzu)) continue;
      if (wantN && !matchesGamme(r, 'N')) continue;
      if (wantF && !matchesGamme(r, 'F')) continue;
      if (wantPotHigh && Number(r.score_potentiel_isuzu_nf || 0) < 70) continue;
      if (wantPhone && !isValidMaPhone(r)) continue;

      const distKm = state.userGps
        ? haversineKm(state.userGps.lat, state.userGps.lon, r.lat, r.lon)
        : null;
      if (wantNear) {
        if (!state.userGps || distKm === null || distKm > 5) continue;
      }

      let relScore = 0;
      if (qTokens.length) {
        let ok = true;
        for (const tok of qTokens) {
          if (!r._searchBlob.includes(tok)) {
            ok = false;
            break;
          }
          if (normText(r.name).startsWith(tok)) relScore += 20;
          else if (normText(r.name).includes(tok)) relScore += 12;
          else relScore += 4;
        }
        if (!ok) continue;
      }

      out.push({
        rec: r,
        distKm,
        relScore: relScore + (Number(r.score_potentiel_isuzu_nf || 0) / 10),
        dismissed: !!flags.dismissed[r.overture_id],
        inCrm: !!findCrmMatch(r),
      });
    }

    // Tri
    out.sort((a, b) => {
      // Les fiches masquées "non pertinentes" descendent en bas de liste si visibles
      if (a.dismissed !== b.dismissed) return a.dismissed ? 1 : -1;
      if (state.sort === 'distance') {
        const da = a.distKm ?? 999999;
        const db = b.distKm ?? 999999;
        return da - db;
      }
      if (state.sort === 'potential') {
        return (b.rec.score_potentiel_isuzu_nf || 0) - (a.rec.score_potentiel_isuzu_nf || 0) ||
          (b.rec.score_fiabilite_joignabilite || 0) - (a.rec.score_fiabilite_joignabilite || 0);
      }
      if (state.sort === 'quality') {
        return (b.rec.score_fiabilite_joignabilite || 0) - (a.rec.score_fiabilite_joignabilite || 0) ||
          (b.rec.score_potentiel_isuzu_nf || 0) - (a.rec.score_potentiel_isuzu_nf || 0);
      }
      // Pertinence par défaut
      return b.relScore - a.relScore ||
        (b.rec.score_potentiel_isuzu_nf || 0) - (a.rec.score_potentiel_isuzu_nf || 0);
    });

    state.filtered = out;
    return out;
  }

  // Rapprochement doublon avec le CRM privé existant (lecture seule)
  function findCrmMatch(rec) {
    const core = window.FP_CORE;
    if (!core || !core.db || !core.db.companies) return null;
    const pk = isValidMaPhone(rec) ? core.phoneKey(rec.phone_e164) : '';
    const nm = core.normStr(rec.name);
    for (const c of Object.values(core.db.companies)) {
      if (!c) continue;
      if (c.overtureId && c.overtureId === rec.overture_id) return c;
      if (pk && (core.phoneKey(c.phone) === pk || core.phoneKey(c.contactPhone) === pk)) return c;
      if (nm && core.normStr(c.name) === nm) return c;
    }
    return null;
  }

  // Rendu UI principal
  function renderStatus(msg) {
    const el = document.getElementById('b2bStatus');
    if (el) el.textContent = msg;
  }

  function renderChips() {
    const wrap = document.getElementById('b2bChips');
    if (!wrap) return;
    wrap.innerHTML = CHIPS.map(c =>
      '<button type="button" class="b2b-chip' +
      (c.warn ? ' b2b-chip-warn' : '') +
      (state.activeChips.has(c.id) ? ' on' : '') +
      '" data-b2b-chip="' + c.id + '">' + esc(c.label) + '</button>'
    ).join('');
  }

  function renderList() {
    const listEl = document.getElementById('b2bList');
    const countEl = document.getElementById('b2bCount');
    const moreBtn = document.getElementById('b2bLoadMore');
    if (!listEl || !countEl) return;

    const total = state.filtered.length;
    countEl.textContent = total + ' piste' + (total > 1 ? 's' : '') +
      (state.activeChips.has('show_review') || state.activeChips.has('show_comp') ? ' (incl. filtres avancés)' : '');

    if (!total) {
      listEl.innerHTML = '<div class="hint" style="padding:18px;text-align:center;">Aucune entreprise ne correspond aux filtres actifs.</div>';
      if (moreBtn) moreBtn.hidden = true;
      return;
    }

    const slice = state.filtered.slice(0, state.limit);
    listEl.innerHTML = slice.map(item => {
      const r = item.rec;
      const pot = Number(r.score_potentiel_isuzu_nf || 0);
      const fiab = Number(r.score_fiabilite_joignabilite || 0);
      const potCls = pot >= 70 ? 'b2b-badge-pot-high' : pot >= 50 ? 'b2b-badge-pot-mid' : '';
      const badges = [];
      if (r.sector_isuzu) badges.push('<span class="b2b-badge">' + esc(r.sector_isuzu) + '</span>');
      if (r.gamme_cible_probable) badges.push('<span class="b2b-badge ' + potCls + '">Série ' + esc(r.gamme_cible_probable) + ' · ' + pot + '</span>');
      badges.push('<span class="b2b-badge' + (fiab >= 80 ? ' b2b-badge-fiab-high' : '') + '">Qualité ' + fiab + '</span>');
      if (isValidMaPhone(r)) badges.push('<span class="b2b-badge b2b-badge-unverif">Tél. non vérifié</span>');
      if (r.is_competitor) badges.push('<span class="b2b-badge b2b-badge-comp">Concurrent : ' + esc(r.competitor_brand) + '</span>');
      else if (r._bucket === 'review') badges.push('<span class="b2b-badge b2b-badge-warn">À vérifier</span>');
      if (r.duplicate_exact_flag || r.duplicate_suspect_flag) badges.push('<span class="b2b-badge b2b-badge-dup">Doublon possible</span>');
      if (item.inCrm) badges.push('<span class="b2b-badge b2b-badge-crm">Dans CRM</span>');
      if (item.dismissed) badges.push('<span class="b2b-badge">Masqué (non pertinent)</span>');
      if (r._audit) badges.push('<span class="b2b-badge b2b-badge-warn">' + esc(r._audit.badge) + '</span>');

      return '<button type="button" class="b2b-card" data-b2b-open="' + esc(r.overture_id) + '">' +
        '<div class="b2b-card-top">' +
        '<h3 class="b2b-card-title">' + esc(r.name) + '</h3>' +
        (item.distKm !== null ? '<span class="b2b-card-dist">' + esc(fmtDist(item.distKm)) + '</span>' : '') +
        '</div>' +
        '<div class="b2b-card-sub">' + esc(r.address || r.zone_geo || 'Casablanca') +
        (r.taxonomy_primary ? ' · ' + esc(r.taxonomy_primary) : '') + '</div>' +
        '<div class="b2b-card-badges">' + badges.join('') + '</div>' +
        '</button>';
    }).join('');

    if (moreBtn) {
      const rem = total - slice.length;
      moreBtn.hidden = rem <= 0;
      moreBtn.textContent = 'Afficher plus (' + rem + ' restante' + (rem > 1 ? 's' : '') + ')';
    }
  }

  // Carte Leaflet (réutilise leaflet-loader.js + clustering grille léger)
  function ensureMapReady() {
    const canvas = document.getElementById('b2bMapCanvas');
    if (!canvas) return;
    if (state.mapInstance) {
      setTimeout(() => state.mapInstance.invalidateSize(), 60);
      renderMapMarkers();
      return;
    }
    if (typeof window.initIsuzuMap !== 'function') {
      canvas.textContent = 'Chargeur cartographique indisponible.';
      return;
    }
    window.initIsuzuMap('b2bMapCanvas', {
      onReady: map => {
        state.mapInstance = map;
        state.mapLayer = window.L.layerGroup().addTo(map);
        map.on('zoomend moveend', renderMapMarkers);
        renderMapMarkers();
      },
      onError: () => {
        canvas.textContent = 'Carte hors ligne. La vue Liste reste entièrement accessible.';
      },
    });
  }

  function renderMapMarkers() {
    if (!state.mapInstance || !state.mapLayer || !window.L) return;
    const L = window.L;
    state.mapLayer.clearLayers();
    const bounds = state.mapInstance.getBounds();
    const zoom = state.mapInstance.getZoom();

    // Position du commercial (séparée des entreprises)
    if (state.userGps) {
      if (state.userMarker) state.userMarker.remove();
      state.userMarker = L.circleMarker([state.userGps.lat, state.userGps.lon], {
        radius: 9, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
      }).addTo(state.mapInstance).bindPopup('Votre position (commercial)');
    }

    const visible = state.filtered.filter(x => bounds.contains([x.rec.lat, x.rec.lon]));
    const useCluster = zoom < 14 && visible.length > 60;

    if (useCluster) {
      const cell = zoom <= 11 ? 0.028 : zoom === 12 ? 0.015 : 0.008;
      const buckets = new Map();
      for (const item of visible) {
        const key = Math.floor(item.rec.lat / cell) + ':' + Math.floor(item.rec.lon / cell);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      }
      for (const grp of buckets.values()) {
        if (grp.length === 1) {
          addSingleMarker(L, grp[0]);
        } else {
          const lat = grp.reduce((s, x) => s + x.rec.lat, 0) / grp.length;
          const lon = grp.reduce((s, x) => s + x.rec.lon, 0) / grp.length;
          const icon = L.divIcon({
            html: '<div style="background:#b7202d;color:#fff;border:2px solid #fff;border-radius:999px;min-width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;box-shadow:0 2px 6px #0004;">' + grp.length + '</div>',
            className: '',
            iconSize: [30, 30],
          });
          L.marker([lat, lon], { icon })
            .addTo(state.mapLayer)
            .on('click', () => state.mapInstance.setView([lat, lon], Math.min(16, zoom + 2)));
        }
      }
    } else {
      for (const item of visible.slice(0, 300)) addSingleMarker(L, item);
    }
  }

  function addSingleMarker(L, item) {
    const r = item.rec;
    const color = SECTOR_COLORS[r.sector_isuzu] || '#766b62';
    const m = L.circleMarker([r.lat, r.lon], {
      radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.92,
    }).addTo(state.mapLayer);
    m.on('click', () => openSheet(r.overture_id));
  }

  function renderAll() {
    if (!state.initialized) return;
    renderChips();
    applyFilters();
    renderList();
    if (state.view === 'map') ensureMapReady();
    if (state.manifest) {
      renderStatus(
        'Base Overture ' + state.manifest.overture_release +
        ' · ' + state.manifest.counts.retenus + ' retenus / ' +
        state.manifest.counts.a_verifier + ' à vérifier · ' +
        (state.lastSourceLabel || 'OK')
      );
    }
    renderDashboardB2B();
    renderLicensesCard();
  }

  // Géolocalisation du commercial (ne modifie JAMAIS la position d'une entreprise)
  function locateCommercial() {
    if (!navigator.geolocation) {
      window.FP_CORE?.flash('GPS non disponible sur ce navigateur.');
      return;
    }
    window.FP_CORE?.flash('Localisation en cours…');
    navigator.geolocation.getCurrentPosition(
      pos => {
        state.userGps = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        if (state.mapInstance) state.mapInstance.setView([state.userGps.lat, state.userGps.lon], 13);
        state.sort = 'distance';
        const sortEl = document.getElementById('b2bSort');
        if (sortEl) sortEl.value = 'distance';
        applyFilters();
        renderList();
        if (state.view === 'map') renderMapMarkers();
        window.FP_CORE?.flash('Position actualisée (distances à vol d’oiseau).');
      },
      () => window.FP_CORE?.flash('Autorisation GPS refusée ou signal indisponible.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  // Panneau inférieur (Bottom Sheet) fiche entreprise
  function openSheet(id) {
    const rec = state.byId.get(id);
    if (!rec) return;
    const backdrop = document.getElementById('b2bSheetBackdrop');
    const body = document.getElementById('b2bSheetBody');
    if (!backdrop || !body) return;

    const flags = loadFlags();
    const isDismissed = !!flags.dismissed[rec.overture_id];
    const crmMatch = findCrmMatch(rec);
    const validPhone = isValidMaPhone(rec);
    const distKm = state.userGps ? haversineKm(state.userGps.lat, state.userGps.lon, rec.lat, rec.lon) : null;
    const release = state.manifest?.overture_release || rec.overture_release || '';

    let alertsHtml = '';
    if (rec._audit) {
      alertsHtml += '<div class="b2b-alert-box">' + esc(rec._audit.note) + '</div>';
    }
    if (rec.is_competitor) {
      alertsHtml += '<div class="b2b-alert-box b2b-alert-comp"><b>Concurrent signalé :</b> ' + esc(rec.competitor_brand) + '. Vérifier manuellement s’il s’agit d’un vrai concurrent ou d’un faux positif.</div>';
    }
    if (rec.duplicate_exact_flag || rec.duplicate_suspect_flag) {
      alertsHtml += '<div class="b2b-alert-box b2b-alert-dup"><b>Doublon algorithmique possible</b> (non confirmé, aucune fusion automatique) : groupe ' + esc(rec.duplicate_exact_group_id || rec.duplicate_suspect_group_id) + '.</div>';
    }
    if (crmMatch) {
      alertsHtml += '<div class="b2b-alert-box"><b>Déjà présent ou similaire dans votre CRM :</b> ' + esc(crmMatch.name) + '.</div>';
    }

    const actions = [];
    if (validPhone) {
      actions.push('<a class="b2b-act" href="tel:' + esc(rec.phone_e164) + '">Appeler</a>');
      actions.push('<a class="b2b-act b2b-act-wa" target="_blank" rel="noopener noreferrer" href="https://wa.me/' + esc(waDigits(rec.phone_e164)) + '">WhatsApp</a>');
    } else {
      actions.push('<button type="button" class="b2b-act b2b-act-muted" disabled>Téléphone absent / invalide</button>');
      actions.push('<button type="button" class="b2b-act b2b-act-muted" disabled>WhatsApp indisponible</button>');
    }
    if (rec.website_domain && rec.website_type === 'corporate') {
      actions.push('<a class="b2b-act" target="_blank" rel="noopener noreferrer" href="https://' + esc(rec.website_domain) + '">Ouvrir le site</a>');
    } else {
      actions.push('<button type="button" class="b2b-act b2b-act-muted" disabled>Aucun site pro</button>');
    }
    actions.push('<a class="b2b-act" target="_blank" rel="noopener noreferrer" href="' + esc(googleMapsDirUrl(rec)) + '">Itinéraire Maps</a>');
    actions.push('<button type="button" class="b2b-act b2b-act-primary" data-b2b-add-crm="' + esc(rec.overture_id) + '">' + (crmMatch ? 'Voir / Ajouter quand même au CRM' : 'Ajouter au CRM') + '</button>');
    actions.push('<button type="button" class="b2b-act" data-b2b-dismiss="' + esc(rec.overture_id) + '">' + (isDismissed ? 'Rétablir la piste' : 'Marquer non pertinent') + '</button>');
    actions.push('<button type="button" class="b2b-act" data-b2b-report="' + esc(rec.overture_id) + '">Signaler une erreur</button>');

    body.innerHTML =
      '<div class="b2b-sheet-handle"></div>' +
      '<div class="b2b-sheet-header">' +
        '<div><h2 class="b2b-sheet-title">' + esc(rec.name) + '</h2>' +
        '<div class="b2b-meta">' + esc(rec.sector_isuzu || 'Non classé') + (rec.taxonomy_primary ? ' · ' + esc(rec.taxonomy_primary) : '') + '</div></div>' +
        '<button type="button" class="b2b-sheet-close" id="b2bSheetClose" aria-label="Fermer">×</button>' +
      '</div>' +
      alertsHtml +
      '<div class="b2b-kv-grid">' +
        '<div class="b2b-kv"><label>Potentiel commercial indicatif</label><strong>' + esc(rec.score_potentiel_isuzu_nf) + '/100 (' + esc(rec.niveau_potentiel_isuzu || '—') + ')</strong></div>' +
        '<div class="b2b-kv"><label>Gamme Isuzu suggérée</label><strong>' + esc(rec.gamme_cible_probable || 'À qualifier') + '</strong></div>' +
        '<div class="b2b-kv"><label>Qualité indicative coordonnées</label><strong>' + esc(rec.score_fiabilite_joignabilite) + '/100 (' + esc(rec.niveau_fiabilite_joignabilite || '—') + ')</strong></div>' +
        '<div class="b2b-kv"><label>Vérification terrain</label><strong>' + esc(rec.verification_status === 'verifie_manuel' ? 'Vérifiée' : 'Non vérifiée') + '</strong></div>' +
      '</div>' +
      '<div class="b2b-detail-list">' +
        '<div class="b2b-detail-row"><span>Statut</span><div>' + esc(rec._bucket === 'review' ? 'À vérifier' : 'Retenu (découverte)') + '</div></div>' +
        '<div class="b2b-detail-row"><span>Adresse</span><div>' + esc(rec.address || 'Non renseignée') + (rec.zone_geo ? ' (' + esc(rec.zone_geo) + ')' : '') + '</div></div>' +
        '<div class="b2b-detail-row"><span>Téléphone</span><div>' + (validPhone ? esc(rec.phone_e164) + ' <em>(format MA valide, non vérifié)</em>' : 'Non disponible') + '</div></div>' +
        '<div class="b2b-detail-row"><span>Site web</span><div>' + (rec.website_domain && rec.website_type === 'corporate' ? esc(rec.website_domain) : 'Aucun site pro exploitable') + '</div></div>' +
        '<div class="b2b-detail-row"><span>GPS</span><div>' + esc(rec.lat.toFixed(5)) + ', ' + esc(rec.lon.toFixed(5)) + (distKm !== null ? ' · <b>' + esc(fmtDist(distKm)) + '</b> à vol d’oiseau' : '') + '</div></div>' +
        '<div class="b2b-detail-row"><span>Source</span><div>Overture Maps Places (' + esc(release) + ') · ' + esc((rec.sources_datasets || []).join(', ') || 'source non précisée') + '</div></div>' +
      '</div>' +
      '<div class="b2b-disclaimer">Avertissement : fiche de découverte non certifiée. Un téléphone au format valide n’est jamais un téléphone vérifié. Le score commercial reste indicatif et ne mesure pas une intention d’achat réelle.</div>' +
      '<div class="b2b-actions-grid">' + actions.join('') + '</div>';

    backdrop.hidden = false;
    document.getElementById('b2bSheetClose').onclick = closeSheet;
  }

  function closeSheet() {
    const backdrop = document.getElementById('b2bSheetBackdrop');
    if (backdrop) backdrop.hidden = true;
  }

  // Formulaire de confirmation "Ajouter au CRM" (réutilise saveCompany et saveVisit existants)
  function openAddToCrmForm(id) {
    const rec = state.byId.get(id);
    const body = document.getElementById('b2bSheetBody');
    if (!rec || !body) return;
    const match = findCrmMatch(rec);
    const core = window.FP_CORE;
    const zones = (core && core.db && core.db.profile && core.db.profile.zones)
      ? core.db.profile.zones.map(z => z.name).filter(Boolean)
      : [];

    body.innerHTML =
      '<div class="b2b-sheet-handle"></div>' +
      '<div class="b2b-sheet-header">' +
        '<div><h2 class="b2b-sheet-title">Ajouter au CRM</h2><div class="b2b-meta">Statut initial : À qualifier</div></div>' +
        '<button type="button" class="b2b-sheet-close" id="b2bSheetClose" aria-label="Fermer">×</button>' +
      '</div>' +
      (match ? '<div class="b2b-alert-box"><b>Doublon CRM détecté :</b> « ' + esc(match.name) + ' » existe déjà. Confirme seulement si tu souhaites créer une nouvelle fiche distincte.</div>' : '') +
      '<form id="b2bCrmForm">' +
        '<div class="b2b-form-field"><label>Raison sociale *</label><input name="name" required value="' + esc(rec.name) + '"></div>' +
        '<div class="b2b-form-field"><label>Secteur / activité</label><input name="sector" value="' + esc(rec.sector_isuzu || '') + '"></div>' +
        '<div class="b2b-form-field"><label>Téléphone</label><input name="phone" value="' + esc(isValidMaPhone(rec) ? rec.phone_e164 : '') + '"></div>' +
        '<div class="b2b-form-field"><label>Adresse</label><input name="address" value="' + esc(rec.address || '') + '"></div>' +
        '<div class="b2b-form-field"><label>Zone commerciale</label><select name="zone"><option value="">Non définie</option>' +
          zones.map(z => '<option value="' + esc(z) + '">' + esc(z) + '</option>').join('') +
        '</select></div>' +
        '<div class="b2b-form-field"><label>Prochaine action (optionnelle)</label><input name="nextAction" placeholder="Ex. Appel de qualification Isuzu"></div>' +
        '<div class="b2b-form-field"><label>Date prochaine action</label><input type="date" name="nextDate"></div>' +
        '<div class="b2b-form-field"><label>Notes de provenance</label><textarea name="notes" rows="2">' +
          esc('Source : Overture Maps Places ' + (state.manifest?.overture_release || rec.overture_release || '') +
          ' | Gamme suggérée : ' + (rec.gamme_cible_probable || 'À qualifier') +
          ' | Non vérifié terrain') +
        '</textarea></div>' +
        '<div class="b2b-actions-grid">' +
          '<button type="button" class="b2b-act" id="b2bCrmCancel">Annuler</button>' +
          '<button type="submit" class="b2b-act b2b-act-primary" style="grid-column:auto;">Confirmer l’ajout</button>' +
        '</div>' +
      '</form>';

    document.getElementById('b2bSheetClose').onclick = closeSheet;
    document.getElementById('b2bCrmCancel').onclick = () => openSheet(id);
    document.getElementById('b2bCrmForm').onsubmit = e => {
      e.preventDefault();
      if (!core || typeof core.saveCompany !== 'function') {
        alert('Module CRM principal indisponible.');
        return;
      }
      const fd = new FormData(e.target);
      const nameVal = String(fd.get('name') || '').trim();
      if (!nameVal) return;

      const newId = core.uid();
      const company = {
        id: newId,
        name: nameVal,
        category: 'Prospect',
        status: 'À qualifier',
        type: 'Prospect B2B',
        priority: Number(rec.score_potentiel_isuzu_nf || 0) >= 85 ? 'A' : 'B',
        activity: rec.taxonomy_primary || '',
        sector: String(fd.get('sector') || '').trim(),
        address: String(fd.get('address') || '').trim(),
        city: rec.city_raw || 'Casablanca',
        zone: String(fd.get('zone') || '').trim(),
        gps: rec.lat + ',' + rec.lon,
        phone: String(fd.get('phone') || '').trim(),
        email: '',
        website: rec.website_domain && rec.website_type === 'corporate' ? 'https://' + rec.website_domain : '',
        ice: '',
        contactPerson: '',
        contactRole: '',
        contactPhone: '',
        notes: String(fd.get('notes') || '').trim(),
        osmId: '',
        segments: rec.gamme_cible_probable ? ['Série ' + rec.gamme_cible_probable] : [],
        favorite: false,
        overtureId: rec.overture_id,
        b2bSource: 'Overture Maps Places ' + (state.manifest?.overture_release || rec.overture_release || ''),
      };

      const ok = core.saveCompany(company);
      if (!ok) return;

      const nextAction = String(fd.get('nextAction') || '').trim();
      const nextDate = String(fd.get('nextDate') || '').trim();
      if ((nextAction || nextDate) && typeof core.saveVisit === 'function') {
        core.saveVisit({
          id: core.uid(),
          companyId: newId,
          when: nextDate || core.today(),
          type: 'appel',
          mode: 'planned',
          objectif: nextAction || 'Qualification initiale B2B',
          nextAction: nextAction || 'Qualification initiale B2B',
          due: nextDate || core.today(),
          resultat: '',
          notes: 'Action créée depuis Découverte B2B.',
        });
      }

      const flags = loadFlags();
      flags.addedCrm[rec.overture_id] = { companyId: newId, addedAt: new Date().toISOString() };
      saveFlags(flags);

      core.flash('Ajouté au CRM avec le statut « À qualifier ».');
      closeSheet();
      renderList();
      renderDashboardB2B();
    };
  }

  function openReportForm(id) {
    const rec = state.byId.get(id);
    const body = document.getElementById('b2bSheetBody');
    if (!rec || !body) return;
    body.innerHTML =
      '<div class="b2b-sheet-handle"></div>' +
      '<div class="b2b-sheet-header">' +
        '<div><h2 class="b2b-sheet-title">Signaler une erreur</h2><div class="b2b-meta">' + esc(rec.name) + '</div></div>' +
        '<button type="button" class="b2b-sheet-close" id="b2bSheetClose" aria-label="Fermer">×</button>' +
      '</div>' +
      '<form id="b2bReportForm">' +
        '<div class="b2b-form-field"><label>Type d’anomalie</label><select name="kind">' +
          '<option value="activite_erronee">Activité / secteur erroné</option>' +
          '<option value="telephone_faux">Téléphone erroné ou hors service</option>' +
          '<option value="adresse_gps">Adresse ou GPS incorrect</option>' +
          '<option value="faux_positif_concurrent">Faux positif concurrent</option>' +
          '<option value="doublon">Doublon confirmé</option>' +
          '<option value="ferme">Entreprise fermée</option>' +
        '</select></div>' +
        '<div class="b2b-form-field"><label>Commentaire (enregistré localement uniquement)</label><textarea name="note" rows="3" required placeholder="Décris l’erreur constatée…"></textarea></div>' +
        '<div class="b2b-actions-grid">' +
          '<button type="button" class="b2b-act" id="b2bRepCancel">Annuler</button>' +
          '<button type="submit" class="b2b-act b2b-act-primary" style="grid-column:auto;">Enregistrer localement</button>' +
        '</div>' +
      '</form>';

    document.getElementById('b2bSheetClose').onclick = closeSheet;
    document.getElementById('b2bRepCancel').onclick = () => openSheet(id);
    document.getElementById('b2bReportForm').onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const flags = loadFlags();
      flags.reports.push({
        id: 'rep-' + Date.now(),
        overture_id: rec.overture_id,
        name: rec.name,
        kind: String(fd.get('kind') || ''),
        note: String(fd.get('note') || '').trim(),
        createdAt: new Date().toISOString(),
      });
      saveFlags(flags);
      window.FP_CORE?.flash('Signalement enregistré en local (jamais publié).');
      openSheet(id);
    };
  }

  // Dashboard B2B (actions réelles enregistrées uniquement, aucune sync simulée)
  function renderDashboardB2B() {
    const el = document.getElementById('b2bDashboardCard');
    const core = window.FP_CORE;
    if (!el || !core || !core.db) return;

    const flags = loadFlags();
    const companies = Object.values(core.db.companies || {});
    const b2bCompanies = companies.filter(c => c && (c.overtureId || (c.b2bSource && c.b2bSource.includes('Overture')) || (c.overtureId && flags.addedCrm[c.overtureId])));
    const b2bIds = new Set(b2bCompanies.map(c => c.id));

    const visits = (core.db.visits || []).filter(v => v && b2bIds.has(v.companyId));
    const contactedIds = new Set(visits.filter(v => v.mode === 'done' || v.resultat).map(v => v.companyId));
    const rdvIds = new Set(visits.filter(v => {
      const s = normText((v.type || '') + ' ' + (v.resultat || ''));
      return s.includes('rdv') || s.includes('rendez') || (v.type === 'visite' && v.mode === 'done');
    }).map(v => v.companyId));

    const qualifiedCount = b2bCompanies.filter(c => c.status && normText(c.status) !== 'a qualifier' && normText(c.status) !== 'nouveau').length;
    const dismissedCount = Object.keys(flags.dismissed).length;
    const b2bOpps = (core.db.opportunities || []).filter(o => o && b2bIds.has(o.companyId));
    const oppsCount = b2bOpps.length;
    const oppsCompanyIds = new Set(b2bOpps.map(o => o.companyId));
    const addedCount = b2bCompanies.length;
    const conv = addedCount > 0 ? Math.round((oppsCompanyIds.size / addedCount) * 100) + ' %' : '—';

    el.innerHTML =
      '<h2>Suivi Découverte B2B (local)</h2>' +
      '<p class="hint">Indicateurs calculés à partir de tes actions réellement enregistrées sur cet appareil (aucune synchronisation multi-commerciaux).</p>' +
      '<div class="b2b-dash-grid">' +
        '<div class="b2b-dash-stat"><b>' + addedCount + '</b><span>Pistes ajoutées au CRM</span></div>' +
        '<div class="b2b-dash-stat"><b>' + contactedIds.size + '</b><span>Entreprises contactées</span></div>' +
        '<div class="b2b-dash-stat"><b>' + qualifiedCount + '</b><span>Entreprises qualifiées</span></div>' +
        '<div class="b2b-dash-stat"><b>' + dismissedCount + '</b><span>Non pertinentes</span></div>' +
        '<div class="b2b-dash-stat"><b>' + rdvIds.size + '</b><span>Rendez-vous obtenus</span></div>' +
        '<div class="b2b-dash-stat"><b>' + oppsCount + '</b><span>Opportunités générées</span></div>' +
        '<div class="b2b-dash-stat"><b>' + conv + '</b><span>Conversion (ent. distinctes)</span></div>' +
      '</div>';
  }

  function renderLicensesCard() {
    const el = document.getElementById('b2bLicensesCard');
    if (!el) return;
    const m = state.manifest;
    const rel = m ? m.overture_release : '2026-12-16.0';
    const lics = m && m.licences_observees_sources
      ? Object.entries(m.licences_observees_sources).map(([k, v]) => esc(k) + ' (' + v + ')').join(', ')
      : 'CDLA-Permissive-2.0, Apache-2.0, CC0-1.0';
    el.innerHTML =
      '<h2>Sources et licences B2B</h2>' +
      '<p class="hint"><b>Attribution :</b> Contains data from Overture Maps Foundation (release: ' + esc(rel) + ').</p>' +
      '<p class="hint"><b>Licences observées dans les métadonnées sources :</b> ' + lics + '.</p>' +
      '<p class="hint"><b>Avertissement :</b> la validation juridique définitive reste préalable à toute publication publique. Aucun téléphone n’est certifié vérifié terrain. Les données CRM privées et signalements restent strictement locaux sur cet appareil.</p>' +
      '<div class="actions"><button type="button" id="b2bExportFlagsBtn">Exporter signalements locaux (JSON)</button></div>';
    const btn = document.getElementById('b2bExportFlagsBtn');
    if (btn) btn.onclick = exportFlagsJson;
  }

  function exportFlagsJson() {
    const flags = loadFlags();
    const blob = new Blob([JSON.stringify(flags, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'FieldProspecting_B2B_Flags_' + (window.FP_CORE?.today() || 'export') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    window.FP_CORE?.flash('Signalements et qualifications B2B exportés.');
  }

  // Bascule de mode dans la page Prospects (sans 6e bouton bottomNav)
  function setMode(mode) {
    state.mode = mode;
    const b2bBox = document.getElementById('b2bDiscoveryRoot');
    const classicBox = document.getElementById('classicProspectsWrap');
    document.querySelectorAll('[data-b2b-mode]').forEach(b => b.classList.toggle('active', b.dataset.b2bMode === mode));
    if (b2bBox) b2bBox.hidden = mode !== 'b2b';
    if (classicBox) classicBox.hidden = mode !== 'classic';
    if (mode === 'b2b') {
      if (!state.initialized) loadDatabase(false);
      else if (state.view === 'map') ensureMapReady();
    }
  }

  function setView(view) {
    state.view = view;
    const listWrap = document.getElementById('b2bListWrap');
    const mapWrap = document.getElementById('b2bMapWrap');
    const btn = document.getElementById('b2bViewToggle');
    if (listWrap) listWrap.hidden = view !== 'list';
    if (mapWrap) mapWrap.hidden = view !== 'map';
    if (btn) btn.textContent = view === 'list' ? 'Carte' : 'Liste';
    if (view === 'map') ensureMapReady();
  }

  function bindEvents() {
    document.addEventListener('click', e => {
      const modeBtn = e.target.closest('[data-b2b-mode]');
      if (modeBtn) { setMode(modeBtn.dataset.b2bMode); return; }

      const chip = e.target.closest('[data-b2b-chip]');
      if (chip) {
        const id = chip.dataset.b2bChip;
        if (state.activeChips.has(id)) state.activeChips.delete(id);
        else state.activeChips.add(id);
        state.limit = PAGE_SIZE;
        renderChips();
        applyFilters();
        renderList();
        if (state.view === 'map') renderMapMarkers();
        if (id === 'near' && state.activeChips.has('near') && !state.userGps) locateCommercial();
        return;
      }

      const openCard = e.target.closest('[data-b2b-open]');
      if (openCard) { openSheet(openCard.dataset.b2bOpen); return; }

      const addCrm = e.target.closest('[data-b2b-add-crm]');
      if (addCrm) { openAddToCrmForm(addCrm.dataset.b2bAddCrm); return; }

      const dis = e.target.closest('[data-b2b-dismiss]');
      if (dis) {
        const oid = dis.dataset.b2bDismiss;
        const flags = loadFlags();
        if (flags.dismissed[oid]) delete flags.dismissed[oid];
        else flags.dismissed[oid] = new Date().toISOString();
        saveFlags(flags);
        applyFilters();
        renderList();
        renderDashboardB2B();
        openSheet(oid);
        return;
      }

      const rep = e.target.closest('[data-b2b-report]');
      if (rep) { openReportForm(rep.dataset.b2bReport); return; }

      if (e.target.id === 'b2bSheetBackdrop') closeSheet();
    });

    const searchEl = document.getElementById('b2bSearchInput');
    if (searchEl) {
      let timer;
      searchEl.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.query = searchEl.value;
          state.limit = PAGE_SIZE;
          applyFilters();
          renderList();
          if (state.view === 'map') renderMapMarkers();
        }, 120);
      });
    }

    const clearBtn = document.getElementById('b2bSearchClear');
    if (clearBtn && searchEl) {
      clearBtn.onclick = () => {
        searchEl.value = '';
        state.query = '';
        state.limit = PAGE_SIZE;
        applyFilters();
        renderList();
        if (state.view === 'map') renderMapMarkers();
      };
    }

    const viewToggle = document.getElementById('b2bViewToggle');
    if (viewToggle) viewToggle.onclick = () => setView(state.view === 'list' ? 'map' : 'list');

    const sortEl = document.getElementById('b2bSort');
    if (sortEl) {
      sortEl.onchange = () => {
        state.sort = sortEl.value;
        if (state.sort === 'distance' && !state.userGps) locateCommercial();
        applyFilters();
        renderList();
      };
    }

    const gpsBtn = document.getElementById('b2bLocateBtn');
    if (gpsBtn) gpsBtn.onclick = locateCommercial;

    const refreshBtn = document.getElementById('b2bRefreshDbBtn');
    if (refreshBtn) refreshBtn.onclick = () => loadDatabase(true);

    const moreBtn = document.getElementById('b2bLoadMore');
    if (moreBtn) {
      moreBtn.onclick = () => {
        state.limit += PAGE_SIZE;
        renderList();
      };
    }
  }

  function initB2B() {
    bindEvents();
    renderDashboardB2B();
    renderLicensesCard();
  }

  window.FP_B2B = {
    version: B2B_ENGINE_VERSION,
    init: initB2B,
    onShowProspects: () => {
      if (state.mode === 'b2b' && !state.initialized) loadDatabase(false);
    },
    renderDashboard: renderDashboardB2B,
    renderLicenses: renderLicensesCard,
    exportFlags: loadFlags,
    mergeFlags,
    loadDatabase,
    // Helpers exposés pour les tests automatisés
    _test: {
      normText, haversineKm, isValidMaPhone, validateDatasetPayload, validateNoCrossDatasetDuplicates, sha256Hex, fetchVerifiedJson,
      AUDIT_NOTES, BBOX,
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initB2B);
  } else {
    initB2B();
  }
})();
