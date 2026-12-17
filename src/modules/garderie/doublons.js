// Reconnaît un paiement déjà enregistré, pour éviter les factures en double à la garderie.
const cle = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase()

// Un double, c'est le même enfant, le même jour et le même montant (même saisi avec un autre libellé).
// Pour ce qui se paie une fois par mois, un deuxième paiement le même mois est aussi suspect.
export const TYPES_UNE_FOIS_PAR_MOIS = ['mensuel', 'annuel', 'inscription']

export const paiementExistant = (paiements, d) => (paiements || []).find((p) => p.enfantId === d.enfantId && (
  (p.date === d.date && Number(p.montantPaye) === Number(d.montantPaye)) ||
  (TYPES_UNE_FOIS_PAR_MOIS.includes(d.type) && p.type === d.type && Number(p.mois) === Number(d.mois) && Number(p.annee) === Number(d.annee))))

// Journalier : même nom, même jour, même montant.
export const journalierExistant = (paiements, nom, date, montant) => (paiements || []).find((p) =>
  p.type === 'journalier' && p.date === date && cle(p.enfantNom) === cle(nom) && Number(p.montantPaye) === Number(montant))
