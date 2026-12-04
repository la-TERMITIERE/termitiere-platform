// Entrée des volets d'E-G.Pro : de petites cartes (une par secteur, avec son icône et sa couleur) ;
// on en touche une pour afficher son contenu, et « Retour » ramène aux cartes.
import { ArrowLeft, LayoutGrid } from 'lucide-react'
import { SECTEURS } from '../depense/data'
import { secteurEffectif } from './logic'
import { iconeSecteur } from './iconesSecteur'

export const SANS_SECTEUR = 'sans-secteur'
export const TOUS = 'tous'

export const carteTous = { id: TOUS, label: 'Tous', color: '#0d9488', icone: LayoutGrid }

export const idSecteur = (projet) => secteurEffectif(projet)?.id || SANS_SECTEUR

// Les secteurs qui ont au moins un projet, dans l'ordre habituel, avec leurs projets.
// Les projets sans secteur n'ont pas de carte : ils se retrouvent dans « Tous » et par la recherche.
export function grouperParSecteur(projets) {
  return SECTEURS.map((s) => ({
    id: s.id, label: s.label, color: s.color, icone: iconeSecteur(s.id),
    projets: projets.filter((p) => idSecteur(p) === s.id)
  })).filter((c) => c.projets.length > 0)
}

// La carte « Tous » est utile dès qu'il y a plusieurs secteurs, ou des projets sans secteur.
export const avecTous = (secteurs, projets) =>
  secteurs.length > 1 || secteurs.reduce((n, s) => n + s.projets.length, 0) < projets.length

// cartes : [{ id, label, color, icone, nb, sous, alerte }]
export default function CartesSecteur({ cartes, onChoisir }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {cartes.map((c) => {
        const Icone = c.icone
        return (
          <li key={c.id}>
            <button type="button" onClick={() => onChoisir(c.id)}
              aria-label={`${c.label} : ${c.nb} ${c.sous || ''}${c.alerte ? `, ${c.alerte}` : ''}`}
              className="relative flex h-full w-full flex-col items-center gap-1 overflow-hidden rounded-2xl border bg-white px-1.5 py-3 text-center shadow-sm transition-transform hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:bg-white/5"
              style={{ borderColor: `${c.color}55`, backgroundImage: `linear-gradient(160deg, ${c.color}26 0%, ${c.color}0a 55%, transparent 100%)` }}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full text-white"
                style={{ background: c.color, boxShadow: `0 8px 16px -6px ${c.color}, inset 0 2px 2px rgba(255,255,255,0.45)` }}>
                <Icone size={19} aria-hidden="true" />
              </span>
              <span className="w-full truncate text-xs font-extrabold text-gray-800 dark:text-gray-100">{c.label}</span>
              <span className="text-lg font-extrabold leading-none" style={{ color: c.color }}>{c.nb}</span>
              {c.sous && <span className="text-[10px] leading-tight text-gray-500">{c.sous}</span>}
              {c.alerte && <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-red-600">{c.alerte}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Rappel de la carte ouverte, avec le bouton qui ramène aux cartes.
export function EnTeteChoix({ carte, onRetour, retour = 'Secteurs', children }) {
  const Icone = carte.icone
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onRetour} className="pj-pilule pj-pilule--contour pj-teal">
        <ArrowLeft size={13} aria-hidden="true" /> {retour}
      </button>
      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-extrabold" style={{ color: carte.color }}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white" style={{ background: carte.color }}>
          <Icone size={14} aria-hidden="true" />
        </span>
        <span className="truncate">{carte.label}</span>
      </span>
      {children && <span className="ml-auto flex flex-wrap items-center gap-2">{children}</span>}
    </div>
  )
}
