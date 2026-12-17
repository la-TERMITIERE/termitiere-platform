// Suivi d'un élevage (bande, troupeau) : arrivées, ventes, décès, valeur et résultat prévisible,
// et les observations de l'assistant sur le projet. Fonctions pures, testées à part.
export const COLLECTION_MOUVEMENTS = 'projet_elevage_mouvements'
export const TYPES_MOUVEMENT = {
  arrivee: { label: 'Arrivée', pluriel: 'Arrivés' },
  vente: { label: 'Vente', pluriel: 'Vendus' },
  deces: { label: 'Décès', pluriel: 'Décès' }
}
// Au-delà, la mortalité d'une bande demande d'agir (repère courant en volaille).
export const SEUIL_MORTALITE = 5

const entier = (v) => Math.max(0, Math.round(Number(v) || 0))
const montant = (v) => Math.max(0, Number(v) || 0)

// Chiffres communs aux deux sources : `depart` = effectif déjà là au début, `restants` = sujets encore vivants.
function chiffres({ depart = 0, arrives, vendus, deces, restants, recettes, depense, prixPrevu, ...autres }) {
  const base = depart + arrives
  const prix = montant(prixPrevu)
  const aVendre = restants * prix
  const revenuPossible = recettes + aVendre
  return {
    ...autres, depart, arrives, base, vendus, deces, restants,
    mortalite: base ? Math.round((deces / base) * 1000) / 10 : 0,
    coutParSujet: base ? Math.round(depense / base) : 0,
    // Coût de chaque sujet encore vivant ou vendu : les morts pèsent sur les survivants.
    coutParSurvivant: base - deces > 0 ? Math.round(depense / (base - deces)) : 0,
    recettes, aVendre, revenuPossible,
    resultat: revenuPossible - depense,
    // Prix minimum par sujet restant pour couvrir toutes les dépenses.
    prixMinimum: restants ? Math.ceil(Math.max(0, depense - recettes) / restants) : 0,
    prixPrevu: prix
  }
}

// Saisie faite dans le projet lui-même (projet pas encore relié à MAXI-AGRO).
export function bilanElevage(mouvements = [], depense = 0, prixPrevu = 0) {
  const total = (type) => mouvements.filter((m) => m.type === type).reduce((s, m) => s + entier(m.nombre), 0)
  const arrives = total('arrivee')
  const vendus = total('vente')
  const deces = total('deces')
  const recettes = mouvements.filter((m) => m.type === 'vente').reduce((s, m) => s + entier(m.nombre) * montant(m.prixUnitaire), 0)
  return chiffres({ source: 'projet', arrives, vendus, deces, restants: Math.max(0, arrives - vendus - deces), recettes, depense, prixPrevu })
}

// ── Lecture de MAXI-AGRO (lecture seule) ─────────────────────────────────────────────────
// Entrées qui comptent comme arrivées : « Retour du marché » est un retour d'invendus, pas une arrivée.
const ENTREES_ARRIVEE = ['Achat', 'Naissance', 'Dons', 'Autres']
const TRANSFERTS = ['Transfert Lomé', 'Transfert autre localité']
const liste = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : [])
const qteDe = (lignes, types) => liste(lignes).filter((l) => types.includes(l.type)).reduce((s, l) => s + entier(l.qte), 0)
// Ancienne saisie MAXI-AGRO : champs chiffrés seulement (naiss, ent, dec), sans liste de mouvements.
const ancienFormat = (n) => n.entrees === undefined && n.sorties === undefined
export const jourDe = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : null)

