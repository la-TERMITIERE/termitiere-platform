// Onglet « Promotions » des Paramètres de MAXI LOGISTIQUE, MAXI-GYM et E-BRIQUETERIE : créer, modifier, suspendre ou supprimer
// des réductions de prix sur une période. Réservé aux rôles à accès complet (les agents ne voient pas cet onglet).
// `cibles` décrit ce qu'on peut viser dans le secteur : [{ groupe: 'Catégories', options: [{ cle: 'cat:simple', label: 'Simple' }] }].
import { useMemo, useState } from 'react'
import { BadgePercent, Plus, Pencil, Trash2, Pause, Play, CalendarClock, Check, Tag, Settings } from 'lucide-react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import PillTabs from '../ui/PillTabs'
import { CHAMP_VERRE } from '../ui/ParamsVerre'
import { glassModalProps } from '../../utils/color'
import { useAuth } from '../../hooks/useAuth'
import { isFullAccessRole } from '../../core/roles'
import { addItem, updateItem, removeItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { formatMoney, formatDateShort, todayStr } from '../../utils/formatters'
import { usePromotions } from './PromotionsUI'
import { COLLECTION_PROMOTIONS, TYPES_REDUCTION, statutPromotion, libelleReduction, prixApres, validerPromotion, lirePrixCibles } from './promotions'

const STATUTS = {
  en_cours: { label: 'En cours', classe: 'bg-emerald-50 text-emerald-700', ordre: 0 },
  a_venir: { label: 'À venir', classe: 'bg-sky-50 text-sky-700', ordre: 1 },
  suspendue: { label: 'Suspendue', classe: 'bg-amber-50 text-amber-700', ordre: 2 },
  terminee: { label: 'Terminée', classe: 'bg-gray-100 text-gray-500', ordre: 3 }
}
const joursPlus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().split('T')[0] }
// Bouton principal : dégradé de la couleur du secteur, reflet en haut et ombre teintée.
const styleBouton = (c) => ({ background: `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 78%, #000))`, boxShadow: `0 14px 24px -14px ${c}, inset 0 1px 0 rgba(255,255,255,0.45)` })

