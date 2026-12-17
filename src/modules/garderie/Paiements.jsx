import { useMemo, useRef, useState } from 'react'
import { Plus, FileSpreadsheet, Printer, CheckCircle2, CreditCard, AlertTriangle, Wallet, UserPlus, User, Search, FilePen, Trash2 } from 'lucide-react'
import { genererRecuPaiement } from './recuPDF'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import Badge from '../../shared/ui/Badge'
import Modal from '../../shared/ui/Modal'
import PillTabs from '../../shared/ui/PillTabs'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import ChampAutocomplete from '../../shared/forms/ChampAutocomplete'
import ModePaiementBoutons from './ModePaiementBoutons'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { setItem, updateItem, removeItem } from '../../core/db'
import { demanderMotif } from '../../core/motifSuppression'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { notify } from '../../core/notify'
import { todayStr, genId, formatDateShort } from '../../utils/formatters'
import { formatMoney } from '../../utils/formatters'
import { glassModalProps, COULEUR_MODULE, icone3D } from '../../utils/color'
import { TYPES_PAIEMENT, MODES_PAIEMENT, STATUTS_PAIEMENT, MOIS, programmeDuGroupe } from './data'
import { paiementExistant, journalierExistant } from './doublons'
import { tarifSuggere, peutSupprimerGarderie } from './logic'
import { useGarderieStore } from './store/garderieStore'
import { exportRapportExcel } from '../../utils/excelReport'
import { toggleScolariteClass } from './pastilles'

const now = new Date()
// Types de paiement pour lesquels les frais de cuisine (payés à part par les parents) s'appliquent.
const TYPES_AVEC_CUISINE = ['inscription', 'mensuel', 'annuel', 'court_sejour']
// Types pour lesquels la scolarité peut être réglée par tranche ou en totalité
// (même bascule que sur le formulaire d'inscription, cf. Enfants.jsx).
const TYPES_AVEC_TRANCHE = ['mensuel', 'annuel']
const empty = () => ({
  enfantId: '', enfantNom: '',
  type: 'mensuel', mois: now.getMonth() + 1, annee: now.getFullYear(),
  montantDu: '', montantPaye: '', montantCuisine: '', modePaiement: 'espece',
  statut: 'paye', date: todayStr(), notes: ''
})

