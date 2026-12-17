// Promotions : ce qu'on voit à l'écran. usePromotions (celles d'un secteur), PromoBanniere (pastille ronde dans l'angle du tableau de bord,
// visible pendant toute la période) et PrixPromo (le prix normal barré, la réduction et le prix à payer juste en dessous).
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { BadgePercent, CalendarClock, Gift, Sparkles } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { formatMoney, formatDateShort, todayStr } from '../../utils/formatters'
import { COLLECTION_PROMOTIONS, estEnCours, libelleReduction, resultatDeTrace } from './promotions'

// Promotions d'un secteur : toutes, et celles qui sont en cours aujourd'hui.
export function usePromotions(secteur) {
  const { data } = useCollection(COLLECTION_PROMOTIONS)
  return useMemo(() => {
    const toutes = data.filter((p) => p.secteur === secteur)
    return { toutes, enCours: toutes.filter((p) => estEnCours(p)) }
  }, [data, secteur])
}

// Animations de la pastille : apparition, battement avec petit coup d'aile, onde autour, étoile qui scintille et cadeaux qui jaillissent.
// Tout s'arrête si l'appareil demande moins d'animations.
const ANIMATIONS = `
@keyframes promo-apparait { 0% { opacity: 0; transform: scale(.3) rotate(-40deg) } 70% { opacity: 1; transform: scale(1.1) rotate(6deg) } 100% { opacity: 1; transform: none } }
@keyframes promo-bat { 0%, 55%, 100% { transform: rotate(-7deg) scale(1) } 62% { transform: rotate(7deg) scale(1.08) } 69% { transform: rotate(-9deg) scale(1.08) } 76% { transform: rotate(3deg) scale(1.03) } }
@keyframes promo-onde { 0% { opacity: .55; transform: scale(1) } 70%, 100% { opacity: 0; transform: scale(1.55) } }
@keyframes promo-etoile { 0%, 100% { opacity: .2; transform: scale(.6) rotate(0) } 50% { opacity: 1; transform: scale(1.15) rotate(20deg) } }
@keyframes promo-cadeau { 0% { opacity: 0; transform: translate(0, 0) scale(.3) rotate(0) } 20% { opacity: 1 } 60% { opacity: 1; transform: translate(var(--x), var(--y)) scale(1.1) rotate(var(--r)) } 100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 14px)) scale(.7) rotate(var(--r)) } }
@keyframes promo-saute { 0%, 100% { transform: translateY(0) rotate(-12deg) } 40% { transform: translateY(-7px) rotate(6deg) } 55% { transform: translateY(0) rotate(-12deg) } 70% { transform: translateY(-3px) rotate(-4deg) } }
@keyframes promo-ouvre { 0% { opacity: 0; transform: translateX(14px) scale(.9) } 100% { opacity: 1; transform: none } }
.promo-carte { transform-origin: 100% 2rem; animation: promo-ouvre .28s cubic-bezier(.2,.8,.2,1) both }
.promo-coin { animation: promo-apparait .7s cubic-bezier(.2,.8,.2,1) both }
@media (prefers-reduced-motion: reduce) { .promo-coin, .promo-coin * { animation: none !important } }
`

const joursRestants = (fin) => Math.round((new Date(`${fin}T00:00:00`) - new Date(`${todayStr()}T00:00:00`)) / 86400000)
const compteARebours = (fin) => { const n = joursRestants(fin); return n <= 0 ? 'Dernier jour !' : `Plus que ${n + 1} jours` }
const surQuoi = (p) => (p.portee === 'seances' ? 'Sur les séances' : p.portee === 'abonnements' ? 'Sur les abonnements' : p.tout ? 'Sur toute la gamme' : 'Sur une sélection')

