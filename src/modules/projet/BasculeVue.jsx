// Les deux façons de voir les projets, toujours à portée de main : par secteur ou en liste complète.
import { Link } from 'react-router-dom'
import { LayoutGrid, LayoutList } from 'lucide-react'

const VUES = [
  { id: 'secteur', label: 'Par secteur', to: '/projet/projets', icone: LayoutGrid },
  { id: 'liste', label: 'Liste', to: '/projet/projets/liste', icone: LayoutList }
]

export default function BasculeVue({ vue }) {
  return (
    <nav aria-label="Affichage des projets" className="inline-flex gap-1.5 rounded-2xl border border-white/70 bg-white/60 p-1 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
      {VUES.map(({ id, label, to, icone: Icone }) => (
        <Link key={id} to={to} data-actif={vue === id} aria-current={vue === id ? 'page' : undefined}
          className="puce-verre pj-puce inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold">
          <Icone size={15} />{label}
        </Link>
      ))}
    </nav>
  )
}
