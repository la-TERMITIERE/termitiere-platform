// Tableau de bord d'UN projet : tous les chiffres affichés par TableauProjet.jsx, calculés ici (fonction pure).
import { STATUTS_TACHE, CATEGORIES_DEPENSE_PROJET, ETAPES_PAR_TYPE } from './data'

const JOUR = 24 * 3600 * 1000
// En dessous de cet écart entre le temps écoulé et le travail fait, le projet est « dans les temps ».
const ECART_TOLERE = 15

const nombre = (v) => Number(v) || 0
const somme = (liste) => liste.reduce((s, x) => s + nombre(x.montant), 0)
const instant = (d) => (d ? new Date(d).getTime() : 0)
const finDeJournee = (d) => new Date(d).setUTCHours(23, 59, 59, 999)
const pourcent = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0)
const estOuverte = (t) => !['terminee', 'annulee'].includes(t.statut)

function calendrier(projet, pct, nbTaches, maintenant) {
  if (projet.dureeIndeterminee || !projet.dateDebut || !projet.dateFin) return null
  const debut = instant(projet.dateDebut)
  const fin = finDeJournee(projet.dateFin)
  if (!(fin > debut)) return null
  const pctTemps = Math.min(100, Math.max(0, pourcent(maintenant - debut, fin - debut)))
  const jours = Math.ceil((fin - maintenant) / JOUR) - 1 // 0 le jour même de la fin
  const fini = ['termine', 'annule'].includes(projet.statut)
  let verdict = null
  if (!fini && jours < 0) verdict = 'depasse'
  else if (!fini && nbTaches) verdict = pctTemps - pct >= ECART_TOLERE ? 'retard' : pct - pctTemps >= ECART_TOLERE ? 'avance' : 'ok'
  return { debut, fin, pctTemps, jours, verdict, fini }
}

function parCategorie(taches, type) {
  const etapes = ETAPES_PAR_TYPE[type] || []
  const rang = (nom) => (etapes.includes(nom) ? etapes.indexOf(nom) : etapes.length)
  const groupes = new Map()
  for (const t of taches) {
    if (t.statut === 'annulee') continue
    const nom = t.phase || 'Non classées'
    const g = groupes.get(nom) || { nom, total: 0, terminees: 0 }
    groupes.set(nom, { nom, total: g.total + 1, terminees: g.terminees + (t.statut === 'terminee' ? 1 : 0) })
  }
  return [...groupes.values()].map((g) => ({ ...g, pct: pourcent(g.terminees, g.total) }))
    .sort((a, b) => rang(a.nom) - rang(b.nom) || b.total - a.total || a.nom.localeCompare(b.nom))
}

export function resumerProjet({ projet, taches = [], depenses = [], besoins = [], versements = [], pct = 0, maintenant = Date.now() }) {
  const du = (liste) => liste.filter((x) => x.projetId === projet.id)
  const mesTaches = du(taches)
  const mesDepenses = du(depenses)
  const mesBesoins = du(besoins)

  const terminees = mesTaches.filter((t) => t.statut === 'terminee').length
  const parStatut = Object.entries(STATUTS_TACHE)
    .map(([id, s]) => ({ id, label: s.label, nb: mesTaches.filter((t) => (t.statut || 'a_faire') === id).length }))
    .filter((s) => s.nb > 0)

  const datees = mesTaches.filter((t) => estOuverte(t) && t.echeance).sort((a, b) => instant(a.echeance) - instant(b.echeance))
  const enRetard = datees.filter((t) => finDeJournee(t.echeance) < maintenant)
  const aVenir = datees.filter((t) => finDeJournee(t.echeance) >= maintenant)
  const bloquees = mesTaches.filter((t) => t.statut === 'bloquee')

  const depense = somme(mesDepenses)
  const budget = nombre(projet.budget)
  const depensesParCategorie = CATEGORIES_DEPENSE_PROJET
    .map((c) => ({ id: c.id, label: c.label, montant: somme(mesDepenses.filter((d) => (d.categorie || 'autre') === c.id)) }))
    .filter((c) => c.montant > 0)
    .sort((a, b) => b.montant - a.montant)

  // Même repli que la fiche du projet : les anciens projets client n'avaient que le champ « budget ».
  const contrat = nombre(projet.pourClient !== false ? (projet.montantContrat ?? projet.budget) : projet.montantContrat)
  const recu = somme(du(versements))

  const intervenants = [...new Set(mesTaches.flatMap((t) => [t.assignee, t.prestataireNom])
    .map((n) => String(n || '').trim()).filter(Boolean))]

  return {
    total: mesTaches.length, terminees, parStatut, parCategorie: parCategorie(mesTaches, projet.type),
    enRetard, aVenir, bloquees,
    calendrier: calendrier(projet, pct, mesTaches.length, maintenant),
    depense, budget, reste: budget - depense, pctBudget: pourcent(depense, budget),
    depensesParCategorie,
    dernieresDepenses: [...mesDepenses].sort((a, b) => instant(b.date) - instant(a.date)).slice(0, 4),
    contrat, recu, resteDu: Math.max(0, contrat - recu), pctRecu: Math.min(100, pourcent(recu, contrat)),
    besoinsAttente: mesBesoins.filter((b) => b.statut !== 'annule' && (b.validation || 'en_attente') === 'en_attente').length,
    besoinsOuverts: mesBesoins.filter((b) => !['annule', 'satisfait'].includes(b.statut) && b.validation !== 'refuse').length,
    intervenants
  }
}
