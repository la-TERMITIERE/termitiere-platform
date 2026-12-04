// Logique métier du module Garderie.
import { isFullAccessRole, actionAutorisee } from '../../core/roles'

// Supprimer dans la Garderie : réservé aux membres de l'administration (et pas à un compte limité en lecture sur ce module).
// Le Super-administrateur et l'Administrateur ne suppriment rien dans la Garderie (demande du 04/12/2026).
const SANS_SUPPRESSION = ['super_admin', 'admin']
export const peutSupprimerGarderie = (user, role) => isFullAccessRole(role) && !SANS_SUPPRESSION.includes(role) && actionAutorisee(user?.droitsModules, 'garderie', 'supprimer', role)

// Calcule l'âge en années et mois à partir d'une date de naissance (YYYY-MM-DD).
export function calcAge(dateNaissance) {
  if (!dateNaissance) return null
  const naissance = new Date(dateNaissance)
  const now = new Date()
  let annees = now.getFullYear() - naissance.getFullYear()
  let mois = now.getMonth() - naissance.getMonth()
  if (mois < 0) { annees--; mois += 12 }
  if (annees === 0) return `${mois} mois`
  if (mois === 0) return `${annees} an${annees > 1 ? 's' : ''}`
  return `${annees} an${annees > 1 ? 's' : ''} ${mois} mois`
}

// Bandes d'âge (en mois) — communes à groupeRecommande (date de naissance
// exacte) et groupeDepuisAgeTexte (âge saisi en texte libre).
function groupeDepuisMoisTotal(moisTotal) {
  if (moisTotal < 12) return 'nourrisson'
  if (moisTotal < 36) return 'bambin'
  if (moisTotal < 48) return 'petite_section'
  if (moisTotal < 60) return 'moyenne_section'
  return 'grande_section'
}

// Retourne le groupe d'âge recommandé selon l'âge en mois.
export function groupeRecommande(dateNaissance) {
  if (!dateNaissance) return ''
  const naissance = new Date(dateNaissance)
  const now = new Date()
  const moisTotal = (now.getFullYear() - naissance.getFullYear()) * 12 + (now.getMonth() - naissance.getMonth())
  return groupeDepuisMoisTotal(moisTotal)
}

// Déduit un groupe d'âge à partir d'un âge saisi en texte libre (« 2 ans »,
// « 18 mois », « 2 ans 3 mois »…) — utilisé quand la date de naissance exacte
// est inconnue (cf. Enfants.jsx, champ « Âge (si date inconnue) »). Retourne ''
// si aucun nombre d'années/mois n'est reconnaissable dans le texte — le champ
// Groupe d'âge reste alors à choisir manuellement, sans rien écraser.
export function groupeDepuisAgeTexte(ageSaisi) {
  if (!ageSaisi || !ageSaisi.trim()) return ''
  const texte = ageSaisi.toLowerCase()
  const ansMatch = texte.match(/(\d+)\s*an/)
  const moisMatch = texte.match(/(\d+)\s*mois/)
  if (!ansMatch && !moisMatch) return ''
  const moisTotal = (ansMatch ? Number(ansMatch[1]) * 12 : 0) + (moisMatch ? Number(moisMatch[1]) : 0)
  return groupeDepuisMoisTotal(moisTotal)
}

// Résumé des présences du jour pour le dashboard.
// Compte les enfants UNIQUES (pas les enregistrements) pour éviter les doublons.
export function statsPresencesJour(presences, enfants) {
  const actifs = enfants.filter((e) => e.statut === 'actif')
  // Dédupliquer : un enfant = un statut (prendre le dernier enregistrement)
  const parEnfant = {}
  presences.forEach((p) => {
    if (p.enfantId) parEnfant[p.enfantId] = p.statut
  })
  const presents   = actifs.filter((e) => parEnfant[e.id] === 'present').length
  const absents    = actifs.filter((e) => parEnfant[e.id] === 'absent').length
  const excuses    = actifs.filter((e) => parEnfant[e.id] === 'excuse').length
  const nonPointes = actifs.filter((e) => !parEnfant[e.id]).length
  return { total: actifs.length, presents, absents, excuses, nonPointes }
}

// Total payé vs attendu sur un mois pour un enfant.
export function soldeEnfant(paiements, enfantId, annee, mois) {
  return paiements
    .filter((p) => p.enfantId === enfantId && p.annee === annee && p.mois === mois)
    .reduce((acc, p) => acc + (Number(p.montantPaye) || 0), 0)
}

