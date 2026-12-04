// Suivi des dépenses détaillé par projet.
import { useState, useMemo, useEffect, useRef } from 'react'
import PlusDeDetails from './PlusDeDetails'
import CarteProjet from './CarteProjet'
import BoutonTerminer from './BoutonTerminer'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { Plus, Pencil, Trash2, Wallet, TrendingDown, ChevronDown, MessageSquare, Send, FileSpreadsheet, FileText, Paperclip, HandCoins } from 'lucide-react'
import InfoBulle from '../../shared/ui/InfoBulle'
import Card from '../../shared/ui/Card'
import Badge from '../../shared/ui/Badge'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import StatCard from '../../shared/ui/StatCard'
import PiecesJointes from '../../shared/ui/PiecesJointes'
import ChampAutocomplete from '../../shared/forms/ChampAutocomplete'
import { useCollection } from '../../hooks/useFirestore'
import { addItem, setItem, removeItem, updateItem } from '../../core/db'
import { useAuthStore } from '../../core/auth'
import { formatMoney, formatNumber, formatDateShort, todayStr } from '../../utils/formatters'
import { ouvrirPiece } from '../../utils/fichiers'
import { audit } from '../../core/audit'
import { notify } from '../../core/notify'
import { toast } from '../../core/notifications'
import { STATUTS_PROJET, CATEGORIES_DEPENSE_PROJET as CATEGORIES } from './data'
import { STATUTS_DECAISSEMENT } from '../depense/data'
import { METIERS_PRESTATAIRE, TYPES_PAIEMENT_PRESTA, ChampMetier, nomsPrestatairesConnus, coordonneesPrestataires } from './prestataire'
import { marquerVoletVu } from './vues'
import { projetsVisibles, scopeParProjets, secteurEffectif, parCreationDesc, besoinCompte, peutSupprimerEgpro } from './logic'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// Source de financement d'une dépense de projet — transmise à E-DÉPENSES pour le suivi
// de l'apport du PAU. Valeurs identiques à E-DÉPENSES ('entreprise' / 'pau').
const SOURCES_FIN = [
  { id: 'entreprise', label: "Fonds de l'entreprise" },
  { id: 'pau',        label: 'Apport du PAU' }
]

const VIDE = {
  projetId: '', tacheId: '', date: '', montant: '', categorie: '', description: '',
  fournisseur: '', prestataireMetier: '', prestataireTelephone: '',
  typePaiement: 'total', sourceFinancement: 'entreprise'
}

// ── Champ catégorie : saisie libre + suggestions filtrées en direct ────────
function ChampCategorie({ value, onChange }) {
  return (
    <ChampAutocomplete
      value={value}
      onChange={onChange}
      suggestions={CATEGORIES.map((c) => c.label)}
      placeholder="Choisir ou saisir une catégorie…"
    />
  )
}