// Puce de choix (type de réduction, cible) : verre blanc au repos, dégradé coloré avec coche une fois choisie.
function Puce({ actif, couleur, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif}
      className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all duration-200 active:scale-95 ${actif ? 'border-white/60 text-white' : 'border-white/80 bg-white/70 text-gray-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] hover:-translate-y-0.5 hover:bg-white'}`}
      style={actif ? { background: `linear-gradient(135deg, ${couleur}, color-mix(in srgb, ${couleur} 80%, #fff))`, boxShadow: `0 10px 18px -10px ${couleur}, inset 0 1px 0 rgba(255,255,255,0.5)` } : undefined}>
      {actif && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />}
      {actif && <Check size={12} strokeWidth={3.5} className="relative" aria-hidden="true" />}
      <span className="relative">{children}</span>
    </button>
  )
}

const vide = () => ({ id: null, portee: 'tous', nom: '', type: 'pourcentage', valeur: '', tout: false, cibles: [], prixTexte: '', debut: todayStr(), fin: joursPlus(7), actif: true })

export default function PromotionsParams({ secteur, couleur = '#16a34a', cibles = [], portees = [] }) {
  const { role, user } = useAuth()
  const peutEcrire = isFullAccessRole(role)
  const { toutes } = usePromotions(secteur)
  const [modal, setModal] = useState(null)
  const [enregistrement, setEnregistrement] = useState(false)
  const libelles = useMemo(() => Object.fromEntries(cibles.flatMap((g) => g.options.map((o) => [o.cle, o.label]))), [cibles])
  const liste = useMemo(() => [...toutes].sort((a, b) => STATUTS[statutPromotion(a)].ordre - STATUTS[statutPromotion(b)].ordre || String(b.debut || '').localeCompare(String(a.debut || ''))), [toutes])

  const resumeCibles = (p) => {
    if (p.tout) return ['Toute la gamme']
    return [...(p.cibles || []).map((c) => libelles[c] || c.replace(/^(cat|art):/, '')), ...(p.prixCibles || []).map((x) => `Prix ${formatMoney(x)}`)]
  }
  const ouvrir = (p) => setModal(p ? { ...vide(), ...p, prixTexte: (p.prixCibles || []).join(', ') } : vide())
  const maj = (k, v) => setModal((m) => ({ ...m, [k]: v }))
  const basculerCible = (cle) => setModal((m) => ({ ...m, cibles: m.cibles.includes(cle) ? m.cibles.filter((c) => c !== cle) : [...m.cibles, cle] }))

  async function enregistrer() {
    if (!peutEcrire || enregistrement) return
    const prixCibles = lirePrixCibles(modal.prixTexte)
    const donnees = { secteur, ...(portees.length ? { portee: modal.portee || 'tous' } : {}), nom: modal.nom.trim(), type: modal.type, valeur: Number(modal.valeur), tout: !!modal.tout, cibles: modal.tout ? [] : modal.cibles, prixCibles: modal.tout ? [] : prixCibles, debut: modal.debut, fin: modal.fin, actif: modal.actif !== false }
    const erreur = validerPromotion(donnees)
    if (erreur) return toast.error(erreur)
    setEnregistrement(true)
    try {
      if (modal.id) await updateItem(COLLECTION_PROMOTIONS, modal.id, donnees)
      else await addItem(COLLECTION_PROMOTIONS, { ...donnees, creePar: user?.nom || user?.login || '' })
      await audit(secteur, modal.id ? 'PROMO_MODIFIEE' : 'PROMO_CREEE', `${donnees.nom} : ${libelleReduction(donnees)} du ${donnees.debut} au ${donnees.fin}`)
      toast.success(modal.id ? 'Promotion modifiée ✓' : 'Promotion créée ✓')
      setModal(null)
    } catch (err) {
      console.error('Enregistrement de la promotion impossible', err)
      toast.error(err?.message || 'Enregistrement impossible : réessayez')
    } finally { setEnregistrement(false) }
  }
  async function basculer(p) {
    try { await updateItem(COLLECTION_PROMOTIONS, p.id, { actif: p.actif === false }); toast.success(p.actif === false ? 'Promotion reprise' : 'Promotion suspendue') } catch (err) { toast.error(err?.message || 'Action impossible') }
  }
  async function supprimer(p) {
    try {
      await removeItem(COLLECTION_PROMOTIONS, p.id)
      await audit(secteur, 'PROMO_SUPPRIMEE', p.nom)
      toast.success('Promotion supprimée')
    } catch (err) {
      if (err?.name === 'SuppressionAnnulee' || err?.code === 'SUPPRESSION_ANNULEE') return
      toast.error(err?.message || 'Suppression impossible')
    }
  }

  if (!peutEcrire) return <p className="rounded-2xl border border-white/70 bg-white/60 px-4 py-6 text-center text-sm font-semibold text-gray-500 backdrop-blur-md">Les promotions sont réservées à l'administration.</p>

  const exemple = modal ? (lirePrixCibles(modal.prixTexte)[0] || 1000) : 1000
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_8px_16px_-8px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.5)]" style={{ background: couleur }} aria-hidden="true"><BadgePercent size={22} /></span>
        <div className="min-w-0 flex-1 basis-48 leading-tight">
          <h2 className="text-base font-extrabold text-gray-900">Promotions</h2>
          <p className="text-xs text-gray-500">Une réduction sur une période : une bannière s'affiche sur le tableau de bord, et le prix réduit s'applique tout seul.</p>
        </div>
        <Button onClick={() => ouvrir(null)} className="transition-all hover:-translate-y-0.5 active:scale-95" style={styleBouton(couleur)}><Plus size={16} /> Nouvelle promotion</Button>
      </div>

      {liste.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-white/80 bg-white/60 px-6 py-10 text-center backdrop-blur-xl">
          <BadgePercent size={30} style={{ color: couleur }} aria-hidden="true" />
          <p className="text-base font-bold text-gray-800">Aucune promotion pour le moment</p>
          <p className="max-w-sm text-sm text-gray-500">Créez une promotion : choisissez la réduction, les prix ou catégories concernés et la période.</p>
        </div>
      )}

      <ul className="grid gap-3 lg:grid-cols-2">
        {liste.map((p) => {
          const st = STATUTS[statutPromotion(p)]
          return (
            <li key={p.id} className="relative overflow-hidden rounded-[1.5rem] border border-white/70 bg-gradient-to-br from-white/80 to-white/50 p-4 shadow-[0_14px_30px_-22px_rgba(26,26,26,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-gray-900">{p.nom}</span>
                <span className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white" style={{ background: couleur }}>{libelleReduction(p)}</span>
                {portees.length > 0 && p.portee && p.portee !== 'tous' && <span className="rounded-full border border-white/80 bg-white/70 px-2.5 py-0.5 text-[11px] font-extrabold text-gray-600">{portees.find((x) => x.id === p.portee)?.court || p.portee}</span>}
                <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${st.classe}`}>{st.label}</span>
              </div>
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-gray-500"><CalendarClock size={13} aria-hidden="true" /> du {formatDateShort(p.debut)} au {formatDateShort(p.fin)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {resumeCibles(p).map((c) => <span key={c} className="inline-flex items-center gap-1 rounded-full border border-white/70 bg-white/60 px-2.5 py-0.5 text-[11px] font-bold text-gray-600"><Tag size={11} aria-hidden="true" />{c}</span>)}
              </div>
              <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-gray-200/60 pt-3">
                <button type="button" onClick={() => basculer(p)} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all hover:-translate-y-0.5 active:scale-95 ${p.actif === false ? 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700 hover:bg-emerald-50' : 'border-amber-200/80 bg-amber-50/80 text-amber-700 hover:bg-amber-50'}`}>
                  {p.actif === false ? <><Play size={13} /> Reprendre</> : <><Pause size={13} /> Suspendre</>}
                </button>
                <button type="button" onClick={() => ouvrir(p)} aria-label={`Modifier ${p.nom}`} title="Modifier" className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/80 bg-white/70 text-gray-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 active:scale-90"><Pencil size={14} /></button>
                <button type="button" onClick={() => supprimer(p)} aria-label={`Supprimer ${p.nom}`} title="Supprimer" className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/80 bg-white/70 text-red-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-all hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-90"><Trash2 size={14} /></button>
              </div>
            </li>
          )
        })}
      </ul>

      {modal && (
        <Modal open onClose={enregistrement ? () => {} : () => setModal(null)} size="lg" title={modal.id ? 'Modifier la promotion' : 'Nouvelle promotion'} {...glassModalProps(couleur)}
          footer={<>
            <Button variant="ghost" onClick={() => setModal(null)} disabled={enregistrement}>Annuler</Button>
            <Button onClick={enregistrer} disabled={enregistrement} className="transition-all active:scale-95" style={styleBouton(couleur)}><Check size={16} /> Enregistrer</Button>
          </>}>
          <div className="space-y-4">
            <label className="block text-sm font-bold text-gray-700">Nom de la promotion
              <input value={modal.nom} onChange={(e) => maj('nom', e.target.value)} placeholder="Ex. Fêtes de fin d'année" className={`${CHAMP_VERRE} mt-1 w-full`} autoFocus />
            </label>

            <div>
              <p className="text-sm font-bold text-gray-700">Réduction</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {Object.entries(TYPES_REDUCTION).map(([id, t]) => (
                  <Puce key={id} actif={modal.type === id} couleur={couleur} onClick={() => maj('type', id)}>{t.label}</Puce>
                ))}
                <span className="relative">
                  <input type="number" min="0" max={modal.type === 'pourcentage' ? 100 : undefined} value={modal.valeur} onChange={(e) => maj('valeur', e.target.value)} aria-label="Valeur de la réduction" className={`${CHAMP_VERRE} w-28 pr-12`} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">{TYPES_REDUCTION[modal.type].unite}</span>
                </span>
              </div>
              {Number(modal.valeur) > 0 && <p className="mt-1.5 text-xs text-gray-500">Exemple : un prix de {formatMoney(exemple)} passe à <strong className="text-emerald-700">{formatMoney(prixApres(modal, exemple))}</strong>.</p>}
            </div>

            {portees.length > 0 && (
              <div>
                <p className="text-sm font-bold text-gray-700">S'applique à</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {portees.map((x) => <Puce key={x.id} actif={(modal.portee || 'tous') === x.id} couleur={couleur} onClick={() => maj('portee', x.id)}>{x.label}</Puce>)}
                </div>
              </div>
            )}

            <div>
              <p className="text-sm font-bold text-gray-700">Ce qui est concerné</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Puce actif={!!modal.tout} couleur={couleur} onClick={() => maj('tout', !modal.tout)}>Toute la gamme</Puce>
              </div>
              {!modal.tout && (<>
                {cibles.map((g) => (
                  <div key={g.groupe} className="mt-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-gray-400">{g.groupe}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {g.options.map((o) => {
                        const choisi = modal.cibles.includes(o.cle)
                        return (
                          <Puce key={o.cle} actif={choisi} couleur={couleur} onClick={() => basculerCible(o.cle)}>{o.label}</Puce>
                        )
                      })}
                    </div>
                  </div>
                ))}
                <label className="mt-3 block text-sm font-bold text-gray-700">Prix précis concernés (facultatif)
                  <input value={modal.prixTexte} onChange={(e) => maj('prixTexte', e.target.value)} placeholder="Ex. 1000, 1500" className={`${CHAMP_VERRE} mt-1 w-full`} inputMode="numeric" />
                  <span className="mt-1 block text-xs font-normal text-gray-500">Tout article vendu à l'un de ces prix bénéficie de la réduction.</span>
                </label>
              </>)}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold text-gray-700">Début
                <input type="date" value={modal.debut} onChange={(e) => maj('debut', e.target.value)} className={`${CHAMP_VERRE} mt-1 w-full`} />
              </label>
              <label className="block text-sm font-bold text-gray-700">Fin (incluse)
                <input type="date" value={modal.fin} min={modal.debut} onChange={(e) => maj('fin', e.target.value)} className={`${CHAMP_VERRE} mt-1 w-full`} />
              </label>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

// Enveloppe des Paramètres d'un secteur : deux onglets, « Réglages » (l'écran existant, passé en enfant) et « Promotions ».
// L'onglet Promotions n'apparaît que pour les rôles à accès complet.
export function ParamsAvecPromotions({ secteur, couleur, cibles, portees, children }) {
  const { role } = useAuth()
  const [onglet, setOnglet] = useState('reglages')
  if (!isFullAccessRole(role)) return children
  return (
    <div className="space-y-4">
      <PillTabs accent={couleur} taille="sm" active={onglet} onChange={setOnglet}
        tabs={[{ id: 'reglages', label: 'Réglages', icone: Settings }, { id: 'promotions', label: 'Promotions', icone: BadgePercent }]} />
      {onglet === 'promotions' ? <PromotionsParams secteur={secteur} couleur={couleur} cibles={cibles} portees={portees} /> : children}
    </div>
  )
}
