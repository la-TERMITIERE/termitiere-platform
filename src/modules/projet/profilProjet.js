// Profil d'un projet (culture, élevage, chantier…) : le tableau de bord s'adapte à ce que le projet est vraiment.
// Beaucoup de projets sont enregistrés avec le type « Autre » : on reconnaît alors le profil à leur nom, puis au secteur.
import { Bird, CalendarClock, Coins, FolderKanban, HardHat, Megaphone, Monitor, PartyPopper, PiggyBank, Ruler, Sprout, Timer, Trees, Users } from 'lucide-react'
import { ETAPES_PAR_TYPE } from './data'
import { formatMoney } from '../../utils/formatters'

const JOUR = 24 * 3600 * 1000

export const PROFILS = {
  agricole:     { icone: Sprout,       nom: 'Projet de culture',   parcours: 'Cycle de culture',           argentDabord: false },
  elevage:      { icone: Bird,         nom: "Projet d'élevage",    parcours: "Cycle d'élevage",            argentDabord: false },
  construction: { icone: HardHat,      nom: 'Chantier',            parcours: 'Étapes du chantier',         argentDabord: true },
  amenagement:  { icone: Trees,        nom: 'Aménagement',         parcours: "Étapes de l'aménagement",    argentDabord: true },
  informatique: { icone: Monitor,      nom: 'Projet informatique', parcours: 'Étapes du développement',    argentDabord: false },
  commercial:   { icone: Megaphone,    nom: 'Projet commercial',   parcours: 'Étapes de la campagne',      argentDabord: false },
  evenementiel: { icone: PartyPopper,  nom: 'Événement',           parcours: "Préparation de l'événement", argentDabord: false },
  autre:        { icone: FolderKanban, nom: 'Projet',              parcours: 'Étapes du projet',           argentDabord: false }
}

const MOTS = [
  ['elevage', /[ée]levage|poulet|poule|volaille|noiler|goliath|porc|lapin|poisson|piscicul|ch[eè]vre|mouton|b[ée]tail|pondeuse/i],
  ['agricole', /culture|production d|ma[iï]s|soja|haricot|riz|manioc|igname|champ|plantation|r[ée]colte|mara[iî]ch|semis|verger/i],
  ['construction', /construction|b[aâ]timent|magasin|maison|forage|usine|chantier|r[ée]novation|dalle|cl[oô]ture|immeuble/i],
  ['amenagement', /am[ée]nagement|terrassement|lotissement|jardin|espace vert/i],
  ['informatique', /logiciel|application|site web|informatique|digital|num[ée]rique/i],
  ['evenementiel', /[ée]v[ée]nement|f[eê]te|mariage|c[ée]r[ée]monie|salon|concert/i],
  ['commercial', /campagne|lancement|marketing|publicit|promotion/i]
]
const PAR_SECTEUR = { agro: 'agricole', bat: 'construction', evenementiel: 'evenementiel', communication: 'commercial' }

export function profilDe(projet, secteurId) {
  if (projet.type && projet.type !== 'autre' && PROFILS[projet.type]) return projet.type
  const texte = `${projet.nom || ''} ${projet.description || ''}`
  const trouve = MOTS.find(([, motif]) => motif.test(texte))
  return trouve?.[0] || PAR_SECTEUR[secteurId] || 'autre'
}

const cle = (s) => String(s || '').trim().toLowerCase()

// Parcours : les étapes habituelles du profil, puis les catégories propres au projet. Chaque étape dit où elle en est.
export function parcoursDe(profil, taches, terminees = []) {
  const utiles = taches.filter((t) => t.statut !== 'annulee')
  const habituelles = ETAPES_PAR_TYPE[profil] || []
  const propres = [...new Set(utiles.map((t) => String(t.phase || '').trim()).filter(Boolean))]
    .filter((p) => !habituelles.some((h) => cle(h) === cle(p)))
  const etapes = [...habituelles, ...propres].map((nom) => {
    const siennes = utiles.filter((t) => cle(t.phase) === cle(nom))
    const faites = siennes.filter((t) => t.statut === 'terminee').length
    const commencee = faites > 0 || siennes.some((t) => ['en_cours', 'en_revision', 'bloquee'].includes(t.statut))
    const marquee = terminees.some((n) => cle(n) === cle(nom))
    const etat = marquee || (siennes.length && faites === siennes.length) ? 'fait' : !siennes.length ? 'vide' : commencee ? 'encours' : 'avenir'
    return { nom, total: siennes.length, faites, etat, marquee }
  })
  return { etapes, nonClassees: utiles.filter((t) => !String(t.phase || '').trim()).length }
}

// Deux chiffres propres au profil, affichés à côté des chiffres communs. `argent` : masqué pour l'agent.
export function chiffresDuProfil(profil, projet, r, maintenant = Date.now()) {
  const depuis = projet.dateDebut ? Math.max(0, Math.floor((maintenant - new Date(projet.dateDebut).getTime()) / JOUR)) : null
  const jours = r.calendrier?.jours
  const restant = jours == null ? { label: 'Jours restants', valeur: 'Non fixé', icone: CalendarClock }
    : { label: 'Jours restants', valeur: jours < 0 ? `${-jours} de retard` : jours, alerte: jours < 0, icone: CalendarClock }
  const intervenants = { label: 'Intervenants', valeur: r.intervenants.length, icone: Users }
  const superficie = Number(projet.superficie) || 0
  const unite = projet.superficieUnite || 'ha'

  switch (profil) {
    case 'agricole':
      return [
        { label: 'Superficie', valeur: superficie ? `${superficie} ${unite}` : 'Non saisie', icone: Ruler },
        { label: `Coût par ${unite}`, valeur: superficie && r.depense ? formatMoney(r.depense / superficie) : '·', argent: true, icone: Coins }
      ]
    case 'elevage':
      return [
        { label: "Jours d'élevage", valeur: depuis ?? 'Non démarré', icone: Timer },
        { label: 'Coût par jour', valeur: depuis && r.depense ? formatMoney(r.depense / depuis) : '·', argent: true, icone: Coins }
      ]
    case 'evenementiel':
      return [
        { label: 'Jour J dans', valeur: jours == null ? 'Date à fixer' : jours < 0 ? 'Passé' : jours === 0 ? "Aujourd'hui" : `${jours} j`, icone: CalendarClock },
        intervenants
      ]
    case 'construction':
    case 'amenagement':
      return [restant, { label: 'Marge prévue', valeur: r.contrat ? formatMoney(r.contrat - r.depense) : '·', alerte: r.contrat > 0 && r.contrat < r.depense, argent: true, icone: PiggyBank }]
    default:
      return [restant, intervenants]
  }
}
