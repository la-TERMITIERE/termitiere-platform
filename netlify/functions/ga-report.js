// Fonction serveur Netlify : lecture des statistiques Google Analytics 4 (API Data).
//
// MAXI COM n'invente aucun chiffre : toutes les statistiques web viennent d'ici,
// c'est-à-dire des vraies données GA4 du ou des sites vitrines.
//
// Authentification : réutilise le compte de service déjà configuré pour la
// connexion (FIREBASE_SERVICE_ACCOUNT) — c'est un compte de service Google. Il
// suffit de l'AJOUTER COMME LECTEUR sur chaque propriété GA4 (Administration →
// Gestion des accès à la propriété → + → son adresse client_email, rôle
// « Lecteur »). Aucune nouvelle variable secrète n'est nécessaire.
//
// Le client envoie : { action, propertyId, range } avec un jeton Firebase en
// en-tête Authorization. Réponses :
//   - { ok:false, error:'not_configured' } tant que FIREBASE_SERVICE_ACCOUNT manque ;
//   - { ok:false, error:'whoami', email } pour afficher l'adresse à autoriser ;
//   - { ok:true, ... } avec les données GA4.
import crypto from 'node:crypto'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import { getAuth } from 'firebase-admin/auth'

const DB_URL = process.env.VITE_FIREBASE_DATABASE_URL || 'https://max-agro-83baf-default-rtdb.firebaseio.com'
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const DATA_API = 'https://analyticsdata.googleapis.com/v1beta/properties'

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reponse = (statusCode, corps) => ({ statusCode, headers, body: JSON.stringify(corps) })

let _compte = null
function compteService() {
  if (_compte !== null) return _compte
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return (_compte = false)
  try { _compte = JSON.parse(raw) } catch { _compte = false }
  return _compte
}
function ensureAdmin() {
  if (getApps().length) return true
  const c = compteService()
  if (!c) return false
  try { initializeApp({ credential: cert(c), databaseURL: DB_URL }); return true } catch { return false }
}

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

// Jeton OAuth2 Google à partir du compte de service (JWT signé RS256), mis en cache.
let _jeton = { valeur: '', expire: 0 }
async function jetonGoogle() {
  const c = compteService()
  if (!c?.client_email || !c?.private_key) throw new Error('compte de service incomplet')
  const maintenant = Math.floor(Date.now() / 1000)
  if (_jeton.valeur && _jeton.expire - 60 > maintenant) return _jeton.valeur
  const entete = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const corps = b64url(JSON.stringify({ iss: c.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: maintenant, exp: maintenant + 3600 }))
  const signature = crypto.createSign('RSA-SHA256').update(`${entete}.${corps}`).sign(c.private_key)
  const assertion = `${entete}.${corps}.${b64url(signature)}`
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  })
  const data = await res.json()
  if (!data.access_token) throw new Error(data.error_description || data.error || 'jeton Google refusé')
  _jeton = { valeur: data.access_token, expire: maintenant + (data.expires_in || 3600) }
  return _jeton.valeur
}