// Cadeaux qui jaillissent de la pastille : direction (vers la gauche et le bas, le coin reste libre), intensité de la
// couleur du module (part de couleur, le reste en noir ou en blanc) et décalage.
const CADEAUX = [
  ['-52px', '-6px', '-24deg', '100%', '#000', 0], ['-44px', '36px', '18deg', '70%', '#000', .6], ['-6px', '54px', '-14deg', '70%', '#fff', 1.2],
  ['-34px', '-30px', '22deg', '85%', '#000', 1.8], ['8px', '48px', '26deg', '85%', '#fff', 2.4]
]

// Une promotion = une petite pastille ronde. La toucher ouvre le détail : nom, ce qu'elle concerne et date de fin.
function Pastille({ promo: p, couleur }) {
  const [ouverte, setOuverte] = useState(false)
  const montant = p.type === 'montant'
  const fonce = `color-mix(in srgb, ${couleur} 68%, #000)`
  useEffect(() => {
    if (!ouverte) return undefined
    const echap = (e) => { if (e.key === 'Escape') setOuverte(false) }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [ouverte])
  return (
    <div className="promo-coin pointer-events-auto relative">
      {ouverte && (
        <div className="promo-carte absolute right-full top-0 z-10 mr-4 w-[min(16rem,calc(100vw-8rem))] text-left">
          {/* La petite pointe qui relie la carte à la pastille. */}
          <span aria-hidden="true" className="absolute -right-1.5 top-7 h-3.5 w-3.5 rotate-45 rounded-[3px]" style={{ background: fonce }} />
          <div className="relative overflow-hidden rounded-[1.4rem] bg-white shadow-[0_26px_44px_-20px_rgba(26,26,26,0.6),0_4px_12px_-6px_rgba(26,26,26,0.25)]" style={{ border: `1px solid color-mix(in srgb, ${couleur} 35%, #fff)` }}>
            <div className="relative overflow-hidden px-4 pb-3 pt-3 text-white" style={{ background: `linear-gradient(135deg, ${couleur}, ${fonce})` }}>
              <Gift aria-hidden="true" size={74} strokeWidth={1.5} className="pointer-events-none absolute -bottom-4 -right-3 rotate-[-14deg] opacity-20" />
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
              <p className="relative flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-white/90"><Gift size={12} aria-hidden="true" /> Promotion en cours</p>
              <p className="relative mt-1 break-words text-lg font-black leading-tight text-white">{p.nom}</p>
            </div>
            <div className="flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${couleur} 9%, #fff), #fff)` }}>
              <span className="shrink-0 text-2xl font-black leading-none tabular-nums" style={{ color: fonce }}>{libelleReduction(p)}</span>
              <span className="border-l-2 pl-3 text-xs font-bold leading-snug text-gray-700" style={{ borderColor: `color-mix(in srgb, ${couleur} 30%, #fff)` }}>{surQuoi(p)}</span>
            </div>
            {p.fin && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed px-4 py-2.5" style={{ borderColor: `color-mix(in srgb, ${couleur} 30%, #fff)` }}>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-500"><CalendarClock size={13} aria-hidden="true" /> {formatDateShort(p.fin)}</span>
                <span className="rounded-full px-2.5 py-1 text-[10px] font-black uppercase text-white" style={{ background: fonce }}>{compteARebours(p.fin)}</span>
              </div>
            )}
          </div>
        </div>
      )}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full" style={{ background: couleur, animation: 'promo-onde 2.6s ease-out infinite' }} />
      {!ouverte && CADEAUX.map(([x, y, r, part, melange, retard]) => (
        <span key={retard} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -ml-2 -mt-2 opacity-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.3)]"
          style={{ '--x': x, '--y': y, '--r': r, color: `color-mix(in srgb, ${couleur} ${part}, ${melange})`, animation: `promo-cadeau 3s ease-out ${retard}s infinite` }}>
          <Gift size={22} strokeWidth={2.4} fill="#fff" />
        </span>
      ))}
      <button type="button" onClick={() => setOuverte((o) => !o)} aria-expanded={ouverte} aria-label={`Promotion en cours : ${p.nom}, ${libelleReduction(p)}`}
        className="relative flex h-[4.5rem] w-[4.5rem] flex-col items-center justify-center rounded-full border-[3px] border-white bg-white shadow-[0_14px_24px_-10px_rgba(0,0,0,0.55)]"
        style={{ color: fonce, animation: 'promo-bat 3.2s ease-in-out infinite', outline: `2px dashed ${couleur}`, outlineOffset: 3 }}>
        <span aria-hidden="true" className="text-[9px] font-black uppercase leading-none tracking-wider">Promo</span>
        <span aria-hidden="true" className={`mt-0.5 font-black leading-none tabular-nums ${montant ? 'text-base' : 'text-xl'}`}>-{Number(p.valeur || 0).toLocaleString('fr-FR')}{montant ? '' : '%'}</span>
        {montant && <span aria-hidden="true" className="text-[9px] font-black leading-none">FCFA</span>}
        <span aria-hidden="true" className="absolute -left-3.5 -top-3 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-[0_6px_10px_-4px_rgba(0,0,0,0.5)]" style={{ background: couleur, animation: 'promo-saute 2s ease-in-out infinite' }}><Gift size={15} strokeWidth={2.4} /></span>
        <Sparkles size={15} aria-hidden="true" className="absolute -right-1 -top-1" style={{ color: couleur, animation: 'promo-etoile 1.6s ease-in-out infinite' }} />
      </button>
    </div>
  )
}

