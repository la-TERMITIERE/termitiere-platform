// Volet « Tâches » : un seul écran. De petits boutons par secteur filtrent la liste, qui est
// rangée par projet (cf. ListeTaches.jsx). Les anciennes adresses /taches/:secteurId et
// /taches/:secteurId/:phase ouvrent ce même écran avec le secteur (et la catégorie) déjà choisis.
import { useEffect, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { LayoutList } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { useAuthStore } from '../../core/auth'
import { projetsVisibles, scopeParProjets, secteurEffectif, secteursAExplorer, parCreationDesc } from './logic'
import { OngletTaches } from './Taches'
import { NON_CLASSEES } from './categoriesTaches'
import { marquerVoletVu } from './vues'
import { iconeSecteur } from './iconesSecteur'

function BoutonSecteur({ actif, color, icon: Icone, label, nb, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif} data-actif={actif} style={{ '--puce': color }}
      className="puce-verre pj-puce inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold">
      <Icone size={14} aria-hidden="true" style={actif ? undefined : { color }} />
      {label} ({nb})
    </button>
  )
}

export default function TachesExplorer() {
  const { secteurId, phase } = useParams()
  const navigate = useNavigate()
  const { user, role } = useAuthStore()
  const { data: projetsTous }  = useCollection('projets')
  const { data: tachesTous }   = useCollection('projet_taches')
  const { data: depensesTous } = useCollection('projet_depenses')
  const { data: users }        = useCollection('users')

  useEffect(() => { marquerVoletVu(user?.uid, 'projetTaches') }, [user?.uid])

  // Cloisonnement : un chef de projet ne voit que ses projets et leurs tâches/dépenses.
  const tousProjets = useMemo(() => [...projetsVisibles(projetsTous, user, role)].sort(parCreationDesc), [projetsTous, user, role])
  const toutesTaches = useMemo(() => scopeParProjets(tachesTous, tousProjets), [tachesTous, tousProjets])

  // Un bouton par secteur ayant des tâches (plus celui demandé dans l'adresse, même vide).
  const secteurs = useMemo(() => secteursAExplorer(tousProjets)
    .map((s) => ({ ...s, nb: scopeParProjets(toutesTaches, tousProjets.filter((p) => secteurEffectif(p)?.id === s.id)).length }))
    .filter((s) => s.nb > 0 || s.id === secteurId),
  [tousProjets, toutesTaches, secteurId])

  const projets = useMemo(
    () => (secteurId ? tousProjets.filter((p) => secteurEffectif(p)?.id === secteurId) : tousProjets),
    [tousProjets, secteurId]
  )
  const taches = useMemo(() => {
    const liste = scopeParProjets(toutesTaches, projets)
    return phase === NON_CLASSEES ? liste.filter((t) => !t.phase) : liste
  }, [toutesTaches, projets, phase])
  const depenses = useMemo(() => scopeParProjets(depensesTous, projets), [depensesTous, projets])

  const choisir = (id) => navigate(id ? `/projet/taches/${id}` : '/projet/taches', { replace: true })

  return (
    <OngletTaches taches={taches} projets={projets} users={users} depenses={depenses}
      initialFiltrePhase={phase && phase !== NON_CLASSEES ? phase : ''}
      masqueAuDepart={!secteurId && !phase}
      barreSecteurs={(secteurs.length > 1 || secteurId) && (
        <div className="flex gap-2 overflow-x-auto px-0.5 py-1 [scrollbar-width:none]" role="group" aria-label="Filtrer par secteur">
          <BoutonSecteur actif={!secteurId} color="#0d9488" icon={LayoutList} label="Tous les secteurs"
            nb={toutesTaches.length} onClick={() => choisir()} />
          {secteurs.map((s) => (
            <BoutonSecteur key={s.id} actif={secteurId === s.id} color={s.color} icon={iconeSecteur(s.id)}
              label={s.label} nb={s.nb} onClick={() => choisir(s.id)} />
          ))}
        </div>
      )} />
  )
}
