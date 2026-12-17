// Modèle du bloc « cycle » de chaque projet du tableau de bord : étapes (qui sont aussi les catégories des tâches),
// durées, conseils et dessin de chaque étape. Volailles et cultures ont des durées connues depuis la date de début
// (arrivée des poussins, semis) ; les autres projets répartissent leurs étapes entre la date de début et la date de fin.
// Durées et conseils indicatifs, à adapter sur le terrain.
import { ETAPES_PAR_TYPE } from './data'
import { RACES, CONSEILS as CONSEILS_VOLAILLE, raceDe, etatEtapes } from './donneesCycle'

const JOUR = 24 * 3600 * 1000
const cle = (s) => String(s || '').trim().toLowerCase()

// Cultures reconnues dans le nom du projet : durée du semis à la récolte, en jours.
export const CULTURES = [
  [/ma[iï]s/i, 'Maïs', 110], [/soja/i, 'Soja', 110], [/\briz\b/i, 'Riz', 125], [/arachide/i, 'Arachide', 110],
  [/piment/i, 'Piment', 150], [/tomate/i, 'Tomate', 110], [/manioc/i, 'Manioc', 330], [/igname/i, 'Igname', 270],
  [/ni[ée]b[ée]|haricot/i, 'Niébé', 75], [/gombo/i, 'Gombo', 90], [/oignon/i, 'Oignon', 120],
  [/ananas/i, 'Ananas', 450], [/past[eè]que/i, 'Pastèque', 85]
]

export function cultureDe(projet) {
  const texte = `${projet?.nom || ''} ${projet?.description || ''}`
  const trouvee = CULTURES.find(([motif]) => motif.test(texte))
  return trouvee ? { nom: trouvee[1], jours: trouvee[2] } : { nom: 'Culture', jours: 120 }
}

const CONSEILS = {
  ...CONSEILS_VOLAILLE,
  'Préparation du sol': ['Défricher et nettoyer la parcelle', 'Labourer ou faire les buttes', 'Apporter la fumure de fond', 'Acheter des semences de qualité'],
  'Semis / Plantation': ['Semer après une bonne pluie', 'Respecter les écartements', 'Regarnir les manquants', 'Noter la date de semis'],
  'Entretien': ['Désherber à temps', "Apporter l'engrais au bon moment", 'Surveiller insectes et maladies', 'Arroser si la pluie manque'],
  'Récolte': ['Récolter à bonne maturité', 'Sécher la récolte', 'Peser et noter la production', "Stocker à l'abri de l'humidité"],
  'Commercialisation': ['Trier et conditionner', 'Trouver les acheteurs et fixer le prix', 'Enregistrer chaque vente', 'Faire le bilan de la campagne'],
  'Fondation': ['Implanter et vérifier les cotes', 'Contrôler le ferraillage avant coulage', 'Respecter le dosage du béton', 'Arroser le béton plusieurs jours'],
  'Élévation': ["Vérifier l'aplomb des murs", 'Poser les chaînages', 'Commander les briques à temps', 'Suivre la consommation de ciment'],
  'Charpente & Toiture': ['Traiter le bois de charpente', 'Vérifier les pentes', 'Fixer solidement les tôles', 'Poser les gouttières'],
  'Finitions': ["Faire l'électricité et la plomberie avant l'enduit", 'Poser carrelage et menuiseries', 'Peindre', 'Nettoyer le chantier'],
  'Réception': ['Faire la visite avec le client', 'Noter les réserves', 'Lever les réserves', 'Remettre les clés et les documents'],
  'Terrassement': ['Débroussailler la zone', 'Niveler le terrain', "Prévoir l'écoulement des eaux"],
  'Viabilisation': ["Tirer l'eau et l'électricité", 'Poser les canalisations', 'Faire les allées'],
  'Espaces verts': ['Planter en saison des pluies', 'Arroser les jeunes plants', 'Protéger les plants des animaux'],
  'Analyse & cadrage': ['Recueillir les besoins', 'Écrire le cahier des charges', 'Fixer le budget et les délais'],
  'Conception': ['Faire les maquettes', 'Les faire valider', 'Choisir les outils'],
  'Développement': ['Avancer par petites parties', 'Montrer chaque partie au client', 'Sauvegarder le travail'],
  'Tests & recette': ['Tester sur téléphone et ordinateur', 'Corriger les erreurs', 'Faire valider par le client'],
  'Déploiement': ['Mettre en ligne', 'Former les utilisateurs', "Rédiger le mode d'emploi"],
  'Étude de marché': ['Connaître les clients visés', 'Comparer les prix des concurrents', "Fixer l'objectif de ventes"],
  'Production': ['Produire la quantité prévue', 'Contrôler la qualité', "Préparer l'emballage"],
  'Promotion': ['Lancer la publicité', 'Diffuser affiches et messages', 'Préparer une offre de lancement'],
  'Logistique': ['Louer le matériel', 'Confirmer le traiteur', 'Prévoir la sécurité'],
  'Animation': ['Vérifier la sonorisation', 'Suivre le programme', 'Accueillir les invités'],
  'Clôture': ['Ranger et rendre le matériel', 'Payer les prestataires', 'Faire le bilan'],
  "Préparation de l'enclos/bâtiment": ['Nettoyer et désinfecter', "Prévoir l'eau et l'ombre", "Clôturer l'enclos"],
  'Acquisition des animaux': ['Acheter des animaux sains', 'Mettre les nouveaux en quarantaine', 'Noter le nombre et le poids'],
  'Alimentation & entretien': ['Donner une ration régulière', "Garder l'eau propre", 'Nettoyer chaque jour'],
  'Suivi sanitaire': ['Vacciner et déparasiter', 'Isoler les malades', 'Noter les soins'],
  'Reproduction': ['Choisir les bons reproducteurs', 'Noter les saillies et naissances', 'Soigner les petits'],
  'Vente / commercialisation': ['Peser avant la vente', 'Enregistrer chaque vente', 'Faire le bilan']
}
// Hors volailles, « Préparation » et « Vente » n'ont pas les conseils du poulailler.
const CONSEILS_AUTRES = {
  ...CONSEILS,
  'Préparation': ['Réserver le lieu', 'Envoyer les invitations', 'Fixer le budget'],
  'Vente': ['Enregistrer chaque vente', 'Relancer les clients', 'Faire le bilan']
}