function lireInventaires(inventaires, ids, debut, fin) {
  const dans = new Set(ids)
  const jours = (inventaires || []).filter((i) => i?.date && i.date >= debut && i.date <= fin).sort((a, b) => (a.date < b.date ? -1 : 1))
  const r = { depart: 0, arrives: 0, deces: 0, transferes: 0, pertes: 0, journal: [], dernierJour: null }
  const finParEspece = {}
  const vues = new Set()
  jours.forEach((doc) => {
    const animaux = doc.animaux || {}
    ids.forEach((id) => {
      const n = animaux[id]
      if (!n) return
      // Première fois que l'espèce paraît sur la période : son effectif initial était déjà là.
      if (!vues.has(id)) { vues.add(id); r.depart += entier(n.init) }
      const arr = ancienFormat(n) ? entier(n.naiss) + entier(n.ent) : qteDe(n.entrees, ENTREES_ARRIVEE)
      const dec = entier(n.dec) || qteDe(n.sorties, ['Décès'])
      const trans = qteDe(n.sorties, TRANSFERTS)
      r.arrives += arr
      r.deces += dec
      r.transferes += trans
      r.pertes += qteDe(n.sorties, ['Perte'])
      if (n.fin !== undefined && n.fin !== null) finParEspece[id] = entier(n.fin)
      if (arr) r.journal.push({ date: doc.date, type: 'arrivee', nombre: arr, espece: id })
      if (dec) r.journal.push({ date: doc.date, type: 'deces', nombre: dec, espece: id, note: n.decMotif || '' })
      if (trans) r.journal.push({ date: doc.date, type: 'transfert', nombre: trans, espece: id })
    })
    // Mutation venue d'une espèce NON suivie (ex. poussins non reliés devenus poulets) : c'est une arrivée.
    Object.entries(animaux).forEach(([src, n]) => {
      if (dans.has(src)) return
      liste(n?.sorties).forEach((l) => {
        if (l.type === 'Mutation' && dans.has(l.cible) && entier(l.qte)) {
          r.arrives += entier(l.qte)
          r.journal.push({ date: doc.date, type: 'arrivee', nombre: entier(l.qte), espece: l.cible, note: 'mutation' })
        }
      })
    })
    if (ids.some((id) => animaux[id])) r.dernierJour = doc.date
  })
  r.vivants = Object.values(finParEspece).reduce((s, v) => s + v, 0)
  return r
}

// Ventes : lignes des factures CERTIFIÉES de MAXI-AGRO pour ces espèces, sur la période du projet.
function lireVentes(factures, especes, ids, debut, fin) {
  const dans = new Set(ids)
  const parNom = {}
  ;(especes || []).forEach((e) => { parNom[(e.nom || '').trim().toLowerCase()] = e.id })
  const res = { vendus: 0, recettes: 0, journal: [] }
  ;(factures || []).forEach((f) => {
    // Même règle que MAXI-AGRO (factureStatut) : sans statut, une facture est certifiée.
    if ((f.statut || 'certifiee') !== 'certifiee' || !f.date || f.date < debut || f.date > fin) return
    liste(f.lignes).forEach((l) => {
      const id = l.articleId || parNom[(l.article || '').trim().toLowerCase()]
      if (!dans.has(id)) return
      const q = entier(l.qte)
      res.vendus += q
      res.recettes += montant(l.total)
      if (q) res.journal.push({ date: f.date, type: 'vente', nombre: q, espece: id, prixUnitaire: q ? Math.round(montant(l.total) / q) : 0 })
    })
  })
  return res
}

// Factures faites depuis le projet et pas encore certifiées (brouillon, sortie demandée ou approuvée, correction).
const STATUTS_CLOS = ['certifiee', 'refusee']
export const facturesEnAttente = (factures, projetId) =>
  (factures || []).filter((f) => projetId && f.projetId === projetId && !STATUTS_CLOS.includes(f.statut || 'certifiee'))

export function bilanDepuisAgro({ inventaires, factures, especes, ids, debut, fin, depense = 0, prixPrevu = 0, projetId = null }) {
  const a = lireInventaires(inventaires, ids, debut || '0000-00-00', fin)
  const v = lireVentes(factures, especes, ids, debut || '0000-00-00', fin)
  const journal = [...a.journal, ...v.journal].sort((x, y) => (x.date < y.date ? 1 : -1))
  return chiffres({
    source: 'agro', depart: a.depart, arrives: a.arrives, vendus: v.vendus, deces: a.deces, restants: a.vivants,
    recettes: v.recettes, depense, prixPrevu,
    transferes: a.transferes, pertes: a.pertes, dernierJour: a.dernierJour, journal,
    enAttente: facturesEnAttente(factures, projetId).map((f) => ({ id: f.id, numero: f.numero, statut: f.statut, total: f.totalTTC || 0, qte: liste(f.lignes).reduce((s, l) => s + entier(l.qte), 0) }))
  })
}

const fcfa = (n) => `${Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`
const virgule = (n) => String(n).replace('.', ',')