async function appelGa(propertyId, methode, corps) {
  const token = await jetonGoogle()
  const res = await fetch(`${DATA_API}/${propertyId}:${methode}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps)
  })
  const data = await res.json()
  if (!res.ok) {
    const msg = data?.error?.message || `erreur GA4 (${res.status})`
    const err = new Error(msg); err.status = res.status; throw err
  }
  return data
}

const RANGES = { '7j': '7daysAgo', '28j': '28daysAgo', '90j': '90daysAgo', '365j': '365daysAgo' }
const lignesSimples = (rep, cleDim = 'dimension', cleVal = 'valeur') =>
  (rep?.rows || []).map((r) => ({ [cleDim]: r.dimensionValues?.[0]?.value || '', [cleVal]: Number(r.metricValues?.[0]?.value || 0) }))

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return reponse(405, { ok: false, error: 'Méthode non autorisée' })
  if (!ensureAdmin()) return reponse(200, { ok: false, error: 'not_configured' })

  // Authentification : jeton Firebase valide + compte actif.
  const entete = event.headers.authorization || event.headers.Authorization || ''
  const jeton = entete.startsWith('Bearer ') ? entete.slice(7) : ''
  if (!jeton) return reponse(401, { ok: false, error: 'Connexion requise.' })
  let uid
  try { uid = (await getAuth().verifyIdToken(jeton)).uid } catch { return reponse(401, { ok: false, error: 'Session invalide : reconnectez-vous.' }) }
  const moi = (await getDatabase().ref(`tp/users/${uid}`).once('value')).val()
  if (!moi || moi.actif === false) return reponse(403, { ok: false, error: 'Accès refusé.' })

  let body = {}
  try { body = JSON.parse(event.body || '{}') } catch { return reponse(400, { ok: false, error: 'JSON invalide' }) }
  const action = body.action || 'overview'

  // Adresse du compte de service à autoriser sur la propriété GA4.
  if (action === 'whoami') return reponse(200, { ok: true, email: compteService().client_email || '' })

  const propertyId = String(body.propertyId || '').replace(/[^0-9]/g, '')
  if (!propertyId) return reponse(400, { ok: false, error: 'Identifiant de propriété GA4 manquant.' })
  const debut = RANGES[body.range] || '28daysAgo'

  try {
    if (action === 'realtime') {
      // Deux rapports temps réel : par pays (pour le globe) et par page (liste des pages vues en direct).
      const [repPays, repPages] = await Promise.all([
        appelGa(propertyId, 'runRealtimeReport', { metrics: [{ name: 'activeUsers' }], dimensions: [{ name: 'countryId' }, { name: 'country' }], limit: 250 }),
        appelGa(propertyId, 'runRealtimeReport', { metrics: [{ name: 'activeUsers' }], dimensions: [{ name: 'unifiedScreenName' }], limit: 20 })
      ])
      const pays = (repPays?.rows || [])
        .map((r) => ({ code: String(r.dimensionValues?.[0]?.value || '').toUpperCase(), pays: r.dimensionValues?.[1]?.value || '', actifs: Number(r.metricValues?.[0]?.value || 0) }))
        .filter((p) => p.actifs > 0)
      const total = pays.reduce((s, p) => s + p.actifs, 0)
      return reponse(200, { ok: true, actifs: total, pays, pages: lignesSimples(repPages, 'page', 'actifs') })
    }

    // Vue d'ensemble : plusieurs rapports en un seul appel.
    const dateRanges = [{ startDate: debut, endDate: 'today' }]
    const data = await appelGa(propertyId, 'batchRunReports', {
      requests: [
        { dateRanges, metrics: [{ name: 'activeUsers' }, { name: 'newUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }, { name: 'averageSessionDuration' }, { name: 'bounceRate' }] },
        { dateRanges, dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }], orderBys: [{ dimension: { dimensionName: 'date' } }] },
        { dateRanges, dimensions: [{ name: 'pageTitle' }], metrics: [{ name: 'screenPageViews' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: 10 },
        { dateRanges, dimensions: [{ name: 'country' }], metrics: [{ name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }], limit: 15 },
        { dateRanges, dimensions: [{ name: 'city' }], metrics: [{ name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }], limit: 15 },
        { dateRanges, dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 12 }
      ]
    })
    const r = data.reports || []
    const m = r[0]?.rows?.[0]?.metricValues || []
    const totaux = {
      visiteurs: Number(m[0]?.value || 0),
      nouveaux: Number(m[1]?.value || 0),
      sessions: Number(m[2]?.value || 0),
      pagesVues: Number(m[3]?.value || 0),
      dureeMoyenne: Math.round(Number(m[4]?.value || 0)),
      tauxRebond: Math.round(Number(m[5]?.value || 0) * 100)
    }
    return reponse(200, {
      ok: true,
      totaux,
      tendance: lignesSimples(r[1], 'date', 'visiteurs'),
      pages: lignesSimples(r[2], 'page', 'vues'),
      pays: lignesSimples(r[3], 'pays', 'visiteurs'),
      villes: lignesSimples(r[4], 'ville', 'visiteurs'),
      sources: lignesSimples(r[5], 'source', 'sessions')
    })
  } catch (e) {
    if (e.status === 403) return reponse(200, { ok: false, error: 'acces_refuse', detail: e.message })
    if (e.status === 404 || e.status === 400) return reponse(200, { ok: false, error: 'propriete_introuvable', detail: e.message })
    console.error('[ga-report] erreur :', e?.message)
    return reponse(200, { ok: false, error: 'echec', detail: e.message })
  }
}
