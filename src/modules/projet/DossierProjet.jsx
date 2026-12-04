// Dossier repliable d'un projet (Documents, Galerie) : icône et couleur du secteur, nom, résumé,
// un bouton d'action facultatif, puis le contenu quand il est ouvert.
import { ChevronDown } from 'lucide-react'
import { iconeSecteur } from './iconesSecteur'
import { secteurEffectif } from './logic'

export default function DossierProjet({ projet, sous, ouvert, onBasculer, action, apercu, children }) {
  const secteur = secteurEffectif(projet)
  const color = secteur?.color || '#0d9488'
  const Icone = iconeSecteur(secteur?.id)
  return (
    <section className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-white/5" style={{ borderColor: `${color}40` }}>
      <div className="flex items-center gap-2 pr-2" style={{ backgroundImage: `linear-gradient(100deg, ${color}24 0%, ${color}08 55%, transparent 100%)` }}>
        <button type="button" onClick={onBasculer} aria-expanded={ouvert}
          className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md" style={{ background: color }} title={secteur?.label}>
            <Icone size={17} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-extrabold text-gray-900 dark:text-gray-100">{projet.nom}</span>
            <span className="block truncate text-[11px] text-gray-500">{sous}</span>
          </span>
          {!ouvert && apercu}
          <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-gray-400 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
        </button>
        {action}
      </div>
      {ouvert && <div className="border-t border-gray-100 dark:border-white/10">{children}</div>}
    </section>
  )
}
