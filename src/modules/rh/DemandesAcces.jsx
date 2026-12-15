// RH : demandes d'accès. Un employé sans compte en demande un depuis la page de connexion ; la RH l'étudie et décide (Info peut aussi décider,
// sans être dans le circuit). Validée, la demande crée un compte au rôle Agent avec E-TACHES ; refusée, une justification est obligatoire.
import { useMemo, useState } from 'react'
import { KeyRound, Phone, Briefcase, Clock3, StickyNote, Check, X, Loader2, ChevronRight, CheckCircle2, XCircle } from 'lucide-react'
import Modal from '../../shared/ui/Modal'
import Button from '../../shared/ui/Button'
import { toast } from '../../core/notifications'
import { deciderDemandeAcces } from '../../core/acces'
import { glassModalProps } from '../../utils/color'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { avatarGradient } from '../../utils/color'
import { PageHeader } from './rhui'
import EtudeDemandeAcces from '../../portal/EtudeDemandeAcces'
import { TuileResume, RangeeResume } from './TuilesResume'

const OMBRE = 'shadow-[0_14px_30px_-20px_rgba(26,26,26,0.45),inset_0_1px_0_rgba(255,255,255,0.95)]'

const dateFr = (t) => (t ? new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

export default function DemandesAcces() {
  const role = useAuth((s) => s.role)
  const { data: demandes } = useCollection('demandes_acces')
  const [etude, setEtude] = useState(null) // { demande, mode }
  const [aValider, setAValider] = useState(null)
  const [occupe, setOccupe] = useState(false)

  async function valider() {
    setOccupe(true)
    const res = await deciderDemandeAcces(aValider.id, 'approuver')
    setOccupe(false)
    if (!res?.ok) return toast.error(res?.error || "L'action a échoué : réessayez.")
    toast.success(`Accès validé : le compte « ${aValider.login} » est créé ✓`)
    setAValider(null)
  }

  const { attente, traitees, nbValidees, nbRefusees } = useMemo(() => {
    const tri = [...demandes].sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0))
    const faites = tri.filter((d) => d.statut !== 'en_attente')
    return { attente: tri.filter((d) => d.statut === 'en_attente'), traitees: faites.slice(0, 30), nbValidees: faites.filter((d) => d.statut === 'approuvee').length, nbRefusees: faites.filter((d) => d.statut !== 'approuvee').length }
  }, [demandes])

  if (role !== 'rh' && role !== 'info') {
    return <p className="mx-auto mt-10 max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm font-bold text-amber-900">Cette page est réservée à la RH.</p>
  }

  return (
    <div className="space-y-5">
      <PageHeader icon={KeyRound} sousModule="Équipe" titre="Demandes d'accès"
        sousTitre="Les employés sans compte demandent un accès depuis la page de connexion. Touchez une demande pour voir ses détails, puis validez ou refusez." />

      <RangeeResume>
        <TuileResume icone={Clock3} couleur="#d97706" valeur={attente.length} libelle="À étudier" />
        <TuileResume icone={CheckCircle2} couleur="#16a34a" valeur={nbValidees} libelle="Validées" />
        <TuileResume icone={XCircle} couleur="#dc2626" valeur={nbRefusees} libelle="Refusées" />
      </RangeeResume>

      <section aria-label="Demandes à étudier" className="space-y-3">
        <h2 className="flex items-center gap-2 px-1 text-sm font-extrabold uppercase tracking-wide text-gray-500"><Clock3 size={15} aria-hidden="true" /> À étudier</h2>
        {attente.length === 0 ? (
          <div className={`ed-entree rounded-[1.6rem] border border-white/80 bg-white/60 p-8 text-center backdrop-blur-2xl ${OMBRE}`}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600" aria-hidden="true"><CheckCircle2 size={28} /></span>
            <p className="mt-3 font-extrabold text-gray-800">Tout est traité</p>
            <p className="text-sm text-gray-500">Aucune demande d'accès en attente.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {attente.map((d, i) => (
              <article key={d.id} role="button" tabIndex={0} onClick={() => setEtude({ demande: d, mode: '' })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEtude({ demande: d, mode: '' }) } }}
                title="Voir les détails de la demande"
                className={`ed-entree relative cursor-pointer overflow-hidden rounded-[1.6rem] border border-white/80 p-4 pl-5 backdrop-blur-2xl transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 ${OMBRE}`}
                style={{ background: 'linear-gradient(140deg, #d9770622 0%, rgba(255,255,255,0.8) 55%)', animationDelay: `${Math.min(i, 8) * 45}ms` }}>
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-amber-500" />
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-black text-white shadow-sm" style={{ background: avatarGradient(d.nom) }} aria-hidden="true">{(d.prenom || d.nom || '?').trim().charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-extrabold text-gray-800">{d.nom}</p>
                    <p className="truncate font-mono text-xs font-semibold text-gray-500">{d.login}</p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden="true" />
                </div>
                <p className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-gray-500">
                  {d.poste && <span className="inline-flex items-center gap-1"><Briefcase size={12} aria-hidden="true" />{d.poste}</span>}
                  {d.telephone && <span className="inline-flex items-center gap-1"><Phone size={12} aria-hidden="true" />{d.telephone}</span>}
                  <span className="inline-flex items-center gap-1"><Clock3 size={12} aria-hidden="true" />{dateFr(d.creeLe)}</span>
                </p>
                {d.note && <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-white/80 bg-white/60 px-3 py-2 text-xs text-gray-600"><StickyNote size={12} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" /><span className="line-clamp-2">{d.note}</span></p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={(e) => { e.stopPropagation(); setEtude({ demande: d, mode: 'refus' }) }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-red-300 bg-white/80 px-3 text-sm font-extrabold text-red-700 transition-all hover:bg-red-50 active:scale-95">
                    <X size={15} aria-hidden="true" />Refuser
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setAValider(d) }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-extrabold text-white shadow-[0_10px_20px_-10px_rgba(22,163,74,0.8),inset_0_1px_0_rgba(255,255,255,0.45)] transition-all hover:-translate-y-0.5 active:scale-95"
                    style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}>
                    <Check size={15} aria-hidden="true" />Valider
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {traitees.length > 0 && (
        <section aria-label="Déjà traitées" className="space-y-3">
          <h2 className="flex flex-wrap items-baseline gap-x-2 px-1 text-sm font-extrabold uppercase tracking-wide text-gray-500"><span className="inline-flex items-center gap-2"><KeyRound size={15} aria-hidden="true" /> Déjà traitées</span><span className="text-xs font-semibold normal-case tracking-normal text-gray-400">les 30 dernières décisions</span></h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {traitees.map((d) => {
              const ok = d.statut === 'approuvee'
              return (
                <li key={d.id} role="button" tabIndex={0} onClick={() => setEtude({ demande: d, mode: '' })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEtude({ demande: d, mode: '' }) } }}
                  title="Voir les détails de la demande"
                  className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/70 px-3.5 py-3 shadow-[0_10px_22px_-16px_rgba(26,26,26,0.4)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: avatarGradient(d.nom) }} aria-hidden="true">{(d.prenom || d.nom || '?').trim().charAt(0).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm"><span className="font-extrabold text-gray-800">{d.nom}</span> <span className="font-mono text-xs text-gray-400">{d.login}</span></p>
                    <p className="truncate text-xs text-gray-500">{d.decidePar ? `par ${d.decidePar} · ` : ''}{dateFr(d.decideLe)}{d.motif ? ` · ${d.motif}` : ''}</p>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                    {ok ? <CheckCircle2 size={13} aria-hidden="true" /> : <XCircle size={13} aria-hidden="true" />}{ok ? 'Validée' : 'Refusée'}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {etude && <EtudeDemandeAcces demande={etude.demande} modeInitial={etude.mode} onClose={() => setEtude(null)} />}

      {aValider && (
        <Modal open onClose={occupe ? () => {} : () => setAValider(null)} size="md" title="Valider l'accès ?" {...glassModalProps('#0284c7')}
          footer={<>
            <Button variant="ghost" onClick={() => setAValider(null)} disabled={occupe}>Annuler</Button>
            <Button onClick={valider} disabled={occupe} style={{ backgroundColor: '#16a34a' }}>
              {occupe ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Valider l'accès
            </Button>
          </>}>
          <p className="text-sm text-gray-700">Le compte <span className="font-mono font-bold">{aValider.login}</span> de <span className="font-bold">{aValider.nom}</span> sera créé avec le mot de passe choisi par la personne : rôle Agent, accès à E-TACHES. Elle pourra se connecter tout de suite.</p>
        </Modal>
      )}
    </div>
  )
}
