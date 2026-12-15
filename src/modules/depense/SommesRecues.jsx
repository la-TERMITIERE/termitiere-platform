// E-DÉPENSES : suivi des sommes remises au personnel. Chaque bénéficiaire confirme avoir reçu sa somme (bandeau « J'ai reçu » de l'accueil) ;
// ici, la finance voit qui a confirmé, relance les autres par notification push, et (Info seul) valide d'un coup les dépenses restées en attente.
// Il n'y a plus de circuit de validation : une dépense est décaissée dès qu'elle est enregistrée.
import { useMemo, useState } from 'react'
import { BadgeCheck, BellRing, CalendarDays, CheckCircle2, Clock, HandCoins, Tag, UserRound } from 'lucide-react'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import BandeauVolet, { OngletsBande } from '../../shared/ui/BandeauVolet'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { depenseRoleEffectif, isFullAccessRole, isReadOnlyRole } from '../../core/roles'
import { updateItem } from '../../core/db'
import { audit } from '../../core/audit'
import { notify } from '../../core/notify'
import { toast } from '../../core/notifications'
import { formatDateShort, formatMoney } from '../../utils/formatters'
import { glassModalProps } from '../../utils/color'
import { SECTEURS } from './data'
import { notifierBeneficiaire } from './notifications'

const COULEUR = '#B45309' // couleur d'E-DÉPENSES
const VERT = '#16a34a'
const UNE_HEURE = 60 * 60 * 1000

const libelleSecteur = (d) => SECTEURS.find((s) => s.id === d.secteurId)?.label || d.secteurId || '-'
const attendue = (d) => d.statut === 'en_attente' || d.statut === 'approuvee'
const jour = (ts) => formatDateShort(new Date(ts).toISOString().slice(0, 10))

// Regroupe des dépenses par personne (clé = uid) pour n'envoyer qu'une notification par personne.
const parPersonne = (liste, cle) => liste.reduce((m, d) => {
  const uid = cle(d)
  if (uid) m.set(uid, [...(m.get(uid) || []), d])
  return m
}, new Map())

