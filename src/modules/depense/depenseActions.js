// Création d'une dépense E-DÉPENSES — circuit d'autorisation + notifications.
// Extrait de Depenses.jsx pour être réutilisé ailleurs (ex. le bouton « Ajouter une
// dépense » du volet Dépense de chaque secteur métier, dans RecettesDepenses.jsx) sans
// dupliquer la logique d'autorisation/notification.
import { setItem } from '../../core/db'
import { audit } from '../../core/audit'
import { notify } from '../../core/notify'
import { notifierBeneficiaire } from './notifications'
import { genId } from '../../utils/formatters'
import { SECTEURS } from './data'
import { budgetSecteur, depensesEntrepriseSecteurMois, totalDepenses, statutBudget, libelleSecteurSite } from './logic'
import { FULL_ACCESS_ROLES } from '../../core/roles'

// Il n'y a pas de budget par secteur : tout passe par le Siège (Caisse courante). Une dépense rattachée à un secteur est donc
// toujours prélevée sur la Caisse courante (`financePar: 'caisse_commune'`) et simplement rattachée à ce secteur pour le suivi.
// `origineFonds` = secteur d'où part l'argent (le Siège par défaut), `secteurId` = secteur de destination qui bénéficie de la somme.
// Sans `origineFonds` (anciennes dépenses), on garde la règle d'avant : une dépense de secteur est prélevée sur le Siège.
export const financementSiege = (d) => {
  if (!d.secteurId || d.secteurId === 'divers') return d.financePar || ''
  if (d.origineFonds === 'banque') return '' // payée par la banque : ne consomme pas la Caisse courante
  return 'caisse_commune'
}

// PLUS DE CIRCUIT DE VALIDATION (décembre 2026, demande de la direction) : plus aucune dépense ne part en demande d'autorisation,
// toutes sont décaissées et comptées directement. Les alertes de budget (80 % / dépassé) restent envoyées.

// Notifie les rôles financiers si le secteur — ou la Caisse courante si la dépense est
// marquée `financePar: 'caisse_commune'` (une dépense payée depuis la Caisse courante consomme le budget de la Caisse courante,
// pas celui de son secteur d'origine) — atteint 80%+ de son budget mensuel.
async function alerterSiDepassement(d, secteur, { user, budgets, depenses, seuils }) {
  const [annee, mois] = (d.date || '').split('-').map(Number)
  if (!annee || !mois) return
  const estCaisseCommune = financementSiege(d) === 'caisse_commune'
  const secteurIdAlerte = estCaisseCommune ? 'divers' : d.secteurId
  const siteAlerte = estCaisseCommune ? null : d.site
  const alloue = budgetSecteur(budgets, secteurIdAlerte, annee, mois, siteAlerte)
  if (alloue <= 0) return
  const depenseTotal = totalDepenses(depensesEntrepriseSecteurMois([...depenses.filter((x) => x.id !== d.id), d], secteurIdAlerte, annee, mois, siteAlerte))
  const pct = Math.round((depenseTotal / alloue) * 100)
  const statut = statutBudget(pct, seuils)
  if (statut.key === 'ok') return
  const libelle = estCaisseCommune ? (SECTEURS.find((s) => s.id === 'divers')?.label || 'Caisse courante') : libelleSecteurSite(secteur, d)
  await notify({
    type: statut.key === 'depasse' ? 'danger' : 'warning',
    title: statut.key === 'depasse' ? `🔴 Budget dépassé : ${libelle}` : `🟠 Budget en alerte : ${libelle}`,
    body: `${pct}% du budget consommé (${depenseTotal.toLocaleString('fr-FR')} / ${alloue.toLocaleString('fr-FR')} FCFA)`,
    module: 'depense', forRoles: FULL_ACCESS_ROLES, excludeUid: user?.uid, link: '/depense'
  })
}

// Crée une nouvelle dépense : décaissée immédiatement. Retourne { statutInitial: 'decaissee' }.
export async function soumettreNouvelleDepense(d, { user, budgets, depenses, seuils }) {
  // Garde-fou commun à toutes les saisies : aucune dépense n'est enregistrée sans son secteur (et sa salle ou son site quand le secteur en a).
  if (!d.secteurId || !SECTEURS.some((s) => s.id === d.secteurId)) throw new Error('Secteur requis : choisissez le secteur que la dépense concerne')
  if (d.secteurId === 'logistique' && !d.site) throw new Error('Site requis (Lomé ou Kara)')
  if (d.secteurId === 'gym' && !d.site) throw new Error('Salle requise (Lomé ou Kara)')
  if (d.secteurId === 'autre' && !(d.secteurAutre || '').trim()) throw new Error('Précisez le nom du secteur')
  const secteur = SECTEURS.find((s) => s.id === d.secteurId)
  const libelle = libelleSecteurSite(secteur, d)
  const id = genId()
  const montant = Number(d.montant) || 0
  const statutInitial = 'decaissee'
  // `origineSaisie` : marque toute dépense créée via ce circuit partagé comme
  // « effectuée dans E-DÉPENSES » — sert uniquement au secteur MAXI BAT, dont les
  // dépenses ne doivent apparaître dans E-DÉPENSES QUE si elles y ont été saisies
  // (celles gérées depuis E-G.Pro/volet BTP, via `projet_depenses`, ne passent jamais
  // par ce circuit et n'ont donc jamais ce marqueur — cf. le filtre `depenses` de
  // chaque écran E-DÉPENSES).
  const depenseFinale = { ...d, financePar: financementSiege(d), id, montant, statut: statutInitial, origineSaisie: 'e_depenses', enregistrePar: user?.nom || '—', enregistreParUid: user?.uid || null, createdAt: Date.now() }
  await setItem('depense_depenses', id, depenseFinale)
  await audit('depense', 'DEPENSE_CREATE', `${libelle} : ${montant.toLocaleString('fr-FR')} FCFA`, { secteurId: d.secteurId, site: d.site || null, categorie: d.categorie, montant, imprevue: !!d.imprevue })
  await notifierBeneficiaire(depenseFinale, libelle)
  // Toute dépense décaissée remonte à l'administration, quel que soit son montant.
  await notify({
    type: 'info',
    title: `💸 Dépense effectuée : ${libelle}`,
    body: `${montant.toLocaleString('fr-FR')} FCFA · ${d.categorie}${d.description ? ` : ${d.description}` : ''} · par ${user?.nom || user?.login || '—'}.`,
    module: 'depense', forRoles: FULL_ACCESS_ROLES, emailRoles: ['pau', 'ge', 'df'], excludeUid: user?.uid,
    link: '/depense/liste', state: { openDepenseId: id }
  }).catch(() => {})
  await alerterSiDepassement(depenseFinale, secteur, { user, budgets, depenses, seuils })
  return { statutInitial }
}
