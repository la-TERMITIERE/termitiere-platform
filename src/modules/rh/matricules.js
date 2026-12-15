// RH : identifiants (matricules) des employés. Trois séries distinctes : EMP-001 (employés), SEC-001 (secrétaires), DIR-001 (directeurs).
// La série d'une personne vient de l'intitulé de son poste, à défaut du rôle de son compte plateforme rattaché.
// Un identifiant ne change plus une fois attribué, et un numéro n'est jamais réutilisé dans sa série.

export const SERIES = {
  employe: { prefixe: 'EMP', libelle: 'Employé' },
  secretaire: { prefixe: 'SEC', libelle: 'Secrétaire' },
  directeur: { prefixe: 'DIR', libelle: 'Directeur' }
}

const ROLES_SECRETAIRE = ['secretaire', 'assistant_ge', 'assistant_comptable']
const sansAccent = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Série d'un employé : d'abord l'intitulé de son poste (Directeur, Directrice, Secrétaire…), puis, si le poste ne le dit pas,
// le rôle du compte plateforme rattaché ; sinon c'est la série des employés.
export function serieEmploye(employe, comptes = []) {
  const poste = sansAccent(employe?.poste)
  if (/\bdirect(eur|rice)\b/.test(poste)) return 'directeur'
  if (/\bsecretaire\b/.test(poste)) return 'secretaire'
  const compte = employe?.userId ? comptes.find((u) => u.id === employe.userId) : null
  if (compte?.role === 'directeur') return 'directeur'
  if (compte && ROLES_SECRETAIRE.includes(compte.role)) return 'secretaire'
  return 'employe'
}

const numeroDe = (matricule, prefixe) => {
  const m = String(matricule || '').match(new RegExp(`^${prefixe}-(\\d+)$`))
  return m ? Number(m[1]) : 0
}
const formater = (prefixe, n) => `${prefixe}-${String(n).padStart(3, '0')}`

// Plus grand numéro déjà pris dans chaque série.
function dernierNumeros(employes) {
  const dernier = {}
  for (const cle of Object.keys(SERIES)) {
    const { prefixe } = SERIES[cle]
    dernier[cle] = employes.reduce((max, e) => Math.max(max, numeroDe(e.matricule, prefixe)), 0)
  }
  return dernier
}

// Identifiant suivant pour une nouvelle fiche.
export function prochainMatricule(employe, employes, comptes = []) {
  const serie = serieEmploye(employe, comptes)
  return formater(SERIES[serie].prefixe, dernierNumeros(employes)[serie] + 1)
}

export const comparerParNom = (a, b) => String(a.nom || '').localeCompare(String(b.nom || ''), 'fr', { sensitivity: 'base' })

// Attribution aux fiches qui n'ont pas encore d'identifiant : par ordre alphabétique, à la suite des numéros existants de chaque série.
// Renvoie [{ id, matricule }] sans rien écrire.
export function planAttribution(employes, comptes = []) {
  const dernier = dernierNumeros(employes)
  return employes
    .filter((e) => !String(e.matricule || '').trim())
    .sort(comparerParNom)
    .map((e) => {
      const serie = serieEmploye(e, comptes)
      dernier[serie] += 1
      return { id: e.id, matricule: formater(SERIES[serie].prefixe, dernier[serie]) }
    })
}
