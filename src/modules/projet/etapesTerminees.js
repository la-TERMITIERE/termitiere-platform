// Étapes (catégories des tâches) qu'on a marquées terminées à la main sur un projet : liste de noms dans `projet.etapesTerminees`.
// Une liste plutôt qu'un objet : un nom d'étape peut contenir « / », interdit dans une clé de la base.
import { updateItem } from '../../core/db'
import { audit } from '../../core/audit'

const cle = (s) => String(s || '').trim().toLowerCase()

export const etapeTerminee = (projet, nom) => (projet?.etapesTerminees || []).some((n) => cle(n) === cle(nom))

// Marque l'étape terminée, ou la rouvre si elle l'était déjà. Renvoie true si elle est maintenant terminée.
export async function basculerEtape(projet, nom) {
  const liste = projet.etapesTerminees || []
  const deja = etapeTerminee(projet, nom)
  const suivante = deja ? liste.filter((n) => cle(n) !== cle(nom)) : [...liste, nom]
  await updateItem('projets', projet.id, { etapesTerminees: suivante, updatedAt: Date.now() })
  await audit('projet', 'projet_modifie', `${projet.nom} : étape « ${nom} » ${deja ? 'rouverte' : 'terminée'}`)
  return !deja
}
