// Gestion de Projet — logique métier.
import { SEUILS_DEFAUT } from './data'
import { formatDateShort } from '../../utils/formatters'
import { PROJET_ROLES_CLOISONNES } from '../../core/roles'
import { SECTEURS as SECTEURS_DEPENSE } from '../depense/data'
import { SECTEUR_PAR_TYPE_PROJET } from '../depense/logic'

// Secteur E-DÉPENSES concerné par un projet — même priorité que la passerelle réelle
// (depensesProjetVersSecteurs) : secteur explicite en premier, sinon déduit du type.
// NB : le repli reste 'divers' (Caisse courante) — un projet SANS secteur reconnu est
// financé par la Caisse courante par défaut ; ce n'est qu'un choix EXPLICITE (menu
// déroulant) qui n'a pas de sens, cf. SECTEURS_PROJET ci-dessous.
// La Caisse courante (divers) n'est pas un secteur : E-G.Pro ne l'affiche nulle part, un tel projet est « sans secteur ».
export const secteurEffectif = (p) => {
  const id = p.secteurId || SECTEUR_PAR_TYPE_PROJET[p.type]
  if (id === 'divers') return undefined
  const s = SECTEURS_DEPENSE.find((x) => x.id === id)
  // « Autre secteur » : le projet porte le nom saisi à la création (ex. « Pisciculture »).
  return s && id === 'autre' && p.secteurAutre ? { ...s, label: p.secteurAutre.toUpperCase() } : s
}

// Secteurs qu'un projet peut se voir attribuer EXPLICITEMENT (sélecteurs, filtres,
// pages d'exploration) — Caisse Commune (divers) exclue : c'est le pot central de
// financement par défaut, pas un secteur d'activité auquel un projet appartient.
// « Autre secteur » se choisit à part dans la fiche du projet, avec son nom saisi (champ secteurAutre).
export const SECTEURS_PROJET = SECTEURS_DEPENSE.filter((s) => s.id !== 'divers' && s.id !== 'autre')

// Secteurs à parcourir ou à filtrer : un ancien projet encore classé « AUTRE SECTEUR » ne doit pas devenir introuvable.
// La case ne réapparaît donc que tant qu'il en reste, et disparaît dès qu'ils sont reclassés.
export function secteursAExplorer(projets = []) {
  const ancien = projets.some((p) => secteurEffectif(p)?.id === 'autre')
  return ancien ? [...SECTEURS_PROJET, SECTEURS_DEPENSE.find((s) => s.id === 'autre')] : SECTEURS_PROJET
}

// Cloisonnement par projet : un rôle cloisonné (ex. chef de projet) ne voit que les
// projets dont il est désigné « Responsable » (p.responsableUid) OU ajouté comme
// « Collaborateur » (p.collaborateurs[].uid) — un collaborateur a le même accès
// complet au projet qu'un responsable. Les autres rôles voient tout, comme aujourd'hui.
export function projetsVisibles(projets = [], user, role) {
  if (!PROJET_ROLES_CLOISONNES.includes(role)) return projets
  const uid = user?.uid
  if (!uid) return []
  return projets.filter((p) => p.responsableUid === uid || (p.collaborateurs || []).some((c) => c.uid === uid))
}

// Comparateur « le plus récemment créé d'abord » — pour les sélecteurs (nouveau
// projet, nouveau client, nouvelle demande…) : un projet/élément qu'on vient tout
// juste de créer doit apparaître EN HAUT de la liste, pas tout en bas après avoir
// scrollé. À passer à .sort() sur une liste dont chaque élément a `createdAt`.
export const parCreationDesc = (a, b) => (b.createdAt || 0) - (a.createdAt || 0)

// Sous-ensemble d'une collection liée à des projets (tâches, dépenses, documents…)
// via `projetId`, restreint à un ensemble de projets déjà filtré par projetsVisibles().
export function scopeParProjets(items = [], projetsAutorises = []) {
  const ids = new Set(projetsAutorises.map((p) => p.id))
  return items.filter((it) => ids.has(it.projetId))
}

// Comme scopeParProjets, mais garde aussi les éléments SANS projet (`projetId` vide) —
// pour les magasins/matériel « généraux », rattachés à l'entreprise plutôt qu'à un
// chantier précis (cf. Materiel.jsx, sentinelle SANS_PROJET). Un rôle cloisonné (chef
// de projet) voit donc les éléments globaux en plus de ceux de ses propres projets.
export function scopeParProjetsOuGlobal(items = [], projetsAutorises = []) {
  const ids = new Set(projetsAutorises.map((p) => p.id))
  return items.filter((it) => !it.projetId || ids.has(it.projetId))
}

