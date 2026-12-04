// Garde-fou avant suppression : un projet qui contient encore quelque chose ne se supprime pas
// (sinon ses tâches, besoins et dépenses resteraient dans la base, rattachés à rien).
import { useCollection } from '../../hooks/useFirestore'
import { contenuProjet } from './logic'

export default function useContenuProjet() {
  const taches = useCollection('projet_taches')
  const depenses = useCollection('projet_depenses')
  const depenseDepenses = useCollection('depense_depenses')
  const besoins = useCollection('projet_besoins')
  const materiels = useCollection('projet_materiels')
  const versements = useCollection('projet_versements_client')
  const pret = ![taches, depenses, depenseDepenses, besoins, materiels, versements].some((c) => c.loading)

  // Rend le message de refus, ou une chaîne vide si le projet peut être supprimé.
  return (projet) => {
    if (!pret) return 'Les données du projet sont encore en cours de chargement : réessayez dans un instant.'
    const contenu = contenuProjet(projet, {
      taches: taches.data, depenses: depenses.data, depenseDepenses: depenseDepenses.data,
      besoins: besoins.data, materiels: materiels.data, versements: versements.data
    })
    return contenu.length
      ? `« ${projet.nom} » ne peut pas être supprimé : il contient ${contenu.join(', ')}. Passez-le plutôt au statut « Annulé » avec le bouton Modifier.`
      : ''
  }
}
