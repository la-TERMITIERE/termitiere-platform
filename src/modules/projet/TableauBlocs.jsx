// Briques visuelles du tableau de bord d'un projet (anneau, barres, cartes).
import { CircleCheck, Lightbulb, Sparkles, TriangleAlert } from 'lucide-react'

const NIVEAUX = {
  alerte: { icone: TriangleAlert, classe: 'text-red-600' },
  conseil: { icone: Lightbulb, classe: 'text-amber-600' },
  bien: { icone: CircleCheck, classe: 'text-green-600' }
}

// Observations de l'assistant sur le projet : à traiter, à prévoir, ce qui va bien.
export function Observations({ obs, couleur, className = '' }) {
  return (
    <section className={`tb-verre tb-reflet relative h-full min-w-0 overflow-hidden rounded-3xl p-3 sm:p-4 ${className}`}>
      <div className="relative">
        <div className="mb-2 flex items-center gap-2">
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-xl" style={{ background: `${couleur}1f`, color: couleur }}><Sparkles size={15} /></span>
          <h2 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">L'assistant du projet</h2>
        </div>
        {obs.length ? (
          <ul className="space-y-1.5">
            {obs.map((o) => {
              const N = NIVEAUX[o.niveau]
              return (
                <li key={o.texte} className="tb-verre-fin flex items-start gap-2 rounded-2xl px-2.5 py-2 text-xs leading-snug text-gray-800 dark:text-gray-100">
                  <N.icone size={14} aria-hidden="true" className={`mt-px shrink-0 ${N.classe}`} />
                  <span>{o.texte}</span>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-xs text-gray-500">Rien à signaler pour l'instant.</p>}
      </div>
    </section>
  )
}
const COULEUR_STATUT = {
  a_faire: '#94a3b8', en_cours: '#f59e0b', en_revision: '#8b5cf6',
  bloquee: '#ef4444', terminee: '#16a34a', annulee: '#cbd5e1'
}

export function Bloc({ titre, icone: Icone, couleur, droite, children, className = '' }) {
  return (
    <section className={`tb-verre h-full min-w-0 rounded-3xl p-4 ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        {Icone && (
          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl" style={{ background: `${couleur}1f`, color: couleur }}>
            <Icone size={15} />
          </span>
        )}
        <h2 className="min-w-0 flex-1 text-sm font-extrabold text-gray-900 dark:text-gray-100">{titre}</h2>
        {droite}
      </div>
      {children}
    </section>
  )
}

export const Vide = ({ children }) => <p className="py-3 text-center text-xs text-gray-400">{children}</p>

const RAYON = 52
const TOUR = 2 * Math.PI * RAYON

// `clair` : anneau blanc, posé sur l'en-tête coloré.
export function GrandAnneau({ pct, couleur, sansTache, clair }) {
  const trait = clair ? '#fff' : couleur
  return (
    <div className="relative h-14 w-14 shrink-0 sm:h-28 sm:w-28" role="img" aria-label={sansTache ? 'Aucune tâche' : `Avancement ${pct} %`}>
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="64" cy="64" r={RAYON} fill="none" strokeWidth="12" stroke={trait} strokeOpacity={clair ? 0.25 : 0.15} />
        {pct > 0 && (
          <circle cx="64" cy="64" r={RAYON} fill="none" strokeWidth="12" stroke={trait} strokeLinecap="round"
            strokeDasharray={TOUR} strokeDashoffset={TOUR * (1 - pct / 100)} />
        )}
      </svg>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
        <span className={`text-lg font-black sm:text-3xl ${clair ? 'text-white' : 'text-gray-900 dark:text-gray-100'}`}>{pct}<span className="text-xs sm:text-base">%</span></span>
        <span className={`hidden text-[10px] font-bold uppercase tracking-wide sm:block ${clair ? 'text-white/80' : 'text-gray-500'}`}>{sansTache ? 'aucune tâche' : 'avancement'}</span>
      </div>
    </div>
  )
}

export function Barre({ pct, couleur, epaisseur = 'h-2', label }) {
  return (
    <div className={`${epaisseur} overflow-hidden rounded-full`} style={{ background: `${couleur}22` }} role="img" aria-label={label || `${pct} %`}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: couleur }} />
    </div>
  )
}

// Répartition des tâches : une seule barre découpée, avec la légende chiffrée en dessous.
export function BarreStatuts({ statuts, total }) {
  return (
    <>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" role="img"
        aria-label={statuts.map((s) => `${s.label} : ${s.nb}`).join(', ')}>
        {statuts.map((s) => (
          <div key={s.id} title={`${s.label} : ${s.nb} sur ${total}`} style={{ flexGrow: s.nb, background: COULEUR_STATUT[s.id] }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {statuts.map((s) => (
          <li key={s.id} className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: COULEUR_STATUT[s.id] }} />
            {s.label} <b className="text-gray-900 dark:text-gray-100">{s.nb}</b>
          </li>
        ))}
      </ul>
    </>
  )
}

export function LigneBarre({ nom, valeur, pct, couleur }) {
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 truncate font-semibold text-gray-700 dark:text-gray-200">{nom}</span>
        <span className="shrink-0 font-bold text-gray-900 dark:text-gray-100">{valeur}</span>
      </div>
      <Barre pct={pct} couleur={couleur} label={`${nom} : ${valeur}`} />
    </li>
  )
}

// Montants l'un sous l'autre : un grand nombre reste sur une seule ligne, même sur téléphone.
export function Montants({ lignes }) {
  return (
    <dl className="divide-y divide-gray-200/70 rounded-2xl border border-white/80 bg-white/45 px-3 dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
      {lignes.map(([label, valeur, alerte]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{label}</dt>
          <dd className={`whitespace-nowrap text-base font-black ${alerte ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{valeur}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Chiffre({ label, valeur, sous, alerte, icone: Icone, couleur = '#64748b' }) {
  const teinte = alerte ? '#dc2626' : couleur
  return (
    <div className={`min-w-0 rounded-2xl p-3 ${alerte ? 'border border-red-200 bg-red-50/80 backdrop-blur-md dark:border-red-500/30 dark:bg-red-500/10' : 'tb-verre'}`}>
      <div className="flex items-center gap-2">
        {Icone && (
          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${teinte}1a`, color: teinte }}>
            <Icone size={15} />
          </span>
        )}
        <p className="line-clamp-2 min-w-0 text-[11px] font-bold uppercase leading-tight tracking-wide text-gray-500">{label}</p>
      </div>
      <p className={`mt-2 break-words text-xl font-black leading-tight ${alerte ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{valeur}</p>
      {sous && <p className="mt-0.5 text-[11px] text-gray-500">{sous}</p>}
    </div>
  )
}

// Rythme : la barre du travail fait, avec un repère là où il devrait en être d'après le temps écoulé.
export function Rythme({ pct, pctTemps, couleur }) {
  return (
    <div>
      <div className="relative h-4 rounded-full" style={{ background: `${couleur}22` }} role="img"
        aria-label={`Travail fait ${pct} %, temps écoulé ${pctTemps} %`}>
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: couleur }} />
        <span aria-hidden="true" className="absolute -bottom-1.5 -top-1.5 w-1 rounded-full bg-gray-800 ring-2 ring-white dark:bg-white dark:ring-gray-900"
          style={{ left: `calc(${Math.min(100, pctTemps)}% - 2px)` }} />
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: couleur }} />Travail fait <b className="text-gray-900 dark:text-gray-100">{pct} %</b></span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-1 rounded-full bg-gray-800 dark:bg-white" />Temps écoulé <b className="text-gray-900 dark:text-gray-100">{pctTemps} %</b></span>
      </div>
    </div>
  )
}

// Parcours du projet : une case par étape, dans l'ordre, avec une bande qui dit où elle en est.
const ETAT_ETAPE = { fait: 'Terminée', encours: 'En cours', avenir: 'À venir', vide: 'Aucune tâche' }

export function Parcours({ etapes, couleur, onBasculer, occupe }) {
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
      {etapes.map((e, i) => {
        const plein = e.etat === 'fait'
        const pct = e.total ? Math.round((e.faites / e.total) * 100) : 0
        return (
          <li key={e.nom} className={`relative min-w-0 overflow-hidden rounded-2xl border p-3 ${e.etat === 'vide' ? 'border-dashed border-gray-300 bg-white/25 backdrop-blur-sm dark:border-white/15' : 'tb-verre-fin'}`}
            style={plein ? { background: `${couleur}14`, borderColor: `${couleur}55` } : undefined}>
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: e.etat === 'vide' ? 'transparent' : `${couleur}26` }}>
              <span className="block h-full" style={{ width: `${pct}%`, background: couleur }} />
            </span>
            <div className="flex items-start gap-2">
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black"
                style={plein ? { background: couleur, color: '#fff' } : e.etat === 'encours' ? { boxShadow: `inset 0 0 0 2px ${couleur}`, color: couleur } : { background: '#f1f5f9', color: '#64748b' }}>
                {plein ? '✓' : i + 1}
              </span>
              <span className="line-clamp-2 min-w-0 flex-1 break-words text-xs font-bold leading-snug text-gray-800 dark:text-gray-100" title={e.nom}>{e.nom}</span>
            </div>
            <p className="mt-1.5 text-[11px] text-gray-500">
              {e.total ? `${e.faites}/${e.total} tâche${e.total > 1 ? 's' : ''} · ` : ''}<span style={e.etat === 'encours' || plein ? { color: couleur, fontWeight: 700 } : undefined}>{ETAT_ETAPE[e.etat]}</span>
            </p>
            {onBasculer && (plein ? e.marquee : true) && (
              <button type="button" onClick={() => onBasculer(e.nom)} disabled={occupe}
                className="mt-2 min-h-[32px] rounded-full px-2.5 text-[11px] font-bold disabled:opacity-50"
                style={e.marquee ? { background: '#f1f5f9', color: '#475569' } : { background: couleur, color: '#fff' }}>
                {e.marquee ? 'Rouvrir' : 'Marquer terminée'}
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}