export default function Paiements() {
  const { user, role } = useAuth()
  const peutSupprimer = peutSupprimerGarderie(user, role)
  // Suppression : un seul bouton au-dessus du tableau, puis on coche les paiements à enlever (null : pas de cases).
  const [coches, setCoches] = useState(null)
  const { data: enfants }   = useCollection('garderie_enfants')
  const { data: paiements }   = useCollection('garderie_paiements')
  const { data: journaliers } = useCollection('garderie_journaliers')
  const params = useGarderieStore((s) => s.params)

  const [onglet, setOnglet]             = useState('inscrits')
  const [modal, setModal]               = useState(null)
  // Bascule tranche/totalité affichée quand `modal.data.type` fait partie de
  // TYPES_AVEC_TRANCHE — champ d'interface uniquement (pas persisté tel quel :
  // il ne fait que piloter comment `montantPaye` est saisi/pré-rempli).
  const [modeScolarite, setModeScolarite] = useState(null)
  const [soldeModal, setSoldeModal]     = useState(null)
  const [soldeSaving, setSoldeSaving]   = useState(false)
  const [filtreEnfant, setFiltreEnfant] = useState('')
  const [rechercheEnfant, setRechercheEnfant] = useState('')
  const [filtreStatut, setFiltreStatut] = useState('')
  const [filtreMois, setFiltreMois]     = useState(now.getMonth() + 1)
  const [filtreAnnee, setFiltreAnnee]   = useState(now.getFullYear())
  const [filtreJoMois, setFiltreJoMois]   = useState(now.getMonth() + 1)
  const [filtreJoAnnee, setFiltreJoAnnee] = useState(now.getFullYear())
  const [joPayModal, setJoPayModal]       = useState(null) // { journalier }
  const [joPaySaving, setJoPaySaving]     = useState(false)

  const deletedEnfantIds = useGarderieStore((s) => s.deletedEnfantIds)
  const GRILLE_TARIFAIRE = useGarderieStore((s) => s.grilleTarifaire)
  const enfantsActifs = useMemo(
    () => enfants.filter((e) => e.statut === 'actif' && !deletedEnfantIds.has(e.id)),
    [enfants, deletedEnfantIds]
  )

  // Enfants qui n'ont PAS encore payé pour le mois/année du modal en cours
  const enfantsSansPaiement = useMemo(() => {
    if (!modal) return enfantsActifs
    const m = Number(modal.data.mois)
    const a = Number(modal.data.annee)
    const prefixe = `${a}-${String(m).padStart(2, '0')}`
    return enfantsActifs.filter((e) => {
      // Exclure l'enfant déjà sélectionné (pour pouvoir modifier son paiement)
      if (!modal.isNew && modal.data.enfantId === e.id) return true
      return !paiements.some(
        (p) => p.enfantId === e.id &&
               p.type !== 'journalier' &&
               p.statut !== 'impaye' &&
               (
                 (Number(p.mois) === m && Number(p.annee) === a) ||
                 ((p.date || '').startsWith(prefixe))
               )
      )
    })
  }, [enfantsActifs, paiements, modal])

  const liste = useMemo(() => {
    let rows = [...paiements]
    if (filtreEnfant) rows = rows.filter((p) => p.enfantId === filtreEnfant)
    if (rechercheEnfant.trim()) {
      const q = rechercheEnfant.toLowerCase()
      rows = rows.filter((p) => (p.enfantNom || '').toLowerCase().includes(q))
    }
    if (filtreStatut) rows = rows.filter((p) => p.statut === filtreStatut)
    if (filtreMois)  rows = rows.filter((p) => Number(p.mois) === Number(filtreMois))
    if (filtreAnnee) rows = rows.filter((p) => Number(p.annee) === Number(filtreAnnee))
    return rows.sort((a, b) => (b.date || '') > (a.date || '') ? 1 : -1)
  }, [paiements, filtreEnfant, rechercheEnfant, filtreStatut, filtreMois, filtreAnnee])

  const totalPaye   = useMemo(() => liste.reduce((s, p) => s + (Number(p.montantPaye) || 0), 0), [liste])
  const totalDu     = useMemo(() => liste.reduce((s, p) => s + (Number(p.montantDu) || 0), 0), [liste])
  const totalReste  = useMemo(() => liste.reduce((s, p) => {
    const r = (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0)
    return s + (r > 0 ? r : 0)
  }, 0), [liste])

  // Programme (garderie / maternelle) de l'enfant d'un paiement — pour le détail
  // par catégorie ouvert depuis les KPI (cf. `detailKpi`).
  function programmeDePaiement(p) {
    const e = enfants.find((x) => x.id === p.enfantId)
    return e ? (e.programme || programmeDuGroupe(e.groupe)) : null
  }

  // KPI cliqué → détail des paiements de la période/filtres en cours, regroupés
  // par catégorie (Garderie / Maternelle), comme sur le Dashboard.
  const [detailKpi, setDetailKpi] = useState(null) // 'paye' | 'du' | 'reste' | null
  const detailParCategorie = useMemo(() => {
    const rows = detailKpi === 'reste'
      ? liste.filter((p) => (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0) > 0)
      : liste
    const groupes = { garderie: [], maternelle: [], autre: [] }
    rows.forEach((p) => {
      const prog = programmeDePaiement(p)
      ;(groupes[prog] || groupes.autre).push(p)
    })
    return groupes
  }, [liste, detailKpi, enfants])

  function montantKpi(rows) {
    if (detailKpi === 'paye')  return rows.reduce((s, p) => s + (Number(p.montantPaye) || 0), 0)
    if (detailKpi === 'du')    return rows.reduce((s, p) => s + (Number(p.montantDu) || 0), 0)
    return rows.reduce((s, p) => s + Math.max(0, (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0)), 0)
  }

  const DETAIL_KPI_TITRE = { paye: '💰 Détail des montants payés', du: '📋 Détail des montants attendus', reste: '⚠️ Détail des restes à payer' }

  function openCreate() {
    setModal({ data: { ...empty(), montantDu: params.tarifMensuel, montantCuisine: params.fraisCuisine || '' }, isNew: true })
    setModeScolarite(null)
  }

  // Verrou immédiat : un deuxième clic pendant l'envoi (connexion lente) ne crée pas un deuxième paiement.
  const envoi = useRef(false)
  const [envoiEnCours, setEnvoiEnCours] = useState(false)

  async function handleSave() {
    if (envoi.current) return
    const d = modal.data
    if (!d.enfantId) return toast.error('Sélectionnez un enfant')
    if (TYPES_AVEC_TRANCHE.includes(d.type) && !modeScolarite) {
      return toast.error('Précisez si le paiement est fait par tranche ou en totalité')
    }
    if (!d.montantDu || !d.montantPaye) return toast.error('Montants requis')
    const avecCuisine = TYPES_AVEC_CUISINE.includes(d.type)
    const montantCuisine = avecCuisine ? (Number(d.montantCuisine) || 0) : 0
    const montantDu = Number(d.montantDu) + montantCuisine
    const statut = Number(d.montantPaye) >= montantDu ? 'paye'
                 : Number(d.montantPaye) > 0 ? 'partiel' : 'impaye'
    const payload = { ...d, statut, montantDu, montantCuisine, montantPaye: Number(d.montantPaye) }
    if (modal.isNew) {
      const deja = paiementExistant(paiements, d)
      if (deja && !confirm(`${d.enfantNom} a déjà un paiement enregistré : ${formatMoney(Number(deja.montantPaye) || 0)} le ${deja.date} (${MOIS[Number(deja.mois) - 1]} ${deja.annee}).${deja.statut === 'partiel' ? ' Pour compléter, utilisez plutôt « Solder ».' : ''}\n\nEnregistrer quand même un deuxième paiement ?`)) return
    }
    envoi.current = true
    setEnvoiEnCours(true)
    try {
    if (modal.isNew) {
      const id = genId()
      await setItem('garderie_paiements', id, { ...payload, id })
      audit('garderie', 'PAIEMENT_CREATE', d.enfantNom, { mois: d.mois, annee: d.annee, montant: d.montantPaye })
      notify({ type: 'info', title: `💰 Paiement reçu : ${d.enfantNom}`, body: `${Number(d.montantPaye).toLocaleString('fr-FR')} FCFA : ${statut === 'paye' ? 'Soldé' : statut === 'partiel' ? 'Partiel' : 'Impayé'}`, module: 'garderie', forRoles: ['ge', 'df','gerante_garderie'], excludeUid: user.uid, link: '/garderie/paiements' })
      toast.success('Paiement enregistré ✓')
    } else {
      const id = modal.id
      await setItem('garderie_paiements', id, { ...payload, id })
      audit('garderie', 'PAIEMENT_EDIT', d.enfantNom)
      toast.success('Paiement mis à jour ✓')
    }
    setModal(null)
    } catch (err) {
      console.error('Paiement garderie non enregistré', err)
      toast.error(err?.message || 'Enregistrement impossible : réessayez')
    } finally {
      envoi.current = false
      setEnvoiEnCours(false)
    }
  }

  function onEnfantChange(id) {
    const e = enfantsActifs.find((x) => x.id === id)
    const tarif = e?.dateNaissance ? tarifSuggere(e.dateNaissance, GRILLE_TARIFAIRE) : null
    setModal((m) => ({
      ...m,
      data: {
        ...m.data,
        enfantId: id,
        enfantNom: e ? `${e.prenom} ${e.nom}` : '',
        montantDu: tarif ? String(tarif.tarif) : m.data.montantDu,
        montantCuisine: m.data.montantCuisine || (TYPES_AVEC_CUISINE.includes(m.data.type) ? String(params.fraisCuisine || '') : '')
      }
    }))
  }

  // Bascule le type de paiement — pré-remplit les frais de cuisine s'ils s'appliquent.
  // Réinitialise la bascule tranche/totalité : elle ne concerne que TYPES_AVEC_TRANCHE.
  function onTypeChange(type) {
    setModal((m) => ({
      ...m,
      data: {
        ...m.data,
        type,
        montantCuisine: m.data.montantCuisine || (TYPES_AVEC_CUISINE.includes(type) ? String(params.fraisCuisine || '') : '')
      }
    }))
    setModeScolarite(null)
  }

  // ── Paiements journaliers depuis garderie_paiements ──
  const listeJournaliers = useMemo(() => {
    const prefix = `${filtreJoAnnee}-${String(filtreJoMois).padStart(2, '0')}`
    return paiements
      .filter((p) => p.type === 'journalier' && (p.date || '').startsWith(prefix))
      .sort((a, b) => (b.date || '') > (a.date || '') ? 1 : -1)
  }, [paiements, filtreJoMois, filtreJoAnnee])

  const totalJo = useMemo(
    () => listeJournaliers.reduce((s, p) => s + (Number(p.montantPaye) || 0), 0),
    [listeJournaliers]
  )

  async function handlePayJournalier() {
    if (joPaySaving || !joPayModal) return
    const d = joPayModal
    if (!d.id && !d.journalierId) return toast.error('Sélectionnez un enfant journalier')
    if (!d.montantPaye || Number(d.montantPaye) <= 0) return toast.error('Montant requis')
    if (!d.date) return toast.error('Date requise')
    if (!d.id && journalierExistant(paiements, d.enfantNom, d.date, d.montantPaye) && !confirm(`${d.enfantNom} a déjà un paiement journalier du même montant à cette date.\n\nEnregistrer quand même un deuxième paiement ?`)) return
    setJoPaySaving(true)
    try {
      const ancien = d.id ? paiements.find((p) => p.id === d.id) : null
      const id = d.id || genId()
      await setItem('garderie_paiements', id, {
        ...(ancien || {}),
        id,
        type: 'journalier',
        enfantNom: (d.enfantNom || '').trim(),
        parentNom: (d.parentNom || '').trim(),
        date: d.date,
        nombreJours: Number(d.nombreJours) || 1,
        montantPaye: Number(d.montantPaye),
        montantDu: Number(d.montantPaye),
        modePaiement: d.modePaiement,
        statut: 'paye',
        notes: ancien?.notes || ''
      })
      if (d.id) {
        audit('garderie', 'JOURNALIER_PAIEMENT_EDIT', d.enfantNom, { ancienMontant: Number(ancien?.montantPaye) || 0, montant: Number(d.montantPaye) })
        toast.success('Paiement mis à jour ✓')
        setJoPayModal(null)
        return
      }
      audit('garderie', 'JOURNALIER_PAIEMENT', d.enfantNom, { montant: Number(d.montantPaye) })
      notify({ type: 'info', title: `💰 Paiement journalier : ${d.enfantNom}`, body: `${Number(d.montantPaye).toLocaleString('fr-FR')} FCFA`, module: 'garderie', forRoles: ['ge', 'df','gerante_garderie'], excludeUid: user.uid, link: '/garderie/paiements' })
      toast.success('Paiement enregistré ✓')
      setJoPayModal(null)
    } finally {
      setJoPaySaving(false)
    }
  }

  const set = (k, v) => setModal((m) => ({ ...m, data: { ...m.data, [k]: v } }))

  // La fenêtre du motif et le journal sont gérés par removeItem ; une annulation n'enregistre rien.
  async function supprimerPaiement(p) {
    await removeItem('garderie_paiements', p.id)
    toast.success('Paiement supprimé ✓')
  }

  const aSupprimer = coches ? liste.filter((p) => coches.has(p.id)) : []
  const toutCoche = liste.length > 0 && aSupprimer.length === liste.length
  const cocher = (id) => setCoches((c) => {
    const suite = new Set(c)
    if (!suite.delete(id)) suite.add(id)
    return suite
  })

  // Un seul motif pour tous les paiements cochés ; chacun reste tracé dans le Journal.
  async function supprimerCoches() {
    if (!aSupprimer.length) return
    const noms = aSupprimer.map((p) => p.enfantNom).filter(Boolean).join(', ')
    const motif = await demanderMotif({ libelle: aSupprimer.length > 1 ? `${aSupprimer.length} paiements : ${noms}` : `Paiement : ${noms}` })
    if (!motif) return
    for (const p of aSupprimer) await removeItem('garderie_paiements', p.id, { motif })
    toast.success(aSupprimer.length > 1 ? `${aSupprimer.length} paiements supprimés ✓` : 'Paiement supprimé ✓')
    setCoches(null)
  }

  async function handleSolde() {
    if (soldeSaving || !soldeModal) return
    const { paiement, montantComplement, modePaiement } = soldeModal
    const complement = Number(montantComplement)
    if (!complement || complement <= 0) return toast.error('Montant du complément requis')
    const reste = (Number(paiement.montantDu) || 0) - (Number(paiement.montantPaye) || 0)
    if (complement > reste) return toast.error(`Le complément ne peut pas dépasser le reste (${formatMoney(reste)} FCFA)`)
    setSoldeSaving(true)
    try {
      const nouveauMontantPaye = Number(paiement.montantPaye) + complement
      const statut = nouveauMontantPaye >= Number(paiement.montantDu) ? 'paye' : 'partiel'
      await setItem('garderie_paiements', paiement.id, {
        ...paiement,
        montantPaye: nouveauMontantPaye,
        modePaiement,
        statut,
        dateSolde: todayStr(),
        id: paiement.id
      })
      audit('garderie', 'PAIEMENT_SOLDE', paiement.enfantNom, { complement, statut })
      notify({ type: 'info', title: `💰 Paiement soldé : ${paiement.enfantNom}`, body: `Complément de ${complement.toLocaleString('fr-FR')} FCFA : ${statut === 'paye' ? 'Soldé ✓' : 'Partiel'}`, module: 'garderie', forRoles: ['ge', 'df','gerante_garderie'], excludeUid: user.uid, link: '/garderie/paiements' })
      toast.success(statut === 'paye' ? 'Paiement soldé ✓' : `Complément enregistré : reste ${formatMoney(reste - complement)} FCFA`)
      setSoldeModal(null)
    } finally {
      setSoldeSaving(false)
    }
  }

  function exportXLSX() {
    const rows = liste.map((p) => ({
      Enfant: p.enfantNom || '—',
      Type: TYPES_PAIEMENT.find((t) => t.id === p.type)?.label || p.type,
      Période: `${MOIS[(p.mois || 1) - 1]} ${p.annee}`,
      'Montant dû': p.montantDu,
      'Dont cuisine': p.montantCuisine || 0,
      'Montant payé': p.montantPaye,
      'Reste à payer': Math.max(0, (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0)),
      Mode: MODES_PAIEMENT.find((m) => m.id === p.modePaiement)?.label || p.modePaiement,
      Statut: STATUTS_PAIEMENT[p.statut]?.label || p.statut,
      Date: formatDateShort(p.date),
      Notes: p.notes || ''
    }))
    exportRapportExcel({ theme: 'garderie',
      filename: `paiements-garderie-${filtreAnnee}-${filtreMois}.xlsx`,
      sections: [{
        id: 'paiements', name: 'Paiements',
        title: 'Suivi des paiements : Garderie',
        subtitle: `${MOIS[(filtreMois || 1) - 1]} ${filtreAnnee} · ${liste.length} enregistrement(s)`,
        columns: [
          { key: 'Enfant', label: 'Enfant', width: 22 },
          { key: 'Type', label: 'Type', width: 20 },
          { key: 'Période', label: 'Période', width: 16 },
          { key: 'Montant dû', label: 'Montant dû (FCFA)', width: 18 },
          { key: 'Dont cuisine', label: 'Dont cuisine (FCFA)', width: 16 },
          { key: 'Montant payé', label: 'Montant payé (FCFA)', width: 18 },
          { key: 'Reste à payer', label: 'Reste à payer (FCFA)', width: 18 },
          { key: 'Mode', label: 'Mode paiement', width: 16 },
          { key: 'Statut', label: 'Statut', width: 12 },
          { key: 'Date', label: 'Date', width: 14 },
          { key: 'Notes', label: 'Notes', width: 30 }
        ],
        rows
      }]
    })
  }

  return (
    <div className="space-y-5">

      <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(232,57,14,0.35),0_8px_20px_-8px_rgba(232,57,14,0.2),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
        style={{ background: 'linear-gradient(135deg, rgba(232,57,14,0.85) 0%, rgba(245,168,0,0.8) 100%)' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: '#E8390E', boxShadow: '0 0 0 3px #ffffff, 0 0 12px 4px #ffffff55', flexShrink: 0
        }}>
          <CreditCard size={28} color="white" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">Paiements</h2>
          <p className="text-sm text-white/80">Suivi des paiements mensuels, annuels et journaliers</p>
        </div>
        {/* Sélecteur Mois/Année directement dans le bandeau (glassmorphism) — reprend
            EXACTEMENT le même filtre que ci-dessous (mois « concerné », pas la date de
            paiement elle-même) pour ne rien changer au comportement, juste son emplacement. */}
        <div className="relative flex w-full flex-wrap items-center gap-1.5 rounded-2xl border border-white/30 bg-white/15 p-1.5 backdrop-blur-sm sm:ml-auto sm:w-auto">
          <select value={onglet === 'journaliers' ? filtreJoMois : filtreMois}
            onChange={(e) => (onglet === 'journaliers' ? setFiltreJoMois : setFiltreMois)(Number(e.target.value))}
            className="rounded-xl border-0 bg-white/20 px-2 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/50 [&>option]:text-gray-800">
            {MOIS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
          <input type="number" value={onglet === 'journaliers' ? filtreJoAnnee : filtreAnnee}
            onChange={(e) => (onglet === 'journaliers' ? setFiltreJoAnnee : setFiltreAnnee)(Number(e.target.value))}
            style={{ colorScheme: 'dark' }}
            className="w-20 rounded-xl border-0 bg-white/20 px-2 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/50" />
        </div>
        <div className="band-filtres">
        <div className="relative min-w-[160px] flex-1 sm:flex-none">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            className="w-full rounded-xl border border-gray-200/80 bg-white/80 py-2 pl-8 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
            placeholder="Rechercher un enfant…"
            value={rechercheEnfant}
            onChange={(e) => setRechercheEnfant(e.target.value)}
          />
        </div>
        <Select value={filtreEnfant} onChange={(e) => setFiltreEnfant(e.target.value)} className="w-auto !bg-white/80">
          <option value="">Tous les enfants</option>
          {enfantsActifs.map((e) => <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>)}
        </Select>
        <Select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)} className="w-auto !bg-white/80">
          <option value="">Tous les statuts</option>
          {Object.entries(STATUTS_PAIEMENT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <div className="ml-auto flex items-center gap-3">
          <Button variant="outline" onClick={exportXLSX} className="btn-glass"><FileSpreadsheet size={16} /> Export</Button>
          <Button onClick={openCreate} className="btn-glass"><Plus size={16} /> Nouveau paiement</Button>
        </div>
        </div>
      </div>

      {/* Onglets — une couleur distincte par volet */}
      <PillTabs active={onglet} onChange={setOnglet} accent={COULEUR_MODULE.garderie} tabs={[
        { id: 'inscrits',    label: '🍼 Enfants inscrits', accent: '#2563eb' },
        { id: 'journaliers', label: '🚪 Journaliers', accent: '#E8390E' }
      ]} />

      {/* ══ ONGLET JOURNALIERS ══ */}
      {onglet === 'journaliers' && (
        <div className="space-y-4">
          {/* Bouton ajouter — le filtre Mois/Année de cet onglet est dans le bandeau ci-dessus. */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="ml-auto flex items-center gap-3">
              <div className="text-right text-sm">
                <p className="font-semibold text-green-600">{formatMoney(totalJo)} encaissés</p>
                <p className="text-xs text-gray-400">{listeJournaliers.length} paiement(s)</p>
              </div>
              <Button onClick={() => setJoPayModal({ journalierId: '', enfantNom: '', parentNom: '', nombreJours: '1', montantPaye: '', modePaiement: 'espece', date: todayStr() })}>
                <Plus size={16} /> Ajouter un paiement
              </Button>
            </div>
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Enfant</th>
                  <th className="px-3 py-2 text-left">Parent</th>
                  <th className="px-3 py-2 text-center">Nb jours</th>
                  <th className="px-3 py-2 text-right">Montant payé</th>
                  <th className="px-3 py-2 text-left">Mode</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {listeJournaliers.length === 0 && (
                  <tr><td colSpan={7} className="py-8 text-center text-sm text-gray-400">
                    Aucun paiement journalier pour {MOIS[filtreJoMois - 1]} {filtreJoAnnee}.
                  </td></tr>
                )}
                {listeJournaliers.map((p) => (
                  <tr key={p.id} className="hover:bg-orange-50 transition-colors">
                    <td className="px-3 py-2 text-xs text-gray-500">{formatDateShort(p.date)}</td>
                    <td className="px-3 py-2 font-semibold">{p.enfantNom || '—'}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{p.parentNom || '—'}</td>
                    <td className="px-3 py-2 text-center">
                      <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-700">
                        {p.nombreJours || 1} jour{Number(p.nombreJours) > 1 ? 's' : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-green-700">
                      {formatMoney(p.montantPaye)}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">
                      {MODES_PAIEMENT.find((m) => m.id === p.modePaiement)?.label || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button title="Modifier le paiement"
                          onClick={() => setJoPayModal({ id: p.id, enfantNom: p.enfantNom || '', parentNom: p.parentNom || '', date: p.date || todayStr(), nombreJours: String(p.nombreJours || 1), montantPaye: String(p.montantPaye ?? ''), modePaiement: p.modePaiement || 'espece' })}
                          className="rounded p-1 text-orange-600 hover:bg-orange-100"><FilePen size={14} /></button>
                        {peutSupprimer && (
                          <button title="Supprimer le paiement" onClick={() => supprimerPaiement(p)}
                            className="rounded p-1 text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              {listeJournaliers.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50">
                    <td colSpan={4} className="px-3 py-2 text-xs font-bold text-gray-600 uppercase">
                      Total {MOIS[filtreJoMois - 1]} {filtreJoAnnee}
                    </td>
                    <td className="px-3 py-2 text-right font-extrabold text-green-700">
                      {formatMoney(totalJo)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </Card>
        </div>
      )}

      {/* ══ ONGLET INSCRITS ══ */}
      {onglet === 'inscrits' && <>

      {/* KPI — bande unique glassmorphism, cliquable pour le détail par catégorie
          (même design que Présences enfants) */}
      <div className="relative overflow-hidden rounded-3xl border border-white/50 bg-white/55 shadow-[0_8px_28px_-10px_rgba(0,0,0,0.15),inset_0_1px_0_0_rgba(255,255,255,0.7)] backdrop-blur-2xl backdrop-saturate-150">
        <div className="flex divide-x divide-gray-200/70">
          {[
            { label: 'Payé', value: formatMoney(totalPaye), icon: CheckCircle2, accent: '#16a34a', onClick: () => setDetailKpi('paye') },
            { label: 'Attendu', value: formatMoney(totalDu), icon: Wallet, accent: '#f59e0b', onClick: () => setDetailKpi('du') },
            { label: 'Restant', value: formatMoney(totalReste), icon: AlertTriangle, accent: '#dc2626', onClick: () => setDetailKpi('reste') }
          ].map((k) => (
            <button key={k.label} type="button" onClick={k.onClick}
              className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-center transition-colors hover:bg-black/5">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={icone3D(k.accent)}>
                <k.icon className="h-3 w-3" />
              </div>
              <p className="w-full truncate text-[8px] font-semibold uppercase tracking-wide text-gray-500" title={k.label}>{k.label}</p>
              <p className="text-[11px] font-extrabold leading-tight text-gray-900">{k.value}</p>
            </button>
          ))}
        </div>
      </div>


      {peutSupprimer && liste.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {coches ? (
            <>
              <span className="mr-auto text-xs font-semibold text-gray-600">Cochez les paiements à supprimer.</span>
              <button type="button" onClick={() => setCoches(null)}
                className="rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100">Annuler</button>
              <button type="button" onClick={supprimerCoches} disabled={!aSupprimer.length}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-red-700 disabled:opacity-40">
                <Trash2 size={14} aria-hidden="true" /> Supprimer ({aSupprimer.length})
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setCoches(new Set())}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-600 shadow-sm hover:bg-red-50">
              <Trash2 size={14} aria-hidden="true" /> Supprimer
            </button>
          )}
        </div>
      )}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wide text-gray-500">
            <tr>
              {coches && (
                <th className="w-10 pl-3 text-left">
                  <input type="checkbox" className="h-5 w-5 accent-red-600" checked={toutCoche} aria-label="Tout cocher"
                    onChange={() => setCoches(new Set(toutCoche ? [] : liste.map((p) => p.id)))} />
                </th>
              )}
              <th className="px-3 py-2.5 text-left">Enfant</th>
              <th className="px-3 py-2.5 text-left">Type</th>
              <th className="px-3 py-2.5 text-left">Période</th>
              <th className="px-3 py-2.5 text-right">Dû</th>
              <th className="px-3 py-2.5 text-right">Payé</th>
              <th className="px-3 py-2.5 text-right">Reste</th>
              <th className="px-3 py-2.5 text-left">Mode</th>
              <th className="px-3 py-2.5 text-left">Statut</th>
              <th className="px-3 py-2.5 text-left">Date</th>
              <th className="px-3 py-2.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {liste.length === 0 && (
              <tr><td colSpan={10} className="py-8 text-center text-sm text-gray-400">Aucun paiement sur la période.</td></tr>
            )}
            {liste.map((p) => {
              const reste = (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0)
              const programme = programmeDePaiement(p)
              return (
              <tr key={p.id} className={`transition-all hover:-translate-y-px hover:bg-orange-50/60 hover:shadow-[0_4px_12px_-4px_rgba(0,0,0,0.1)] ${coches?.has(p.id) ? 'bg-red-50' : ''}`}>
                {coches && (
                  <td className="w-10 pl-3">
                    <input type="checkbox" className="h-5 w-5 accent-red-600" checked={coches.has(p.id)} onChange={() => cocher(p.id)}
                      aria-label={`Cocher le paiement de ${p.enfantNom || 'cet enfant'}`} />
                  </td>
                )}
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-300 to-orange-600 text-xs font-bold text-white shadow-[0_3px_6px_-1px_rgba(234,88,12,0.5),inset_0_1px_1px_0_rgba(255,255,255,0.6),inset_0_-2px_3px_0_rgba(0,0,0,0.15)]">
                      {(p.enfantNom?.[0] || '?').toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{p.enfantNom || '—'}</p>
                      {programme && (
                        <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold ${programme === 'maternelle' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                          {programme === 'maternelle' ? '🎓 Maternelle' : '🍼 Garderie'}
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 text-gray-600">{TYPES_PAIEMENT.find((t) => t.id === p.type)?.label || p.type}</td>
                <td className="px-3 py-3 text-xs text-gray-500">{MOIS[(p.mois || 1) - 1]} {p.annee}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums text-gray-700">{formatMoney(p.montantDu)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums text-green-700">{formatMoney(p.montantPaye)}</td>
                <td className="px-3 py-3 text-right font-bold tabular-nums">
                  {reste > 0
                    ? <span className="text-red-600">{formatMoney(reste)}</span>
                    : <span className="text-green-500">—</span>}
                </td>
                <td className="px-3 py-3 text-xs text-gray-500">{MODES_PAIEMENT.find((m) => m.id === p.modePaiement)?.label || p.modePaiement}</td>
                <td className="px-3 py-3"><Badge tone={STATUTS_PAIEMENT[p.statut]?.tone}>{STATUTS_PAIEMENT[p.statut]?.label}</Badge></td>
                <td className="px-3 py-3 text-xs text-gray-400">{formatDateShort(p.date)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-col items-end gap-1">
                    {p.statut === 'partiel' && reste > 0 && (
                      <button
                        onClick={() => setSoldeModal({ paiement: p, montantComplement: String(reste), modePaiement: p.modePaiement || 'espece' })}
                        className="inline-flex items-center gap-1 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-[0_4px_12px_-3px_rgba(22,163,74,0.6),inset_0_1px_0_0_rgba(255,255,255,0.4)] transition-transform hover:scale-105">
                        <CheckCircle2 size={12} /> Solder
                      </button>
                    )}
                    <div className="flex gap-1">
                      <button onClick={() => {
                        const montantDuHorsCuisine = Number(p.montantDu || 0) - Number(p.montantCuisine || 0)
                        setModal({
                          data: {
                            ...empty(), ...p,
                            montantCuisine: p.montantCuisine || '',
                            montantDu: montantDuHorsCuisine
                          },
                          isNew: false, id: p.id
                        })
                        setModeScolarite(
                          Number(p.montantPaye || 0) >= montantDuHorsCuisine + Number(p.montantCuisine || 0) ? 'totalite'
                            : Number(p.montantPaye || 0) > 0 ? 'tranche' : null
                        )
                      }}
                        className="rounded-full border border-orange-200 px-2.5 py-1 text-xs font-semibold text-orange-600 transition-colors hover:bg-orange-100">Éditer</button>
                      <button
                        onClick={() => {
                          const enfant = enfantsActifs.find((e) => e.id === p.enfantId)
                          genererRecuPaiement(p, enfant)
                        }}
                        title="Télécharger le reçu PDF"
                        className="inline-flex items-center gap-1 rounded-full border border-green-200 px-2.5 py-1 text-xs font-semibold text-green-600 transition-colors hover:bg-green-100">
                        <Printer size={12} /> Reçu
                      </button>
                    </div>
                  </div>
                </td>
              </tr>
            )})}
          </tbody>
          {liste.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-gray-200 bg-gray-50">
                <td colSpan={coches ? 6 : 5} className="px-3 py-2 text-xs font-bold text-gray-600 uppercase">
                  Total {MOIS[filtreMois - 1]} {filtreAnnee}
                </td>
                <td className="px-3 py-2 text-right font-extrabold text-green-700">
                  {formatMoney(totalPaye)}
                </td>
                <td className="px-3 py-2 text-right font-extrabold text-red-600">
                  {totalReste > 0 ? formatMoney(totalReste) : '—'}
                </td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </Card>
      </> }

      {/* ── Modal : Détail d'un KPI, par catégorie (Garderie / Maternelle) ── */}
      <Modal open={!!detailKpi} onClose={() => setDetailKpi(null)} size="lg"
        title={detailKpi ? DETAIL_KPI_TITRE[detailKpi] : ''}
        panelClassName="bg-gradient-to-br from-orange-200/85 via-orange-100/75 to-amber-300/75 backdrop-blur-2xl backdrop-saturate-200">
        {detailKpi && (() => {
          const sections = [
            { key: 'garderie',   label: '🍼 Garderie',   bg: 'bg-blue-50',   border: 'border-blue-100',   text: 'text-blue-800' },
            { key: 'maternelle', label: '🎓 Maternelle', bg: 'bg-green-50',  border: 'border-green-100',  text: 'text-green-800' },
            { key: 'autre',      label: '❔ Non classé',  bg: 'bg-gray-50',   border: 'border-gray-100',   text: 'text-gray-700' }
          ].filter((s) => detailParCategorie[s.key].length > 0)

          if (sections.length === 0) {
            return <p className="py-6 text-center text-sm text-gray-400">Aucun paiement sur la période.</p>
          }

          return (
            <div className="space-y-4">
              {sections.map((s) => {
                const rows = detailParCategorie[s.key]
                return (
                  <div key={s.key}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase text-gray-500">{s.label} : {rows.length} enfant(s)</p>
                      <p className="text-xs font-extrabold text-gray-700">{formatMoney(montantKpi(rows))}</p>
                    </div>
                    <div className="space-y-1.5">
                      {rows.map((p) => {
                        const reste = (Number(p.montantDu) || 0) - (Number(p.montantPaye) || 0)
                        const montant = detailKpi === 'paye' ? p.montantPaye : detailKpi === 'du' ? p.montantDu : Math.max(0, reste)
                        return (
                          <div key={p.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${s.bg} ${s.border}`}>
                            <div>
                              <span className={`font-semibold ${s.text}`}>{p.enfantNom || '—'}</span>
                              <span className="ml-2 text-xs text-gray-400">{MOIS[(p.mois || 1) - 1]} {p.annee}</span>
                            </div>
                            <span className="font-bold text-gray-700">{formatMoney(montant)}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}
      </Modal>

      {/* ── Modal : Ajouter un paiement journalier ── */}
      <Modal
        open={!!joPayModal}
        onClose={() => setJoPayModal(null)}
        size="md"
        {...glassModalProps('#E8390E')}
        title={joPayModal?.id ? 'Modifier le paiement : Enfant journalier' : 'Paiement : Enfant journalier'}
        footer={
          <>
            <Button variant="outline" onClick={() => setJoPayModal(null)} disabled={joPaySaving}>Annuler</Button>
            <Button onClick={handlePayJournalier} loading={joPaySaving}>Enregistrer</Button>
          </>
        }
      >
        {joPayModal && (
          <div className="space-y-4">
            {/* Bandeau héro — journalier sélectionné (ou invite à en choisir un) */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(232,57,14,0.35),0_8px_20px_-8px_rgba(232,57,14,0.2),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
              style={{ background: 'linear-gradient(135deg, rgba(232,57,14,0.85) 0%, rgba(245,168,0,0.8) 100%)' }}>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: '#E8390E', boxShadow: '0 0 0 3px #ffffff, 0 0 12px 4px #ffffff55' }}>
                <UserPlus size={22} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold leading-tight">{joPayModal.enfantNom || 'Choisir un journalier'}</p>
                <p className="text-sm text-white/80">{joPayModal.parentNom ? `Parent : ${joPayModal.parentNom}` : 'Paiement journalier'}</p>
              </div>
            </div>

            {joPayModal.id && (
              <div className="grid grid-cols-2 gap-3">
                <FormGroup label="Date *">
                  <Input type="date" value={joPayModal.date} onChange={(e) => setJoPayModal((m) => ({ ...m, date: e.target.value }))} />
                </FormGroup>
                <FormGroup label="Nombre de jours">
                  <Input type="number" min="1" value={joPayModal.nombreJours} onChange={(e) => setJoPayModal((m) => ({ ...m, nombreJours: e.target.value }))} />
                </FormGroup>
              </div>
            )}

            {/* Sélecteur journalier */}
            {!joPayModal.id && <FormGroup label="Enfant journalier *">
              <Select
                value={joPayModal.journalierId || ''}
                onChange={(e) => {
                  const jo = journaliers.find((j) => j.id === e.target.value)
                  if (jo) {
                    setJoPayModal((m) => ({
                      ...m,
                      journalierId: jo.id,
                      enfantNom: `${jo.prenom} ${jo.nom}`,
                      parentNom: jo.parentNom || '',
                      date: jo.date || m.date,
                      nombreJours: jo.nombreJours || '1'
                    }))
                  }
                }}
              >
                <option value="">Choisir un journalier enregistré</option>
                {[...journaliers]
                  .sort((a, b) => (b.date || '') > (a.date || '') ? 1 : -1)
                  .map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.prenom} {j.nom} : {j.date ? new Date(j.date).toLocaleDateString('fr-FR') : ''} ({j.nombreJours || 1} jour{Number(j.nombreJours) > 1 ? 's' : ''})
                    </option>
                  ))}
              </Select>
            </FormGroup>}

            {/* Infos auto-remplies */}
            {joPayModal.journalierId && (
              <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm space-y-1 text-gray-600">
                <div className="flex justify-between">
                  <span>Enfant</span>
                  <span className="font-semibold">{joPayModal.enfantNom}</span>
                </div>
                <div className="flex justify-between">
                  <span>Parent</span>
                  <span className="font-semibold">{joPayModal.parentNom || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Période</span>
                  <span className="font-semibold">{joPayModal.date ? new Date(joPayModal.date).toLocaleDateString('fr-FR') : '—'} · {joPayModal.nombreJours || 1} jour(s)</span>
                </div>
              </div>
            )}

            {/* Paiement */}
            <div className="rounded-lg border border-green-100 bg-green-50 p-3">
              <p className="mb-2 text-xs font-bold uppercase text-green-700">💰 Paiement</p>
              <div className="grid grid-cols-2 gap-3">
                <FormGroup label="Montant payé (FCFA) *">
                  <Input type="number" min="0" value={joPayModal.montantPaye}
                    onChange={(e) => setJoPayModal((m) => ({ ...m, montantPaye: e.target.value }))}
                    placeholder="ex: 5000" autoFocus={!!joPayModal.journalierId} />
                </FormGroup>
                <FormGroup label="Mode de paiement">
                  <ModePaiementBoutons value={joPayModal.modePaiement}
                    onChange={(v) => setJoPayModal((m) => ({ ...m, modePaiement: v }))} />
                </FormGroup>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Modal : Solder un paiement partiel ── */}
      <Modal
        open={!!soldeModal}
        onClose={() => setSoldeModal(null)}
        size="sm"
        {...glassModalProps('#16a34a')}
        title="Solder un paiement"
        footer={
          <>
            <Button variant="outline" onClick={() => setSoldeModal(null)} disabled={soldeSaving}>Annuler</Button>
            <Button onClick={handleSolde} loading={soldeSaving} className="bg-green-600 hover:bg-green-700 text-white">
              <CheckCircle2 size={15} /> Confirmer le paiement
            </Button>
          </>
        }
      >
        {soldeModal && (() => {
          const reste = (Number(soldeModal.paiement.montantDu) || 0) - (Number(soldeModal.paiement.montantPaye) || 0)
          return (
            <div className="space-y-4">
              {/* Bandeau héro */}
              <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_8px_20px_-8px_rgba(0,0,0,0.25),inset_0_1px_0_0_rgba(255,255,255,0.35)]"
                style={{ background: 'linear-gradient(135deg, rgba(22,163,74,0.88) 0%, rgba(21,94,45,0.88) 100%)' }}>
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ background: '#16a34a', boxShadow: '0 0 0 3px #ffffff, 0 0 12px 4px #ffffff55' }}>
                  <Wallet size={22} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold leading-tight">{soldeModal.paiement.enfantNom}</p>
                  <p className="text-sm text-white/80">Reste à payer : {formatMoney(reste)}</p>
                </div>
              </div>

              {/* Récapitulatif */}
              <div className="rounded-xl bg-gray-50 p-3 text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500">Montant dû</span>
                  <span className="font-semibold">{formatMoney(soldeModal.paiement.montantDu)} FCFA</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Déjà payé</span>
                  <span className="font-semibold text-green-600">{formatMoney(soldeModal.paiement.montantPaye)} FCFA</span>
                </div>
                <div className="flex justify-between border-t border-gray-200 pt-1 mt-1">
                  <span className="font-bold text-red-600">Reste à payer</span>
                  <span className="font-extrabold text-red-600">{formatMoney(reste)} FCFA</span>
                </div>
              </div>

              <FormGroup label="Montant du complément (FCFA) *">
                <Input
                  type="number" min="1" max={reste}
                  value={soldeModal.montantComplement}
                  onChange={(e) => setSoldeModal((m) => ({ ...m, montantComplement: e.target.value }))}
                  autoFocus
                />
                <p className="mt-1 text-xs text-gray-400">
                  {Number(soldeModal.montantComplement) >= reste
                    ? '✅ Paiement totalement soldé après ce versement'
                    : `Reste après ce versement : ${formatMoney(reste - Number(soldeModal.montantComplement || 0))} FCFA`}
                </p>
              </FormGroup>

              <FormGroup label="Mode de paiement">
                <ModePaiementBoutons value={soldeModal.modePaiement}
                  onChange={(v) => setSoldeModal((m) => ({ ...m, modePaiement: v }))} />
              </FormGroup>
            </div>
          )
        })()}
      </Modal>

      <Modal open={!!modal} onClose={envoiEnCours ? () => {} : () => setModal(null)} size="md"
        {...glassModalProps(COULEUR_MODULE.garderie)}
        title={modal?.isNew ? 'Enregistrer un paiement' : 'Modifier le paiement'}
        footer={<><Button variant="outline" onClick={() => setModal(null)} disabled={envoiEnCours}>Annuler</Button><Button onClick={handleSave} loading={envoiEnCours}>Enregistrer</Button></>}>
        {modal && (() => {
          const enfantSel = modal.data.enfantId ? enfantsActifs.find((x) => x.id === modal.data.enfantId) : null
          return (
          <div className="space-y-4">
            {/* Bandeau héro — enfant sélectionné */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(232,57,14,0.35),0_8px_20px_-8px_rgba(232,57,14,0.2),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
              style={{ background: 'linear-gradient(135deg, rgba(232,57,14,0.85) 0%, rgba(245,168,0,0.8) 100%)' }}>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: '#E8390E', boxShadow: '0 0 0 3px #ffffff, 0 0 12px 4px #ffffff55' }}>
                <User size={22} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold leading-tight">{enfantSel ? `${enfantSel.prenom} ${enfantSel.nom}` : 'Choisir un enfant'}</p>
                <p className="text-sm text-white/80">{MOIS[(modal.data.mois || 1) - 1]} {modal.data.annee}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-orange-200 border-l-4 border-l-orange-400 bg-orange-50 p-3.5 shadow-[0_16px_36px_-16px_rgba(26,26,26,0.14)]">
            <FormGroup label="Enfant *">
              <Select value={modal.data.enfantId} onChange={(e) => onEnfantChange(e.target.value)}>
                <option value="">Choisir un enfant sans paiement ce mois</option>
                {enfantsSansPaiement.length === 0 ? (
                  <option disabled>✅ Tous les enfants ont payé ce mois</option>
                ) : (
                  enfantsSansPaiement.map((e) => (
                    <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>
                  ))
                )}
              </Select>
              {enfantsSansPaiement.length === 0 && (
                <p className="mt-1 rounded-lg bg-green-100 px-2 py-1 text-xs text-green-700 font-semibold">
                  ✅ Tous les enfants ont déjà payé pour {MOIS[(modal.data.mois || 1) - 1]} {modal.data.annee}
                </p>
              )}
              {modal.data.enfantId && (() => {
                const t = enfantSel?.dateNaissance ? tarifSuggere(enfantSel.dateNaissance, GRILLE_TARIFAIRE) : null
                return t ? (
                  <p className="mt-1 rounded-lg bg-green-100 px-2 py-1 text-xs text-green-700 font-semibold">
                    💰 Tarif suggéré ({t.label}) : {t.tarif.toLocaleString('fr-FR')} FCFA / mois
                  </p>
                ) : null
              })()}
            </FormGroup>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <FormGroup label="Type de paiement" hint="Choisissez dans la liste ou saisissez librement">
                <ChampAutocomplete
                  value={TYPES_PAIEMENT.find((t) => t.id === modal.data.type)?.label ?? modal.data.type}
                  onChange={(v) => {
                    const connu = TYPES_PAIEMENT.find((t) => t.label.toLowerCase() === (v || '').trim().toLowerCase())
                    onTypeChange(connu ? connu.id : v)
                  }}
                  suggestions={TYPES_PAIEMENT.map((t) => t.label)}
                  placeholder="ex: Mensualité, Annuelle…"
                  accent="orange"
                />
              </FormGroup>
              <FormGroup label="Mois concerné *">
                <Select value={modal.data.mois} onChange={(e) => set('mois', Number(e.target.value))}>
                  {MOIS.map((m, i) => (
                    <option key={i} value={i + 1}>
                      {m} {i + 1 === now.getMonth() + 1 ? '← mois actuel' : ''}
                    </option>
                  ))}
                </Select>
                {modal.data.mois !== now.getMonth() + 1 && (
                  <p className="mt-1 text-xs text-orange-600 font-semibold">
                    ⚠️ Pas le mois en cours ({MOIS[now.getMonth()]})
                  </p>
                )}
              </FormGroup>
              <FormGroup label="Année">
                <Input type="number" value={modal.data.annee} onChange={(e) => set('annee', Number(e.target.value))} />
              </FormGroup>
            </div>
            </div>

            <div className="rounded-2xl border border-green-200 border-l-4 border-l-green-400 bg-green-50 p-3.5 shadow-[0_16px_36px_-16px_rgba(26,26,26,0.14)]">
              <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-green-700">💰 Montants & mode</p>
              <div className="grid grid-cols-2 gap-3">
                <FormGroup label="Montant dû (FCFA) *">
                  <Input type="number" value={modal.data.montantDu} onChange={(e) => set('montantDu', e.target.value)} />
                </FormGroup>
                {TYPES_AVEC_TRANCHE.includes(modal.data.type) ? (
                  <div>
                    <p className="mb-1 text-sm font-semibold text-gray-700 dark:text-gray-300">Payé par tranche ou en totalité ? *</p>
                    <div className="flex items-center gap-2">
                      <button type="button"
                        onClick={() => setModeScolarite((s) => s === 'tranche' ? null : 'tranche')}
                        className={toggleScolariteClass(modeScolarite === 'tranche', 'blue')}>
                        🧩 Par tranche
                      </button>
                      <button type="button"
                        onClick={() => {
                          const suivant = modeScolarite === 'totalite' ? null : 'totalite'
                          setModeScolarite(suivant)
                          if (suivant === 'totalite') set('montantPaye', modal.data.montantDu)
                        }}
                        className={toggleScolariteClass(modeScolarite === 'totalite', 'green')}>
                        ✅ Totalité
                      </button>
                    </div>
                    {modeScolarite === 'tranche' && (
                      <Input type="number" min="0" className="mt-2" value={modal.data.montantPaye}
                        onChange={(e) => set('montantPaye', e.target.value)} placeholder="Montant versé maintenant" autoFocus />
                    )}
                    {modeScolarite === 'totalite' && Number(modal.data.montantDu) > 0 && (
                      <p className="mt-2 text-xs font-semibold text-green-700">✅ Montant payé = montant dû ({formatMoney(Number(modal.data.montantDu))})</p>
                    )}
                  </div>
                ) : (
                  <FormGroup label="Montant payé (FCFA) *">
                    <Input type="number" value={modal.data.montantPaye} onChange={(e) => set('montantPaye', e.target.value)} />
                  </FormGroup>
                )}
                {TYPES_AVEC_CUISINE.includes(modal.data.type) && (
                  <FormGroup label="Frais de cuisine (FCFA)">
                    <Input type="number" min="0" value={modal.data.montantCuisine} onChange={(e) => set('montantCuisine', e.target.value)} placeholder="0" />
                    <p className="mt-1 text-xs text-gray-500">Payés à part par les parents : ajoutés au montant dû</p>
                  </FormGroup>
                )}
                <FormGroup label="Mode de paiement">
                  <ModePaiementBoutons value={modal.data.modePaiement} onChange={(v) => set('modePaiement', v)} />
                </FormGroup>
                <FormGroup label="Date de paiement">
                  <Input type="date" value={modal.data.date} onChange={(e) => set('date', e.target.value)} />
                </FormGroup>
              </div>
              {TYPES_AVEC_CUISINE.includes(modal.data.type) && Number(modal.data.montantCuisine) > 0 && (
                <p className="mt-2 rounded-lg bg-green-100 px-2 py-1 text-xs font-semibold text-green-700">
                  💰 Total dû (dont {formatMoney(Number(modal.data.montantCuisine))} de cuisine) : {formatMoney(Number(modal.data.montantDu || 0) + Number(modal.data.montantCuisine || 0))}
                </p>
              )}
            </div>

            <FormGroup label="Notes">
              <textarea className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                rows={2} value={modal.data.notes} onChange={(e) => set('notes', e.target.value)} />
            </FormGroup>
          </div>
          )
        })()}
      </Modal>
    </div>
  )
}