// `secteurSeul`/`secteurExclu` : permet de réutiliser cet écran cantonné à un seul
// secteur (ex. le volet BTP, qui embarque ce même suivi de dépenses restreint aux
// chantiers) ou en excluant un secteur (ex. l'onglet « Dépenses » général d'E-G.Pro,
// qui n'affiche plus les dépenses BTP — désormais réunies dans le volet BTP).
export default function Depenses({ secteurSeul = null, secteurExclu = null }) {
  const { data: projetsTous }  = useCollection('projets')
  const { data: depensesTous, loading: depensesLoading } = useCollection('projet_depenses')
  const { data: tachesTous }   = useCollection('projet_taches')
  const { data: notes }        = useCollection('projet_depenses_notes')
  // Dépenses créées côté E-DÉPENSES à la validation d'un besoin (source de vérité =
  // E-DÉPENSES, circuit d'autorisation de décaissement) — reprises ici en LECTURE SEULE
  // pour que le chef de projet les voie sans double saisie, sans jamais les dupliquer
  // (elles ne passent pas par la passerelle projet_depenses → depense_depenses).
  const { data: depenseDepensesTous } = useCollection('depense_depenses')
  const { user, role } = useAuthStore()
  // Tout le monde (y compris le chef de projet) peut créer/modifier les dépenses.
  const peutModifier = true
  // La secrétaire, l'agent, le superviseur et le chef de projet ne suppriment pas.
  const peutSupprimer = peutSupprimerEgpro(role)
  // L'agent n'a accès qu'aux dépenses du mois en cours et du mois précédent (fenêtre
  // glissante de 2 mois) et ne voit pas les KPI globaux (budget/dépenses/solde),
  // réservés à la hiérarchie.
  const restreintMoisCourant = role === 'agent'
  useEffect(() => { marquerVoletVu(user?.uid, 'projetDepenses') }, [user?.uid])

  // Cloisonnement : un chef de projet ne voit que ses projets et leurs dépenses/tâches.
  // + restriction de secteur optionnelle (cf. `secteurSeul`/`secteurExclu` ci-dessus).
  const projets  = useMemo(() => {
    let liste = projetsVisibles(projetsTous, user, role)
    if (secteurSeul)  liste = liste.filter((p) => secteurEffectif(p)?.id === secteurSeul)
    if (secteurExclu) liste = liste.filter((p) => secteurEffectif(p)?.id !== secteurExclu)
    // Le plus récemment créé en premier — visible en haut des sélecteurs sans scroller.
    return [...liste].sort(parCreationDesc)
  }, [projetsTous, user, role, secteurSeul, secteurExclu])
  const taches   = useMemo(() => scopeParProjets(tachesTous, projets), [tachesTous, projets])
  const depenses = useMemo(() => {
    const projetIds = new Set(projets.map((p) => p.id))
    const depuisBesoins = (depenseDepensesTous || [])
      .filter((d) => besoinCompte(d) && projetIds.has(d.projetId))
      .map((d) => ({
        id: `besoin_${d.id}`, depenseDepId: d.id, projetId: d.projetId, tacheId: d.tacheId || '',
        montant: d.montant, date: d.date, categorie: 'sous_traitance', description: d.description || d.noteOrigine || '',
        typePaiement: 'total', ajoutePar: d.enregistrePar || '—', createdAt: d.createdAt,
        depuisBesoin: true, statutDecaissement: d.statut
      }))
    return [...scopeParProjets(depensesTous, projets), ...depuisBesoins]
  }, [depensesTous, depenseDepensesTous, projets])

  // Migration : le BTP est intégralement financé par le PAU — toute dépense de
  // chantier déjà enregistrée sous une autre source (ou sans source) est corrigée
  // une seule fois vers 'pau'. `updateItem` modifie le document EN PLACE (pas de
  // création), donc aucun doublon n'est produit ; `migPauRef` empêche de relancer
  // la correction à chaque re-rendu ou changement de collection en temps réel.
  const migPauRef = useRef(false)
  useEffect(() => {
    if (secteurSeul !== 'bat' || depensesLoading || migPauRef.current) return
    const aCorriger = depenses.filter((d) => !d.depuisBesoin && d.sourceFinancement !== 'pau')
    migPauRef.current = true
    aCorriger.forEach((d) => updateItem('projet_depenses', d.id, { sourceFinancement: 'pau' }))
  }, [secteurSeul, depensesLoading, depenses])

  const [filtreProjet, setFiltreProjet]     = useState('')
  const [filtreCategorie, setFiltreCateg]   = useState('')
  // Au départ on ne montre qu'une tuile par projet ; les lignes apparaissent à la demande.
  const [recherche, setRecherche]       = useState('')
  const [toutAfficher, setToutAfficher] = useState(false)
  const demande = toutAfficher || !!(recherche.trim() || filtreProjet || filtreCategorie)
  const revenirAuxProjets = () => { setRecherche(''); setToutAfficher(false); setFiltreProjet(''); setFiltreCateg('') }
  const [modal, setModal]     = useState(false)
  const [form, setForm]       = useState(VIDE)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving]   = useState(false)
  const [noteDepId, setNoteDepId] = useState(null)
  const [noteTexte, setNoteTexte] = useState('')
  const [noteSaving, setNoteSaving] = useState(false)
  const [detail, setDetail] = useState(null)

  const notesDeDepense = (depId) => notes.filter((n) => n.depenseId === depId).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))

  // Justificatifs (reçus, factures…) attachés à la dépense — un ou plusieurs fichiers,
  // même mécanisme que les documents de projet (composant partagé PiecesJointes).
  const handleAddPieceDepense = async (piece) => {
    if (!detail) return
    const pieces = [...(detail.pieces || []), { ...piece, id: `pj_${Date.now()}` }]
    await updateItem('projet_depenses', detail.id, { pieces, updatedAt: Date.now() })
    setDetail((d) => ({ ...d, pieces }))
    await audit('projet', 'depense_justificatif_ajoute', `${piece.nom} → ${catLabel(detail.categorie)} (${formatMoney(detail.montant)})`)
  }

  const handleRemovePieceDepense = async (piece) => {
    if (!detail) return
    if (!window.confirm(`Supprimer "${piece.nom}" ?`)) return
    const pieces = (detail.pieces || []).filter((p) => p.id !== piece.id)
    await updateItem('projet_depenses', detail.id, { pieces, updatedAt: Date.now() })
    setDetail((d) => ({ ...d, pieces }))
  }

  const prestatairesConnus = useMemo(() => nomsPrestatairesConnus(depenses, taches), [depenses, taches])
  const coordPrestataires  = useMemo(() => coordonneesPrestataires(depenses, taches), [depenses, taches])

  const envoyerNote = async () => {
    if (!noteTexte.trim() || !noteDepId) return
    setNoteSaving(true)
    try {
      const texte = noteTexte.trim()
      await addItem('projet_depenses_notes', {
        depenseId: noteDepId,
        texte,
        auteur: user?.nom || user?.login || 'Anonyme',
        createdAt: Date.now()
      })
      // Le commentaire est adressé au responsable du projet — notification directe.
      const dep = depenses.find((d) => d.id === noteDepId)
      const projet = dep ? projets.find((p) => p.id === dep.projetId) : null
      if (projet?.responsableUid && projet.responsableUid !== user?.uid) {
        await notify({
          type: 'info',
          title: `💬 Commentaire : ${projet.nom}`,
          body: `${user?.nom || user?.login || 'Quelqu\'un'} : ${texte.slice(0, 140)}`,
          module: 'projet', forUsers: [projet.responsableUid], link: '/projet/depenses'
        }).catch(() => {})
      }
      setNoteTexte('')
    } finally { setNoteSaving(false) }
  }

  const supprimerNote = async (n) => {
    if (!peutSupprimer) return
    await removeItem('projet_depenses_notes', n.id)
  }

  // ── Données filtrées ─────────────────────────────────────────────────────

  // Base filtrée par projet/catégorie (sans restriction de mois) — sert de référence pour
  // calculer des totaux TOUJOURS exacts (versé/reste par tâche), même quand l'affichage
  // lui-même est restreint au mois en cours pour l'agent (cf. `liste` juste après) : un
  // reste affiché ne doit jamais ignorer un versement fait un mois précédent, sous peine
  // de laisser l'agent re-verser un montant déjà soldé.
  const baseFiltree = useMemo(() =>
    depenses
      .filter((d) => !filtreProjet    || d.projetId  === filtreProjet)
      .filter((d) => !filtreCategorie || d.categorie === filtreCategorie),
  [depenses, filtreProjet, filtreCategorie])

  // Liste réellement affichée : pour l'agent, uniquement les dépenses du mois en cours
  // et du mois précédent (fenêtre glissante de 2 mois) — restriction d'AFFICHAGE
  // seulement, pas de calcul.
  const liste = useMemo(() => {
    let l = baseFiltree
    if (restreintMoisCourant) {
      const now = new Date()
      const moisPrecedent = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      l = l.filter((d) => {
        if (!d.date) return false
        const dd = new Date(d.date)
        const memeQue = (ref) => dd.getFullYear() === ref.getFullYear() && dd.getMonth() === ref.getMonth()
        return memeQue(now) || memeQue(moisPrecedent)
      })
    }
    if (recherche.trim()) {
      l = l.filter((d) => correspond(recherche, projets.find((p) => p.id === d.projetId)?.nom,
        taches.find((t) => t.id === d.tacheId)?.titre, d.description, d.fournisseur))
    }
    return [...l].sort((a, b) => (b.date || 0) - (a.date || 0))
  }, [baseFiltree, restreintMoisCourant, recherche, projets, taches])

  // Une tuile par projet ayant des dépenses, le plus récemment dépensé en premier.
  const projetsAvecDepenses = useMemo(() => {
    const parProjet = new Map()
    liste.forEach((d) => { if (!parProjet.has(d.projetId)) parProjet.set(d.projetId, d.date || 0) })
    return projets.filter((p) => parProjet.has(p.id)).sort((a, b) => parProjet.get(b.id) - parProjet.get(a.id))
  }, [liste, projets])

  const totalFiltre = useMemo(() => liste.reduce((s, d) => s + (Number(d.montant) || 0), 0), [liste])

  // KPI global
  const kpi = useMemo(() => {
    const totalBudget   = projets.reduce((s, p) => s + (Number(p.budget) || 0), 0)
    const totalDepenses = depenses.reduce((s, d) => s + (Number(d.montant) || 0), 0)
    return { totalBudget, totalDepenses, ecart: totalBudget - totalDepenses }
  }, [projets, depenses])

  // Apports du PAU : dépenses de projet dont la « Source de financement » est
  // l'apport du PAU — recap KPI + détail au clic, cf. `pauListe`. Visible sur
  // tout E-G.Pro (pas seulement le BTP) — le suivi de l'apport/dette du PAU vit
  // désormais ici, plus dans E-DÉPENSES.
  const depensesPau = useMemo(
    () => depenses.filter((d) => d.sourceFinancement === 'pau').sort((a, b) => (b.date || 0) - (a.date || 0)),
    [depenses]
  )
  const totalPau = useMemo(() => depensesPau.reduce((s, d) => s + (Number(d.montant) || 0), 0), [depensesPau])
  const [pauListe, setPauListe] = useState(false)

  // Dette envers le PAU : ce que les projets ont reçu de sa poche (apport) MOINS
  // ce qui lui a déjà été restitué (remboursements) = ce qu'on lui doit encore.
  const { data: remboursementsPau } = useCollection('depense_pau_remboursements')
  const cumulRembourse = useMemo(() => remboursementsPau.reduce((s, r) => s + (Number(r.montant) || 0), 0), [remboursementsPau])
  const detteNette = totalPau - cumulRembourse
  const pctRestitue = totalPau > 0 ? Math.min(100, Math.round((cumulRembourse / totalPau) * 100)) : 0

  const [remboursement, setRemboursement] = useState(null) // { montant, date, motif, projetId } quand le modal est ouvert
  const [rembSaving, setRembSaving] = useState(false)
  const ouvrirRemboursement = () => setRemboursement({ montant: '', date: todayStr(), motif: '', projetId: '' })

  async function confirmerRemboursement() {
    if (!remboursement) return
    const montant = Number(remboursement.montant)
    if (!remboursement.montant || montant <= 0) return toast.error('Montant requis')
    if (montant > detteNette) return toast.error(`Le montant dépasse la dette restante (${formatMoney(detteNette)})`)
    if (!remboursement.date) return toast.error('Date requise')
    setRembSaving(true)
    try {
      const id = `remb_${Date.now()}`
      const projetLabel = projets.find((p) => p.id === remboursement.projetId)?.nom || ''
      await setItem('depense_pau_remboursements', id, {
        id, montant, date: remboursement.date, motif: remboursement.motif.trim(),
        secteurId: 'projet', projetId: remboursement.projetId || null, projetNom: projetLabel,
        enregistrePar: user?.nom || user?.login || '—', createdAt: Date.now()
      })
      await audit('projet', 'PAU_REMBOURSEMENT', `${formatMoney(montant)} remboursés au PAU${projetLabel ? ' : ' + projetLabel : ''}${remboursement.motif ? ' : ' + remboursement.motif.trim() : ''}`)
      toast.success('Remboursement enregistré ✓')
      setRemboursement(null)
    } finally {
      setRembSaving(false)
    }
  }

  // Par catégorie
  const parCategorie = useMemo(() => {
    const map = {}
    liste.forEach((d) => { map[d.categorie] = (map[d.categorie] || 0) + (Number(d.montant) || 0) })
    return CATEGORIES.filter((c) => map[c.id]).map((c) => ({ ...c, total: map[c.id] }))
  }, [liste])

  // Dépenses regroupées par tâche (suivi tâche → prestataire). Les LIGNES affichées
  // viennent de `liste` (restreinte au mois en cours pour l'agent) mais le total
  // Versé/Reste vient de `baseFiltree` (historique complet) pour rester exact.
  const groupesParTache = useMemo(() => {
    const mapAffiche = {}
    liste.forEach((d) => {
      const key = d.tacheId || '__aucune__'
      if (!mapAffiche[key]) mapAffiche[key] = []
      mapAffiche[key].push(d)
    })
    const totauxComplets = {}
    baseFiltree.forEach((d) => {
      const key = d.tacheId || '__aucune__'
      totauxComplets[key] = (totauxComplets[key] || 0) + (Number(d.montant) || 0)
    })
    const groups = Object.entries(mapAffiche).map(([key, deps]) => {
      const tache = key === '__aucune__' ? null : taches.find((t) => t.id === key)
      const totalVerse = totauxComplets[key] || 0
      const prevu = tache ? (Number(tache.montantPrevu) || 0) : 0
      return { key, tache, deps, totalVerse, prevu, reste: prevu - totalVerse }
    })
    // Tâches d'abord (par titre), « Dépenses générales » en dernier
    groups.sort((a, b) => {
      if (a.key === '__aucune__') return 1
      if (b.key === '__aucune__') return -1
      return (a.tache?.titre || '').localeCompare(b.tache?.titre || '')
    })
    return groups
  }, [liste, baseFiltree, taches])

  // ── CRUD ─────────────────────────────────────────────────────────────────

  const openCreate = () => {
    setForm({ ...VIDE, projetId: filtreProjet, sourceFinancement: secteurSeul === 'bat' ? 'pau' : VIDE.sourceFinancement })
    setEditing(null); setModal(true)
  }

  // Solde de la tâche sélectionnée dans le formulaire — affiché pour que l'utilisateur
  // voie le montant arrêté, ce qui a déjà été versé (y compris par d'autres versements),
  // et puisse librement saisir un nouveau versement, partiel ou total : "Solder" ne force
  // plus à tout verser d'un coup.
  const tacheSolde = useMemo(() => {
    if (!form.tacheId) return null
    const tache = taches.find((t) => t.id === form.tacheId)
    const prevu = Number(tache?.montantPrevu) || 0
    if (!tache || prevu <= 0) return null
    const dejaVerse = depenses
      .filter((d) => d.tacheId === form.tacheId && d.id !== editing?.id)
      .reduce((s, d) => s + (Number(d.montant) || 0), 0)
    return { prevu, dejaVerse, reste: prevu - dejaVerse }
  }, [form.tacheId, depenses, taches, editing])

  // Solder une tâche en un clic : pré-remplit tout (projet, tâche, prestataire) avec
  // le montant du reste exact — l'utilisateur n'a plus qu'à vérifier et enregistrer,
  // au lieu de devoir retrouver et retaper le montant restant à la main.
  const openSolder = (g) => {
    if (!g.tache || g.reste <= 0) return
    setForm({
      ...VIDE,
      projetId: g.tache.projetId,
      tacheId: g.tache.id,
      date: todayStr(),
      montant: String(g.reste),
      categorie: 'sous_traitance',
      description: `Solde : ${g.tache.titre}`,
      fournisseur: g.tache.prestataireNom || '',
      prestataireMetier: g.tache.prestataireMetier || '',
      prestataireTelephone: g.tache.prestataireTelephone || '',
      typePaiement: 'total',
      sourceFinancement: secteurSeul === 'bat' ? 'pau' : VIDE.sourceFinancement
    })
    setEditing(null)
    setModal(true)
  }
  const openEdit   = (d) => {
    setForm({
      projetId:    d.projetId    || '',
      tacheId:     d.tacheId     || '',
      date:        d.date ? new Date(d.date).toISOString().slice(0, 10) : '',
      montant:     d.montant     ?? '',
      categorie:   d.categorie   || 'autre',
      description: d.description || '',
      fournisseur: d.fournisseur || '',
      prestataireMetier:    d.prestataireMetier    || '',
      prestataireTelephone: d.prestataireTelephone || '',
      typePaiement:         d.typePaiement         || 'total',
      sourceFinancement:    d.sourceFinancement    || (secteurSeul === 'bat' ? 'pau' : 'entreprise')
    })
    setEditing(d); setModal(true)
  }

  const handleSave = async () => {
    if (!form.montant || !form.projetId) return
    if (!form.description || !form.description.trim()) return toast.error('Description requise : précisez le motif de la dépense')
    if (!form.fournisseur || !form.fournisseur.trim()) return toast.error('Bénéficiaire requis : identifiez qui reçoit la somme')
    setSaving(true)
    try {
      const now = Date.now()
      const payload = {
        ...form,
        // Le BTP est intégralement financé par le PAU — imposé ici aussi, indépendamment
        // de ce que contient le formulaire (le sélecteur est masqué pour ce secteur).
        sourceFinancement: secteurSeul === 'bat' ? 'pau' : form.sourceFinancement,
        montant: Number(form.montant),
        date: form.date ? new Date(form.date).getTime() : now,
        updatedAt: now
      }
      if (editing) {
        await setItem('projet_depenses', editing.id, { ...editing, ...payload })
        // Recalculer le total dépenses du projet (le montant a pu changer)
        const totalProjet = depenses
          .filter((d) => d.id !== editing.id && d.projetId === form.projetId)
          .reduce((s, d) => s + (Number(d.montant) || 0), 0) + Number(form.montant)
        await updateItem('projets', form.projetId, { depenses: totalProjet, updatedAt: now })
      } else {
        await addItem('projet_depenses', { ...payload, createdAt: now, ajoutePar: user?.nom || user?.login || null, ajouteParUid: user?.uid || null })
        // Mettre à jour le total dépenses du projet
        const projet = projets.find((p) => p.id === form.projetId)
        if (projet) {
          const totalProjet = depenses
            .filter((d) => d.projetId === form.projetId)
            .reduce((s, d) => s + (Number(d.montant) || 0), 0) + Number(form.montant)
          await updateItem('projets', form.projetId, { depenses: totalProjet, updatedAt: now })
        }
        const projet2 = projets.find((p) => p.id === form.projetId)
        await audit('projet', 'depense_ajoutee', `${Number(form.montant).toLocaleString('fr-FR')} FCFA : ${projet2?.nom || form.projetId}`)
      }
      setModal(false)
    } finally { setSaving(false) }
  }

  const handleDelete = async (d) => {
    if (!peutSupprimer) return
    // Garde-fou : une dépense reprise d'un besoin validé vit réellement dans
    // `depense_depenses` (E-DÉPENSES) — jamais dans `projet_depenses` ici. Le bouton
    // supprimer est déjà masqué pour ces lignes, mais on bloque aussi l'appel direct.
    if (d.depuisBesoin) return
    if (!window.confirm('Supprimer cette dépense ?')) return
    await removeItem('projet_depenses', d.id)
    // Recalculer le total du projet
    const projet = projets.find((p) => p.id === d.projetId)
    if (projet) {
      const totalProjet = depenses
        .filter((dep) => dep.id !== d.id && dep.projetId === d.projetId)
        .reduce((s, dep) => s + (Number(dep.montant) || 0), 0)
      await updateItem('projets', d.projetId, { depenses: totalProjet, updatedAt: Date.now() })
    }
  }

  const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || id

  const exportExcel = () => {
    const rows = liste.map((d) => ({
      Date:        d.date ? new Date(d.date).toLocaleDateString('fr-FR') : '',
      Projet:      projets.find((p) => p.id === d.projetId)?.nom || d.projetId,
      Tâche:       taches.find((t) => t.id === d.tacheId)?.titre || '',
      Catégorie:   catLabel(d.categorie),
      Description: d.description || '',
      Prestataire: d.fournisseur || '',
      Métier:      METIERS_PRESTATAIRE.find((m) => m.id === d.prestataireMetier)?.label || d.prestataireMetier || '',
      Téléphone:   d.prestataireTelephone || '',
      'Type paiement': TYPES_PAIEMENT_PRESTA[d.typePaiement || 'total']?.label || 'Somme totale',
      'Montant (FCFA)': Number(d.montant) || 0,
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Dépenses')
    XLSX.writeFile(wb, `depenses_${new Date().toISOString().slice(0,10)}.xlsx`)
  }

  const exportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' })
    doc.setFontSize(14)
    doc.text('Relevé des dépenses', 14, 14)
    doc.setFontSize(9)
    doc.text(`Exporté le ${new Date().toLocaleDateString('fr-FR')} : Total : ${formatMoney(totalFiltre)}`, 14, 21)
    autoTable(doc, {
      startY: 26,
      head: [['Date', 'Projet', 'Tâche', 'Catégorie', 'Description', 'Prestataire', 'Métier', 'Téléphone', 'Type', 'Montant (FCFA)']],
      body: liste.map((d) => [
        d.date ? new Date(d.date).toLocaleDateString('fr-FR') : '',
        projets.find((p) => p.id === d.projetId)?.nom || '',
        taches.find((t) => t.id === d.tacheId)?.titre || '',
        catLabel(d.categorie),
        d.description || '',
        d.fournisseur || '',
        METIERS_PRESTATAIRE.find((m) => m.id === d.prestataireMetier)?.label || d.prestataireMetier || '',
        d.prestataireTelephone || '',
        TYPES_PAIEMENT_PRESTA[d.typePaiement || 'total']?.label || 'Somme totale',
        formatNumber(d.montant || 0),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [13, 148, 136] },
    })
    doc.save(`depenses_${new Date().toISOString().slice(0,10)}.pdf`)
  }

  return (
    <div className="space-y-4">
      {/* KPIs — réservés à la hiérarchie, pas à l'agent */}
      {!restreintMoisCourant && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard title={<span className="flex items-center gap-1">Budget total <InfoBulle texte="Somme des budgets prévus de tous les projets." /></span>}
            value={formatMoney(kpi.totalBudget)} icon={Wallet} accent="#0d9488" />
          <StatCard title={<span className="flex items-center gap-1">Dépenses totales <InfoBulle texte="Somme de toutes les dépenses enregistrées dans le module." /></span>}
            value={formatMoney(kpi.totalDepenses)} icon={TrendingDown} accent="#f59e0b" />
          <StatCard title={<span className="flex items-center gap-1">Solde restant <InfoBulle texte="Budget total − Dépenses totales. Vert = sous contrôle, Rouge = budget dépassé." /></span>}
            value={formatMoney(kpi.ecart)} icon={Wallet} accent={kpi.ecart >= 0 ? '#16a34a' : '#ef4444'} />
          <StatCard title={<span className="flex items-center gap-1">Apports du PAU <InfoBulle texte="Somme des dépenses financées par un apport du PAU. Cliquez pour voir le détail et rembourser." /></span>}
            value={formatMoney(totalPau)} icon={HandCoins} accent="#7c3aed" onClick={() => setPauListe(true)} />
        </div>
      )}

      {/* Filtres + bouton */}
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded-xl border border-gray-200 bg-white/70 px-3 py-2 text-sm focus:outline-none"
          value={filtreProjet} onChange={(e) => setFiltreProjet(e.target.value)}>
          <option value="">Tous les projets</option>
          {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
        <select className="rounded-xl border border-gray-200 bg-white/70 px-3 py-2 text-sm focus:outline-none"
          value={filtreCategorie} onChange={(e) => setFiltreCateg(e.target.value)}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button type="button" onClick={() => (demande ? revenirAuxProjets() : setToutAfficher(true))} data-actif={demande}
          aria-pressed={demande} className="puce-verre pj-puce rounded-xl px-3.5 py-2 text-sm font-bold">
          {demande ? 'Voir les projets' : 'Afficher toutes'}
        </button>
        {peutModifier && (
          <Button onClick={openCreate} size="sm"><Plus size={14} className="mr-1" />Nouvelle dépense</Button>
        )}
        {liste.length > 0 && (
          <>
            <span className="ml-auto text-sm font-bold text-gray-700">Total : {formatMoney(totalFiltre)}</span>
            <button onClick={exportExcel} title="Exporter Excel"
              className="pj-pilule pj-pilule--contour pj-vert pj-pilule--grande">
              <FileSpreadsheet size={14} /> Excel
            </button>
            <button onClick={exportPDF} title="Exporter PDF"
              className="pj-pilule pj-pilule--contour pj-rouge pj-pilule--grande">
              <FileText size={14} /> PDF
            </button>
          </>
        )}
      </div>

      <ChampRecherche value={recherche} onChange={setRecherche} placeholder="Rechercher : projet, tâche, description, prestataire…" />

      {filtreProjet && projets.find((p) => p.id === filtreProjet) && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-base font-extrabold text-gray-900">{projets.find((p) => p.id === filtreProjet).nom}</p>
          <BoutonTerminer projet={projets.find((p) => p.id === filtreProjet)} />
        </div>
      )}

      {/* Répartition par catégorie */}
      {demande && parCategorie.length > 0 && (
        <Card title={<span className="flex items-center gap-1">Répartition par catégorie <InfoBulle texte="Pourcentage de chaque catégorie = montant catégorie ÷ total des dépenses filtrées × 100." /></span>}>
          <div className="space-y-2">
            {parCategorie.sort((a, b) => b.total - a.total).map((c) => {
              const pct = totalFiltre > 0 ? Math.round((c.total / totalFiltre) * 100) : 0
              return (
                <div key={c.id} className="flex items-center gap-3 text-sm">
                  <span className="w-32 truncate text-xs text-gray-600">{c.label}</span>
                  <div className="flex-1 rounded-full bg-gray-100 h-2">
                    <div className="h-2 rounded-full bg-teal-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-10 text-right text-xs font-bold text-gray-500">{pct}%</span>
                  <span className="w-36 text-right text-xs font-semibold text-gray-700">{formatMoney(c.total)}</span>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* Liste dépenses — regroupées par tâche, en lignes-cartes */}
      {!liste.length ? (
        <Card><p className="py-10 text-center text-sm text-gray-400">{demande ? 'Aucune dépense ne correspond.' : 'Aucune dépense enregistrée.'}</p></Card>
      ) : !demande ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {projetsAvecDepenses.map((p) => (
            <CarteProjet key={p.id} projet={p} onOuvrir={() => setFiltreProjet(p.id)}
              color={secteurEffectif(p)?.color || '#94a3b8'} secteur={secteurEffectif(p)?.label}
              taches={taches.filter((t) => t.projetId === p.id)}
              depense={depenses.filter((d) => d.projetId === p.id).reduce((s, d) => s + (Number(d.montant) || 0), 0)}
              voirBudget={!restreintMoisCourant} montrerDepense />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {groupesParTache.map((g) => (
            <div key={g.key} className="space-y-2">
              {/* En-tête de groupe : tâche + suivi budget */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-100 bg-gradient-to-r from-teal-50 to-teal-50/30 px-4 py-2.5">
                <span className="flex items-center gap-1.5 text-sm font-bold text-teal-800">
                  {g.tache ? <>📋 {g.tache.titre}</> : <span className="text-gray-500">📁 Dépenses générales (sans tâche)</span>}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {g.prevu > 0 && (
                    <span className="rounded-full border border-white/70 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-gray-600 shadow-sm">
                      Arrêté <b className="text-gray-800">{formatMoney(g.prevu)}</b>
                    </span>
                  )}
                  <span className="rounded-full border border-white/70 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-gray-600 shadow-sm">
                    Versé <b className="text-teal-700">{formatMoney(g.totalVerse)}</b>
                  </span>
                  {g.prevu > 0 && (
                    <span className="rounded-full border border-white/70 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-gray-600 shadow-sm">
                      Reste <b className={g.reste > 0 ? 'text-amber-600' : 'text-green-600'}>{formatMoney(g.reste > 0 ? g.reste : 0)}</b>
                    </span>
                  )}
                  {g.prevu > 0 && (
                    g.reste <= 0
                      ? <span className="rounded-full bg-green-100 px-2.5 py-1 text-[10px] font-bold text-green-700 shadow-sm">✓ Soldé</span>
                      : g.totalVerse > 0
                        ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-700 shadow-sm">Tranche versée</span>
                        : <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-500 shadow-sm">Non payé</span>
                  )}
                  {peutModifier && g.prevu > 0 && g.reste > 0 && (
                    <button onClick={(e) => { e.stopPropagation(); openSolder(g) }}
                      title={`Verser le reste (${formatMoney(g.reste)}) en un clic`}
                      className="pj-pilule pj-pilule--contour pj-teal">
                      💳 Solder
                    </button>
                  )}
                </div>
              </div>

              {/* Lignes-cartes */}
              {g.deps.map((d) => {
                const projet = projets.find((p) => p.id === d.projetId)
                const tache  = d.tacheId ? taches.find((t) => t.id === d.tacheId) : null
                return (
                  <div key={d.id} onClick={() => setDetail(d)}
                    className="group flex cursor-pointer items-start gap-4 rounded-2xl border-l-[3px] border-teal-400 bg-white px-4 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-gray-100 transition-shadow hover:shadow-[0_6px_18px_-6px_rgba(13,148,136,0.2)] hover:ring-teal-200">
                    {/* Corps : date, projet, tâche, description, prestataire */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="whitespace-nowrap text-xs font-semibold text-gray-500">{formatDateShort(d.date)}</span>
                        {projet && <Badge tone={STATUTS_PROJET[projet.statut]?.tone}>{projet.nom}</Badge>}
                        {projet && secteurEffectif(projet) && (
                          <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: secteurEffectif(projet).color + '1a', color: secteurEffectif(projet).color }}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: secteurEffectif(projet).color }} />
                            {secteurEffectif(projet).label}
                          </span>
                        )}
                        {/* Tâche qui justifie la dépense — affichée explicitement, pas seulement
                            déduite de l'en-tête de groupe (qui peut être hors écran). */}
                        {tache && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">🔧 {tache.titre}</span>}
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">{catLabel(d.categorie)}</span>
                        {d.sourceFinancement === 'pau' && (
                          <span title="Financée par un apport du PAU"
                            className="flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                            <HandCoins size={11} /> Apport du PAU
                          </span>
                        )}
                        {d.depuisBesoin && (
                          <Badge tone={(STATUTS_DECAISSEMENT[d.statutDecaissement] || STATUTS_DECAISSEMENT.decaissee).tone}>
                            🔗 Besoin validé : {(STATUTS_DECAISSEMENT[d.statutDecaissement] || STATUTS_DECAISSEMENT.decaissee).label}
                          </Badge>
                        )}
                      </div>
                      {d.description && <p className="mt-1 line-clamp-2 font-medium text-gray-700">{d.description}</p>}
                      {(d.fournisseur || d.prestataireMetier || d.prestataireTelephone) && (
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-400">
                          {d.fournisseur && <span>👤 Prestataire : <span className="font-semibold text-gray-600">{d.fournisseur}</span></span>}
                          {d.prestataireMetier && <span>· {METIERS_PRESTATAIRE.find((m) => m.id === d.prestataireMetier)?.label || d.prestataireMetier}</span>}
                          {d.prestataireTelephone && <span>· ☎ {d.prestataireTelephone}</span>}
                        </p>
                      )}
                    </div>

                    {/* Montant + type de paiement */}
                    <div className="shrink-0 whitespace-nowrap text-right">
                      <p className="text-base font-extrabold text-gray-900">{formatMoney(d.montant)}</p>
                      <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${d.typePaiement === 'avance' ? 'border border-amber-200 bg-amber-50 text-amber-700' : 'border border-green-200 bg-green-50 text-green-700'}`}>
                        {TYPES_PAIEMENT_PRESTA[d.typePaiement || 'total']?.label || 'Somme totale'}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                      {(d.pieces || []).length > 0 && (
                        <button
                          onClick={() => (d.pieces.length === 1 ? ouvrirPiece(d.pieces[0]) : setDetail(d))}
                          title={d.pieces.length === 1 ? 'Voir le justificatif' : `Voir les ${d.pieces.length} justificatifs`}
                          className="pj-ico pj-gris relative">
                          <Paperclip size={13} />
                          {d.pieces.length > 1 && (
                            <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-teal-500 text-[8px] font-bold text-white">
                              {d.pieces.length}
                            </span>
                          )}
                        </button>
                      )}
                      <button onClick={() => setNoteDepId(noteDepId === d.id ? null : d.id)}
                        title="Commentaires"
                        data-actif={noteDepId === d.id}
                        className="pj-ico pj-teal relative">
                        <MessageSquare size={13} />
                        {notesDeDepense(d.id).length > 0 && (
                          <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-[8px] font-bold text-white">
                            {notesDeDepense(d.id).length}
                          </span>
                        )}
                      </button>
                      {peutModifier && !d.depuisBesoin && (
                        <button onClick={() => openEdit(d)} title="Modifier" className="pj-ico pj-teal"><Pencil size={13} /></button>
                      )}
                      {peutSupprimer && !d.depuisBesoin && (
                        <button onClick={() => handleDelete(d)} title="Supprimer" className="pj-ico pj-rouge"><Trash2 size={13} /></button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}

      {/* Détail dépense */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Détail de la dépense"
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-300/75 backdrop-blur-2xl backdrop-saturate-200">
        {detail && (() => {
          const d = detail
          const projet = projets.find((p) => p.id === d.projetId)
          const tache  = taches.find((t) => t.id === d.tacheId)
          const metierLabel = METIERS_PRESTATAIRE.find((m) => m.id === d.prestataireMetier)?.label || d.prestataireMetier
          return (
            <div className="space-y-4">
              {/* En-tête glassmorphism — montant bien visible */}
              <div className="relative overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
                style={{ background: 'linear-gradient(135deg, rgba(13,148,136,0.92) 0%, rgba(15,84,80,0.88) 100%)' }}>
                <p className="font-mono text-xs text-white/70">{formatDateShort(d.date)}</p>
                <p className="mt-0.5 text-lg font-extrabold leading-snug">{formatMoney(d.montant)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {catLabel(d.categorie)}
                  </span>
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {TYPES_PAIEMENT_PRESTA[d.typePaiement || 'total']?.label || 'Somme totale'}
                  </span>
                  {d.sourceFinancement === 'pau' && (
                    <span className="flex items-center gap-1 rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                      <HandCoins size={12} /> Apport du PAU
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2"><span className="text-gray-500">Projet : </span><span className="font-semibold">{projet?.nom || '—'}</span></div>
                <div className="col-span-2"><span className="text-gray-500">Tâche liée : </span><span className="font-semibold">{tache?.titre || '(dépense générale)'}</span></div>
                <div><span className="text-gray-500">Prestataire : </span><span className="font-semibold">{d.fournisseur || '—'}</span></div>
                <div><span className="text-gray-500">Téléphone : </span><span className="font-semibold">{d.prestataireTelephone || '—'}</span></div>
                <div><span className="text-gray-500">Métier : </span><span className="font-semibold">{metierLabel || '—'}</span></div>
                <div><span className="text-gray-500">Ajouté par : </span><span className="font-semibold">{d.ajoutePar || '—'}</span></div>
              </div>

              {d.description && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Description</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{d.description}</p>
                </div>
              )}

              <div className="border-t border-gray-100 pt-3">
                <PiecesJointes
                  pieces={d.pieces || []}
                  onAdd={handleAddPieceDepense}
                  onRemove={handleRemovePieceDepense}
                  noDelete={!peutSupprimer}
                  label="Justificatifs (reçus, factures…)"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
                <Button variant="ghost" onClick={() => { setDetail(null); setNoteDepId(d.id) }}>
                  <MessageSquare size={14} className="mr-1" />Commentaires
                </Button>
                {peutModifier && !d.depuisBesoin && (
                  <Button onClick={() => { setDetail(null); openEdit(d) }}>
                    <Pencil size={14} className="mr-1" />Modifier
                  </Button>
                )}
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Détail des apports du PAU — liste des dépenses financées par le PAU + dette
          nette (apporté − remboursé) + bouton Rembourser, clic sur une ligne → détail complet */}
      <Modal open={pauListe} onClose={() => setPauListe(false)} title="Apports du PAU : dette & détail"
        panelClassName="bg-gradient-to-br from-violet-200/85 via-violet-100/75 to-purple-300/75 backdrop-blur-2xl backdrop-saturate-200">
        <div className="space-y-3">
          <div className="rounded-xl bg-white/80 px-3.5 py-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-500">Dette restante (à restituer)</p>
                <p className={`text-lg font-extrabold leading-snug ${detteNette > 0 ? 'text-violet-800' : 'text-green-700'}`}>
                  {formatMoney(detteNette)}
                  {detteNette === 0 && totalPau > 0 && <span className="ml-2 text-xs font-bold text-green-600">✓ Soldée</span>}
                </p>
              </div>
              {detteNette > 0 && (
                <button onClick={ouvrirRemboursement}
                  className="pj-pilule pj-violet pj-pilule--grande">
                  <HandCoins size={14} /> Rembourser
                </button>
              )}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-violet-100">
              <div className="h-1.5 rounded-full bg-gradient-to-r from-green-400 to-green-600 transition-all" style={{ width: `${pctRestitue}%` }} />
            </div>
            <p className="mt-1.5 text-[10px] text-gray-400">
              Apporté {formatMoney(totalPau)} · Déjà remboursé {formatMoney(cumulRembourse)} ({pctRestitue}% restitué)
            </p>
          </div>

          {remboursementsPau.length > 0 && (
            <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl bg-white/70 p-2">
              {[...remboursementsPau].sort((a, b) => (a.date < b.date ? 1 : -1)).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-sm">
                  <div className="min-w-0">
                    <span className="font-bold text-gray-800">{formatMoney(r.montant)}</span>
                    {r.projetNom && <span className="ml-2 truncate text-gray-500">{r.projetNom}</span>}
                    {r.motif && <span className="ml-2 truncate text-gray-400">· {r.motif}</span>}
                  </div>
                  <span className="shrink-0 text-[10px] text-gray-400">{formatDateShort(r.date)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="max-h-[45vh] space-y-1.5 overflow-y-auto">
            {depensesPau.length === 0 && (
              <p className="py-6 text-center text-sm text-gray-500">Aucune dépense financée par le PAU pour l'instant.</p>
            )}
            {depensesPau.map((d) => {
              const projet = projets.find((p) => p.id === d.projetId)
              return (
                <button key={d.id} onClick={() => { setPauListe(false); setDetail(d) }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/80 px-3 py-2.5 text-left shadow-sm transition-colors hover:bg-white">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-800">{projet?.nom || '—'} · {catLabel(d.categorie)}</p>
                    <p className="truncate text-xs text-gray-500">{d.description || '—'} · {formatDateShort(d.date)}</p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-violet-700">{formatMoney(d.montant)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </Modal>

      {/* Modal enregistrement d'un remboursement au PAU */}
      <Modal open={!!remboursement} onClose={() => setRemboursement(null)} title="Rembourser le PAU"
        panelClassName="bg-gradient-to-br from-violet-200/85 via-violet-100/75 to-purple-300/75 backdrop-blur-2xl backdrop-saturate-200"
        footer={<><Button variant="ghost" onClick={() => setRemboursement(null)} disabled={rembSaving}>Annuler</Button><Button onClick={confirmerRemboursement} loading={rembSaving}>Enregistrer</Button></>}>
        {remboursement && (
          <div className="space-y-3">
            <p className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs text-violet-700">
              Dette restante : <strong>{formatMoney(detteNette)}</strong>
            </p>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Montant remboursé (FCFA) <span className="text-red-500">*</span></label>
              <input type="number" min="0" max={detteNette}
                value={remboursement.montant} onChange={(e) => setRemboursement((r) => ({ ...r, montant: e.target.value }))}
                placeholder="0" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Date <span className="text-red-500">*</span></label>
              <input type="date" value={remboursement.date} onChange={(e) => setRemboursement((r) => ({ ...r, date: e.target.value }))}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Projet concerné <span className="text-gray-400">(optionnel)</span></label>
              <select value={remboursement.projetId} onChange={(e) => setRemboursement((r) => ({ ...r, projetId: e.target.value }))}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300">
                <option value="">Non précisé</option>
                {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Motif / précision</label>
              <input value={remboursement.motif} onChange={(e) => setRemboursement((r) => ({ ...r, motif: e.target.value }))}
                placeholder="ex : Remboursement partiel sur trésorerie du mois"
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300" />
            </div>
          </div>
        )}
      </Modal>

      {/* Fenêtre commentaires dépense */}
      {(() => {
        const dep = noteDepId ? liste.find((d) => d.id === noteDepId) : null
        const nsListe = noteDepId ? notesDeDepense(noteDepId) : []
        const projet = dep ? projets.find((p) => p.id === dep.projetId) : null
        return (
          <Modal
            open={!!noteDepId}
            onClose={() => { setNoteDepId(null); setNoteTexte('') }}
            title={dep ? `Commentaires : ${dep.description || catLabel(dep.categorie)}` : 'Commentaires'}
            panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-300/75 backdrop-blur-2xl backdrop-saturate-200"
          >
            {dep && (
              <>
                {projet && (
                  <p className="mb-3 text-xs text-teal-600">
                    {projet.nom} · {formatMoney(dep.montant)}
                    {projet.responsable && <span className="ml-1 text-gray-400">· Responsable : {projet.responsable}</span>}
                  </p>
                )}
                {!nsListe.length
                  ? <p className="mb-3 text-xs text-gray-400 italic">Aucun commentaire : soyez le premier à commenter.</p>
                  : <div className="mb-3 space-y-2">
                      {nsListe.map((n) => (
                        <div key={n.id} className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-2">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[10px] font-bold text-teal-700">
                            {(n.auteur || '?').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="flex-1">
                            <p className="text-xs font-semibold text-gray-700">{n.auteur}</p>
                            <p className="text-sm text-gray-600">{n.texte}</p>
                            <p className="text-[10px] text-gray-400">{n.createdAt ? new Date(n.createdAt).toLocaleDateString('fr-FR', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }) : ''}</p>
                          </div>
                          {peutSupprimer && <button onClick={() => supprimerNote(n)} className="pj-ico pj-rouge"><Trash2 size={12} /></button>}
                        </div>
                      ))}
                    </div>
                }
                <div className="flex gap-2">
                  <input
                    autoFocus
                    className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                    placeholder="Ajouter un commentaire… (envoyé au responsable du projet)"
                    value={noteTexte}
                    onChange={(e) => setNoteTexte(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyerNote() } }}
                  />
                  <button onClick={envoyerNote} disabled={noteSaving || !noteTexte.trim()}
                    className="pj-pilule pj-teal pj-pilule--grande">
                    <Send size={13} />
                  </button>
                </div>
              </>
            )}
          </Modal>
        )
      })()}

      {/* Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Modifier la dépense' : 'Nouvelle dépense'}
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-300/75 backdrop-blur-2xl backdrop-saturate-200">
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Projet *</label>
            <select className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
              value={form.projetId} onChange={(e) => setForm((f) => ({ ...f, projetId: e.target.value, tacheId: '' }))}>
              <option value="">Sélectionner</option>
              {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </div>
          {form.projetId && (() => {
            const tachesDuProjet = taches.filter((t) => t.projetId === form.projetId)
            return (
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Tâche liée</label>
                <select className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.tacheId}
                  onChange={(e) => {
                    const tache = tachesDuProjet.find((t) => t.id === e.target.value)
                    setForm((f) => ({
                      ...f,
                      tacheId: e.target.value,
                      // Pré-remplit les coordonnées du prestataire depuis la tâche (évite de les ressaisir à chaque tranche)
                      fournisseur:           f.fournisseur           || tache?.prestataireNom       || '',
                      prestataireMetier:     f.prestataireMetier     || tache?.prestataireMetier     || '',
                      prestataireTelephone:  f.prestataireTelephone  || tache?.prestataireTelephone  || ''
                    }))
                  }}>
                  <option value="">Aucune (dépense générale du projet)</option>
                  {tachesDuProjet.map((t) => <option key={t.id} value={t.id}>{t.titre}</option>)}
                </select>
                {!tachesDuProjet.length && (
                  <p className="mt-1 text-[11px] text-gray-400">Aucune tâche pour ce projet : créez-en une dans l'onglet Tâches.</p>
                )}
              </div>
            )
          })()}
          {tacheSolde && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
                <span>Montant arrêté : <b className="text-gray-800">{formatMoney(tacheSolde.prevu)}</b></span>
                <span>Déjà versé : <b className="text-gray-800">{formatMoney(tacheSolde.dejaVerse)}</b></span>
                <span>Reste : <b className={tacheSolde.reste > 0 ? 'text-amber-700' : 'text-green-700'}>{formatMoney(Math.max(tacheSolde.reste, 0))}</b></span>
              </div>
              {tacheSolde.reste > 0 && (
                <button type="button"
                  onClick={() => setForm((f) => ({ ...f, montant: String(tacheSolde.reste), typePaiement: 'total' }))}
                  className="mt-2 text-[11px] font-semibold text-teal-700 hover:underline">
                  Verser le reste en un clic ({formatMoney(tacheSolde.reste)})
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Date</label>
              <input type="date" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none"
                value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Montant (FCFA) *</label>
              <input type="number" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none"
                value={form.montant} onChange={(e) => {
                  const val = e.target.value
                  setForm((f) => ({
                    ...f, montant: val,
                    // Si une tâche budgétée est liée, le type de paiement suit automatiquement
                    // le montant saisi : tranche tant qu'il reste un solde après ce versement, sinon somme totale.
                    typePaiement: tacheSolde ? (Number(val) >= tacheSolde.reste ? 'total' : 'avance') : f.typePaiement
                  }))
                }} />
              {tacheSolde && form.montant !== '' && Number(form.montant) < tacheSolde.reste && (
                <p className="mt-1 text-[11px] text-amber-600">
                  Versement partiel : il restera {formatMoney(tacheSolde.reste - Number(form.montant))} après cet enregistrement.
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Catégorie</label>
              <ChampCategorie
                value={form.categorie}
                onChange={(v) => setForm((f) => ({ ...f, categorie: v }))}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Description <span className="text-red-500">*</span></label>
            <input className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none"
              placeholder="Décrivez précisément la dépense : quoi, pourquoi, pour qui, dans quel contexte…"
              value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Prestataire / fournisseur <span className="text-red-500">*</span></label>
                <ChampAutocomplete
                  value={form.fournisseur}
                  suggestions={prestatairesConnus}
                  placeholder="ex: Kofi Adjovi"
                  onChange={(val) => {
                    const coord = coordPrestataires.get(val.trim().toLowerCase())
                    setForm((f) => ({
                      ...f, fournisseur: val,
                      prestataireTelephone: f.prestataireTelephone || coord?.telephone || f.prestataireTelephone,
                      prestataireMetier:    f.prestataireMetier    || coord?.metier    || f.prestataireMetier
                    }))
                  }} />
              </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Source de financement
              <span className="ml-1 font-normal text-gray-400">: qui paie cette dépense ?</span>
            </label>
            {secteurSeul === 'bat' ? (
              // Le BTP (chantiers) est intégralement financé par le PAU — pas de choix à
              // faire, ni de risque d'oubli de le cocher : c'est fixé pour toutes les
              // dépenses de ce secteur (cf. `handleSave` qui l'impose aussi côté sauvegarde).
              <div className="flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800">
                <HandCoins size={14} /> Apport du PAU : tout le BTP est financé par le PAU
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {SOURCES_FIN.map((s) => (
                  <button key={s.id} type="button" onClick={() => setForm((f) => ({ ...f, sourceFinancement: s.id }))}
                    data-actif={form.sourceFinancement === s.id} style={{ '--puce': s.id === 'pau' ? '#7c3aed' : '#0d9488' }}
                    className="puce-verre rounded-xl px-3 py-1.5 text-xs font-bold">
                    {form.sourceFinancement === s.id ? '✓ ' : ''}{s.id === 'pau' ? '💜 ' : ''}{s.label}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-1 text-[11px] text-gray-400">
              « Apport du PAU » alimente le suivi de dette ci-dessus (KPI « Apports du PAU »).
            </p>
          </div>

          <PlusDeDetails contenu="Téléphone, métier du prestataire, type de paiement" ouvertAuDepart={!!editing}>
            <div className="rounded-xl border border-teal-100 bg-teal-50 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Téléphone</label>
                <input className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  placeholder="ex: 90 00 00 00"
                  value={form.prestataireTelephone} onChange={(e) => setForm((f) => ({ ...f, prestataireTelephone: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Métier / Spécialité</label>
                <ChampMetier
                  value={form.prestataireMetier}
                  onChange={(v) => setForm((f) => ({ ...f, prestataireMetier: v }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Type de paiement</label>
                <select className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.typePaiement} onChange={(e) => setForm((f) => ({ ...f, typePaiement: e.target.value }))}>
                  {Object.entries(TYPES_PAIEMENT_PRESTA).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              </div>
            </div>
          </PlusDeDetails>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving || !form.montant || !form.projetId || !form.description?.trim() || !form.fournisseur?.trim()}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
