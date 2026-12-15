import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'

// RH : petits compteurs en tête de volet (verre teinté), au même gabarit sur Départements, Postes et Demandes d'accès.
// Usage : <RangeeResume><TuileResume icone={Users} couleur="#16a34a" valeur={12} libelle="Employés" /> … </RangeeResume>
// L'icône et le chiffre sont sur une ligne, l'étiquette dessous (elle peut passer sur deux lignes) : rien n'est coupé sur un petit écran.

export function TuileResume({ icone: Icone, couleur, valeur, libelle }) {
  return (
    <div className="ed-entree rounded-2xl border border-white/80 px-3 py-2.5 shadow-[0_14px_30px_-20px_rgba(26,26,26,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl"
      style={{ background: `linear-gradient(140deg, ${couleur}1f 0%, rgba(255,255,255,0.8) 70%)` }}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: couleur }} aria-hidden="true"><Icone size={17} /></span>
        <p className="text-2xl font-black tabular-nums leading-none text-gray-900">{valeur}</p>
      </div>
      <p className="mt-1.5 text-[10px] font-bold uppercase leading-tight tracking-wide text-gray-500">{libelle}</p>
    </div>
  )
}

export function RangeeResume({ children }) {
  return <div className="grid grid-cols-3 gap-2.5 sm:gap-3">{children}</div>
}

// Filtres d'un volet : une seule ligne de menus déroulants en verre. Chaque menu a une icône, son nom en petit et son choix en gras ;
// un menu choisi (autre que « Tous ») prend la teinte bleue du module, et « Effacer » remet tout à zéro.
// Usage : <BarreFiltres actif={!!dep} onReset={() => setDep('')}><FiltreMenu icone={Building2} label="Département" value={dep} onChange={setDep} options={[{ value: 'A', label: 'A' }]} toutes="Tous" /></BarreFiltres>
export function BarreFiltres({ children, actif = false, onReset }) {
  return (
    <div className="relative z-20 flex flex-nowrap items-stretch gap-2" role="group" aria-label="Filtres">
      {children}
      {actif && onReset && (
        <button type="button" onClick={onReset} aria-label="Effacer les filtres" title="Effacer les filtres"
          className="ed-entree flex w-11 shrink-0 items-center justify-center rounded-2xl border border-white/70 bg-white/60 text-gray-500 shadow-[0_10px_22px_-16px_rgba(26,26,26,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-all hover:bg-white/90 hover:text-red-600 active:scale-95">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

// Menu déroulant en verre (liste maison au lieu de la liste native) : le choix actif est coché, Échap ou un clic dehors le ferme.
export function FiltreMenu({ icone: Icone, label, value, onChange, options, toutes }) {
  const [ouvert, setOuvert] = useState(false)
  const [aDroite, setADroite] = useState(false) // la liste s'aligne à droite quand le menu est dans la moitié droite de l'écran
  const racine = useRef(null)
  const actif = value !== ''
  const choix = actif ? (options.find((o) => o.value === value)?.label || toutes) : toutes
  const lignes = [{ value: '', label: toutes }, ...options]

  useEffect(() => {
    if (!ouvert) return undefined
    const dehors = (e) => { if (racine.current && !racine.current.contains(e.target)) setOuvert(false) }
    const echap = (e) => { if (e.key === 'Escape') { setOuvert(false); racine.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', dehors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('pointerdown', dehors); document.removeEventListener('keydown', echap) }
  }, [ouvert])

  const basculer = () => {
    if (!ouvert && racine.current) { const r = racine.current.getBoundingClientRect(); setADroite(r.left + r.width / 2 > window.innerWidth / 2) }
    setOuvert((o) => !o)
  }
  const choisir = (v) => { onChange(v); setOuvert(false); racine.current?.querySelector('button')?.focus() }

  return (
    <div ref={racine} className={`relative min-w-0 flex-1 sm:max-w-[17rem] ${ouvert ? 'z-30' : ''}`}>
      <button type="button" onClick={basculer} aria-haspopup="listbox" aria-expanded={ouvert} aria-label={`${label} : ${choix}`}
        className={`flex w-full min-w-0 items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left backdrop-blur-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.98] ${actif
          ? 'border-sky-200 bg-gradient-to-br from-sky-100/80 to-white/70 shadow-[0_12px_24px_-18px_rgba(2,132,199,0.7),inset_0_1px_0_rgba(255,255,255,0.95)]'
          : 'border-white/70 bg-gradient-to-br from-white/80 to-white/50 shadow-[0_10px_22px_-16px_rgba(26,26,26,0.4),inset_0_1px_0_rgba(255,255,255,0.95)] hover:bg-white/80'}`}>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${actif ? 'bg-sky-600 text-white' : 'bg-sky-100/70 text-sky-700'}`} aria-hidden="true">
          {Icone && <Icone size={16} />}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[10px] font-extrabold uppercase tracking-wide text-gray-400">{label}</span>
          <span className={`block truncate text-[13px] font-bold ${actif ? 'text-sky-800' : 'text-gray-700'}`}>{choix}</span>
        </span>
        <ChevronDown size={15} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${ouvert ? 'rotate-180' : ''} ${actif ? 'text-sky-700' : 'text-gray-400'}`} />
      </button>

      {ouvert && (
        <ul role="listbox" aria-label={label}
          className={`ed-entree absolute top-full z-30 mt-2 max-h-72 w-max min-w-full max-w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/80 bg-white/90 p-1.5 shadow-[0_24px_44px_-18px_rgba(2,52,87,0.55),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl ${aDroite ? 'right-0' : 'left-0'}`}>
          {lignes.map((o) => {
            const choisi = o.value === value
            return (
              <li key={o.value || '__tous'} role="presentation">
                <button type="button" role="option" aria-selected={choisi} onClick={() => choisir(o.value)}
                  className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${choisi ? 'bg-sky-50 font-extrabold text-sky-800' : 'font-semibold text-gray-700 hover:bg-gray-100/80'}`}>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {choisi && <Check size={15} className="shrink-0 text-sky-600" aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
