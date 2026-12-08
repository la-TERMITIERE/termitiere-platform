// Fonction Netlify PLANIFIÉE : rappel toutes les 3 heures des autorisations de salaire en attente (RH › Temps & Paie).
//
// Une demande dont le circuit n'est pas terminé (statut « en_attente ») a une étape en cours : Validation (DF), Approbation (GE)
// ou Autorisation (PAU). Les personnes qui ont ce rôle reçoivent un rappel (cloche + push) à chaque passage, tant qu'elles n'ont
// pas validé ou refusé. Une demande qui vient d'avancer (moins de 2 h 30) n'est pas rappelée : la personne vient d'être avertie.
//
// Le MONTANT n'apparaît jamais dans le rappel : il se lit en ouvrant la demande (le lien ouvre directement son détail).
//
// Même configuration que besoins-relance.mjs : FIREBASE_SERVICE_ACCOUNT (obligatoire), VAPID_PUBLIC / VAPID_PRIVATE (push).
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import webpush from 'web-push'

const DB_URL = process.env.FIREBASE_DATABASE_URL || process.env.VITE_FIREBASE_DATABASE_URL
  || 'https://max-agro-83baf-default-rtdb.firebaseio.com'
const VAPID_PUBLIC = process.env.VAPID_PUBLIC
const VAPID_PRIVATE = process.env.VAPID_PRIVATE

// Même circuit que ETAPES dans src/modules/rh/DetailAutorisationSalaire.jsx : à garder synchronisé.
const ETAPES = [
  { cle: 'validation', role: 'df', verbe: 'valider' },
  { cle: 'approbation', role: 'ge', verbe: 'approuver' },
  { cle: 'autorisation', role: 'pau', verbe: 'autoriser le paiement' }
]
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const moisLabel = (m) => { const [a, n] = (m || '').split('-'); return n ? `${MOIS[Number(n) - 1]} ${a}` : (m || '') }
const DELAI_MIN_MS = 2.5 * 60 * 60 * 1000
const PAGE = '/rh/autorisations-salaire'

function ensureAdmin() {
  if (getApps().length) return true
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return false
  try {
    initializeApp({ credential: cert(JSON.parse(raw)), databaseURL: DB_URL })
    return true
  } catch (e) {
    console.error('[salaires-relance] FIREBASE_SERVICE_ACCOUNT invalide :', e?.message)
    return false
  }
}

// Dernière activité d'une demande : sa création ou la dernière étape validée.
function derniereActivite(d) {
  const dates = [d.creeLe, ...Object.values(d.validations || {}).map((v) => v?.le)].map((x) => Date.parse(x || '')).filter((t) => t > 0)
  return dates.length ? Math.max(...dates) : (d.createdAt || 0)
}

export default async () => {
  if (!ensureAdmin()) {
    console.warn('[salaires-relance] FIREBASE_SERVICE_ACCOUNT absent : rien à faire.')
    return new Response('Config manquante (FIREBASE_SERVICE_ACCOUNT)', { status: 200 })
  }
  const db = getDatabase()
  const now = Date.now()

  // 1) Demandes en attente, avec leur étape en cours (même règle que etapeCourante côté client).
  const demandesVal = (await db.ref('tp/rh_autorisations_salaire').once('value')).val() || {}
  const aRappeler = Object.entries(demandesVal)
    .map(([id, d]) => ({ id, ...d }))
    .filter((d) => (d.statut || 'en_attente') === 'en_attente')
    .map((d) => ({ d, etape: ETAPES.find((e) => !d.validations?.[e.cle]) }))
    .filter(({ d, etape }) => etape && now - derniereActivite(d) >= DELAI_MIN_MS)
  if (!aRappeler.length) return new Response('Rien à rappeler', { status: 200 })

  // 2) Destinataires : utilisateurs actifs dont le rôle est celui de l'étape en cours.
  const usersVal = (await db.ref('tp/users').once('value')).val() || {}
  const users = Object.entries(usersVal).map(([uid, u]) => ({ uid, ...u })).filter((u) => u.actif !== false)

  // 3) Un rappel par personne (récapitulatif), jamais un par demande.
  const envois = []
  for (const u of users) {
    const siennes = aRappeler.filter(({ etape }) => etape.role === u.role)
    if (!siennes.length) continue
    const [premiere] = siennes
    const titre = siennes.length === 1 ? '⏰ Rappel : salaire à traiter' : `⏰ Rappel : ${siennes.length} salaires à traiter`
    const apercu = siennes.slice(0, 3).map(({ d }) => `${d.employeNom} (${moisLabel(d.mois)})`).join(' · ')
    const corps = siennes.length === 1
      ? `Salaire de ${premiere.d.employeNom} pour ${moisLabel(premiere.d.mois)} : en attente, à vous de ${premiere.etape.verbe}.`
      : `${apercu}${siennes.length > 3 ? ` · et ${siennes.length - 3} autre(s)` : ''} : en attente de votre décision.`
    const lien = siennes.length === 1 ? `${PAGE}?demande=${premiere.d.id}` : PAGE
    envois.push({ u, titre, corps, lien })
  }
  if (!envois.length) return new Response('Aucun destinataire', { status: 200 })

  // 4) Cloche in-app.
  const ecritures = envois.map(({ u, titre, corps, lien }) => db.ref('tp/notifications').push({
    type: 'demande', title: titre, body: corps, module: 'rh', forUsers: [u.uid], forRoles: [], excludeUid: null,
    link: lien, readBy: {}, createdAt: now
  }).catch((e) => console.error('[salaires-relance] écriture notification échouée :', e?.message)))

  // 5) Push (si les clés VAPID sont configurées).
  if (VAPID_PUBLIC && VAPID_PRIVATE) {
    webpush.setVapidDetails('mailto:latermitiere2021@gmail.com', VAPID_PUBLIC, VAPID_PRIVATE)
    const subs = Object.values((await db.ref('tp/push_subs').once('value')).val() || {})
    for (const { u, titre, corps, lien } of envois) {
      const payload = JSON.stringify({ title: titre, body: corps, url: lien, type: 'demande', module: 'rh', urgent: true })
      subs.filter((s) => s.uid === u.uid && !(s.muets || []).includes('rh')).forEach((s) => {
        ecritures.push(webpush.sendNotification(s.sub, payload).catch((e) => {
          if (e?.statusCode !== 404 && e?.statusCode !== 410) console.error('[salaires-relance] envoi push échoué :', e?.message)
        }))
      })
    }
  }
  await Promise.all(ecritures)
  console.log(`[salaires-relance] ${aRappeler.length} demande(s) en attente → ${envois.length} personne(s) rappelée(s).`)
  return new Response(`${aRappeler.length} demande(s) → ${envois.length} personne(s)`, { status: 200 })
}

// Toutes les 3 heures (UTC = heure de Lomé).
export const config = { schedule: '0 */3 * * *' }