function observationsElevage(bilan, argent, ajouter) {
  if (!bilan.base) {
    ajouter('conseil', bilan.source === 'agro'
      ? 'Aucun animal de ces espèces dans la saisie MAXI-AGRO depuis le début du projet : vérifiez les espèces reliées et la date de début.'
      : "Reliez ce projet à ses espèces MAXI-AGRO dans la fiche du projet pour suivre la bande, les pertes et le coût par sujet.")
    return
  }
  if (bilan.mortalite > SEUIL_MORTALITE) ajouter('alerte', `Mortalité de ${virgule(bilan.mortalite)} % : au-dessus de ${SEUIL_MORTALITE} %. Vérifiez la chaleur, l'eau, la litière et appelez le vétérinaire.`)
  else if (bilan.deces > 0) ajouter('bien', `Mortalité de ${virgule(bilan.mortalite)} % : sous le seuil de ${SEUIL_MORTALITE} %.`)
  if (bilan.restants === 0 && bilan.vendus > 0) {
    ajouter('bien', `Bande terminée : ${bilan.vendus} vendus${argent ? `, résultat ${fcfa(bilan.resultat)}` : ''}.`)
    return
  }
  if (!argent || !bilan.restants) return
  if (!bilan.prixPrevu) ajouter('conseil', 'Indiquez le prix de vente prévu par sujet pour estimer le revenu de la bande.')
  else if (bilan.resultat < 0) ajouter('alerte', `Au prix prévu, la bande perdrait ${fcfa(-bilan.resultat)}. Il faut vendre au moins ${fcfa(bilan.prixMinimum)} par sujet.`)
  else ajouter('bien', `Au prix prévu, le bénéfice possible est de ${fcfa(bilan.resultat)}. Prix minimum pour ne rien perdre : ${fcfa(bilan.prixMinimum)} par sujet.`)
}

// Observations de l'assistant : niveau 'alerte' (à traiter), 'conseil' (à prévoir) ou 'bien' (rassurant).
// `argent` à false (agent) : aucune observation chiffrée en francs.
export function observationsProjet({ projet, r, bilan = null, etape = null, argent = true }) {
  const obs = []
  const ajouter = (niveau, texte) => obs.push({ niveau, texte })
  if (bilan) observationsElevage(bilan, argent, ajouter)
  if (argent && r.budget > 0 && r.depense > r.budget) ajouter('alerte', `Les dépenses dépassent le budget de ${fcfa(r.depense - r.budget)}.`)
  else if (argent && r.budget > 0 && r.pctBudget >= 85) ajouter('conseil', `${r.pctBudget} % du budget est déjà dépensé.`)
  if (r.enRetard.length) ajouter('alerte', `${r.enRetard.length} tâche${r.enRetard.length > 1 ? 's' : ''} en retard : à relancer.`)
  if (r.bloquees.length) ajouter('alerte', `${r.bloquees.length} tâche${r.bloquees.length > 1 ? 's' : ''} bloquée${r.bloquees.length > 1 ? 's' : ''} : trouvez ce qui manque.`)
  if (r.calendrier?.verdict === 'depasse') ajouter('alerte', 'La date de fin est dépassée : clôturez le projet ou fixez une nouvelle date.')
  else if (r.calendrier?.verdict === 'retard') ajouter('conseil', 'Le travail avance moins vite que le calendrier.')
  if (etape?.etat === 'cloture') ajouter('conseil', `L'étape « ${etape.nom} » devrait être finie : marquez-la terminée si c'est le cas.`)
  if (!r.total) ajouter('conseil', 'Aucune tâche : ajoutez les premières tâches pour suivre le travail.')
  if (!projet.responsable) ajouter('conseil', 'Aucun responsable : désignez qui suit le projet.')
  if (argent && r.besoinsAttente) ajouter('conseil', `${r.besoinsAttente} besoin${r.besoinsAttente > 1 ? 's' : ''} attend${r.besoinsAttente > 1 ? 'ent' : ''} une validation.`)
  if (!obs.some((o) => o.niveau === 'alerte') && r.total && r.terminees === r.total) ajouter('bien', 'Toutes les tâches sont terminées.')
  const ordre = { alerte: 0, conseil: 1, bien: 2 }
  return obs.sort((a, b) => ordre[a.niveau] - ordre[b.niveau])
}
