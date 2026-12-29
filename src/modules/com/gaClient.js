// Client de la fonction serveur ga-report (statistiques Google Analytics 4).
// Appelé par Analytics.jsx et Parametres.jsx. N'invente aucune donnée : en cas
// d'absence de configuration ou d'erreur, renvoie un objet { ok:false, error }.
import { auth } from '../../core/firebase'

async function appeler(payload) {
  let token = null
  try { token = auth?.currentUser ? await auth.currentUser.getIdToken() : null } catch { token = null }
  if (!token) return { ok: false, error: 'session' }
  try {
    const res = await fetch('/.netlify/functions/ga-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    })
    return await res.json()
  } catch {
    // En développement local, la fonction Netlify n'est pas servie par Vite.
    return { ok: false, error: 'injoignable' }
  }
}

export const gaOverview = (propertyId, range = '28j') => appeler({ action: 'overview', propertyId, range })
export const gaRealtime = (propertyId) => appeler({ action: 'realtime', propertyId })
export const gaWhoami = () => appeler({ action: 'whoami' })

// Message lisible pour chaque code d'erreur renvoyé par la fonction.
export const messageErreurGa = (error) => ({
  not_configured: "Connexion au serveur de statistiques pas encore configurée (compte de service manquant côté Netlify).",
  session: 'Reconnectez-vous pour voir les statistiques.',
  injoignable: 'Statistiques indisponibles en développement local (fonction serveur non servie).',
  acces_refuse: "Le compte de service n'a pas encore accès à cette propriété GA4 : ajoutez son adresse comme Lecteur dans Google Analytics (voir Paramètres).",
  propriete_introuvable: 'Propriété GA4 introuvable : vérifiez le Property ID dans Paramètres.',
  echec: 'Lecture des statistiques impossible pour le moment (erreur Google Analytics).'
  // Code inconnu : on affiche le texte exact renvoyé par le serveur plutôt qu'un message vague.
}[error] || (typeof error === 'string' && error.trim()) || 'Statistiques indisponibles pour le moment.')
