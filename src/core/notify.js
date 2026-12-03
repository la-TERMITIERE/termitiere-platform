// Création de notifications applicatives (collection `notifications`, synchronisée
// en temps réel comme le reste). Une notification cible des RÔLES et/ou des
// UTILISATEURS précis ; chaque destinataire la voit dans sa cloche de notifications.
//
// En plus de la cloche, chaque notification déclenche aussi un vrai Web Push
// (best-effort, ne bloque jamais la notif in-app) — pour que l'utilisateur soit
// alerté même appli fermée, sur tous les appareils où il a cliqué « Activer les
// alertes ». Voir src/core/push.js.
import { addItem, getAll } from './db'
import { pushToUsers } from './push'
import { sendWhatsApp } from './whatsapp'
import { sendEmail } from './email'
import { isViewAllRole } from './roles'
import { peutVoirNotifSiteGym } from './gymSites'

// Types « importants » : notification système persistante + vibration marquée
// (demandes d'autorisation, refus, alertes). Doit rester aligné avec
// TYPES_URGENTS de src/hooks/useNotifications.js.
const TYPES_URGENTS = ['demande', 'refus', 'warning', 'alerte']

// Dans les notifications, le tiret long est toujours remplacé par un tiret simple.
export const sansTiretLong = (t) => String(t ?? '').replace(/\s*[\u2013\u2014]\s*/g, ' - ')

// notify({ type, title, body, module, forRoles, forUsers, excludeUid, link })
//  - forRoles : rôles destinataires, ex. ['admin','controleur']
//  - forUsers : logins/uids destinataires précis, ex. ['agent']
//  - excludeUid : ne pas notifier l'auteur de l'action
//  Renvoie { id, destinataires } : `destinataires` = 0 signifie que personne n'a le rôle ET le
//  module requis (l'appelant peut alors prévenir l'auteur).
//  - link : route ouverte au clic, ex. '/agro/demandes'
export async function notify({
  type = 'info', title, body = '', module = '',
  forRoles: rolesDemandes = [], forUsers = [], excludeUid = null, link = '',
  emailRoles = [], // rôles qui reçoivent AUSSI un e-mail (si leur fiche a une adresse) : ex. ['pau', 'ge']
  ...extra // ex. { projetId } : conservé sur le document pour un nettoyage ciblé
           // plus tard (ex. suppression des notifs d'un projet supprimé).
           // { site } : salle MAXI-GYM (lome/kara) — restreint les destinataires
           // à ceux qui ont accès à cette salle (cf. peutVoirNotifSiteGym).
}) {
  if (!title) return { id: null, destinataires: 0 }
  title = sansTiretLong(title)
  body = sansTiretLong(body)
  // L'Assistant(e) GE a les droits de la secrétaire : elle reçoit les mêmes notifications.
  const forRoles = rolesDemandes.includes('secretaire') ? [...new Set([...rolesDemandes, 'assistant_ge', 'assistant_comptable'])] : rolesDemandes
  const site = extra.site || null
  let id = null
  try {
    id = await addItem('notifications', {
      type, title, body, module, forRoles, forUsers,
      excludeUid: excludeUid || null, link, readBy: {}, ...extra
    })
  } catch (e) {
    console.warn('[notify] échec :', e)
  }

  // Résout forRoles en identifiants concrets pour le push (le ciblage par rôle
  // n'existe que côté cloche in-app ; le push a besoin d'abonnements précis).
  let destinataires = 0 // nombre de personnes réellement visées (rôle + module), renvoyé à l'appelant
  try {
    let cibles = [...forUsers]
    // `users` ne sert qu'à résoudre forRoles → uids et, pour les notifications
    // importantes, uid/login → numéro WhatsApp — on ne le charge donc que si l'un
    // des deux est utile (évite une lecture inutile sur la majorité des appels).
    const besoinUsers = forRoles.length > 0 || emailRoles.length > 0 || TYPES_URGENTS.includes(type)
    const users = besoinUsers ? await getAll('users') : []
    if (forRoles.length) {
      // Un rôle correspondant ne suffit pas : il faut aussi posséder LE MODULE
      // concerné (même règle que la cloche in-app, cf. useNotifications.js →
      // hasModule) — sinon un gérant/contrôleur d'un autre module recevrait une
      // vraie notification système sur une affaire qui ne le concerne pas.
      cibles.push(...users
        .filter((u) => forRoles.includes(u.role))
        .filter((u) => !module || isViewAllRole(u.role) || (u.modules || []).includes(module) || (module === 'taches' && !(u.modulesRetires || []).includes('taches')))
        // MAXI-GYM cloisonné par salle : si la notif porte un `site`, seuls les
        // comptes ayant accès à cette salle la reçoivent (push + WhatsApp).
        .filter((u) => module !== 'gym' || peutVoirNotifSiteGym(u, u.role, site))
        .map((u) => u.uid))
    }
    cibles = [...new Set(cibles)].filter((c) => c && c !== excludeUid)
    destinataires = cibles.length
    // E-mail : aux rôles demandés qui ont une adresse, hors l'auteur de l'action.
    if (emailRoles.length) {
      const adresses = users.filter((u) => emailRoles.includes(u.role) && u.email && u.uid !== excludeUid && u.login !== excludeUid).map((u) => u.email)
      if (adresses.length) await sendEmail(adresses, { subject: title, text: body, link })
    }
    // `tag` = identifiant de la notification : la notification système affichée
    // par le service worker et celle affichée par l'onglet ouvert se remplacent
    // au lieu de se dédoubler.
    if (cibles.length) {
      await pushToUsers(cibles, {
        title, body, url: link || '/', tag: id || undefined,
        type, module, urgent: TYPES_URGENTS.includes(type)
      })
      // Alerte WhatsApp EN PLUS du push, réservée aux notifications importantes
      // (demandes d'autorisation, refus, alertes) — même appli fermée, sur le
      // téléphone du destinataire. Best-effort, ignoré si non configuré côté
      // serveur (cf. NOTIFICATIONS_WHATSAPP.md).
      if (TYPES_URGENTS.includes(type)) {
        const numeros = users
          .filter((u) => cibles.includes(u.uid) || cibles.includes(u.login))
          .map((u) => u.telephone)
          .filter(Boolean)
        if (numeros.length) await sendWhatsApp(numeros, { title, body })
      }
    }
  } catch (e) {
    // Best-effort : le push/WhatsApp ne doit jamais faire échouer la notification.
  }
  return { id, destinataires }
}
