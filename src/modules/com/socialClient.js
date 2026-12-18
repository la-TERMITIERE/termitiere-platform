// Client de la fonction serveur social-report (statistiques réseaux sociaux Meta).
// Appelé par Reseaux.jsx et Parametres.jsx. N'invente aucune donnée : renvoie
// l'objet { ok:false, error } tel quel en cas d'absence de config ou d'erreur.
import { auth } from '../../core/firebase'

async function appeler(payload) {
  let token = null
  try { token = auth?.currentUser ? await auth.currentUser.getIdToken() : null } catch { token = null }
  if (!token) return { ok: false, error: 'session' }
  try {
    const res = await fetch('/.netlify/functions/social-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'injoignable' }
  }
}

export const socialCompte = (plateforme, compteId) => appeler({ action: 'compte', plateforme, compteId })
export const socialStatus = () => appeler({ action: 'status' })

export const messageErreurSocial = (error) => ({
  not_configured: "Le jeton Meta n'est pas encore configuré sur le serveur (META_ACCESS_TOKEN).",
  session: 'Reconnectez-vous pour voir les statistiques.',
  injoignable: 'Statistiques indisponibles en développement local (fonction serveur non servie).',
  acces_refuse: "Le jeton Meta n'a pas accès à ce compte, ou les autorisations manquent.",
  compte_introuvable: 'Compte introuvable : vérifiez son identifiant.',
  echec: 'Lecture des statistiques impossible pour le moment.'
}[error] || 'Statistiques indisponibles pour le moment.')
