// Implémentation Firebase Realtime Database de la couche de données.
// (Extraite de l'ancien db.js — comportement inchangé pour la PRODUCTION.)
//
// Les données du portail sont rangées sous un namespace dédié `tp/` dans la
// Realtime Database, afin de NE PAS interférer avec les données de l'application
// MAXI-AGRO d'origine (qui écrit ailleurs dans la même base).
import {
  ref,
  onValue,
  query,
  limitToLast,
  get as rtdbGet,
  set as rtdbSet,
  update as rtdbUpdate,
  remove as rtdbRemove,
  push as rtdbPush,
  runTransaction
} from 'firebase/database'
import { rtdb, isFirebaseConfigured } from './firebase'
import { sanitizeData } from './sanitize'
import { checkRate } from './rateLimit'
import { signalerRefus, leverRefus } from './lectures'

const ROOT = 'tp' // racine "Termitière Platform" dans la Realtime Database

// ───────────────────────── MODE DÉMO (localStorage) ─────────────────────────
const demoKey = (name) => `termitiere_col_${name}`
const demoListeners = {} // { collectionName: Set<callback> }

function demoRead(name) {
  try {
    const raw = localStorage.getItem(demoKey(name))
    return raw ? JSON.parse(raw) : []
  } catch (e) {
    return []
  }
}

function demoWrite(name, arr) {
  localStorage.setItem(demoKey(name), JSON.stringify(arr))
  ;(demoListeners[name] || []).forEach((cb) => cb([...arr]))
}

