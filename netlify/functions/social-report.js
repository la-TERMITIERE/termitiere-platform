// Fonction serveur Netlify : lecture des statistiques réseaux sociaux (API Meta Graph).
//
// Phase 4 de MAXI COM, une plateforme à la fois : Facebook (Page) et Instagram
// (compte professionnel), via l'API officielle Meta Graph. MAXI COM n'invente
// aucun chiffre d'abonnés ni d'engagement : tout vient d'ici.
//
// Configuration requise (Netlify → Site settings → Environment variables) :
//   META_ACCESS_TOKEN = jeton d'accès Meta longue durée (System User ou Page),
//     avec les autorisations pages_read_engagement / instagram_basic. Le jeton
//     reste côté serveur : il n'est jamais stocké dans Firebase ni renvoyé au
//     navigateur. Tant qu'il manque, la fonction répond { ok:false, error:'not_configured' }.
//
// Le client envoie { action, plateforme, compteId } avec un jeton Firebase.
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import { getAuth } from 'firebase-admin/auth'

const DB_URL = process.env.VITE_FIREBASE_DATABASE_URL || 'https://max-agro-83baf-default-rtdb.firebaseio.com'
const GRAPH = 'https://graph.facebook.com/v21.0'

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reponse = (statusCode, corps) => ({ statusCode, headers, body: JSON.stringify(corps) })

function ensureAdmin() {
  if (getApps().length) return true
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return false
  try { initializeApp({ credential: cert(JSON.parse(raw)), databaseURL: DB_URL }); return true } catch { return false }
}

async function appelGraph(chemin, params) {
  const token = process.env.META_ACCESS_TOKEN
  const url = new URL(`${GRAPH}/${chemin}`)
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v))
  url.searchParams.set('access_token', token)
  const res = await fetch(url)
  const data = await res.json()
  if (!res.ok || data.error) {
    const err = new Error(data?.error?.message || `erreur Meta (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

const engagement = (p) => Number(p?.likes?.summary?.total_count || p?.like_count || 0) + Number(p?.comments?.summary?.total_count || p?.comments_count || 0)

async function facebook(pageId) {
  const d = await appelGraph(pageId, {
    fields: 'name,fan_count,followers_count,posts.limit(10){message,created_time,permalink_url,likes.summary(true),comments.summary(true),shares}'
  })
  const posts = (d.posts?.data || []).map((p) => ({
    texte: (p.message || '').slice(0, 120), date: p.created_time, lien: p.permalink_url,
    likes: Number(p.likes?.summary?.total_count || 0), commentaires: Number(p.comments?.summary?.total_count || 0),
    partages: Number(p.shares?.count || 0), engagement: engagement(p)
  }))
  return { nom: d.name, abonnes: Number(d.followers_count || d.fan_count || 0), publications: posts.length, posts }
}

async function instagram(igId) {
  const d = await appelGraph(igId, {
    fields: 'username,followers_count,media_count,media.limit(10){caption,timestamp,permalink,like_count,comments_count,media_type}'
  })
  const posts = (d.media?.data || []).map((p) => ({
    texte: (p.caption || '').slice(0, 120), date: p.timestamp, lien: p.permalink,
    likes: Number(p.like_count || 0), commentaires: Number(p.comments_count || 0), partages: 0, engagement: engagement(p)
  }))
  return { nom: d.username ? '@' + d.username : '', abonnes: Number(d.followers_count || 0), publications: Number(d.media_count || posts.length), posts }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return reponse(405, { ok: false, error: 'Méthode non autorisée' })
  if (!ensureAdmin()) return reponse(200, { ok: false, error: 'not_configured' })

  const entete = event.headers.authorization || event.headers.Authorization || ''
  const jeton = entete.startsWith('Bearer ') ? entete.slice(7) : ''
  if (!jeton) return reponse(401, { ok: false, error: 'Connexion requise.' })
  let uid
  try { uid = (await getAuth().verifyIdToken(jeton)).uid } catch { return reponse(401, { ok: false, error: 'Session invalide : reconnectez-vous.' }) }
  const moi = (await getDatabase().ref(`tp/users/${uid}`).once('value')).val()
  if (!moi || moi.actif === false) return reponse(403, { ok: false, error: 'Accès refusé.' })

  let body = {}
  try { body = JSON.parse(event.body || '{}') } catch { return reponse(400, { ok: false, error: 'JSON invalide' }) }
  const action = body.action || 'compte'

  // Indique si le jeton Meta est présent, sans jamais le révéler.
  if (action === 'status') return reponse(200, { ok: true, configure: !!process.env.META_ACCESS_TOKEN })

  if (!process.env.META_ACCESS_TOKEN) return reponse(200, { ok: false, error: 'not_configured' })
  const plateforme = body.plateforme
  const compteId = String(body.compteId || '').replace(/[^A-Za-z0-9_.-]/g, '')
  if (!compteId) return reponse(400, { ok: false, error: 'Identifiant de compte manquant.' })

  try {
    let data
    if (plateforme === 'facebook') data = await facebook(compteId)
    else if (plateforme === 'instagram') data = await instagram(compteId)
    else return reponse(400, { ok: false, error: 'Plateforme non prise en charge pour le moment.' })
    const totalEngagement = data.posts.reduce((s, p) => s + p.engagement, 0)
    return reponse(200, { ok: true, ...data, engagementTotal: totalEngagement })
  } catch (e) {
    if (e.status === 400 || e.status === 403) return reponse(200, { ok: false, error: 'acces_refuse', detail: e.message })
    if (e.status === 404) return reponse(200, { ok: false, error: 'compte_introuvable', detail: e.message })
    console.error('[social-report] erreur :', e?.message)
    return reponse(200, { ok: false, error: 'echec', detail: e.message })
  }
}