// Un décaissement refusé (ou annulé) dans E-DÉPENSES n'est pas une dépense du projet.
export const besoinCompte = (d) => d.source === 'besoin' && !['refusee', 'annulee'].includes(d.statut)

// Dépenses saisies dans E-G.Pro + celles créées par E-DÉPENSES à la validation d'un besoin. Les secondes sont données
// sans `tacheId` : un achat de matériel ne doit pas réduire le « reste à payer » au prestataire d'une tâche.
export function toutesDepensesProjet(directes = [], depenseDepenses = []) {
  return [
    ...directes,
    ...depenseDepenses.filter(besoinCompte).map((d) => ({
      id: `besoin_${d.id}`, projetId: d.projetId, montant: d.montant, date: d.date, categorie: 'sous_traitance',
      description: d.description || d.noteOrigine || '', fournisseur: d.fournisseur || '', createdAt: d.createdAt, depuisBesoin: true
    }))
  ]
}

// Total dépensé par projet, avec la même règle partout.
export function totalDepensesParProjet(directes = [], depenseDepenses = []) {
  const total = {}
  toutesDepensesProjet(directes, depenseDepenses).forEach((d) => {
    if (d.projetId) total[d.projetId] = (total[d.projetId] || 0) + (Number(d.montant) || 0)
  })
  return total
}

// Ce qu'un projet contient encore, en clair (liste vide = il peut être supprimé).
export function contenuProjet(projet, { taches = [], depenses = [], depenseDepenses = [], besoins = [], materiels = [], versements = [] }) {
  const du = (liste) => liste.filter((x) => x.projetId === projet.id).length
  const compte = (n, un, plusieurs) => (n ? `${n} ${n > 1 ? plusieurs : un}` : null)
  return [
    compte(du(taches), 'tâche', 'tâches'),
    compte(du(depenses) + du(depenseDepenses.filter((d) => d.source === 'besoin')), 'dépense', 'dépenses'),
    compte(du(besoins), 'besoin', 'besoins'),
    compte(du(materiels), 'matériel', 'matériels'),
    compte(du(versements), 'versement du client', 'versements du client'),
    compte((projet.pieces || []).length, 'document', 'documents'),
    compte((projet.galerie || []).length, 'photo', 'photos')
  ].filter(Boolean)
}

// Qui peut supprimer dans E-G.Pro : ni le chef de projet, ni la secrétaire, ni l'agent, ni les profils en lecture.
const ROLES_SANS_SUPPRESSION = ['chef_projet', 'secretaire', 'agent', 'superviseur', 'partenaire']
// Ce sur quoi porte la recherche d'un projet (liste et vue par secteur).
export const champsRechercheProjet = (p) => [p.nom, p.num, p.clientNom, p.usageInterne, p.responsable, p.lieu]

export const peutSupprimerEgpro = (role) => !ROLES_SANS_SUPPRESSION.includes(role)

// Avancement = tâches terminées / total des tâches. Sans tâche, l'argent dépensé ne dit rien du travail fait :
// 0, sauf si le projet est marqué « Terminé ».
export function avancementProjet(taches = [], projet = null) {
  if (taches.length) {
    const terminees = taches.filter((t) => t.statut === 'terminee').length
    return Math.round((terminees / taches.length) * 100)
  }
  return projet?.statut === 'termine' ? 100 : 0
}

// Moyenne sur les projets dont l'avancement se mesure (avec des tâches, ou terminés).
export function avancementMoyenProjets(projets = [], taches = []) {
  const valeurs = projets
    .map((p) => ({ p, t: taches.filter((x) => x.projetId === p.id) }))
    .filter(({ p, t }) => t.length || p.statut === 'termine')
    .map(({ p, t }) => avancementProjet(t, p))
  return valeurs.length ? Math.round(valeurs.reduce((s, v) => s + v, 0) / valeurs.length) : 0
}

// Une échéance n'est dépassée qu'une fois sa journée terminée (les dates sont enregistrées à 0 h).
export const echeanceDepassee = (date, maintenant = Date.now()) => !!date && new Date(date).setUTCHours(23, 59, 59, 999) < maintenant

export function tachesEnRetard(taches = []) {
  const now = Date.now()
  return taches.filter(
    (t) => t.statut !== 'terminee' && t.statut !== 'annulee' && echeanceDepassee(t.echeance, now)
  )
}

