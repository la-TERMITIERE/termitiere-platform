// Petite icône « Marquer terminé » d'un projet : la même partout où un projet s'affiche.
// Il disparaît si le projet est déjà terminé ou annulé, et pour les profils en lecture seule.
import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { useAuthStore } from '../../core/auth'
import { updateItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { isReadOnlyRole } from '../../core/roles'

export default function BoutonTerminer({ projet, onFait, className = '' }) {
  const { role } = useAuthStore()
  const { data: taches } = useCollection('projet_taches')
  const [enCours, setEnCours] = useState(false)

  if (isReadOnlyRole(role) || ['superviseur', 'partenaire'].includes(role)) return null
  if (['termine', 'annule'].includes(projet.statut)) return null

  async function terminer(e) {
    e.preventDefault()
    e.stopPropagation()
    const restantes = taches.filter((t) => t.projetId === projet.id && !['terminee', 'annulee'].includes(t.statut)).length
    const alerte = restantes ? `\n\nAttention : ${restantes} tâche${restantes > 1 ? 's ne sont pas terminées' : ' n’est pas terminée'}.` : ''
    if (!window.confirm(`Marquer « ${projet.nom} » comme terminé ?${alerte}`)) return
    setEnCours(true)
    try {
      await updateItem('projets', projet.id, { statut: 'termine', updatedAt: Date.now() })
      await audit('projet', 'projet_modifie', `${projet.nom} : terminé`)
      toast.success(`« ${projet.nom} » est terminé ✓`)
      onFait?.()
    } catch (err) {
      console.error(err)
      toast.error('Le projet n’a pas pu être marqué comme terminé.')
    } finally { setEnCours(false) }
  }

  return (
    <button type="button" onClick={terminer} disabled={enCours} title="Marquer terminé" aria-label="Marquer terminé"
      className={`pj-ico pj-vert ${className}`}>
      <CheckCircle2 size={15} aria-hidden="true" />
    </button>
  )
}