// Retourne vrai si un enfant a un paiement impayé sur le mois courant.
export function aImpayes(paiements, enfantId) {
  const now  = new Date()
  const mois = now.getMonth() + 1
  const annee = now.getFullYear()
  const prefixeMois = `${annee}-${String(mois).padStart(2, '0')}`
  return paiements.some(
    (p) => p.enfantId === enfantId &&
           p.type !== 'journalier' &&
           p.statut === 'impaye' &&
           (
             (Number(p.mois) === mois && Number(p.annee) === annee) ||
             ((p.date || '').startsWith(prefixeMois))
           )
  )
}

// Date de fin d'un abonnement « court séjour » (semaines) — date d'inscription +
// N semaines. Retourne null si les données sont incomplètes.
export function dateFinCourtSejour(dateInscription, dureeSemaines) {
  if (!dateInscription || !dureeSemaines) return null
  const d = new Date(dateInscription)
  d.setDate(d.getDate() + Number(dureeSemaines) * 7)
  return d.toISOString().slice(0, 10)
}

// Nombre de jours restants avant la fin d'un court séjour (négatif si déjà
// terminé). Sert à l'alerte affichée sur la fiche enfant.
export function joursAvantFinCourtSejour(dateInscription, dureeSemaines) {
  const fin = dateFinCourtSejour(dateInscription, dureeSemaines)
  if (!fin) return null
  const auj = new Date().toISOString().slice(0, 10)
  return Math.round((new Date(fin) - new Date(auj)) / 86400000)
}

// Détecte les enfants mensuels présents ce mois sans paiement renouvelé.
// Les abonnements annuels et « court séjour » (durée fixe, pas de cycle mensuel)
// sont exclus de cette vérification.
export function enfantsSansRenouvellement(enfants, paiements, presences) {
  const now    = new Date()
  const mois   = now.getMonth() + 1
  const annee  = now.getFullYear()
  const prefixeMois = `${annee}-${String(mois).padStart(2, '0')}`

  return enfants.filter((e) => {
    if (e.statut !== 'actif') return false
    if (e.typeAbonnement === 'annuel' || e.typeAbonnement === 'court_sejour') return false

    // Paiement valide ce mois = non journalier + non impayé
    // Triple vérification : par enfantId, OU par nom (fallback si enfantId mal stocké)
    const nomEnfant = `${e.prenom} ${e.nom}`.toLowerCase().trim()
    const aPaye = paiements.some(
      (p) => {
        const idMatch  = p.enfantId === e.id
        const nomMatch = (p.enfantNom || '').toLowerCase().trim() === nomEnfant
        if (!idMatch && !nomMatch) return false
        if (p.type === 'journalier') return false
        if (p.statut === 'impaye') return false
        return (Number(p.mois) === mois && Number(p.annee) === annee) ||
               ((p.date || '').startsWith(prefixeMois))
      }
    )
    if (aPaye) return false

    // Est-il présent au moins une fois ce mois ?
    const estPresent = presences.some(
      (p) => p.enfantId === e.id &&
             p.statut === 'present' &&
             (p.date || '').startsWith(prefixeMois)
    )
    return estPresent
  })
}

// Retourne les journaliers actifs pour une date donnée selon leur période (date + nombreJours).
export function journaliersActifsSurDate(journaliers, date) {
  if (!date) return []
  const cible = new Date(date)
  return journaliers.filter((j) => {
    if (!j.date) return false
    const debut = new Date(j.date)
    const fin   = new Date(j.date)
    fin.setDate(fin.getDate() + Math.max(0, (Number(j.nombreJours) || 1) - 1))
    return cible >= debut && cible <= fin
  })
}

// Retourne le tarif mensuel suggéré selon la date de naissance.
export function tarifSuggere(dateNaissance, grille) {
  if (!dateNaissance || !grille) return null
  const naissance = new Date(dateNaissance)
  const now = new Date()
  const moisTotal = (now.getFullYear() - naissance.getFullYear()) * 12 + (now.getMonth() - naissance.getMonth())
  return grille.find((t) => moisTotal >= t.minMois && moisTotal < t.maxMois) || null
}

// Formate "YYYY-MM" → "Janvier 2026".
export function labelMoisAnnee(annee, mois) {
  const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']
  return `${MOIS[(mois || 1) - 1]} ${annee}`
}