// Part de chaque étape dans la durée du projet (de la date de début à la date de fin).
const POIDS = {
  construction: [20, 30, 15, 25, 10],
  amenagement: [25, 25, 30, 20],
  informatique: [15, 15, 40, 20, 10],
  commercial: [20, 30, 25, 25],
  evenementiel: [40, 30, 20, 10],
  elevage: [10, 10, 40, 15, 10, 15]
}
const TITRES = {
  elevage: "Cycle d'élevage", construction: 'Étapes du chantier', amenagement: "Étapes de l'aménagement",
  informatique: 'Étapes du développement', commercial: 'Étapes de la campagne', evenementiel: "Préparation de l'événement", autre: 'Étapes du projet'
}

// Répartit les étapes entre deux dates selon leurs parts ; sans les deux dates, pas de durée.
export function repartir(noms, parts, debut, fin) {
  if (!debut || !fin || fin <= debut) return noms.map((n) => [n, null, null])
  const total = (fin - debut) / JOUR
  const somme = parts.reduce((s, p) => s + p, 0)
  let cumul = 0
  return noms.map((n, i) => {
    const a = Math.round((cumul / somme) * total)
    cumul += parts[i] ?? 0
    return [n, a, Math.max(a + 1, Math.round((cumul / somme) * total))]
  })
}

// Étapes « à soi » venues des catégories des tâches : à la suite, sans durée.
const ajouterPropres = (etapes, propres) => [
  ...etapes,
  ...[...new Set(propres)].filter((p) => !etapes.some(([n]) => cle(n) === cle(p))).map((p) => [p, null, null])
]

function modeleVolaille(race, projet, propres) {
  const R = RACES[race]
  return {
    titre: "Cycle d'élevage", chip: `${R.label} · ${R.duree}`, dessin: 'poule', pondeuse: race === 'ponte',
    etapes: ajouterPropres(R.etapes, propres), poids: R.poids, origine: projet.dateDebut || null,
    date: "date d'arrivée", conseils: CONSEILS, infos: 'elevage'
  }
}

function modeleCulture(projet, propres) {
  const c = cultureDe(projet)
  const D = c.jours
  const etapes = [['Préparation du sol', -21, 0], ['Semis / Plantation', 0, 10], ['Entretien', 10, D - 15], ['Récolte', D - 15, D + 5], ['Commercialisation', D + 5, D + 20]]
  return {
    titre: 'Cycle de culture', chip: `${c.nom} · environ ${Math.round(D / 30)} mois`, dessin: 'plante',
    etapes: ajouterPropres(etapes, propres), origine: projet.dateDebut || null, date: 'date de semis',
    conseils: CONSEILS_AUTRES, infos: 'culture', culture: c.nom
  }
}

// Renvoie null quand le projet n'a aucune étape (projet « autre » sans catégorie dans ses tâches).
export function modeleCycle(profil, projet, propres = []) {
  const race = profil === 'elevage' ? raceDe(projet) : null
  if (race) return modeleVolaille(race, projet, propres)
  if (profil === 'agricole') return modeleCulture(projet, propres)
  const noms = ETAPES_PAR_TYPE[profil] || []
  const debut = projet.dateDebut || null
  const fin = projet.dureeIndeterminee ? null : projet.dateFin || null
  const etapes = ajouterPropres(repartir(noms, POIDS[profil] || noms.map(() => 1), debut, fin), propres)
  if (!etapes.length) return null
  return {
    titre: TITRES[profil] || TITRES.autre, chip: null, dessin: profil === 'construction' ? 'chantier' : 'icone', profil,
    etapes, origine: debut && fin ? debut : null, date: 'dates de début et de fin', conseils: CONSEILS_AUTRES, infos: 'general'
  }
}

// Où en est le projet : par la date quand les étapes ont des durées, sinon la première étape pas finie.
export function situerCycle(modele, projet, taches) {
  const terminee = (nom) => {
    if ((projet?.etapesTerminees || []).some((n) => cle(n) === cle(nom))) return true
    const siennes = taches.filter((t) => cle(t.phase) === cle(nom) && t.statut !== 'annulee')
    return siennes.length > 0 && siennes.every((t) => t.statut === 'terminee')
  }
  const datees = modele.etapes.filter(([, a]) => a != null)
  const temps = modele.origine && datees.length ? etatEtapes(datees, modele.origine) : null
  const parDate = temps && temps.ici >= 0 && !temps.fini ? temps.ici : -1
  const premiere = modele.etapes.findIndex(([n]) => !terminee(n))
  const ici = parDate >= 0 ? parDate : premiere >= 0 ? premiere : modele.etapes.length - 1
  const etat = (nom, i) => terminee(nom) ? 'fait' : i < ici || (temps?.fini && i < datees.length) ? 'cloture' : i === ici ? 'encours' : 'avenir'
  const faites = modele.etapes.filter(([n]) => terminee(n)).length
  const avance = temps && temps.jour != null
    ? ((temps.jour - datees[0][1]) / (temps.fin - datees[0][1])) * 100
    : (faites / modele.etapes.length) * 100
  return { ici, etat, temps, avance: Math.min(100, Math.max(0, avance)) }
}
