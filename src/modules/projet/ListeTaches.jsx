// Liste des tâches rangée par projet : un en-tête par projet (replié tant qu'on ne cherche rien),
// puis une ligne courte par tâche. Le détail complet reste dans la fiche ouverte au clic.
import { Play, Eye, CheckCircle2, Circle, Loader, OctagonAlert, XCircle, Pencil, Trash2, CalendarClock, CalendarDays, UserRound, Wallet, Paperclip, Flag, ChevronDown } from 'lucide-react'
import { STATUTS_TACHE, PRIORITES } from './data'
import { echeanceDepassee, secteurEffectif } from './logic'
import { iconeSecteur } from './iconesSecteur'
import { formatDateShort, formatMoney } from '../../utils/formatters'

export const SANS_PROJET = 'sans-projet'

export const tacheOuverte = (t) => t.statut !== 'terminee' && t.statut !== 'annulee'
export const tacheEnRetard = (t) => tacheOuverte(t) && echeanceDepassee(t.echeance)

const ETATS = {
  a_faire:     { color: '#64748b', Icone: Circle },
  en_cours:    { color: '#d97706', Icone: Loader },
  en_revision: { color: '#7c3aed', Icone: Eye },
  bloquee:     { color: '#dc2626', Icone: OctagonAlert },
  terminee:    { color: '#16a34a', Icone: CheckCircle2 },
  annulee:     { color: '#94a3b8', Icone: XCircle }
}

const SUITE = {
  a_faire:     { label: 'Commencer', Icone: Play,         ton: 'pj-teal' },
  en_cours:    { label: 'Soumettre', Icone: Eye,          ton: 'pj-ambre' },
  en_revision: { label: 'Valider',   Icone: CheckCircle2, ton: 'pj-vert' }
}

// En retard d'abord, puis les autres tâches ouvertes par échéance, puis les terminées.
const rang = (t) => (tacheEnRetard(t) ? 0 : tacheOuverte(t) ? 1 : t.statut === 'terminee' ? 2 : 3)
const parUrgence = (a, b) => rang(a) - rang(b)
  || (a.echeance || Infinity) - (b.echeance || Infinity)
  || (b.createdAt || 0) - (a.createdAt || 0)

export function grouperParProjet(taches, projets) {
  const parId = new Map()
  taches.forEach((t) => {
    const id = projets.some((p) => p.id === t.projetId) ? t.projetId : SANS_PROJET
    if (!parId.has(id)) parId.set(id, [])
    parId.get(id).push(t)
  })
  const groupes = projets.filter((p) => parId.has(p.id))
    .map((p) => ({ id: p.id, projet: p, taches: parId.get(p.id).sort(parUrgence) }))
  if (parId.has(SANS_PROJET)) groupes.push({ id: SANS_PROJET, projet: null, taches: parId.get(SANS_PROJET).sort(parUrgence) })
  return groupes
}

const Info = ({ icone: Icone, children, className = '' }) => (
  <span className={`inline-flex min-w-0 items-center gap-1 ${className}`}>
    <Icone size={12} aria-hidden="true" className="shrink-0" /><span className="truncate">{children}</span>
  </span>
)

