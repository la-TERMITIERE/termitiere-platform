// Abonnement Web Push + envoi de notifications push (app fermée).
// Clé VAPID PUBLIQUE (non secrète) — la clé privée correspondante vit côté
// serveur (fonction Netlify send-push, variable VAPID_PRIVATE).
import { getAll, setItem, removeItem } from './db'
import { auth } from './firebase'
import { notifsActives, modulesMuets } from './alertes'

// Doit correspondre exactement à VAPID_PUBLIC côté serveur (Netlify). Surchargée
// via VITE_VAPID_PUBLIC si vous générez votre propre paire de clés.
const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC || 'BBSBKK3fGTljcGXHj5MEtt2s__-WtEyGVy1b6PTrJ7_zvpGT8Nda_5C7xxWKL3yYLfXBescTfjRwT1SrozUNgHw'

// Jeton Firebase Auth de l'utilisateur courant, envoyé au serveur pour prouver
// que l'appel vient bien d'un utilisateur connecté de l'app (cf. send-push.js).
async function authHeader() {
  try {
    const token = auth?.currentUser ? await auth.currentUser.getIdToken() : null
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch { return {} }
}

export const pushSupported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator &&
  typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
  return arr
}

// Clé stable (sans caractères interdits RTDB) dérivée de l'endpoint.
function keyFor(endpoint) {
  let h = 5381
  for (let i = 0; i < endpoint.length; i++) h = ((h << 5) + h + endpoint.charCodeAt(i)) >>> 0
  return 'sub_' + h.toString(36)
}

// Un abonnement est lié à la clé VAPID utilisée au moment de sa création : si la
// paire de clés du serveur change, l'ancien abonnement devient définitivement
// inutilisable (le service de push renvoie 403). On le détecte pour se
// réabonner, sinon l'appareil ne recevrait plus jamais rien en silence.
function memeCle(sub, cleAttendue) {
  const brute = sub?.options?.applicationServerKey
  if (!brute) return false
  const actuelle = new Uint8Array(brute)
  if (actuelle.length !== cleAttendue.length) return false
  return actuelle.every((o, i) => o === cleAttendue[i])
}

// Abonne l'appareil courant aux notifications push et enregistre l'abonnement
// (associé à l'utilisateur) pour que le serveur puisse lui pousser des messages.
export async function subscribeToPush(user) {
  if (!user || !pushSupported() || !notifsActives()) return false
  if (Notification.permission !== 'granted') return false
  try {
    const reg = await navigator.serviceWorker.ready
    const cle = urlBase64ToUint8Array(VAPID_PUBLIC)
    let sub = await reg.pushManager.getSubscription()
    if (sub && !memeCle(sub, cle)) {
      // Abonnement hérité d'une ancienne clé VAPID : on le jette et on repart
      // proprement (l'enregistrement périmé est retiré de la base).
      const ancien = sub.toJSON()
      try { await sub.unsubscribe() } catch { /* ignore */ }
      removeItem('push_subs', keyFor(ancien.endpoint)).catch(() => {})
      sub = null
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: cle
      })
    }
    const json = sub.toJSON()
    await setItem('push_subs', keyFor(json.endpoint), {
      uid: user.uid,
      login: user.login,
      endpoint: json.endpoint,
      sub: json,
      muets: modulesMuets(),
      ua: navigator.userAgent.slice(0, 120),
      createdAt: Date.now()
    })
    return true
  } catch (e) {
    console.warn('[push] abonnement échoué :', e)
    return false
  }
}

// Abonnement de l'appareil SANS compte (suivi d'une demande d'accès) : rien n'est écrit dans la base d'ici, l'appelant le confie au serveur.
export async function abonnementDeLAppareil() {
  if (!pushSupported() || Notification.permission !== 'granted') return null
  try {
    // `ready` ne répond jamais s'il n'y a pas de service worker (développement) : on n'attend pas indéfiniment.
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 8000, null))])
    if (!reg) return null
    const cle = urlBase64ToUint8Array(VAPID_PUBLIC)
    let sub = await reg.pushManager.getSubscription()
    if (sub && !memeCle(sub, cle)) { try { await sub.unsubscribe() } catch { /* ignore */ } sub = null }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle })
    return sub.toJSON()
  } catch (e) {
    console.warn('[push] abonnement échoué :', e)
    return null
  }
}

// Retire l'enregistrement d'un abonnement push (appelé à la déconnexion) : sans
// cela, l'utilisateur suivant sur un poste partagé continuait de recevoir les
// notifications du précédent. Best effort — ne bloque jamais la déconnexion.
export async function oublierAbonnementPush(endpoint) {
  try { if (endpoint) await removeItem('push_subs', keyFor(endpoint)) } catch { /* ignore */ }
}

// Coupe le push sur cet appareil (Paramètres) : l'enregistrement est retiré de la base puis l'abonnement du navigateur résilié.
export async function desabonnerPush() {
  if (!pushSupported()) return
  try {
    // Sans service worker (développement), `ready` ne répond jamais.
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return
    await oublierAbonnementPush(sub.endpoint)
    await sub.unsubscribe()
  } catch (e) {
    console.warn('[push] désabonnement échoué :', e)
  }
}

// Pousse une notification (title/body/url) aux abonnements des utilisateurs ciblés.
export async function pushToUsers(uids, payload) {
  try {
    const wanted = (uids || []).filter(Boolean)
    if (!wanted.length) return
    const all = await getAll('push_subs')
    const subscriptions = all
      .filter((s) => s.sub && (wanted.includes(s.uid) || wanted.includes(s.login)))
      .filter((s) => !(s.muets || []).includes(payload?.module))
      .map((s) => s.sub)
    if (!subscriptions.length) return
    const res = await fetch('/.netlify/functions/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ subscriptions, payload })
    })
    // Un push refusé par le service de notification est invisible : ni erreur
    // côté app, ni notification côté destinataire. On le signale au moins dans
    // la console, faute de quoi une clé VAPID désaccordée passe inaperçue.
    const info = await res.json().catch(() => null)
    if (info && info.total > 0 && info.sent === 0) {
      console.warn(
        `[push] aucun envoi abouti (0/${info.total}). Vérifiez que VAPID_PUBLIC ` +
        '(Netlify) et la clé publique du client sont identiques : cf. docs/NOTIFICATIONS.md.'
      )
    } else if (info && info.skipped) {
      console.warn('[push] ignoré :', info.skipped)
    }
    // Abonnements expirés (application désinstallée, notifications retirées, téléphone changé) : on les efface, pour ne plus viser un appareil mort
    // et garder des envois rapides. L'appareil se réabonne tout seul à la prochaine ouverture si l'autorisation est toujours donnée.
    if (info && Array.isArray(info.expired) && info.expired.length) {
      await Promise.all(info.expired.map((endpoint) => removeItem('push_subs', keyFor(endpoint), { sansMotif: true }).catch(() => {})))
    }
  } catch (e) { /* best effort */ }
}
