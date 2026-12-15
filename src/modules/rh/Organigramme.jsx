// RH : Organigramme interactif (Structure RH). Vue hiérarchique par département.
// Une carte en verre par département, à sa couleur et son logo : le responsable d'abord, puis les membres.
import { useMemo, useState } from 'react'
import { Users, UserCheck, ChevronDown, Building2 } from 'lucide-react'
import Card from '../../shared/ui/Card'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { useCollection } from '../../hooks/useFirestore'
import { avatarGradient } from '../../utils/color'
import { COL } from './store/rhStore'
import { PageHeader } from './rhui'
import { visuelDepartement, LogoDepartement } from './departementsVisuel'

const MEMBRES_VISIBLES = 5
const norme = (t) => String(t || '').trim().toLowerCase()

function Membre({ e, responsable, couleur }) {
  const nom = e.nom || 'Sans nom'
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-sm" style={{ background: avatarGradient(nom) }} aria-hidden="true">
        {nom.trim().charAt(0).toUpperCase() || '?'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-gray-800 dark:text-gray-100">{nom}</p>
        <p className="truncate text-xs text-gray-500">{e.poste || 'Poste non défini'}</p>
      </div>
      {responsable && (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white" style={{ background: couleur }}>
          <UserCheck size={11} aria-hidden="true" /> Responsable
        </span>
      )}
      {!responsable && e.statut === 'essai' && (
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-700">Essai</span>
      )}
    </li>
  )
}

function CarteDepartement({ d, rang, tout }) {
  const [deplie, setDeplie] = useState(false)
  const { couleur } = d.visuel
  const visibles = deplie || tout ? d.membres : d.membres.slice(0, MEMBRES_VISIBLES)
  const reste = d.membres.length - MEMBRES_VISIBLES
  return (
    <section className="ed-entree relative overflow-hidden rounded-[1.6rem] border border-white/80 p-4 shadow-[0_14px_30px_-20px_rgba(26,26,26,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl"
      style={{ background: `linear-gradient(140deg, ${couleur}22 0%, rgba(255,255,255,0.78) 55%)`, animationDelay: `${Math.min(rang, 8) * 45}ms` }}
      aria-label={d.nom}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/45 to-transparent" />
      <div className="relative flex items-center gap-3">
        <LogoDepartement visuel={d.visuel} taille={44} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-extrabold text-gray-800" title={d.nom}>{d.nom}</h3>
          <p className="text-xs font-semibold text-gray-500">{d.membres.length} collaborateur{d.membres.length > 1 ? 's' : ''}</p>
        </div>
      </div>
      {d.responsable && !d.membres.some((e) => norme(e.nom) === norme(d.responsable)) && (
        <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-white" style={{ background: couleur }}>
          <UserCheck size={13} aria-hidden="true" /> Responsable : {d.responsable}
        </p>
      )}
      <ul className="relative mt-3 divide-y divide-white/70 border-t border-white/70">
        {d.membres.length === 0 && <li className="py-3 text-sm text-gray-400">Aucun membre affecté.</li>}
        {visibles.map((e) => <Membre key={e.id} e={e} responsable={norme(e.nom) === norme(d.responsable)} couleur={couleur} />)}
      </ul>
      {!tout && reste > 0 && (
        <button type="button" onClick={() => setDeplie((v) => !v)} aria-expanded={deplie}
          className="relative mt-1 inline-flex min-h-[40px] items-center gap-1 text-xs font-extrabold hover:underline focus-visible:outline-none focus-visible:ring-2" style={{ color: couleur, '--tw-ring-color': couleur }}>
          {deplie ? 'Réduire' : `Voir les ${reste} autres`} <ChevronDown size={14} className={`transition-transform ${deplie ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      )}
    </section>
  )
}

export default function Organigramme() {
  const { data: employes } = useCollection(COL.employes)
  const { data: departements } = useCollection(COL.departements)
  const [recherche, setRecherche] = useState('')

  const depts = useMemo(() => {
    const enPoste = employes.filter((e) => (e.statut || 'actif') !== 'sorti')
    const noms = [...new Set([...departements.filter((d) => !d.masque).map((d) => d.nom), ...enPoste.map((e) => e.departement).filter(Boolean)])]
    return noms.map((nom) => {
      const dep = departements.find((d) => d.nom === nom)
      const responsable = dep?.responsable
      // Le responsable passe en tête, les autres par ordre alphabétique.
      const membres = enPoste.filter((e) => e.departement === nom)
        .sort((a, b) => (norme(b.nom) === norme(responsable)) - (norme(a.nom) === norme(responsable)) || String(a.nom).localeCompare(String(b.nom), 'fr'))
      return { nom, responsable, membres, visuel: visuelDepartement(dep || { nom }) }
    }).filter((d) => d.membres.length > 0 || d.responsable)
  }, [employes, departements])

  const recherchees = useMemo(() => {
    if (!recherche.trim()) return depts
    return depts.map((d) => ({ ...d, membres: d.membres.filter((e) => correspond(recherche, e.nom, e.poste)) }))
      .filter((d) => d.membres.length > 0 || correspond(recherche, d.nom))
  }, [depts, recherche])

  const totalMembres = depts.reduce((s, d) => s + d.membres.length, 0)

  return (
    <div className="space-y-5">
      <PageHeader icon={Users} sousModule="Structure RH" titre="Organigramme Interactif"
        sousTitre="Hiérarchie de l'organisation, département par département." />

      {depts.length === 0
        ? <Card><p className="py-8 text-center text-sm text-gray-400">Ajoutez des employés et des départements pour visualiser l'organigramme.</p></Card>
        : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[220px] flex-1 sm:max-w-sm">
                <ChampRecherche value={recherche} onChange={setRecherche} placeholder="Rechercher un employé ou un poste…" />
              </div>
              <p className="inline-flex w-full items-center gap-1.5 text-xs font-bold text-gray-500 sm:w-auto">
                <Building2 size={14} aria-hidden="true" /> {depts.length} département{depts.length > 1 ? 's' : ''} · {totalMembres} collaborateur{totalMembres > 1 ? 's' : ''}
              </p>
            </div>
            {recherchees.length === 0
              ? <Card><p className="py-8 text-center text-sm text-gray-400">Aucun résultat pour cette recherche.</p></Card>
              : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {recherchees.map((d, i) => <CarteDepartement key={d.nom} d={d} rang={i} tout={!!recherche.trim()} />)}
                </div>
              )}
          </>
        )}
    </div>
  )
}