export default function SommesRecues() {
  const { user, role: roleReel } = useAuth()
  const role = depenseRoleEffectif(roleReel)
  const { data: depenses } = useCollection('depense_depenses')
  const voitTout = isFullAccessRole(role)
  const peutRelancer = voitTout && !isReadOnlyRole(roleReel)
  const peutToutValider = roleReel === 'info'

  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState('confirmer')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState(false)

  // Les sommes décaissées à une personne qui a un compte : celles qui ont besoin d'une confirmation de réception.
  const sommes = useMemo(() => depenses
    .filter((d) => d.statut === 'decaissee' && d.beneficiaireUid && (voitTout || d.beneficiaireUid === user?.uid))
    .sort((a, b) => (Number(!!a.recuConfirme) - Number(!!b.recuConfirme)) || ((b.createdAt || 0) - (a.createdAt || 0))), [depenses, voitTout, user])
  const aConfirmer = sommes.filter((d) => !d.recuConfirme)
  const confirmees = sommes.filter((d) => d.recuConfirme)
  const visibles = useMemo(() => (filtre === 'confirmer' ? aConfirmer : filtre === 'confirmees' ? confirmees : sommes)
    .filter((d) => correspond(recherche, d.beneficiaireNom, d.description, d.categorie, d.enregistrePar)), [filtre, aConfirmer, confirmees, sommes, recherche])

  // Anciennes dépenses restées en attente de validation (avant la suppression du circuit).
  const enAttente = useMemo(() => depenses.filter(attendue), [depenses])
  const totalAttente = enAttente.reduce((t, d) => t + (Number(d.montant) || 0), 0)

  const filtres = [
    { id: 'confirmer', label: `À confirmer (${aConfirmer.length})` },
    { id: 'confirmees', label: `Confirmées (${confirmees.length})` },
    { id: 'toutes', label: 'Toutes' }
  ]

  // Rappel push : une seule notification par personne, qui reprend toutes ses sommes à confirmer.
  async function relancer(liste) {
    const groupes = parPersonne(liste, (d) => d.beneficiaireUid)
    if (!groupes.size) return
    setBusy(true)
    try {
      for (const [uid, lignes] of groupes) {
        const total = lignes.reduce((t, d) => t + (Number(d.montant) || 0), 0)
        await notify({
          type: 'info', title: '💸 Rappel : confirmez votre réception',
          body: lignes.length > 1
            ? `${lignes.length} sommes décaissées pour vous (${formatMoney(total)}) : merci de confirmer que vous les avez bien reçues.`
            : `${formatMoney(total)} (${libelleSecteur(lignes[0])}) : merci de confirmer que vous avez bien reçu cette somme.`,
          module: 'depense', forUsers: [uid], link: '/'
        })
        const maintenant = Date.now()
        for (const d of lignes) await updateItem('depense_depenses', d.id, { derniereRelance: maintenant })
      }
      toast.success(`Rappel envoyé à ${groupes.size} personne(s) ✓`)
    } catch (e) {
      toast.error('Rappel impossible : ' + e.message)
    } finally { setBusy(false) }
  }

  // Valide d'un coup toutes les dépenses en attente : elles sont décaissées et comptent dans le budget.
  async function toutValider() {
    const aValider = [...enAttente]
    if (!aValider.length) return setConfirmation(false)
    const nom = user?.nom || '-'
    const maintenant = Date.now()
    let faites = 0
    setBusy(true)
    try {
      for (const d of aValider) {
        await updateItem('depense_depenses', d.id, { statut: 'decaissee', demande: true, valideePar: nom, valideeLe: maintenant, validationCommentaire: 'Validation en bloc', certifieePar: nom, certifieeLe: maintenant })
        faites += 1
      }
      await audit('depense', 'DEMANDE_VALIDEE', `${faites} dépense(s) en attente validées en bloc : ${formatMoney(totalAttente)}`)
      // Chaque bénéficiaire avec un compte reçoit sa notification de paiement ; chaque demandeur est prévenu une seule fois.
      for (const d of aValider) await notifierBeneficiaire(d, libelleSecteur(d)).catch(() => {})
      for (const [uid, lignes] of parPersonne(aValider, (d) => (d.enregistreParUid && d.enregistreParUid !== user?.uid ? d.enregistreParUid : null))) {
        await notify({ type: 'success', title: '✅ Demande validée', body: `${lignes.length} de vos demandes de décaissement ont été validées par ${nom}.`, module: 'depense', forUsers: [uid], link: '/depense/liste' }).catch(() => {})
      }
      toast.success(`${faites} dépense(s) validée(s) ✓`)
    } catch (e) {
      toast.error(`Arrêt après ${faites} sur ${aValider.length} : ${e.message}`)
    } finally { setBusy(false); setConfirmation(false) }
  }

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={COULEUR} icone={HandCoins} titre="Sommes reçues"
        sous="Les sommes remises au personnel : qui a confirmé l'avoir reçue, et qui doit encore le faire.">
        <ChampRecherche variant="glass" className="!w-60" value={recherche} onChange={setRecherche} placeholder="Rechercher une personne, un libellé…" />
        <OngletsBande options={filtres} valeur={filtre} onChange={setFiltre} />
      </BandeauVolet>

      {/* Anciennes dépenses en attente : Info les valide toutes d'un clic. */}
      {peutToutValider && enAttente.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-amber-200 bg-amber-50/80 p-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: COULEUR }}><Clock size={18} /></span>
          <p className="min-w-0 flex-1 text-sm text-amber-900">
            <b>{enAttente.length} dépense(s) en attente de validation</b> ({formatMoney(totalAttente)}). Il n'y a plus de validation : vous pouvez toutes les valider d'un coup.
          </p>
          <Button onClick={() => setConfirmation(true)} disabled={busy} style={{ backgroundColor: COULEUR }}><BadgeCheck size={16} /> Tout valider</Button>
        </div>
      )}

      {peutRelancer && filtre !== 'confirmees' && aConfirmer.length > 0 && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => relancer(aConfirmer)} loading={busy}><BellRing size={15} /> Relancer tous ceux qui n'ont pas confirmé</Button>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-white/70 bg-white/70 py-10 text-gray-400">
          <HandCoins size={28} />
          <p className="text-sm">{filtre === 'confirmer' ? 'Aucune somme en attente de confirmation.' : 'Rien à afficher ici.'}</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibles.map((d) => {
            const recu = !!d.recuConfirme
            const recemmentRelance = d.derniereRelance && Date.now() - d.derniereRelance < UNE_HEURE
            return (
              <div key={d.id} className="rounded-3xl border border-l-[5px] border-white/70 bg-white/70 p-4 shadow-sm backdrop-blur-xl" style={{ borderLeftColor: recu ? VERT : COULEUR }}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-gray-800"><UserRound size={13} className="shrink-0 text-gray-400" /> {d.beneficiaireNom || '-'}</p>
                    <p className="mt-0.5 line-clamp-2 break-words text-xs text-gray-600">{d.description || d.categorie || 'Paiement'}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
                      <span className="inline-flex items-center gap-1"><Tag size={10} /> {libelleSecteur(d)}</span>
                      <span className="inline-flex items-center gap-1"><CalendarDays size={10} /> {formatDateShort(d.date)}</span>
                    </p>
                  </div>
                  <p className="shrink-0 text-right text-lg font-black leading-tight text-gray-900">{Math.round(Number(d.montant) || 0).toLocaleString('fr-FR')}<span className="block text-[10px] font-bold text-gray-400">FCFA</span></p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
                  {recu ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: VERT }}><CheckCircle2 size={14} /> Reçu confirmé{d.recuConfirmeLe ? ` le ${jour(d.recuConfirmeLe)}` : ''}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: COULEUR }}><Clock size={14} /> À confirmer{d.derniereRelance ? ` · relancé le ${jour(d.derniereRelance)}` : ''}</span>
                  )}
                  {!recu && peutRelancer && (
                    <Button size="sm" variant="outline" disabled={busy || recemmentRelance} onClick={() => relancer([d])} title={recemmentRelance ? "Déjà relancé il y a moins d'une heure" : 'Envoyer un rappel push'}>
                      <BellRing size={13} /> Relancer
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal open={confirmation} onClose={() => setConfirmation(false)} size="sm" {...glassModalProps(COULEUR)} title="Tout valider"
        footer={<><Button variant="ghost" onClick={() => setConfirmation(false)}>Annuler</Button><Button onClick={toutValider} loading={busy} style={{ backgroundColor: COULEUR }}><BadgeCheck size={16} /> Valider {enAttente.length}</Button></>}>
        <p className="text-sm text-gray-700">
          <strong>{enAttente.length} dépense(s)</strong> en attente, pour <strong>{formatMoney(totalAttente)}</strong>, vont être décaissées : elles comptent dans le budget.
          Chaque bénéficiaire qui a un compte reçoit sa notification « Paiement décaissé ». Cette action ne se défait pas en un clic.
        </p>
      </Modal>
    </div>
  )
}
