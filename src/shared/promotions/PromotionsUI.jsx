// Promotions : ce qu'on voit à l'écran. usePromotions (celles d'un secteur), PromoBanniere (bandeau sur le dashboard, visible
// pendant toute la période) et PrixPromo (le prix normal barré, la réduction et le prix à payer juste en dessous).
import { useMemo } from 'react'
import { BadgePercent, CalendarClock } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { formatMoney, formatDateShort } from '../../utils/formatters'
import { COLLECTION_PROMOTIONS, estEnCours, libelleReduction, resultatDeTrace } from './promotions'

// Promotions d'un secteur : toutes, et celles qui sont en cours aujourd'hui.
export function usePromotions(secteur) {
  const { data } = useCollection(COLLECTION_PROMOTIONS)
  return useMemo(() => {
    const toutes = data.filter((p) => p.secteur === secteur)
    return { toutes, enCours: toutes.filter((p) => estEnCours(p)) }
  }, [data, secteur])
}

// Bandeau en verre : une ligne par promotion en cours (nom, réduction, date de fin). Rien ne s'affiche hors période.
export function PromoBanniere({ secteur, couleur = '#16a34a', className = '' }) {
  const { enCours } = usePromotions(secteur)
  if (!enCours.length) return null
  return (
    <section aria-label="Promotions en cours" className={`ed-entree relative overflow-hidden rounded-[1.5rem] border border-white/70 p-4 shadow-[0_18px_36px_-24px_rgba(26,26,26,0.5),inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(255,255,255,0.35)] backdrop-blur-2xl ${className}`}
      style={{ background: `linear-gradient(140deg, ${couleur}26 0%, rgba(255,255,255,0.55) 55%, rgba(255,255,255,0.7) 100%)` }}>
      <span aria-hidden="true" className="pointer-events-none absolute -left-8 -top-10 h-32 w-32 rounded-full opacity-30 blur-3xl" style={{ background: couleur }} />
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/50 to-transparent" />
      <div className="relative flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_8px_16px_-8px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.5)]" style={{ background: `linear-gradient(135deg, ${couleur}, color-mix(in srgb, ${couleur} 70%, #000))` }} aria-hidden="true">
          <BadgePercent size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-gray-500">{enCours.length > 1 ? `${enCours.length} promotions en cours` : 'Promotion en cours'}</p>
          <ul className="mt-1 space-y-1.5">
            {enCours.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-sm font-extrabold text-gray-900">{p.nom}</span>
                <span className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white" style={{ background: couleur }}>{libelleReduction(p)}</span>
                {p.fin && <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500"><CalendarClock size={12} aria-hidden="true" /> jusqu'au {formatDateShort(p.fin)}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

// Prix avec promotion : le prix normal barré en haut, la réduction, puis le prix à payer en dessous.
// `resultat` vient de appliquerPromo(). Sans promotion, le prix normal s'affiche seul.
export function PrixPromo({ resultat, align = 'end', className = '' }) {
  if (!resultat?.promo) return <span className={`tabular-nums ${className}`}>{formatMoney(resultat?.prixNormal || 0)}</span>
  const cote = align === 'start' ? 'items-start' : 'items-end'
  return (
    <span className={`inline-flex flex-col ${cote} leading-tight ${className}`}>
      <span className="text-xs font-semibold tabular-nums text-gray-400 line-through">{formatMoney(resultat.prixNormal)}</span>
      <span className="text-base font-black tabular-nums text-emerald-700">{formatMoney(resultat.prix)}</span>
      <span className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
        <BadgePercent size={11} className="shrink-0" aria-hidden="true" /><span className="truncate">{libelleReduction(resultat.promo)} · {resultat.promo.nom}</span>
      </span>
    </span>
  )
}

// Cellule de prix d'une ligne de facture : prix normal barré puis prix payé si la ligne a une réduction, sinon le prix seul.
export function CellulePrix({ ligne, prix, align = 'end' }) {
  const r = resultatDeTrace(ligne, prix)
  return r ? <PrixPromo resultat={r} align={align} /> : <span className="tabular-nums">{formatMoney(prix || 0)}</span>
}