export function projetEnRetard(projet) {
  if (!projet.dateFin) return false
  if (['termine', 'annule'].includes(projet.statut)) return false
  return echeanceDepassee(projet.dateFin)
}

// Numéro suivant : un de plus que le plus grand numéro existant, tous secteurs confondus.
export function prochainNumProjet(projets = []) {
  const dernier = projets.reduce((max, p) => Math.max(max, Number(String(p.num || '').match(/(\d+)$/)?.[1]) || 0), 0)
  return genererNumProjet(dernier + 1)
}

export function genererNumProjet(sequence) {
  const pad = String(sequence).padStart(4, '0')
  const annee = new Date().getFullYear()
  return `PRJ-${annee}-${pad}`
}

// En dessous de ce montant, un dépassement est considéré comme un arrondi de saisie, pas un vrai problème.
const SEUIL_MIN_DEPASSEMENT = 1000 // FCFA

// Les retards ne sont signalés qu'aux personnes concernées (jamais à toute la direction) :
//  - projet en retard : son responsable et ses collaborateurs ;
//  - tâche en retard : la personne à qui elle est assignée et le responsable du projet.
export const ALERTES_RETARD = ['projet_retard', 'tache_retard']
export function concernesParRetard(alerte, projets = [], taches = [], users = []) {
  const projet = projets.find((p) => p.id === alerte.projetId)
  const cle = (v) => String(v || '').trim().toLowerCase()
  // La tâche (et parfois un ancien projet) ne garde qu'un nom : on retrouve le compte par son nom ou son identifiant.
  const uidDe = (nom) => (cle(nom) ? users.filter((u) => cle(u.nom) === cle(nom) || cle(u.login) === cle(nom)).map((u) => u.uid) : [])
  const responsable = projet?.responsableUid ? [projet.responsableUid] : uidDe(projet?.responsable)
  const autres = alerte.type === 'tache_retard'
    ? uidDe(taches.find((t) => t.id === alerte.cibleId)?.assignee)
    : (projet?.collaborateurs || []).map((c) => c.uid)
  return [...new Set([...responsable, ...autres].filter(Boolean))]
}

