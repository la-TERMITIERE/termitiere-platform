// Tableau de bord MAXI COM (Phase 1) : indicateurs internes réels, à partir des clients enregistrés.
// Disposition en bento grid (cellules de tailles variées) sur verre dépoli.
// Les statistiques des sites web et des réseaux sociaux viendront quand leurs sources seront branchées.
import { useMemo } from 'react'
import { Users, UserPlus, Compass, Megaphone, Layers } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { TuileKPI } from './Tuiles'
import {
  COLLECTION_CLIENTS, COULEUR_COM, SECTEURS_COM, SOURCES
} from './data'

// Bloc de répartition (barres) en verre dépoli, avec sa propre teinte d'accent.
function TuileRepartition({ titre, icon: Icone, lignes, total, accent, className = '' }) {
  return (
    <div className={`card flex flex-col ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `${accent}1a` }}>
          <Icone size={16} style={{ color: accent }} />
        </span>
        <h3 className="text-base font-bold text-gray-800 dark:text-gray-100">{titre}</h3>
      </div>
      {lignes.length === 0 ? (
        <p className="flex-1 py-6 text-center text-sm text-gray-400">Aucune donnée pour le moment.</p>
      ) : (
        <ul className="space-y-2.5">
          {lignes.map((l) => (
            <li key={l.id}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700 dark:text-gray-200">{l.label}</span>
                <span className="font-bold text-gray-800 dark:text-gray-100">{l.n}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${total ? Math.round((l.n / total) * 100) : 0}%`, background: l.color }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { data: clients } = useCollection(COLLECTION_CLIENTS)

  const stats = useMemo(() => {
    const total = (clients || []).length
    const limite = Date.now() - 30 * 24 * 3600 * 1000
    const nouveaux = (clients || []).filter((c) => (c.dateEnregistrement || 0) >= limite).length
    const parSecteur = SECTEURS_COM
      .map((s) => ({ id: s.id, label: s.label, color: s.color, n: (clients || []).filter((c) => c.secteur === s.id).length }))
      .filter((l) => l.n > 0)
      .sort((a, b) => b.n - a.n)
    const parSource = SOURCES
      .map((s) => ({ id: s.id, label: s.label, color: COULEUR_COM, n: (clients || []).filter((c) => c.source === s.id).length }))
      .filter((l) => l.n > 0)
      .sort((a, b) => b.n - a.n)
    const sourcesConnues = (clients || []).filter((c) => c.source).length
    return { total, nouveaux, parSecteur, parSource, sourcesConnues }
  }, [clients])

  return (
    <div className="space-y-5">
      {/* En-tête en verre teinté */}
      <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-[2rem] p-5 text-white shadow-[0_18px_36px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md ring-1 ring-white/25">
          <Megaphone size={28} />
        </div>
        <div className="relative">
          <h1 className="text-xl font-extrabold">MAXI COM</h1>
          <p className="text-sm text-white/80">Communication, clients et visibilité numérique</p>
        </div>
      </div>

      {/* Bento grid : cellules de tailles variées */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:auto-rows-[minmax(0,auto)]">
        <TuileKPI className="sm:col-span-2 lg:col-span-2 lg:row-span-1" titre="Clients enregistrés" valeur={stats.total} icon={Users} accent={COULEUR_COM} />
        <TuileKPI titre="Nouveaux (30 jours)" valeur={stats.nouveaux} icon={UserPlus} accent="#0284c7" />
        <TuileKPI titre="Provenance renseignée" valeur={stats.sourcesConnues} sousTitre={`sur ${stats.total} client(s)`} icon={Compass} accent="#2EAA3F" />

        <TuileRepartition className="sm:col-span-2 lg:col-span-2" titre="Clients par secteur" icon={Layers} lignes={stats.parSecteur} total={stats.total} accent={COULEUR_COM} />
        <TuileRepartition className="sm:col-span-2 lg:col-span-2" titre="Clients par provenance" icon={Compass} lignes={stats.parSource} total={stats.sourcesConnues} accent={COULEUR_COM} />
      </div>

      <div className="card border-dashed p-4">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Les visites des sites web, la carte des visiteurs et les réseaux sociaux s'afficheront ici une fois leurs sources branchées (voir Statistiques web et Réseaux sociaux). Aucun chiffre n'est inventé.
        </p>
      </div>
    </div>
  )
}