function LigneTache({ tache: t, verse, onOuvrir, onModifier, onSupprimer, onAvancer, onReporter, report }) {
  const etat = ETATS[t.statut] || ETATS.a_faire
  const suite = SUITE[t.statut]
  const retard = tacheEnRetard(t)
  const prevu = Number(t.montantPrevu) || 0
  const reste = prevu - verse

  return (
    <li className="px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" onClick={() => onOuvrir(t)}
          className="flex min-w-0 flex-1 basis-56 items-start gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
          <span title={STATUTS_TACHE[t.statut]?.label} className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl"
            style={{ background: `${etat.color}1f`, color: etat.color }}>
            <etat.Icone size={15} aria-hidden="true" />
            <span className="sr-only">{STATUTS_TACHE[t.statut]?.label}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className={`line-clamp-2 break-words text-sm font-bold leading-snug ${t.statut === 'annulee' ? 'text-gray-400 line-through' : 'text-gray-800 dark:text-gray-100'}`}>
              {t.titre}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-gray-500">
              <span className="font-bold" style={{ color: etat.color }}>{STATUTS_TACHE[t.statut]?.label}</span>
              {['haute', 'urgente'].includes(t.priorite) && (
                <Info icone={Flag} className={`font-bold ${t.priorite === 'urgente' ? 'text-red-600' : 'text-amber-600'}`}>{PRIORITES[t.priorite].label}</Info>
              )}
              {t.assignee && <Info icone={UserRound}>{t.assignee}</Info>}
              {t.echeance && (
                <Info icone={CalendarDays} className={retard ? 'font-bold text-red-600' : ''}>
                  {formatDateShort(t.echeance)}{retard ? ' : en retard' : ''}
                </Info>
              )}
              {(prevu > 0 || verse > 0) && (
                <Info icone={Wallet} className={`font-bold ${reste > 0 ? 'text-amber-600' : 'text-green-600'}`}>
                  {reste > 0 ? `Reste ${formatMoney(reste)}` : 'Soldé'}
                </Info>
              )}
              {t.pieces?.length > 0 && <Info icone={Paperclip}>{t.pieces.length}</Info>}
            </span>
          </span>
        </button>

        <div className="ml-auto flex shrink-0 gap-1.5">
          {suite && onAvancer && (
            <button type="button" onClick={() => onAvancer(t)} className={`pj-ico ${suite.ton}`} title={suite.label} aria-label={`${suite.label} : ${t.titre}`}>
              <suite.Icone size={15} />
            </button>
          )}
          {tacheOuverte(t) && (
            <button type="button" onClick={() => onReporter(t)} className="pj-ico pj-gris" title="Reporter" aria-label={`Reporter : ${t.titre}`}>
              <CalendarClock size={15} />
            </button>
          )}
          <button type="button" onClick={() => onModifier(t)} className="pj-ico pj-teal" title="Modifier" aria-label={`Modifier : ${t.titre}`}>
            <Pencil size={15} />
          </button>
          {onSupprimer && (
            <button type="button" onClick={() => onSupprimer(t)} className="pj-ico pj-rouge" title="Supprimer" aria-label={`Supprimer : ${t.titre}`}>
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
      {report}
    </li>
  )
}

// `ouvert(id)` : le groupe est-il déplié ; `ligne(tache)` : propriétés propres à chaque ligne.
export default function ListeTaches({ groupes, ouvert, onBasculer, verseParTache, ligne }) {
  return (
    <div className="space-y-2.5">
      {groupes.map((g) => {
        const secteur = g.projet ? secteurEffectif(g.projet) : null
        const color = secteur?.color || '#0d9488'
        const Icone = iconeSecteur(secteur?.id)
        const total = g.taches.length
        const faites = g.taches.filter((t) => t.statut === 'terminee').length
        const retards = g.taches.filter(tacheEnRetard).length
        const deplie = ouvert(g.id)
        return (
          <section key={g.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-white/5" style={{ borderColor: `${color}40` }}>
            <button type="button" onClick={() => onBasculer(g.id)} aria-expanded={deplie}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500"
              style={{ backgroundImage: `linear-gradient(100deg, ${color}24 0%, ${color}08 55%, transparent 100%)` }}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md" style={{ background: color }}>
                <Icone size={17} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-extrabold text-gray-900 dark:text-gray-100">
                  {g.projet ? g.projet.nom : 'Sans projet'}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
                  <span>{total} tâche{total > 1 ? 's' : ''}</span>
                  <span>{faites} terminée{faites > 1 ? 's' : ''}</span>
                  {retards > 0 && <span className="font-bold text-red-600">{retards} en retard</span>}
                </span>
                <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                  <span className="block h-full rounded-full" style={{ width: `${Math.round((faites / total) * 100)}%`, background: color }} />
                </span>
              </span>
              <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-gray-400 transition-transform ${deplie ? 'rotate-180' : ''}`} />
            </button>
            {deplie && (
              <ul className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-white/10 dark:border-white/10">
                {g.taches.map((t) => <LigneTache key={t.id} tache={t} verse={verseParTache[t.id] || 0} {...ligne(t)} />)}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
