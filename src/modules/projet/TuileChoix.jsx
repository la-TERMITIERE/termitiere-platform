// Petite tuile de choix (secteur ou catégorie de tâches) : même allure que les tuiles de projet,
// deux par ligne sur téléphone, teintée de la couleur du secteur ou de la catégorie.
import { Link } from 'react-router-dom'

export const GRILLE_TUILES = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'

export default function TuileChoix({ to, color, icon: Icon, titre, valeur, sousTitre }) {
  return (
    <Link to={to} title={titre}
      className="group flex min-w-0 flex-col items-center gap-1.5 rounded-3xl border bg-white p-3 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/50 dark:bg-white/5"
      style={{ borderColor: `${color}40`, backgroundImage: `linear-gradient(165deg, ${color}2e 0%, ${color}0a 45%, transparent 100%)` }}>
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md transition-transform group-hover:scale-110"
        style={{ background: color }}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="line-clamp-2 w-full break-words text-xs font-extrabold leading-snug text-gray-900 dark:text-gray-100">{titre}</span>
      <span className="text-sm font-extrabold leading-none" style={{ color }}>{valeur}</span>
      {sousTitre && <span className="text-[11px] leading-none text-gray-500">{sousTitre}</span>}
    </Link>
  )
}

// Secteur ou catégorie sans contenu : une simple pastille, pour ne pas occuper l'écran.
export function PuceChoix({ to, color, icon: Icon, titre }) {
  return (
    <Link to={to}
      className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold text-gray-700 transition-transform hover:-translate-y-0.5 dark:text-gray-200"
      style={{ borderColor: `${color}55`, background: `${color}14` }}>
      <Icon size={14} aria-hidden="true" style={{ color }} />{titre}
    </Link>
  )
}
