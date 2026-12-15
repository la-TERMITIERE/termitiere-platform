// Promotions : réductions de prix sur une période, pour MAXI LOGISTIQUE, MAXI-GYM et E-BRIQUETERIE (collection `promotions`).
// Ce fichier ne contient que la logique (aucun écran) : le calcul se teste seul.
//
// Une promotion : { id, secteur ('logistique' | 'gym' | 'evenementiel'), nom, type ('pourcentage' | 'montant'), valeur,
//   tout (true = toute la gamme du secteur), cibles (['cat:simple', 'art:b12_creux', ...]), prixCibles ([1000, 1500]),
//   debut ('YYYY-MM-DD'), fin ('YYYY-MM-DD'), actif (false = suspendue) }.
// Elle s'applique à un article quand : tout est vrai, OU l'une de ses cibles figure dans les clés de l'article
// (sa catégorie ou lui-même), OU son prix normal est l'un des prix ciblés.
import { todayStr } from '../../utils/formatters'

export const COLLECTION_PROMOTIONS = 'promotions'

export const TYPES_REDUCTION = {
  pourcentage: { label: 'Pourcentage', unite: '%' },
  montant: { label: 'Montant fixe', unite: 'FCFA' }
}

// Clés de ciblage : « cat:… » pour une catégorie, « art:… » pour un article précis.
export const cleCategorie = (id) => `cat:${id}`
export const cleArticle = (id) => `art:${id}`

export const SECTEURS_PROMOTION = ['logistique', 'gym', 'evenementiel']

// Une promotion est « en cours » quand elle n'est pas suspendue et que la date du jour est dans sa période.
export function estEnCours(p, aujourdhui = todayStr()) {
  if (!p || p.actif === false) return false
  if (p.debut && p.debut > aujourdhui) return false
  if (p.fin && p.fin < aujourdhui) return false
  return true
}

// Statut lisible : en_cours, a_venir, terminee ou suspendue.
export function statutPromotion(p, aujourdhui = todayStr()) {
  if (p?.actif === false) return 'suspendue'
  if (p?.debut && p.debut > aujourdhui) return 'a_venir'
  if (p?.fin && p.fin < aujourdhui) return 'terminee'
  return 'en_cours'
}

// Montant retiré du prix (jamais plus que le prix lui-même, jamais négatif), en FCFA entiers.
export function reductionSur(p, prix) {
  const base = Math.max(0, Number(prix) || 0)
  const valeur = Math.max(0, Number(p?.valeur) || 0)
  if (!base || !valeur) return 0
  const brut = p.type === 'montant' ? valeur : (base * Math.min(valeur, 100)) / 100
  return Math.min(base, Math.round(brut))
}

export const prixApres = (p, prix) => Math.max(0, (Number(prix) || 0) - reductionSur(p, prix))

// « -20 % » ou « -500 FCFA ».
export function libelleReduction(p) {
  const v = Number(p?.valeur) || 0
  return p?.type === 'montant' ? `-${v.toLocaleString('fr-FR')} FCFA` : `-${v} %`
}

// Vrai quand la promotion concerne l'article décrit par { cles: ['cat:simple'], prix: 1000 }.
export function cible(p, { cles = [], prix, portee } = {}) {
  // Portée : une promotion réservée aux « seances » ou aux « abonnements » ne touche pas l'autre type (sans portée = les deux).
  if (p?.portee && p.portee !== 'tous' && portee && p.portee !== portee) return false
  if (p?.tout) return true
  if ((p?.cibles || []).some((c) => cles.includes(c))) return true
  const prixNormal = Number(prix)
  return Number.isFinite(prixNormal) && prixNormal > 0 && (p?.prixCibles || []).map(Number).includes(prixNormal)
}

// Meilleure promotion en cours pour un article (celle qui retire le plus), ou null.
export function meilleurePromo(promos, article, aujourdhui = todayStr()) {
  let meilleure = null
  let max = 0
  for (const p of promos || []) {
    if (!estEnCours(p, aujourdhui) || !cible(p, article)) continue
    const r = reductionSur(p, article.prix)
    if (r > max) { max = r; meilleure = p }
  }
  return meilleure
}

// Résultat prêt à afficher et à enregistrer : { prixNormal, prix, reduction, promo }. Sans promotion, prix = prixNormal.
export function appliquerPromo(promos, article, aujourdhui = todayStr()) {
  const prixNormal = Math.max(0, Number(article?.prix) || 0)
  const promo = meilleurePromo(promos, { ...article, prix: prixNormal }, aujourdhui)
  if (!promo) return { prixNormal, prix: prixNormal, reduction: 0, promo: null }
  const reduction = reductionSur(promo, prixNormal)
  return { prixNormal, prix: prixNormal - reduction, reduction, promo }
}

// Ce qu'on garde sur la vente ou la séance pour pouvoir réafficher la réduction plus tard.
export const traceDePromo = (resultat) => (resultat?.promo
  ? { promoId: resultat.promo.id || '', promoNom: resultat.promo.nom || '', prixNormal: resultat.prixNormal, reduction: resultat.reduction }
  : {})

// Vérification avant enregistrement : renvoie le message d'erreur, ou '' si tout va bien.
export function validerPromotion(p) {
  if (!String(p?.nom || '').trim()) return 'Donnez un nom à la promotion.'
  const valeur = Number(p?.valeur)
  if (!Number.isFinite(valeur) || valeur <= 0) return 'Indiquez la réduction.'
  if (p.type === 'pourcentage' && valeur > 100) return 'Un pourcentage ne peut pas dépasser 100.'
  if (!p.debut || !p.fin) return 'Indiquez le début et la fin de la promotion.'
  if (p.fin < p.debut) return 'La fin doit être après le début.'
  if (!p.tout && !(p.cibles || []).length && !(p.prixCibles || []).length) return 'Choisissez au moins une catégorie, un article ou un prix concerné.'
  return ''
}

// Prix saisis à la main (« 1000, 1500 ») : nombres positifs uniques.
export const lirePrixCibles = (texte) => [...new Set(String(texte || '').split(/[\s,;]+/).map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0))]

// Reprend sur une facture la réduction gardée sur la vente, la séance ou la ligne (ou {} s'il n'y en a pas).
export const traceDeSource = (x) => (Number(x?.reduction) > 0 && Number(x?.prixNormal) > 0
  ? { promoId: x.promoId || '', promoNom: x.promoNom || '', prixNormal: Number(x.prixNormal), reduction: Number(x.reduction) }
  : {})

// Remet une trace en forme { prixNormal, prix, reduction, promo } pour l'affichage, ou null s'il n'y a pas de promotion.
export function resultatDeTrace(x, prix) {
  const t = traceDeSource(x)
  return t.prixNormal ? { prixNormal: t.prixNormal, prix: Number(prix) || 0, reduction: t.reduction, promo: { nom: t.promoNom, type: 'montant', valeur: t.reduction } } : null
}