// Les pastilles des promotions en cours d'un secteur, dans l'angle en haut à droite, sous la barre du haut.
// Posées directement sur la page pour rester dans l'angle pendant le défilement. Rien ne s'affiche hors période.
export function PromoBanniere({ secteur, couleur = '#16a34a' }) {
  const { enCours } = usePromotions(secteur)
  if (!enCours.length) return null
  return createPortal(
    <section aria-label="Promotions en cours" className="pointer-events-none fixed right-4 top-[calc(96px+env(safe-area-inset-top))] z-30 flex flex-col items-end gap-5 lg:right-6">
      <style>{ANIMATIONS}</style>
      {enCours.map((p) => <Pastille key={p.id} promo={p} couleur={couleur} />)}
    </section>,
    document.body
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

// Choix « Appliquer la promotion » : la promotion disponible pour ce prix et cette date, que l'agent peut laisser de côté.
// `resultat` = appliquerPromo(...) avec les promotions (non nul quand une promotion existe), `applique` = état actuel.
export function ChoixPromo({ resultat, applique, onChange, couleur = '#16a34a' }) {
  if (!resultat?.promo) return null
  return (
    <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-2 overflow-hidden rounded-2xl border border-white/80 px-3 py-2.5 shadow-[0_12px_24px_-18px_rgba(26,26,26,0.5),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl"
      style={{ background: applique ? `linear-gradient(140deg, ${couleur}1f 0%, rgba(255,255,255,0.7) 60%)` : 'rgba(255,255,255,0.7)' }}>
      <button type="button" role="switch" aria-checked={applique} onClick={onChange} className="flex min-w-0 items-center gap-2 text-left text-xs font-bold text-gray-700">
        <span className="relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200" style={{ background: applique ? `linear-gradient(135deg, ${couleur}, color-mix(in srgb, ${couleur} 75%, #000))` : '#cbd5e1', boxShadow: applique ? `0 6px 12px -6px ${couleur}, inset 0 1px 2px rgba(0,0,0,0.15)` : 'inset 0 1px 2px rgba(0,0,0,0.15)' }}>
          <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.3)] transition-all duration-200" style={{ left: applique ? 22 : 2 }} />
        </span>
        <span className="truncate">Appliquer la promotion {resultat.promo.nom} ({libelleReduction(resultat.promo)})</span>
      </button>
      {applique ? <PrixPromo resultat={resultat} /> : <span className="text-xs font-semibold text-gray-400">Prix normal {formatMoney(resultat.prixNormal)}</span>}
    </div>
  )
}
