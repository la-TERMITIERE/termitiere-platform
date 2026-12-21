// Demandes d'accès : appels à la fonction serveur netlify/functions/acces.js.
// Un visiteur non connecté ne peut rien écrire dans la base : tout passe par le serveur.
import { auth } from './firebase'
import { pushSupported, abonnementDeLAppareil } from './push'

async function appeler(corps, jeton) {
  let res
  // Délai maximal : sans réponse au bout de 25 s (connexion lente, serveur muet), on abandonne
  // proprement au lieu de laisser l'écran bloqué sur « Envoi en cours ».
  const stop = new AbortController()
  const minuteur = setTimeout(() => stop.abort(), 25000)
  try {
    res = await fetch('/.netlify/functions/acces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
      body: JSON.stringify(corps),
      signal: stop.signal
    })
  } catch (e) {
    return { ok: false, error: e?.name === 'AbortError'
      ? 'Le serveur met trop de temps à répondre : réessayez.'
      : "Impossible de joindre le serveur : vérifiez votre connexion et réessayez." }
  } finally {
    clearTimeout(minuteur)
  }
  let data = null
  try { data = await res.json() } catch { /* réponse vide */ }
  if (!data) return { ok: false, error: 'Service indisponible pour le moment : réessayez plus tard.' }
  if (data.error === 'not_configured') return { ok: false, error: "Les demandes d'accès ne sont pas encore activées sur ce site : contactez la RH." }
  return data
}

// L'appareil garde la référence de SA demande : la page de connexion peut ainsi lui dire où elle en est.
const CLE_DEMANDE = 'termitiere_demande'
export function lireDemande() {
  try { const d = JSON.parse(localStorage.getItem(CLE_DEMANDE) || 'null'); return d?.id && d?.suivi ? d : null } catch { return null }
}
function garderDemande(d) { try { localStorage.setItem(CLE_DEMANDE, JSON.stringify(d)) } catch { /* stockage indisponible */ } }
export function oublierDemande() { try { localStorage.removeItem(CLE_DEMANDE) } catch { /* stockage indisponible */ } }

// Le visiteur demande un compte (rôle agent, accès E-TACHES seulement une fois la demande approuvée).
export async function soumettreDemandeAcces(champs) {
  const res = await appeler({ action: 'soumettre', ...champs })
  if (res?.ok && res.id) garderDemande({ id: res.id, suivi: res.suivi, login: champs.login })
  return res
}

export function statutDemande() {
  const d = lireDemande()
  return d ? appeler({ action: 'statut', id: d.id, suivi: d.suivi }) : Promise.resolve(null)
}

// La notification est proposée si l'appareil sait la recevoir, ne l'a pas refusée, et n'est pas déjà abonné pour cette demande.
export const peutProposerNotification = () => !!lireDemande() && !lireDemande().abonne && pushSupported() && Notification.permission !== 'denied'

// À appeler depuis un clic : le navigateur n'affiche sa question qu'à ce moment-là.
export async function autoriserNotificationDemande() {
  const d = lireDemande()
  if (!d || !pushSupported()) return false
  try { if ((await Notification.requestPermission()) !== 'granted') return false } catch { return false }
  const abonnement = await abonnementDeLAppareil()
  if (!abonnement) return false
  const res = await appeler({ action: 'abonner', id: d.id, suivi: d.suivi, abonnement })
  if (res?.ok) garderDemande({ ...d, abonne: true })
  return !!res?.ok
}

// La RH ou Info décide : decision = 'approuver' | 'refuser'.
export async function deciderDemandeAcces(id, decision, motif = '') {
  let jeton = ''
  try { jeton = (await auth?.currentUser?.getIdToken()) || '' } catch { /* pas de session serveur */ }
  if (!jeton) return { ok: false, error: 'Session serveur introuvable : reconnectez-vous puis réessayez.' }
  return appeler({ action: 'decider', id, decision, motif }, jeton)
}
