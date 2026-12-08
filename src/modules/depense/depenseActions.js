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
import { budgetRestantSecteur, budgetSecteur, depensesEntrepriseSecteurMois, totalDepenses, statutBudget, libelleSecteurSite } from './logic'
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

// Raison pour laquelle une dépense devient une demande d'autorisation, ou null si aucune.
// Une dépense « payée depuis la Caisse courante » (cf. financePar) consomme le budget de
// la Caisse courante, pas celui de son secteur d'origine (cf. depensesEntrepriseSecteurMois,
// qui l'exclut du secteur et l'attribue à `divers`) — c'est donc SON budget restant qu'il
// faut vérifier ici, pas celui du secteur affiché sur la dépense.
// CIRCUIT PAU RETIRÉ (décembre 2026, demande de la direction) : plus aucune dépense ne part en demande d'autorisation,
// toutes sont décaissées et comptées directement. Les alertes de budget (80 % / dépassé) restent envoyées. Pour rétablir
// le circuit, mettre CIRCUIT_AUTORISATION à true.
const CIRCUIT_AUTORISATION = false
export function raisonAutorisation(d, { budgets, depenses }) {
  if (!CIRCUIT_AUTORISATION) return null
  const montant = Number(d.montant) || 0
  if (d.imprevue) return 'dépense imprévue'
  const estCaisseCommune = financementSiege(d) === 'caisse_commune'
  const restant = budgetRestantSecteur(budgets, depenses, estCaisseCommune ? 'divers' : d.secteurId, d.date, estCaisseCommune ? null : d.site)
  if (restant !== null && montant > restant) return `dépasse le budget restant ${estCaisseCommune ? 'de la Caisse courante' : 'du secteur'} (${restant.toLocaleString('fr-FR')} FCFA)`
  return null
}

// Notifie les rôles financiers si le secteur — ou la Caisse courante si la dépense est
// marquée `financePar: 'caisse_commune'` (cf. raisonAutorisation ci-dessus, même logique)
// — atteint 80%+ de son budget mensuel.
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

// Crée une nouvelle dépense en appliquant le circuit d'autorisation : imprévue, ou
// montant > budget restant du secteur → demande envoyée au PAU (statut « en attente »)
// ; sinon → décaissée immédiatement. Retourne { statutInitial }.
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
  const raison = raisonAutorisation(d, { budgets, depenses })
  const statutInitial = raison ? 'en_attente' : 'decaissee'
  // `origineSaisie` : marque toute dépense créée via ce circuit partagé comme
  // « effectuée dans E-DÉPENSES » — sert uniquement au secteur MAXI BAT, dont les
  // dépenses ne doivent apparaître dans E-DÉPENSES QUE si elles y ont été saisies
  // (celles gérées depuis E-G.Pro/volet BTP, via `projet_depenses`, ne passent jamais
  // par ce circuit et n'ont donc jamais ce marqueur — cf. le filtre `depenses` de
  // chaque écran E-DÉPENSES).
  const depenseFinale = { ...d, financePar: financementSiege(d), id, montant, statut: statutInitial, origineSaisie: 'e_depenses', enregistrePar: user?.nom || '—', enregistreParUid: user?.uid || null, createdAt: Date.now() }
  await setItem('depense_depenses', id, depenseFinale)
  await audit('depense', 'DEPENSE_CREATE', `${libelle} : ${montant.toLocaleString('fr-FR')} FCFA${raison ? ` (${raison} → demande PAU)` : ''}`, { secteurId: d.secteurId, site: d.site || null, categorie: d.categorie, montant, imprevue: !!d.imprevue, raisonAutorisation: raison })
  if (statutInitial === 'en_attente') {
    // Demande d'autorisation → alerte le PAU (et le super admin) dans sa cloche + push.
    await notify({
      type: 'warning',
      title: `💰 Demande de décaissement : ${libelle}`,
      body: `${montant.toLocaleString('fr-FR')} FCFA · ${d.categorie}${d.description ? ` : ${d.description}` : ''} · ${raison}. À valider ou à refuser.`,
      module: 'depense', forRoles: ['pau', 'ge', 'df', 'info', 'directeur', 'super_admin'], excludeUid: user?.uid, link: '/depense/demandes'
    })
    // Confirme aussi à la personne qui a saisi la dépense que sa demande est bien
    // partie en autorisation, sans quoi elle n'apprend son sort qu'à la décision du PAU.
    if (user?.uid) {
      await notify({
        type: 'info',
        title: '⏳ Dépense envoyée en demande d\'autorisation',
        body: `${montant.toLocaleString('fr-FR')} FCFA · ${libelle} : ${raison}. En attente de la décision du PAU, de la GE, de l'Info ou de la direction.`,
        module: 'depense', forUsers: [user.uid], link: '/depense/demandes'
      })
    }
  } else {
    await notifierBeneficiaire(depenseFinale, libelle)
    // Toute dépense effectivement décaissée (pas une simple demande en attente) doit
    // remonter à l'administration, quel que soit son montant.
    await notify({
      type: 'info',
      title: `💸 Dépense effectuée : ${libelle}`,
      body: `${montant.toLocaleString('fr-FR')} FCFA · ${d.categorie}${d.description ? ` : ${d.description}` : ''} · par ${user?.nom || user?.login || '—'}.`,
      module: 'depense', forRoles: FULL_ACCESS_ROLES, emailRoles: ['pau', 'ge', 'df'], excludeUid: user?.uid,
      link: '/depense/liste', state: { openDepenseId: id }
    }).catch(() => {})
  }
  await alerterSiDepassement(depenseFinale, secteur, { user, budgets, depenses, seuils })
  return { statutInitial }
}
