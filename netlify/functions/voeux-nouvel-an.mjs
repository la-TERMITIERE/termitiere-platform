// Fonction Netlify PLANIFIÉE : le 1er janvier à 00h00 (UTC = heure de Lomé), chaque employé reçoit
// un message de bonne année NOMINATIF (cloche in-app + Web Push), avec sa civilité : « M. » pour un
// homme, « Mme » pour une femme (champ `sexe` de la fiche, cf. portal/Utilisateurs.jsx).
//
// L'année est calculée au moment de l'exécution : la fonction resservira chaque 1er janvier sans modification.
// Un marqueur `tp/voeux_envoyes/{annee}` empêche tout double envoi si la fonction est relancée.
//
// Même configuration que salaires-relance.mjs : FIREBASE_SERVICE_ACCOUNT (obligatoire), VAPID_PUBLIC / VAPID_PRIVATE (push).
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import webpush from 'web-push'

const DB_URL = process.env.FIREBASE_DATABASE_URL || process.env.VITE_FIREBASE_DATABASE_URL
  || 'https://max-agro-83baf-default-rtdb.firebaseio.com'
const VAPID_PUBLIC = process.env.VAPID_PUBLIC
const VAPID_PRIVATE = process.env.VAPID_PRIVATE

function ensureAdmin() {
  if (getApps().length) return true
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return false
  try {
    initializeApp({ credential: cert(JSON.parse(raw)), databaseURL: DB_URL })
    return true
  } catch (e) {
    console.error('[voeux-nouvel-an] FIREBASE_SERVICE_ACCOUNT invalide :', e?.message)
    return false
  }
}

// Civilité + nom, en retirant un titre éventuellement déjà saisi dans le nom (pour ne pas le doubler).
function salutation(u) {
  const base = String(u?.nom || '').replace(/^\s*(mme\.?|mlle\.?|m\.?|mr\.?|monsieur|madame|mademoiselle)\s+/i, '').trim()
  const civ = u?.sexe === 'F' ? 'Mme' : u?.sexe === 'M' ? 'M.' : ''
  if (civ && base) return `${civ} ${base}`
  return String(u?.nom || '').trim() || 'Cher membre'
}

export default async () => {
  if (!ensureAdmin()) {
    console.warn('[voeux-nouvel-an] FIREBASE_SERVICE_ACCOUNT absent : rien à faire.')
    return new Response('Config manquante (FIREBASE_SERVICE_ACCOUNT)', { status: 200 })
  }

  // Sécurité : n'envoyer les vœux QUE le 1er janvier (protège d'un déclenchement manuel un autre jour).
  const maintenant = new Date()
  if (maintenant.getUTCMonth() !== 0 || maintenant.getUTCDate() !== 1) {
    return new Response('Hors du 1er janvier : aucun envoi.', { status: 200 })
  }
  const annee = maintenant.getUTCFullYear()
  const db = getDatabase()

  // Anti-doublon : si les vœux de cette année ont déjà été envoyés, on s'arrête.
  const dejaFait = (await db.ref(`tp/voeux_envoyes/${annee}`).once('value')).val()
  if (dejaFait) return new Response(`Vœux ${annee} déjà envoyés.`, { status: 200 })

  // Destinataires : tous les comptes actifs.
  const usersVal = (await db.ref('tp/users').once('value')).val() || {}
  const users = Object.entries(usersVal)
    .map(([uid, u]) => ({ uid, ...u }))
    .filter((u) => u.actif !== false)
  if (!users.length) return new Response('Aucun utilisateur.', { status: 200 })

  const now = Date.now()
  const titre = `🎉 Bonne année ${annee} !`
  const ecritures = []

  // 1) Cloche in-app : une notification nominative par personne.
  for (const u of users) {
    const corps = `${salutation(u)}, toute l'équipe LA TERMITIÈRE vous souhaite une très belle et heureuse année ${annee} ! Santé, réussite et de beaux projets. Toujours dans l'action !`
    ecritures.push(db.ref('tp/notifications').push({
      type: 'info', title: titre, body: corps, module: '', forUsers: [u.uid], forRoles: [],
      excludeUid: null, link: '/', readBy: {}, createdAt: now
    }).catch((e) => console.error('[voeux-nouvel-an] écriture notification échouée :', e?.message)))
  }

  // 2) Web Push (si les clés VAPID sont configurées).
  if (VAPID_PUBLIC && VAPID_PRIVATE) {
    webpush.setVapidDetails('mailto:latermitiere2021@gmail.com', VAPID_PUBLIC, VAPID_PRIVATE)
    const subs = Object.values((await db.ref('tp/push_subs').once('value')).val() || {})
    const parUid = new Map(users.map((u) => [u.uid, u]))
    for (const s of subs) {
      const u = parUid.get(s.uid)
      if (!u) continue
      const corps = `${salutation(u)}, toute l'équipe LA TERMITIÈRE vous souhaite une très belle et heureuse année ${annee} !`
      const payload = JSON.stringify({ title: titre, body: corps, url: '/', type: 'info', module: 'voeux', urgent: false })
      ecritures.push(webpush.sendNotification(s.sub, payload).catch((e) => {
        if (e?.statusCode !== 404 && e?.statusCode !== 410) console.error('[voeux-nouvel-an] envoi push échoué :', e?.message)
      }))
    }
  }

  await Promise.all(ecritures)
  await db.ref(`tp/voeux_envoyes/${annee}`).set({ le: new Date().toISOString(), destinataires: users.length })
  console.log(`[voeux-nouvel-an] Vœux ${annee} envoyés à ${users.length} personne(s).`)
  return new Response(`Vœux ${annee} → ${users.length} personne(s)`, { status: 200 })
}

// Le 1er janvier à 00h00 (UTC = heure de Lomé).
export const config = { schedule: '0 0 1 1 *' }
