// Cycle d'élevage de volailles : étapes, durées, poids attendus et conseils, pour le bloc du tableau de bord.
// Durées et conseils indicatifs (repères courants), à adapter avec le vétérinaire.
const JOUR = 24 * 3600 * 1000

export const RACES = {
  noiler: {
    label: 'Noilers', duree: 'environ 5 mois',
    etapes: [['Préparation', -7, 0], ['Démarrage', 0, 28], ['Croissance', 28, 84], ['Finition', 84, 140], ['Vente', 140, 150]],
    poids: [0.04, 0.4, 1.4, 2.2, 2.3]
  },
  goliath: {
    label: 'Goliaths', duree: 'environ 5 mois',
    etapes: [['Préparation', -7, 0], ['Démarrage', 0, 28], ['Croissance', 28, 84], ['Finition', 84, 140], ['Vente', 140, 150]],
    poids: [0.04, 0.45, 1.6, 2.6, 2.8]
  },
  volaille: {
    label: 'Volailles', duree: 'environ 5 mois',
    etapes: [['Préparation', -7, 0], ['Démarrage', 0, 28], ['Croissance', 28, 84], ['Finition', 84, 140], ['Vente', 140, 150]],
    poids: [0.04, 0.4, 1.4, 2.2, 2.3]
  },
  chair: {
    label: 'Poulets de chair', duree: 'environ 6 semaines',
    etapes: [['Préparation', -7, 0], ['Démarrage', 0, 10], ['Croissance', 10, 24], ['Finition', 24, 42], ['Vente', 42, 49]],
    poids: [0.04, 0.25, 1, 2.4, 2.5]
  },
  ponte: {
    label: 'Pondeuses', duree: 'ponte dès 5 mois environ',
    etapes: [['Préparation', -7, 0], ['Poussin', 0, 56], ['Poulette', 56, 126], ['Entrée en ponte', 126, 154], ['Ponte', 154, 504]],
    poids: [0.04, 0.5, 1.2, 1.6, 1.8]
  }
}

export const CONSEILS = {
  'Préparation': ['Nettoyer et désinfecter le poulailler', 'Étaler une litière sèche (copeaux)', 'Installer le chauffage, viser 32 à 35 °C', 'Mettre en place mangeoires et abreuvoirs'],
  'Démarrage': ["Donner l'aliment démarrage", 'Baisser la chaleur un peu chaque semaine', 'Vaccins Newcastle et Gumboro selon le vétérinaire', 'Compter et noter les morts chaque jour'],
  'Poussin': ["Donner l'aliment démarrage", 'Baisser la chaleur un peu chaque semaine', 'Vaccins selon le programme du vétérinaire', 'Compter et noter les morts chaque jour'],
  'Croissance': ["Passer à l'aliment croissance", 'Rappel de vaccin Newcastle', 'Peser 10 sujets chaque semaine', 'Garder assez de place par sujet'],
  'Poulette': ["Passer à l'aliment poulette", 'Peser 10 sujets chaque semaine', 'Faire les rappels de vaccins', 'Préparer les pondoirs'],
  'Finition': ["Passer à l'aliment finition", 'Vérifier le poids visé', 'Trouver les clients et fixer le prix', 'Prévoir le transport'],
  'Entrée en ponte': ["Passer à l'aliment ponte", "Allonger l'éclairage", 'Ramasser et compter les œufs', 'Surveiller les sujets faibles'],
  'Vente': ['Trier et peser les sujets', 'Enregistrer chaque vente dans le projet', 'Nettoyer le poulailler pour la bande suivante', 'Faire le bilan du cycle'],
  'Ponte': ['Ramasser les œufs deux fois par jour', 'Enregistrer la production', "Contrôler l'aliment et l'eau", 'Réformer les poules qui ne pondent plus']
}

// Le bloc ne concerne que les volailles : un élevage de porcs, de lapins ou de poissons n'a pas ce cycle.
// Le nom du projet prime sur sa description (ex. « Élevage des Goliaths » dont la description cite aussi des Noilers).
export function raceDe(projet) {
  return raceDuTexte(projet?.nom) || raceDuTexte(projet?.description)
}

function raceDuTexte(texte = '') {
  if (/pondeuse|ponte|\b(œ|oe)ufs?\b/i.test(texte)) return 'ponte'
  if (/chair|broiler|cobb|ross\b/i.test(texte)) return 'chair'
  if (/noiler/i.test(texte)) return 'noiler'
  if (/goliath/i.test(texte)) return 'goliath'
  if (/poulet|poule|volaille|poussin|kuroiler|sasso|coq/i.test(texte)) return 'volaille'
  return null
}

// Où en est la bande : `arrivee` = date d'arrivée des poussins (date de début du projet).
export const etatCycle = (race, arrivee, maintenant = Date.now()) => etatEtapes(RACES[race].etapes, arrivee, maintenant)

// Même calcul pour tout cycle daté : étapes [nom, début, fin] en jours depuis `origine`.
export function etatEtapes(etapes, origine, maintenant = Date.now()) {
  const fin = etapes.at(-1)[2]
  const arrivee = origine
  if (!arrivee) return { etapes, fin, jour: null, ici: -1, fini: false, reste: null, finLe: null }
  const jour = Math.max(etapes[0][1], Math.floor((maintenant - arrivee) / JOUR))
  const fini = jour >= fin
  const ici = fini ? etapes.length - 1 : etapes.findIndex(([, , b]) => jour < b)
  return { etapes, fin, jour: Math.min(jour, fin), ici, fini, reste: fini ? 0 : etapes[ici][2] - jour, finLe: arrivee + fin * JOUR }
}

export const dureeTexte = (j) => (j <= 14 ? `${j} jours` : j < 60 ? `${Math.round(j / 7)} semaines` : `${String(Math.round(j / 15) / 2).replace('.', ',')} mois`)
const quand = (a) => (a < 60 ? `semaine ${Math.round(a / 7)}` : `mois ${Math.round(a / 30)}`)
export function periodeTexte([, a, b], i, derniere) {
  if (derniere) return `Vers le ${quand(a)}`
  if (i === 0) return "Avant l'arrivée"
  return a === 0 ? `Dès l'arrivée à ${quand(b)}` : `De ${quand(a)} à ${quand(b)}`
}