function demoGenId() {
  return 'd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

// Convertit l'objet {id: data} de la RTDB en tableau [{ id, ...data }].
function snapToRows(val) {
  if (!val) return []
  // La CLÉ du document fait foi : elle est placée en DERNIER pour l'emporter sur
  // un éventuel champ `id` stocké dans les données. Sinon un document créé via
  // addItem (clé auto) mais portant un champ `id` différent devenait inadressable
  // (modifier créait un doublon, supprimer ne trouvait rien) — cf. Tâches Routinières.
  return Object.entries(val).map(([id, data]) => ({ ...(data || {}), id }))
}

const colRef = (name) => ref(rtdb, `${ROOT}/${name}`)
const docRef = (name, id) => ref(rtdb, `${ROOT}/${name}/${id}`)

// ───────────────────────── API PUBLIQUE ─────────────────────────

// `derniers` : n'écoute que les N documents les plus récents (clés générées par addItem, donc chronologiques). Cette écoute partielle
// a sa propre entrée dans `live` : getAll / getOne et les écoutes complètes de la même collection ne la voient jamais.
export function subscribeCollection(name, callback, { derniers } = {}) {
  if (!isFirebaseConfigured) {
    if (!demoListeners[name]) demoListeners[name] = new Set()
    demoListeners[name].add(callback)
    Promise.resolve().then(() => callback(demoRead(name)))
    return () => demoListeners[name]?.delete(callback)
  }
  const cle = derniers ? `${name}#${derniers}` : name
  const entry = live.get(cle) || ouvrirEcoute(cle, name, derniers)
  if (entry.timer) { clearTimeout(entry.timer); entry.timer = null }
  entry.subs.add(callback)
  // Collection déjà en mémoire : livraison immédiate, SANS nouveau téléchargement.
  if (entry.snap) {
    const snap = entry.snap
    Promise.resolve().then(() => { if (entry.subs.has(callback)) callback(snapToRows(snap.val())) })
  }
  return () => {
    entry.subs.delete(callback)
    if (entry.subs.size || entry.timer || live.get(cle) !== entry) return
    entry.timer = setTimeout(() => {
      if (entry.subs.size) return
      entry.unsub()
      live.delete(cle)
    }, KEEP_ALIVE_MS)
  }
}

// ÉCONOMIE DE BANDE PASSANTE (quota « Téléchargements » de la Realtime Database).
// Avant : chaque changement de page désabonnait les collections de l'écran quitté,
// et la RTDB oublie alors ses données — revenir sur un écran RETÉLÉCHARGEAIT la
// collection entière. Désormais une seule écoute par collection est partagée par
// tous les écrans et reste ouverte KEEP_ALIVE_MS après le dernier désabonnement :
// la navigation n'ajoute plus aucun téléchargement (seules les modifications
// arrivent, comme avant). Comportement identique pour l'utilisateur, en plus rapide.
const KEEP_ALIVE_MS = 30 * 60 * 1000
const live = new Map() // name -> { subs: Set<callback>, snap, unsub, timer }

function ouvrirEcoute(cle, name, derniers) {
  const entry = { subs: new Set(), snap: null, unsub: null, timer: null }
  live.set(cle, entry)
  entry.unsub = onValue(
    derniers ? query(colRef(name), limitToLast(derniers)) : colRef(name),
    (snap) => {
      leverRefus(name)
      entry.snap = snap
      // snap.val() par abonné : chaque écran reçoit ses propres objets (comme avant).
      entry.subs.forEach((cb) => cb(snapToRows(snap.val())))
    },
    (err) => {
      console.error(`[db] onValue ${name} :`, err)
      signalerRefus(name, err)
      // Écoute annulée par la base (ex. droits) : on l'oublie pour qu'un prochain
      // abonnement réessaie au lieu de rester bloqué sur une écoute morte.
      if (live.get(cle) === entry) live.delete(cle)
      if (entry.timer) clearTimeout(entry.timer)
    }
  )
  return entry
}

export async function getAll(name) {
  if (!isFirebaseConfigured) return demoRead(name)
  // Collection déjà écoutée en temps réel : sa copie locale est à jour, inutile de
  // la retélécharger en entier (ex. `users` relu à chaque notify()).
  const cached = live.get(name)?.snap
  if (cached) return snapToRows(cached.val())
  const snap = await rtdbGet(colRef(name))
  return snapToRows(snap.val())
}

export async function getOne(name, id) {
  if (!isFirebaseConfigured) return demoRead(name).find((x) => x.id === id) || null
  const cached = live.get(name)?.snap
  if (cached) {
    const v = cached.child(id).val()
    return v != null ? { id, ...v } : null
  }
  const snap = await rtdbGet(docRef(name, id))
  return snap.exists() ? { id, ...snap.val() } : null
}

export async function addItem(name, data) {
  checkRate(name, 'write')
  data = sanitizeData(data)
  const payload = { ...data, createdAt: Date.now() }
  if (!isFirebaseConfigured) {
    const arr = demoRead(name)
    const id = demoGenId()
    // `id` en dernier : la clé générée fait foi (parité avec le mode Firebase).
    arr.push({ ...payload, id })
    demoWrite(name, arr)
    return id
  }
  const r = rtdbPush(colRef(name))
  await rtdbSet(r, payload)
  return r.key
}

export async function setItem(name, id, data) {
  checkRate(name, 'write')
  data = sanitizeData(data)
  if (!isFirebaseConfigured) {
    const arr = demoRead(name)
    const idx = arr.findIndex((x) => x.id === id)
    if (idx >= 0) arr[idx] = { ...arr[idx], ...data, id }
    else arr.push({ id, ...data })
    demoWrite(name, arr)
    return id
  }
  await rtdbUpdate(docRef(name, id), data)
  return id
}

export async function updateItem(name, id, data) {
  checkRate(name, 'write')
  data = sanitizeData(data)
  if (!isFirebaseConfigured) {
    const arr = demoRead(name)
    const idx = arr.findIndex((x) => x.id === id)
    if (idx >= 0) { arr[idx] = { ...arr[idx], ...data }; demoWrite(name, arr) }
    return
  }
  await rtdbUpdate(docRef(name, id), data)
}

export async function removeItem(name, id) {
  if (!isFirebaseConfigured) {
    demoWrite(name, demoRead(name).filter((x) => x.id !== id))
    return
  }
  await rtdbRemove(docRef(name, id))
}

// Réclame un document de façon ATOMIQUE : n'écrit que si `id` n'existe pas encore,
// renvoie true si CET appel a gagné la réclamation, false si quelqu'un d'autre l'a
// déjà réclamé (ex. deux sessions ouvertes en même temps). Contrairement à
// getOne()+setItem(), il n'y a pas de fenêtre de course entre la lecture et
// l'écriture — utilisé pour garantir qu'une notification n'est envoyée qu'UNE
// SEULE fois même si plusieurs utilisateurs ont l'appli ouverte simultanément.
export async function claimOnce(name, id, data = {}) {
  checkRate(name, 'write')
  data = sanitizeData(data)
  if (!isFirebaseConfigured) {
    const arr = demoRead(name)
    if (arr.some((x) => x.id === id)) return false
    arr.push({ id, ...data, createdAt: Date.now() })
    demoWrite(name, arr)
    return true
  }
  const { committed } = await runTransaction(docRef(name, id), (current) => {
    if (current !== null) return undefined // avorte : déjà réclamé par quelqu'un d'autre
    return { ...data, createdAt: Date.now() }
  })
  return committed
}

// Lecture-modification-écriture ATOMIQUE (transaction RTDB) sur un document —
// à utiliser quand PLUSIEURS écritures concurrentes doivent s'ACCUMULER sur le
// MÊME document (ex. plusieurs productions du même jour qui alimentent chacune
// le stock « appatam ») sans jamais s'écraser entre elles.
//
// Contrairement à setItem/updateItem — qui écrivent la valeur calculée par le
// CLIENT à partir de son instantané local (`useCollection`), potentiellement pas
// encore à jour si une autre écriture vient d'avoir lieu quelques centaines de ms
// plus tôt — `updateAtomic` relit la valeur RÉELLEMENT en base au moment de
// l'écriture (et réessaie automatiquement en cas de conflit détecté par le
// serveur). C'est la cause racine du bug « une production écrase la précédente
// au lieu de s'additionner » (cf. Production.jsx en Briqueterie).
//
// `updater(currentDataOuNull)` doit renvoyer le NOUVEAU contenu complet du
// document (comme pour setItem), ou `undefined` pour annuler l'écriture.
export async function updateAtomic(name, id, updater) {
  checkRate(name, 'write')
  if (!isFirebaseConfigured) {
    const arr = demoRead(name)
    const idx = arr.findIndex((x) => x.id === id)
    const current = idx >= 0 ? arr[idx] : null
    const next = updater(current)
    if (next === undefined) return
    const payload = sanitizeData(next)
    if (idx >= 0) arr[idx] = { ...payload, id }
    else arr.push({ ...payload, id })
    demoWrite(name, arr)
    return
  }
  await runTransaction(docRef(name, id), (current) => {
    const next = updater(current)
    return next === undefined ? undefined : sanitizeData(next)
  })
}

// Répare les documents créés par erreur avec un `addItem(..., { id: <valeur imposée>, ... })` :
// `addItem` génère TOUJOURS sa propre clé RTDB (push key) — un champ `id` fourni dans les
// données est simplement ignoré pour l'écriture, mais `snapToRows` (ci-dessus) le fait
// ensuite gagner sur la vraie clé RTDB en le relisant. Résultat : `item.id` (vu par
// l'appli) ≠ la vraie clé du document, donc tout `setItem`/`removeItem(name, item.id)`
// ultérieur vise un chemin qui n'existe pas — il CRÉE un doublon au lieu de modifier
// (setItem) ou ne fait rien (removeItem, silencieusement, puisque rien n'existe à ce
// chemin). Cette fonction déplace chaque document mal placé vers la clé `data.id`
// (celle que l'appli utilise déjà partout) et supprime l'ancien, sans jamais dupliquer.
export async function repairCustomIds(name) {
  if (!isFirebaseConfigured) return { repaired: 0 } // mode démo : tableau plat, pas de clé séparée — non concerné
  const snap = await rtdbGet(colRef(name))
  const val = snap.val()
  if (!val) return { repaired: 0 }
  let repaired = 0
  for (const [vraieCle, data] of Object.entries(val)) {
    if (data && data.id && data.id !== vraieCle) {
      await rtdbSet(docRef(name, data.id), data)
      await rtdbRemove(docRef(name, vraieCle))
      repaired++
    }
  }
  return { repaired }
}

export const ts = () => Date.now()