// ── Alertes — source unique utilisée par le Dashboard, l'onglet Alertes et le Pilotage ──
export function genererAlertes(projets = [], taches = [], depenses = [], seuils = SEUILS_DEFAUT) {
  const alertes = []
  const restesAPayer = [] // regroupées en une seule alerte à la fin, plutôt qu'une par tâche
  const now = Date.now()
  const SEMAINE = 7 * 24 * 3600 * 1000
  const seuilBudget     = (seuils?.budget     ?? SEUILS_DEFAUT.budget)     / 100
  const seuilInactivite = (seuils?.inactivite ?? SEUILS_DEFAUT.inactivite) * 24 * 3600 * 1000

  projets.forEach((p) => {
    const tachesProjet = taches.filter((t) => t.projetId === p.id)

    // Projet en retard
    if (projetEnRetard(p)) {
      const joursRetard = Math.floor((now - p.dateFin) / (24 * 3600 * 1000))
      alertes.push({
        id: `retard_${p.id}`,
        type: 'projet_retard',
        projetId: p.id,
        projetNom: p.nom,
        cibleType: 'projet', cibleId: p.id,
        message: `Ce projet aurait dû se terminer le ${formatDateShort(p.dateFin)} (${joursRetard} jour${joursRetard > 1 ? 's' : ''} de retard).`,
        date: p.dateFin,
        priorite: p.priorite
      })
    }

    // Budget dépassé — basé sur les dépenses réelles, seuil réglable dans Paramètres
    const totalDepenses = depenses.filter((d) => d.projetId === p.id).reduce((s, d) => s + (Number(d.montant) || 0), 0)
    const budget = Number(p.budget) || 0
    if (budget > 0 && totalDepenses > 0 && totalDepenses >= budget * seuilBudget) {
      const pct = Math.round((totalDepenses / budget) * 100)
      alertes.push({
        id: `budget_${p.id}`,
        type: 'budget_depasse',
        projetId: p.id,
        projetNom: p.nom,
        cibleType: 'projet', cibleId: p.id,
        message: `${pct}% du budget utilisé (${totalDepenses.toLocaleString('fr-FR')} / ${budget.toLocaleString('fr-FR')} FCFA).`,
        date: now,
        priorite: p.priorite
      })
    }

    // Tâches dont le versé dépasse le montant arrêté avec le prestataire
    tachesProjet.forEach((t) => {
      const prevu = Number(t.montantPrevu) || 0
      const verse = depenses.filter((d) => d.tacheId === t.id).reduce((s, d) => s + (Number(d.montant) || 0), 0)
      if (prevu > 0 && (verse - prevu) >= SEUIL_MIN_DEPASSEMENT) {
        alertes.push({
          id: `tache_depassee_${t.id}`,
          type: 'tache_depassee',
          projetId: p.id,
          projetNom: p.nom,
          cibleType: 'tache', cibleId: t.id,
          message: `Tâche "${t.titre}" dépassée de ${(verse - prevu).toLocaleString('fr-FR')} FCFA (arrêté : ${prevu.toLocaleString('fr-FR')}, versé : ${verse.toLocaleString('fr-FR')}).`,
          date: now,
          priorite: t.priorite
        })
      }
    })

    // Tâches avec un reste à payer au prestataire (montant arrêté non encore soldé) —
    // collectées ici, regroupées en une seule alerte après la boucle sur les projets.
    tachesProjet.forEach((t) => {
      const prevu = Number(t.montantPrevu) || 0
      const verse = depenses.filter((d) => d.tacheId === t.id).reduce((s, d) => s + (Number(d.montant) || 0), 0)
      const reste = prevu - verse
      if (t.statut !== 'annulee' && prevu > 0 && reste >= SEUIL_MIN_DEPASSEMENT) {
        restesAPayer.push({
          projetId: p.id, projetNom: p.nom, tacheId: t.id, tacheTitre: t.titre,
          prevu, verse, reste, priorite: t.priorite
        })
      }
    })

    // Projet actif sans avancement depuis le seuil d'inactivité (réglable)
    if (!['termine', 'annule'].includes(p.statut) && p.createdAt && (now - p.createdAt) > seuilInactivite) {
      const avancement = avancementProjet(tachesProjet, p)
      if (avancement === 0 && tachesProjet.length > 0) {
        alertes.push({
          id: `zero_${p.id}`,
          type: 'avancement_zero',
          projetId: p.id,
          projetNom: p.nom,
          cibleType: 'projet', cibleId: p.id,
          message: `Ce projet a ${tachesProjet.length} tâche(s) mais aucune n'est terminée depuis plus d'une semaine.`,
          date: p.createdAt,
          priorite: p.priorite
        })
      }
    }

    // Tâches en retard
    tachesEnRetard(tachesProjet).forEach((t) => {
      const joursRetard = Math.floor((now - t.echeance) / (24 * 3600 * 1000))
      alertes.push({
        id: `tache_${t.id}`,
        type: 'tache_retard',
        projetId: p.id,
        projetNom: p.nom,
        cibleType: 'tache', cibleId: t.id,
        message: `Tâche "${t.titre}" : échéance dépassée de ${joursRetard} jour${joursRetard > 1 ? 's' : ''} (assignée à : ${t.assignee || 'non assignée'}).`,
        date: t.echeance,
        priorite: t.priorite
      })
    })

    // Projet récemment terminé (dans les 7 derniers jours)
    if (p.statut === 'termine' && p.updatedAt && (now - p.updatedAt) < SEMAINE) {
      alertes.push({
        id: `termine_${p.id}`,
        type: 'termine',
        projetId: p.id,
        projetNom: p.nom,
        cibleType: 'projet', cibleId: p.id,
        message: `Projet marqué comme terminé le ${formatDateShort(p.updatedAt)}. Félicitations !`,
        date: p.updatedAt,
        priorite: p.priorite
      })
    }
  })

  // Reste à payer : une seule alerte groupant toutes les tâches concernées (tous projets
  // confondus), au lieu d'une alerte par tâche — trop de doublons sinon dans le bandeau.
  if (restesAPayer.length) {
    const total = restesAPayer.reduce((s, r) => s + r.reste, 0)
    alertes.push({
      id: 'reste_a_payer_global',
      type: 'reste_a_payer',
      cibleType: 'liste',
      message: `${restesAPayer.length} tâche${restesAPayer.length > 1 ? 's' : ''} avec un solde à régler : total ${total.toLocaleString('fr-FR')} FCFA.`,
      details: restesAPayer.sort((a, b) => b.reste - a.reste),
      date: now,
      priorite: 'normale'
    })
  }

  // Trier : retards d'abord, puis budget, puis reste
  const ordre = { projet_retard: 0, budget_depasse: 1, tache_depassee: 2, reste_a_payer: 3, tache_retard: 4, avancement_zero: 5, termine: 6 }
  return alertes.sort((a, b) => (ordre[a.type] ?? 9) - (ordre[b.type] ?? 9))
}
