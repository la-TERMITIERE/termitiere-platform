// Projet sur une ligne, pour l'accueil : icône du secteur entourée de l'avancement, nom,
// état et solde. Toute la ligne ouvre le projet ; la petite icône « terminé » reste au-dessus.
import { Link } from 'react-router-dom'
import BoutonTerminer from './BoutonTerminer'
import { iconeSecteur } from './iconesSecteur'
import { STATUTS_PROJET } from './data'
import { avancementProjet, projetEnRetard, tachesEnRetard, secteurEffectif } from './logic'
import { formatMoney } from '../../utils/formatters'

const COULEUR_TON = { info: 'text-sky-700', warning: 'text-amber-700', neutral: 'text-gray-500', success: 'text-green-700', danger: 'text-red-600' }

const RAYON = 20
const TOUR = 2 * Math.PI * RAYON

export default function LigneProjet({ projet: p, taches, depense, voirBudget }) {
  const secteur = secteurEffectif(p)
  const color = secteur?.color || '#94a3b8'
  const Icone = iconeSecteur(secteur?.id)
  const statut = STATUTS_PROJET[p.statut] || STATUTS_PROJET.planification
  const pct = taches.length ? avancementProjet(taches) : 0
  const retardProjet = projetEnRetard(p)
  const nbTachesRetard = tachesEnRetard(taches).length
  const budget = Number(p.budget) || 0
  const reste = budget - depense

  return (
    <li className="relative flex items-center gap-3 px-1 py-2 transition-colors hover:bg-gray-50 dark:hover:bg-white/5">
      <Link to="/projet/projets/liste" state={{ openProjetId: p.id }} title={p.nom} aria-label={`Ouvrir le projet ${p.nom}`}
        className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500" />

      <span className="relative h-11 w-11 shrink-0" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90">
          <circle cx="24" cy="24" r={RAYON} fill={color} fillOpacity="0.1" stroke={color} strokeOpacity="0.2" strokeWidth="4" />
          {pct > 0 && (
            <circle cx="24" cy="24" r={RAYON} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
              strokeDasharray={TOUR} strokeDashoffset={TOUR * (1 - pct / 100)} />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center" style={{ color }}><Icone size={18} /></span>
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-gray-900 dark:text-gray-100">{p.nom}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
          <span className={`font-bold ${COULEUR_TON[statut.tone] || ''}`}>{statut.label}</span>
          {taches.length > 0 && <span title={`${secteur?.label || ''} : avancement`}>{pct} %</span>}
          {retardProjet && <span className="font-bold text-red-600">En retard</span>}
          {!retardProjet && nbTachesRetard > 0 && <span className="font-bold text-red-600">{nbTachesRetard} tâche{nbTachesRetard > 1 ? 's' : ''} en retard</span>}
          {voirBudget && budget > 0 && (
            <span className={`font-bold ${reste < 0 ? 'text-red-600' : 'text-green-700'}`}>
              {reste < 0 ? 'Dépassé de' : 'Reste'} {formatMoney(Math.abs(reste))}
            </span>
          )}
          {voirBudget && budget <= 0 && depense > 0 && <span>Dépensé {formatMoney(depense)}</span>}
        </p>
      </div>

      <div className="relative z-10 shrink-0 [&_.pj-ico]:!h-8 [&_.pj-ico]:!w-8">
        <BoutonTerminer projet={p} />
      </div>
    </li>
  )
}
