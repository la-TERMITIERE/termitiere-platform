// Tuile d'un projet : un anneau d'avancement, le nom, l'état et le budget restant, en petit format
// (deux par ligne sur téléphone). Toute la tuile ouvre le tableau de bord du projet (ou choisit le projet via `onOuvrir`) ;
// les boutons d'action restent au-dessus.
import { Link } from 'react-router-dom'
import { AlertTriangle, Ban, CalendarClock, CheckCircle2, Clock, PauseCircle, UserRound, Wallet } from 'lucide-react'
import BoutonTerminer from './BoutonTerminer'
import { iconeSecteur } from './iconesSecteur'
import Badge from '../../shared/ui/Badge'
import { STATUTS_PROJET } from './data'
import { avancementProjet, projetEnRetard, tachesEnRetard, secteurEffectif } from './logic'
import { formatMoney } from '../../utils/formatters'

const ICONE_STATUT = { planification: CalendarClock, en_cours: Clock, en_pause: PauseCircle, termine: CheckCircle2, annule: Ban }

const RAYON = 28
const TOUR = 2 * Math.PI * RAYON

function Anneau({ pct, nbTaches, terminees, couleur }) {
  return (
    <div className="relative h-[72px] w-[72px] shrink-0" role="img"
      aria-label={nbTaches ? `Avancement ${pct} %, ${terminees} tâche(s) terminée(s) sur ${nbTaches}` : 'Aucune tâche'}>
      <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={RAYON} fill="none" strokeWidth="7" stroke={couleur} strokeOpacity="0.18" />
        {pct > 0 && (
          <circle cx="36" cy="36" r={RAYON} fill="none" strokeWidth="7" stroke={couleur} strokeLinecap="round"
            strokeDasharray={TOUR} strokeDashoffset={TOUR * (1 - pct / 100)} />
        )}
      </svg>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
        {nbTaches ? (
          <>
            <span className="text-sm font-extrabold text-gray-900 dark:text-gray-100">{pct} %</span>
            <span className="text-[10px] text-gray-500">{terminees}/{nbTaches}</span>
          </>
        ) : (
          <span className="text-center text-[10px] font-bold text-gray-500">Aucune<br />tâche</span>
        )}
      </div>
    </div>
  )
}

// `voirBudget` : l'agent ne voit ni budget ni solde (même règle que le volet Dépenses).
export default function CarteProjet({ projet: p, taches, depense, color, onOuvrir, secteur, alerte, voirBudget, montrerDepense, actions }) {
  const statut = STATUTS_PROJET[p.statut] || STATUTS_PROJET.planification
  const budget = Number(p.budget) || 0
  const reste = budget - depense
  const terminees = taches.filter((t) => t.statut === 'terminee').length
  const pct = taches.length ? avancementProjet(taches) : 0
  const retardProjet = projetEnRetard(p)
  const nbTachesRetard = tachesEnRetard(taches).length
  const enRetard = retardProjet || nbTachesRetard > 0
  const IconeSecteur = iconeSecteur(secteurEffectif(p)?.id)
  const IconeStatut = ICONE_STATUT[p.statut] || CalendarClock
  const calque = 'absolute inset-0 rounded-3xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-teal-500/50'

  return (
    <article className={`relative flex min-w-0 flex-col items-center gap-2 rounded-3xl border bg-white p-3 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg dark:bg-white/5
      ${enRetard ? 'border-red-300 dark:border-red-500/40' : 'border-gray-200 dark:border-white/10'}`}
      style={{ backgroundImage: `linear-gradient(165deg, ${color}2e 0%, ${color}0a 45%, transparent 100%)` }}>
      {onOuvrir
        ? <button type="button" onClick={onOuvrir} title={p.nom} aria-label={`Voir le projet ${p.nom}`} className={calque} />
        : <Link to={`/projet/tableau/${p.id}`} title={p.nom} aria-label={`Tableau de bord du projet ${p.nom}`} className={calque} />}

      <div className="relative">
        <Anneau pct={pct} nbTaches={taches.length} terminees={terminees} couleur={color} />
        <span aria-hidden="true" className="absolute -bottom-1 -right-2 flex h-7 w-7 items-center justify-center rounded-xl text-white shadow-md"
          style={{ background: color }}>
          <IconeSecteur size={14} />
        </span>
      </div>

      <div className="w-full min-w-0">
        <h3 className="line-clamp-2 break-words text-sm font-extrabold leading-snug text-gray-900 dark:text-gray-100">{p.nom}</h3>
        <p className="truncate text-[10px] text-gray-400">{[p.num, secteur].filter(Boolean).join(' · ')}</p>
        <p className="flex items-center justify-center gap-1 text-[11px] text-gray-500">
          <UserRound size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{p.responsable || 'Sans responsable'}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <Badge tone={statut.tone}><IconeStatut size={11} />{statut.label}</Badge>
        {retardProjet && <Badge tone="danger"><AlertTriangle size={11} />En retard</Badge>}
        {!retardProjet && nbTachesRetard > 0 && (
          <Badge tone="warning"><AlertTriangle size={11} />{nbTachesRetard} en retard</Badge>
        )}
        {alerte && <Badge tone="warning"><AlertTriangle size={11} />{alerte}</Badge>}
      </div>

      {voirBudget && (
        budget > 0 ? (
          <p className={`text-[11px] leading-tight ${reste < 0 ? 'text-red-600' : 'text-gray-500'}`}>
            <span className="inline-flex items-center gap-1"><Wallet size={12} aria-hidden="true" />{reste < 0 ? 'Dépassé de' : 'Reste'}</span>
            <span className={`block text-sm font-extrabold ${reste < 0 ? '' : 'text-green-700 dark:text-green-400'}`}>{formatMoney(Math.abs(reste))}</span>
          </p>
        ) : (
          <p className="text-[11px] leading-tight text-gray-500">Budget non fixé{depense > 0 ? ` · dépensé ${formatMoney(depense)}` : ''}</p>
        )
      )}

      {voirBudget && montrerDepense && (
        <p className="text-[11px] text-gray-500">Dépensé <b className="text-amber-600">{formatMoney(depense)}</b></p>
      )}

      <div className="relative z-10 mt-auto flex flex-wrap items-center justify-center gap-1.5 [&_.pj-ico]:!h-8 [&_.pj-ico]:!w-8">
        {actions}
        <BoutonTerminer projet={p} />
      </div>
    </article>
  )
}
