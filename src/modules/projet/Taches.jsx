import { useState, useMemo, useRef, useEffect } from 'react'
import PlusDeDetails from './PlusDeDetails'
import { useLocation, useNavigate } from 'react-router-dom'
import { Plus, ChevronDown, CheckCircle2, Wallet, SlidersHorizontal, UserRound, LayoutList, ListChecks, Loader, AlarmClock } from 'lucide-react'
import Card from '../../shared/ui/Card'
import PillTabs from '../../shared/ui/PillTabs'
import BandeauVolet, { BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import ListeTaches, { grouperParProjet, tacheOuverte, tacheEnRetard } from './ListeTaches'
import Badge from '../../shared/ui/Badge'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import PiecesJointes from '../../shared/ui/PiecesJointes'
import { setItem, addItem, updateItem, removeItem } from '../../core/db'
import { STATUTS_TACHE, PRIORITES, tachesSuggestions, etapesDefaut, etapesSecteurDefaut, libelleEtape } from './data'
import { ROLES, isReadOnlyRole } from '../../core/roles'
import { useAuthStore } from '../../core/auth'
import { METIERS_PRESTATAIRE, TYPES_PAIEMENT_PRESTA, ChampMetier, nomsPrestatairesConnus, coordonneesPrestataires } from './prestataire'
import { secteurEffectif, echeanceDepassee, peutSupprimerEgpro } from './logic'
import { RACES, raceDe } from './donneesCycle'
import ChampAutocomplete from '../../shared/forms/ChampAutocomplete'

function ChampAssignee({ value, onChange, users }) {
  const [open, setOpen]     = useState(false)
  const [filtre, setFiltre] = useState('')
  const ref = useRef(null)

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const suggestions = useMemo(() => {
    const q = filtre.toLowerCase()
    return users.filter((u) =>
      (u.nom || u.login || '').toLowerCase().includes(q) || (u.role || '').toLowerCase().includes(q)
    ).slice(0, 10)
  }, [users, filtre])

  const choisir = (u) => { onChange(u.nom || u.login || ''); setFiltre(''); setOpen(false) }
  const roleLabel = (r) => ROLES.find((x) => x.value === r)?.label || r || ''

  return (
    <div ref={ref} className="relative">
      <div className="flex gap-1">
        <input
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
          placeholder="Nom ou saisie libre…"
          value={open ? filtre : value}
          onChange={(e) => { setFiltre(e.target.value); onChange(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
        />
        <button type="button" onClick={() => setOpen((o) => !o)}
          className="pj-ico pj-teal"><ChevronDown size={14} /></button>
      </div>
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-lg">
          {!suggestions.length
            ? <p className="px-3 py-2 text-xs text-gray-400">Aucun utilisateur : votre saisie sera utilisée.</p>
            : <ul className="max-h-48 overflow-y-auto py-1">
                {suggestions.map((u) => {
                  const nom = u.nom || u.login || ''
                  return (
                    <li key={u.uid || u.login}
                      className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-teal-50"
                      onMouseDown={(e) => { e.preventDefault(); choisir(u) }}>
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[10px] font-bold text-teal-700">
                        {nom.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-700">{nom}</p>
                        {u.role && <p className="text-[10px] text-gray-400">{roleLabel(u.role)}</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>
          }
        </div>
      )}
    </div>
  )
}
import { formatDateShort, formatMoney, todayStr } from '../../utils/formatters'
import { audit } from '../../core/audit'

// Source de financement du versement — transmise à E-DÉPENSES pour le suivi de l'apport
// du PAU. Valeurs identiques à E-DÉPENSES ('entreprise' / 'pau').
const SOURCES_FIN = [
  { id: 'entreprise', label: "Fonds de l'entreprise" },
  { id: 'pau',        label: 'Apport du PAU' }
]

// Rubriques des pièces jointes d'une tâche — factures, devis… tout justificatif lié au versement.
const RUBRIQUES_TACHE = [
  { id: 'facture', label: 'Facture' },
  { id: 'devis',   label: 'Devis' },
  { id: 'recu',    label: 'Reçu / bon de livraison' },
  { id: 'photo',   label: 'Photo' },
  { id: 'autre',   label: 'Autre' }
]

const VIDE_TACHE = {
  titre: '', projetId: '', phase: '', assignee: '', priorite: 'normale', statut: 'a_faire', dateDebut: '', echeance: '', montantPrevu: '', note: '',
  prestataireNom: '', prestataireMetier: '', prestataireTelephone: '',
  versementActif: false, versementMontant: '', versementType: 'total', versementDate: todayStr(), versementSource: 'entreprise',
  piecesEnAttente: []
}

// Vues rapides en pastilles au-dessus de la liste.
const VUES = { toutes: () => true, ouvertes: tacheOuverte, retard: tacheEnRetard, terminees: (t) => t.statut === 'terminee' }
const STYLE_FILTRE = 'w-full min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'

// ─── Onglet Tâches ────────────────────────────────────────────────────────────

// `initialProjetId` (optionnel) : pré-remplit le projet à la création — utilisé
// quand cet onglet est déjà scopé à un seul projet (cf. ProjetsExplorer.jsx), pour
// ne pas faire choisir un projet dans une liste qui n'en contient qu'un seul.
export function OngletTaches({ taches, projets, users, depenses, initialFiltrePhase = '', initialProjetId = '', barreSecteurs = null, masqueAuDepart = false }) {
  const { user, role }        = useAuthStore()
  // La secrétaire et l'agent ont un accès complet aux tâches (créer, modifier, démarrer,
  // soumettre, valider) — seule la SUPPRESSION leur reste interdite.
  const peutSoumettreValider  = !['superviseur', 'partenaire'].includes(role)
  const peutSaisirMontant     = true
  // Suppression réservée : ni la secrétaire, ni l'agent, ni le superviseur/partenaire.
  const peutSupprimer         = peutSupprimerEgpro(role)

  const prestatairesConnus = useMemo(() => nomsPrestatairesConnus(depenses, taches), [depenses, taches])
  const coordPrestataires  = useMemo(() => coordonneesPrestataires(depenses, taches), [depenses, taches])

  // Somme des dépenses rattachées à chaque tâche (par tacheId)
  const verseParTache = useMemo(() => {
    const map = {}
    depenses.forEach((d) => {
      if (d.tacheId) map[d.tacheId] = (map[d.tacheId] || 0) + (Number(d.montant) || 0)
    })
    return map
  }, [depenses])
  const [modal, setModal]     = useState(false)
  const [form, setForm]       = useState(VIDE_TACHE)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving]   = useState(false)
  const [filtreProjet, setFiltreProjet] = useState('')
  const [filtreStatut, setFiltreStatut] = useState('')
  const [filtrePhase, setFiltrePhase]   = useState(initialFiltrePhase)
  const [filtreResponsable, setFiltreResponsable] = useState('')
  const [mesTaches, setMesTaches]       = useState(false)
  const [detail, setDetail]             = useState(null)
  const [recherche, setRecherche]       = useState('')
  const [vue, setVue]                   = useState('') // '' : aucune vue choisie
  const [filtresOuverts, setFiltresOuverts] = useState(false)
  const [bascule, setBascule]           = useState({})

  // Ouvre directement la fiche de la tâche concernée quand on arrive depuis une
  // alerte du Dashboard (clic « Aller corriger ») — évite de devoir la rechercher.
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    // Arrivée depuis TachesExplorer (« Nouvelle tâche ») : ouvre directement le
    // formulaire de création.
    if (location.state?.openCreate) {
      openCreate()
      navigate(location.pathname, { replace: true, state: {} })
      return
    }
    const id = location.state?.openTacheId
    if (!id) return
    const t = taches.find((x) => x.id === id)
    if (t) {
      // Alerte « Tâche en dépassement » → droit au formulaire de révision du montant.
      if (location.state?.openRevision) ouvrirRevision(t)
      else setDetail(t)
    }
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.state, taches])

  const nomConnecte = user?.nom || user?.login || ''

  const phasesDisponibles = useMemo(() =>
    [...new Set(taches.map((t) => t.phase).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  [taches])

  // Quand la liste reçue change (autre secteur), un filtre devenu sans objet est retiré.
  useEffect(() => {
    if (!taches.length) return
    if (filtreProjet && !projets.some((p) => p.id === filtreProjet)) setFiltreProjet('')
    if (filtrePhase && !phasesDisponibles.includes(filtrePhase)) setFiltrePhase('')
    if (filtreResponsable && !projets.some((p) => p.responsable === filtreResponsable)) setFiltreResponsable('')
  }, [taches, projets])

  // Chefs de projet distincts — pour filtrer les tâches par responsable du projet parent.
  const chefsDeProjet = useMemo(() =>
    [...new Set(projets.map((p) => p.responsable).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  [projets])

  const liste = useMemo(() => taches
    .filter((t) => !filtreProjet || t.projetId === filtreProjet)
    .filter((t) => !filtreStatut || t.statut === filtreStatut)
    .filter((t) => !filtrePhase || t.phase === filtrePhase)
    .filter((t) => !filtreResponsable || projets.find((p) => p.id === t.projetId)?.responsable === filtreResponsable)
    .filter((t) => !mesTaches || !nomConnecte || t.assignee === nomConnecte)
    .filter((t) => correspond(recherche, t.titre, t.assignee, t.phase, t.note, t.prestataireNom, projets.find((p) => p.id === t.projetId)?.nom)),
  [taches, projets, filtreProjet, filtreStatut, filtrePhase, filtreResponsable, mesTaches, nomConnecte, recherche])

  const listeVue = liste.filter(VUES[vue || 'toutes'])
  const groupes = grouperParProjet(listeVue, projets)
  const nbFiltres = [filtreProjet, filtreStatut, filtrePhase, filtreResponsable].filter(Boolean).length
  // Les projets restent repliés tant qu'on ne cherche ni ne filtre rien.
  const aCherche = !!recherche.trim() || nbFiltres > 0 || mesTaches
  const deplieParDefaut = groupes.length === 1 || aCherche || !['', 'toutes'].includes(vue)
  // À l'entrée du volet, rien n'est listé tant qu'on n'a rien demandé.
  const demande = !masqueAuDepart || !!vue || aCherche
  const peutMasquer = masqueAuDepart && demande
  const masquer = () => {
    setVue(''); setRecherche(''); setMesTaches(false)
    setFiltreProjet(''); setFiltreStatut(''); setFiltrePhase(''); setFiltreResponsable('')
  }
  const estOuvert = (id) => bascule[id] ?? deplieParDefaut
  const toutDeplie = groupes.every((g) => estOuvert(g.id))
  // Un changement de recherche ou de filtre repart de l'affichage par défaut.
  useEffect(() => { setBascule({}) }, [recherche, vue, filtreProjet, filtreStatut, filtrePhase, filtreResponsable, mesTaches])

  const openCreate = () => { setForm({ ...VIDE_TACHE, projetId: initialProjetId, versementDate: todayStr() }); setEditing(null); setModal(true) }
  const openEdit   = (t) => {
    setForm({
      titre: t.titre||'', projetId: t.projetId||'', phase: t.phase||'', assignee: t.assignee||'',
      priorite: t.priorite||'normale', statut: t.statut||'a_faire',
      dateDebut: t.dateDebut ? new Date(t.dateDebut).toISOString().slice(0,10) : '',
      echeance: t.echeance ? new Date(t.echeance).toISOString().slice(0,10) : '',
      montantPrevu: t.montantPrevu ?? '', note: t.note||'',
      prestataireNom: t.prestataireNom||'', prestataireMetier: t.prestataireMetier||'', prestataireTelephone: t.prestataireTelephone||'',
      versementActif: false, versementMontant: '', versementType: 'total', versementDate: todayStr(), versementSource: 'entreprise'
    })
    setEditing(t); setModal(true)
  }

  // Pièces jointes (factures, devis…) — nécessitent un id existant, donc réservées à
  // l'édition d'une tâche déjà créée (comme pour les besoins).
  const ajouterPiece = async (t, piece) => {
    const pieces = [...(t.pieces || []), { ...piece, id: `pj_${Date.now()}`, createdAt: Date.now(), ajouteParUid: user?.uid || null }]
    await updateItem('projet_taches', t.id, { pieces, updatedAt: Date.now() })
  }
  const retirerPiece = async (t, piece) => {
    const pieces = (t.pieces || []).filter((p) => p.id !== piece.id)
    await updateItem('projet_taches', t.id, { pieces, updatedAt: Date.now() })
  }
  // Vue à jour de la tâche en cours d'édition/détail (les pièces ajoutées doivent
  // apparaître immédiatement sans fermer la modale).
  const editingLive = editing ? (taches.find((t) => t.id === editing.id) || editing) : null

  const montantValide = !peutSaisirMontant || (form.montantPrevu !== '' && Number(form.montantPrevu) > 0)
  const formValide    = form.titre.trim() !== '' && montantValide

  const handleSave = async () => {
    if (!formValide) return
    setSaving(true)
    try {
      const now = Date.now()
      const { versementActif, versementMontant, versementType, versementDate, versementSource, piecesEnAttente, ...tacheForm } = form
      const payload = {
        ...tacheForm,
        dateDebut: form.dateDebut ? new Date(form.dateDebut).getTime() : null,
        echeance: form.echeance ? new Date(form.echeance).getTime() : null,
        montantPrevu: form.montantPrevu !== '' ? Number(form.montantPrevu) : null,
        updatedAt: now
      }
      let tacheId = editing?.id
      if (editing) {
        await setItem('projet_taches', editing.id, { ...editing, ...payload })
        await audit('projet', 'tache_modifiee', form.titre)
      } else {
        tacheId = `tache_${now}`
        // Les pièces jointes ajoutées avant même l'enregistrement (bufferisées
        // localement, faute d'id de tâche) sont incluses directement à la création.
        const pieces = (piecesEnAttente || []).map((p) => ({ ...p, createdAt: now, ajouteParUid: user?.uid || null }))
        await setItem('projet_taches', tacheId, { id: tacheId, ...payload, pieces, createdAt: now, createdBy: user?.uid || null })
        await audit('projet', 'tache_creee', form.titre)
      }

      // Versement optionnel — enregistre directement la dépense liée, pour éviter
      // de ressaisir la même chose dans le volet Dépenses. Disponible aussi bien
      // à la création qu'à la modification d'une tâche existante.
      const montantVerse = Number(versementMontant) || 0
      if (montantVerse > 0) {
        await addItem('projet_depenses', {
          projetId: form.projetId, tacheId,
          date: versementDate ? new Date(versementDate).getTime() : now,
          montant: montantVerse,
          categorie: 'sous_traitance',
          description: `Versement : ${form.titre}`,
          fournisseur: form.prestataireNom || '',
          prestataireMetier: form.prestataireMetier || '',
          prestataireTelephone: form.prestataireTelephone || '',
          typePaiement: versementType,
          sourceFinancement: versementSource || 'entreprise',
          statut: 'en_attente',
          ajoutePar: user?.nom || user?.login || null, ajouteParUid: user?.uid || null, createdAt: now
        })
        if (form.projetId) {
          const totalProjet = depenses
            .filter((d) => d.projetId === form.projetId)
            .reduce((s, d) => s + (Number(d.montant) || 0), 0) + montantVerse
          await updateItem('projets', form.projetId, { depenses: totalProjet, updatedAt: now })
        }
        await audit('projet', 'depense_ajoutee', `${montantVerse.toLocaleString('fr-FR')} FCFA : ${form.titre}`)
      }
      setModal(false)
    } finally { setSaving(false) }
  }

  const handleDelete = async (t) => {
    if (!peutSupprimer) return
    if (!window.confirm(`Supprimer la tâche "${t.titre}" ?`)) return
    await removeItem('projet_taches', t.id)
    await audit('projet', 'tache_supprimee', t.titre)
  }

  const PROGRESSION = { a_faire: 'en_cours', en_cours: 'en_revision', en_revision: 'terminee' }

  const avancer = async (t) => {
    const next = PROGRESSION[t.statut]
    if (!next) return
    // Le bouton n'est qu'une icône : on confirme avant de clore la tâche.
    if (next === 'terminee' && !window.confirm(`Valider la tâche « ${t.titre} » comme terminée ?`)) return
    await setItem('projet_taches', t.id, { ...t, statut: next, updatedAt: Date.now() })
    await audit('projet', 'tache_modifiee', `${t.titre} → ${next}`)
  }

  const [reportId, setReportId]     = useState(null)
  const [nouvelleDate, setNouvelleDate] = useState('')

  // Révision du montant arrêté — garde une trace (ancien/nouveau/motif) au lieu
  // d'écraser silencieusement la valeur, utile en cas de litige ou de contrôle budgétaire.
  const [revision, setRevision]   = useState(null)
  const [revMontant, setRevMontant] = useState('')
  const [revMotif, setRevMotif]     = useState('')
  const [revSaving, setRevSaving]   = useState(false)

  const ouvrirRevision = (t) => { setRevision(t); setRevMontant(String(t.montantPrevu ?? '')); setRevMotif('') }

  const confirmerRevision = async () => {
    if (!revision) return
    const nouveau = Number(revMontant)
    if (!nouveau || nouveau <= 0 || !revMotif.trim()) return
    setRevSaving(true)
    try {
      const ancien = Number(revision.montantPrevu) || 0
      const revisions = [
        ...(revision.revisionsMontant || []),
        { id: `rev_${Date.now()}`, ancien, nouveau, motif: revMotif.trim(), date: Date.now(), auteur: user?.nom || user?.login || null }
      ]
      await setItem('projet_taches', revision.id, { ...revision, montantPrevu: nouveau, revisionsMontant: revisions, updatedAt: Date.now() })
      await audit('projet', 'tache_montant_revise', `${revision.titre} : ${formatMoney(ancien)} → ${formatMoney(nouveau)} (${revMotif.trim()})`)
      setRevision(null)
      setDetail((d) => (d && d.id === revision.id ? { ...d, montantPrevu: nouveau, revisionsMontant: revisions } : d))
    } finally { setRevSaving(false) }
  }

  const ouvrirReport = (t) => {
    setReportId(t.id)
    setNouvelleDate(t.echeance ? new Date(t.echeance).toISOString().slice(0, 10) : '')
  }

  const confirmerReport = async (t) => {
    if (!nouvelleDate) return
    await setItem('projet_taches', t.id, { ...t, echeance: new Date(nouvelleDate).getTime(), updatedAt: Date.now() })
    await audit('projet', 'tache_modifiee', `${t.titre} : reportée au ${nouvelleDate}`)
    setReportId(null)
  }

  return (
    <div className="space-y-4">
      <BandeauVolet couleur="#0d9488" icone={ListChecks} titre="Tâches"
        sous={`${taches.length} tâche${taches.length > 1 ? 's' : ''} · ${taches.filter(tacheEnRetard).length} en retard`}
        pied={<>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Tâche, projet, personne…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          <BoutonBande icone={SlidersHorizontal} plein={filtresOuverts || nbFiltres > 0} onClick={() => setFiltresOuverts((v) => !v)}>
            Filtres{nbFiltres > 0 ? ` (${nbFiltres})` : ''}
          </BoutonBande>
          {nomConnecte && (
            <BoutonBande icone={UserRound} plein={mesTaches} onClick={() => setMesTaches((v) => !v)}>Mes tâches</BoutonBande>
          )}
        </>}>
        {!isReadOnlyRole(role) && <BoutonBande icone={Plus} anime onClick={openCreate}>Nouvelle tâche</BoutonBande>}
      </BandeauVolet>

      {filtresOuverts && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select aria-label="Filtrer par projet" className={STYLE_FILTRE}
            value={filtreProjet} onChange={(e) => setFiltreProjet(e.target.value)}>
            <option value="">Tous les projets</option>
            {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
          <select aria-label="Filtrer par statut" className={STYLE_FILTRE}
            value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}>
            <option value="">Tous les statuts</option>
            {Object.entries(STATUTS_TACHE).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {phasesDisponibles.length > 0 && (
            <select aria-label="Filtrer par phase" className={STYLE_FILTRE}
              value={filtrePhase} onChange={(e) => setFiltrePhase(e.target.value)}>
              <option value="">Toutes les phases</option>
              {phasesDisponibles.map((ph) => <option key={ph} value={ph}>{ph}</option>)}
            </select>
          )}
          {chefsDeProjet.length > 0 && (
            <select aria-label="Filtrer par chef de projet" className={STYLE_FILTRE}
              value={filtreResponsable} onChange={(e) => setFiltreResponsable(e.target.value)}>
              <option value="">Tous les chefs de projet</option>
              {chefsDeProjet.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
        </div>
      )}

      {barreSecteurs}

      <PillTabs taille="sm" accent="#0d9488" className="!flex-nowrap overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&>button]:shrink-0"
        active={vue || (demande ? 'toutes' : '')} onChange={(id) => setVue((v) => (v === id ? '' : id))} tabs={[
        { id: 'toutes',    label: `Toutes (${liste.length})`,                                icone: LayoutList },
        { id: 'ouvertes',  label: `À finir (${liste.filter(tacheOuverte).length})`,          icone: Loader },
        { id: 'retard',    label: `En retard (${liste.filter(tacheEnRetard).length})`,       icone: AlarmClock, accent: '#dc2626' },
        { id: 'terminees', label: `Terminées (${liste.filter(VUES.terminees).length})`,      icone: CheckCircle2, accent: '#16a34a' }
      ]} />

      {!demande ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-gray-500">Faites une recherche, ou choisissez un secteur ou un état.</p>
            <button type="button" onClick={() => setVue('toutes')} className="puce-verre pj-puce rounded-xl px-4 py-2 text-sm font-bold">
              Afficher toutes les tâches
            </button>
          </div>
        </Card>
      ) : !listeVue.length ? (
        <Card><p className="py-10 text-center text-sm text-gray-400">Aucune tâche trouvée.</p></Card>
      ) : (
        <>
          {(groupes.length > 1 || peutMasquer) && (
            <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
              <span>{groupes.length} projet{groupes.length > 1 ? 's' : ''}</span>
              <span className="flex shrink-0 gap-3">
                {groupes.length > 1 && (
                  <button type="button" onClick={() => setBascule(Object.fromEntries(groupes.map((g) => [g.id, !toutDeplie])))}
                    className="font-bold text-teal-700 hover:underline">
                    {toutDeplie ? 'Tout replier' : 'Tout ouvrir'}
                  </button>
                )}
                {peutMasquer && <button type="button" onClick={masquer} className="font-bold text-gray-500 hover:underline">Masquer</button>}
              </span>
            </div>
          )}
          <ListeTaches groupes={groupes} ouvert={estOuvert} verseParTache={verseParTache}
            onBasculer={(id) => setBascule((b) => ({ ...b, [id]: !estOuvert(id) }))}
            ligne={(t) => ({
              onOuvrir: setDetail,
              onModifier: openEdit,
              onSupprimer: peutSupprimer ? handleDelete : null,
              onAvancer: PROGRESSION[t.statut] && (peutSoumettreValider || t.statut === 'a_faire') ? avancer : null,
              onReporter: ouvrirReport,
              report: reportId === t.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="date" aria-label="Nouvelle échéance"
                    className="rounded-lg border border-amber-300 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                    value={nouvelleDate} onChange={(e) => setNouvelleDate(e.target.value)} />
                  <button type="button" onClick={() => confirmerReport(t)} className="pj-pilule pj-ambre">Confirmer</button>
                  <button type="button" onClick={() => setReportId(null)} className="text-xs text-gray-400 hover:text-gray-600">Annuler</button>
                </div>
              )
            })} />
        </>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Modifier la tâche' : 'Nouvelle tâche'}
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-200/75 backdrop-blur-2xl backdrop-saturate-200">
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">📋 L'essentiel</p>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Titre *</label>
              <ChampAutocomplete
                value={form.titre}
                onChange={(v) => setForm((f) => ({ ...f, titre: v }))}
                suggestions={tachesSuggestions(projets.find((p) => p.id === form.projetId)?.type)}
                placeholder="Choisir une suggestion ou saisir…"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Projet</label>
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.projetId} onChange={(e) => setForm((f) => ({ ...f, projetId: e.target.value }))}>
                  <option value="">Sélectionner un projet</option>
                  {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                </select>
              </div>
              {(() => {
                const projetForm = projets.find((p) => p.id === form.projetId)
                const typeProjet = projetForm?.type
                const secteurProjet = projetForm ? secteurEffectif(projetForm)?.id : null
                // Les étapes déjà utilisées sur CE projet passent en premier dans les suggestions —
                // évite de retaper une variante/typo (ex: "demarage" vs "demarrage") pour la même
                // étape — puis celles par type de projet, puis celles par secteur (utile quand le
                // type ne donne pas de bonnes suggestions, ex. logistique/garderie). Simple saisie
                // libre toujours possible : ce ne sont que des suggestions (ChampAutocomplete).
                const phasesDuProjet = [...new Set(taches.filter((t) => t.projetId === form.projetId).map((t) => t.phase).filter(Boolean))]
                // Volailles : les étapes du cycle d'élevage sont les catégories proposées en premier.
                const race = projetForm ? raceDe(projetForm) : null
                const cycle = race ? RACES[race].etapes.map(([n]) => n) : []
                const suggestions = [...new Set([...cycle, ...phasesDuProjet, ...etapesDefaut(typeProjet), ...etapesSecteurDefaut(secteurProjet)])]
                return (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-600">{libelleEtape(typeProjet)}</label>
                    <ChampAutocomplete
                      value={form.phase}
                      onChange={(v) => setForm((f) => ({ ...f, phase: v }))}
                      suggestions={suggestions}
                      placeholder={suggestions[0] ? `ex : ${suggestions[0]}` : 'Regroupement libre'}
                    />
                  </div>
                )
              })()}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Assigné à</label>
                <ChampAssignee
                  value={form.assignee}
                  onChange={(v) => setForm((f) => ({ ...f, assignee: v }))}
                  users={users}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Échéance</label>
                <input type="date" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.echeance} onChange={(e) => setForm((f) => ({ ...f, echeance: e.target.value }))} />
              </div>
              {peutSaisirMontant && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Montant arrêté (FCFA) *</label>
                  <input type="number" min="0"
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 ${form.montantPrevu !== '' && !montantValide ? 'border-red-300' : 'border-gray-200'}`}
                    placeholder="Montant total convenu avec le prestataire"
                    value={form.montantPrevu} onChange={(e) => setForm((f) => ({ ...f, montantPrevu: e.target.value }))} />
                  {form.montantPrevu !== '' && !montantValide && (
                    <p className="mt-1 text-[11px] text-red-500">Le montant doit être supérieur à 0.</p>
                  )}
                </div>
              )}
            </div>
          </div>

          <PlusDeDetails contenu="Statut, priorité, début, note, prestataire, versement, pièces jointes" ouvertAuDepart={!!editing}>
            <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
              <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">⚙️ Détails</p>
              <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Statut</label>
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.statut} onChange={(e) => setForm((f) => ({ ...f, statut: e.target.value }))}>
                  {Object.entries(STATUTS_TACHE).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Priorité</label>
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.priorite} onChange={(e) => setForm((f) => ({ ...f, priorite: e.target.value }))}>
                  {Object.entries(PRIORITES).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Date de début</label>
                <input type="date" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.dateDebut} onChange={(e) => setForm((f) => ({ ...f, dateDebut: e.target.value }))} />
              </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Note (détails)</label>
                <textarea rows={3}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  placeholder="Nature exacte des travaux, conditions, matériaux, remarques…"
                  value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
              </div>
            </div>

          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">🔧 Coordonnées du prestataire</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Nom du prestataire</label>
                <input list="prestataires-connus-taches" autoComplete="off"
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  placeholder="ex: Kofi Adjovi"
                  value={form.prestataireNom}
                  onChange={(e) => {
                    const val = e.target.value
                    const coord = coordPrestataires.get(val.trim().toLowerCase())
                    setForm((f) => ({
                      ...f, prestataireNom: val,
                      prestataireTelephone: f.prestataireTelephone || coord?.telephone || f.prestataireTelephone,
                      prestataireMetier:    f.prestataireMetier    || coord?.metier    || f.prestataireMetier
                    }))
                  }} />
                <datalist id="prestataires-connus-taches">
                  {prestatairesConnus.map((n) => <option key={n} value={n} />)}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Téléphone</label>
                <input className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  placeholder="ex: 90 00 00 00"
                  value={form.prestataireTelephone} onChange={(e) => setForm((f) => ({ ...f, prestataireTelephone: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-600">Métier / Spécialité</label>
                <ChampMetier
                  value={form.prestataireMetier}
                  onChange={(v) => setForm((f) => ({ ...f, prestataireMetier: v }))}
                />
              </div>
            </div>
          </div>

          {peutSaisirMontant && (
            <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <Wallet size={14} className="text-teal-600" /> {editing ? 'Nouveau versement' : 'Versement initial'}
                <span className="text-xs font-normal text-gray-400">(optionnel)</span>
              </div>
              <p className="text-[11px] text-gray-500 -mt-1">
                {editing
                  ? "Renseigne un montant pour enregistrer un nouveau versement pour cette tâche : il s'ajoutera automatiquement au volet Dépenses, en plus des versements déjà effectués. Laisse à 0 (ou vide) si tu ne veux rien ajouter."
                  : "Renseigne un montant pour enregistrer tout de suite un premier versement : il s'ajoutera automatiquement au volet Dépenses, lié à cette tâche. Laisse à 0 (ou vide) s'il n'y a pas encore de paiement."}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Montant versé (FCFA)</label>
                  <input type="number" min="0" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                    placeholder="0"
                    value={form.versementMontant} onChange={(e) => setForm((f) => ({ ...f, versementMontant: e.target.value }))} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Type de paiement</label>
                  <select className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none"
                    value={form.versementType} onChange={(e) => setForm((f) => ({ ...f, versementType: e.target.value }))}>
                    {Object.entries(TYPES_PAIEMENT_PRESTA).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Date du versement</label>
                  <input type="date" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none"
                    value={form.versementDate} onChange={(e) => setForm((f) => ({ ...f, versementDate: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  Source de financement <span className="font-normal text-gray-400">: qui paie ce versement ?</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {SOURCES_FIN.map((s) => (
                    <button key={s.id} type="button" onClick={() => setForm((f) => ({ ...f, versementSource: s.id }))}
                      data-actif={form.versementSource === s.id} style={{ '--puce': s.id === 'pau' ? '#7c3aed' : '#0d9488' }}
                      className="puce-verre rounded-xl px-3 py-1.5 text-xs font-bold">
                      {form.versementSource === s.id ? '✓ ' : ''}{s.id === 'pau' ? '💜 ' : ''}{s.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-gray-400">« Apport du PAU » remonte automatiquement dans E-DÉPENSES (suivi de l'apport du promoteur).</p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            {editingLive ? (
              <PiecesJointes
                pieces={editingLive.pieces || []}
                onAdd={(piece) => ajouterPiece(editingLive, piece)}
                onRemove={(piece) => retirerPiece(editingLive, piece)}
                noDelete={!peutSupprimer}
                label="📎 Pièces jointes (factures, devis…)"
                rubriques={RUBRIQUES_TACHE}
              />
            ) : (
              // Nouvelle tâche : pas encore d'id, donc les pièces sont bufferisées
              // localement dans le formulaire et enregistrées avec la tâche à la
              // création (cf. handleSave) — plus besoin d'enregistrer puis rouvrir.
              <PiecesJointes
                pieces={form.piecesEnAttente || []}
                onAdd={(piece) => setForm((f) => ({ ...f, piecesEnAttente: [...(f.piecesEnAttente || []), { ...piece, id: `pj_${Date.now()}` }] }))}
                onRemove={(piece) => setForm((f) => ({ ...f, piecesEnAttente: (f.piecesEnAttente || []).filter((p) => p.id !== piece.id) }))}
                label="📎 Pièces jointes (factures, devis…)"
                rubriques={RUBRIQUES_TACHE}
              />
            )}
          </div>
          </PlusDeDetails>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving || !formValide}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </div>
        </div>
      </Modal>

      {/* ── Fiche détail d'une tâche ── */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Détail de la tâche"
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-300/75 backdrop-blur-2xl backdrop-saturate-200">
        {detail && (() => {
          const projet = projets.find((p) => p.id === detail.projetId)
          const enRetard = detail.statut !== 'terminee' && detail.statut !== 'annulee' && echeanceDepassee(detail.echeance)
          const prevu = Number(detail.montantPrevu) || 0
          const verse = verseParTache[detail.id] || 0
          const reste = prevu - verse
          const pctPaye = prevu > 0 ? Math.min(100, Math.round((verse / prevu) * 100)) : 0
          const versements = depenses
            .filter((d) => d.tacheId === detail.id)
            .sort((a, b) => (b.date || 0) - (a.date || 0))
          return (
            <div className="space-y-4">
              {/* En-tête glassmorphism — nom de la tâche bien visible */}
              <div className="relative overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
                style={{ background: 'linear-gradient(135deg, rgba(13,148,136,0.92) 0%, rgba(15,84,80,0.88) 100%)' }}>
                <p className="text-lg font-extrabold leading-snug">{detail.titre}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {STATUTS_TACHE[detail.statut]?.label}
                  </span>
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {PRIORITES[detail.priorite]?.label}
                  </span>
                  {enRetard && (
                    <span className="rounded-full border border-red-200/50 bg-red-500/80 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                      En retard
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                {projet && <div><span className="text-gray-500">Projet : </span><span className="font-semibold text-teal-700">{projet.nom}{projet.lieu ? ` : ${projet.lieu}` : ''}</span></div>}
                {detail.phase && <div><span className="text-gray-500">{libelleEtape(projet?.type)} : </span><span className="font-semibold">{detail.phase}</span></div>}
                <div><span className="text-gray-500">Assigné à : </span><span className="font-semibold">{detail.assignee || 'Non précisé'}</span></div>
                <div><span className="text-gray-500">Date de début : </span><span className="font-semibold">{detail.dateDebut ? formatDateShort(detail.dateDebut) : 'Non précisée'}</span></div>
                <div><span className="text-gray-500">Échéance : </span><span className={`font-semibold ${enRetard ? 'text-red-500' : ''}`}>{detail.echeance ? formatDateShort(detail.echeance) : 'Non précisée'}</span></div>
                <div><span className="text-gray-500">Créée le : </span><span className="font-semibold">{detail.createdAt ? formatDateShort(detail.createdAt) : 'Non précisée'}</span></div>
              </div>

              {detail.note && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Note</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{detail.note}</p>
                </div>
              )}

              {(detail.prestataireNom || detail.prestataireMetier || detail.prestataireTelephone) && (
                <div className="rounded-2xl border border-teal-100/70 bg-teal-50/60 p-3 shadow-sm backdrop-blur-sm">
                  <p className="mb-1 text-xs font-bold uppercase text-teal-700">Prestataire</p>
                  <p className="text-sm text-gray-700">
                    {detail.prestataireNom || 'Nom non précisé'}
                    {detail.prestataireMetier && ` : ${METIERS_PRESTATAIRE.find((m) => m.id === detail.prestataireMetier)?.label || detail.prestataireMetier}`}
                  </p>
                  {detail.prestataireTelephone && <p className="text-sm text-gray-500">{detail.prestataireTelephone}</p>}
                </div>
              )}

              {(prevu > 0 || verse > 0) && (
                <div className="rounded-2xl border border-teal-100/70 bg-teal-50/60 p-3 shadow-sm backdrop-blur-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase text-teal-700">Suivi financier</p>
                    {peutSaisirMontant && (
                      <button onClick={() => ouvrirRevision(detail)}
                        className="pj-pilule pj-pilule--contour pj-teal">
                        Réviser le montant
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="text-gray-600">Arrêté : <span className="font-semibold text-gray-800">{formatMoney(prevu)}</span></span>
                    <span className="text-gray-600">Versé : <span className="font-semibold text-teal-700">{formatMoney(verse)}</span></span>
                    <span className="text-gray-600">Reste : <span className={`font-semibold ${reste > 0 ? 'text-amber-600' : 'text-green-600'}`}>{formatMoney(reste > 0 ? reste : 0)}</span></span>
                  </div>
                  {prevu > 0 && (
                    <>
                      <div className="mt-2 h-1.5 rounded-full bg-gray-100">
                        <div className={`h-1.5 rounded-full transition-all ${reste <= 0 ? 'bg-green-500' : 'bg-teal-500'}`} style={{ width: `${pctPaye}%` }} />
                      </div>
                      <div className="mt-1">
                        {reste <= 0
                          ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">✓ Soldé</span>
                          : verse > 0
                            ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Tranche versée</span>
                            : <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-500">Non payé</span>
                        }
                      </div>
                    </>
                  )}

                  {versements.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="text-xs font-semibold text-gray-500">Versements</p>
                      {versements.map((d) => (
                        <div key={d.id} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-sm">
                          <span className="text-gray-500">{d.date ? formatDateShort(d.date) : 'Sans date'}</span>
                          <span className="text-gray-600">{TYPES_PAIEMENT_PRESTA[d.typePaiement || 'total']?.label || 'Somme totale'}</span>
                          <span className="font-mono font-bold text-gray-700">{formatMoney(d.montant)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(detail.revisionsMontant || []).length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-teal-100 pt-2">
                      <p className="text-xs font-semibold text-gray-500">Historique des révisions du montant arrêté</p>
                      {[...detail.revisionsMontant].sort((a, b) => (b.date || 0) - (a.date || 0)).map((r) => (
                        <div key={r.id} className="rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-gray-500">{formatMoney(r.ancien)} → <span className="font-mono font-bold text-gray-700">{formatMoney(r.nouveau)}</span></span>
                            <span className="text-gray-400">{formatDateShort(r.date)}</span>
                          </div>
                          <p className="mt-0.5 text-gray-600">{r.motif}</p>
                          <p className="text-[10px] text-gray-400">par {r.auteur || 'auteur inconnu'}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detail.pieces?.length > 0 && (
                <PiecesJointes pieces={detail.pieces} noAdd noDelete label="📎 Pièces jointes" />
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setDetail(null)}>Fermer</Button>
                <Button onClick={() => { openEdit(detail); setDetail(null) }}>Modifier</Button>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Révision du montant arrêté */}
      <Modal open={!!revision} onClose={() => setRevision(null)} title={revision ? `Réviser le montant : ${revision.titre}` : 'Réviser le montant'}>
        {revision && (
          <div className="space-y-3">
            <p className="text-sm text-gray-500">
              Montant actuel : <b className="text-gray-700">{formatMoney(revision.montantPrevu)}</b>
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Nouveau montant arrêté (FCFA) *</label>
              <input type="number" min="0" autoFocus
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                value={revMontant} onChange={(e) => setRevMontant(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Motif de la révision *</label>
              <textarea rows={2}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                placeholder="ex : Ajout de main d'œuvre suite à la visite du 15/07 (détails supplémentaires constatés sur site)"
                value={revMotif} onChange={(e) => setRevMotif(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setRevision(null)}>Annuler</Button>
              <Button onClick={confirmerRevision} disabled={revSaving || !revMontant || Number(revMontant) <= 0 || !revMotif.trim()}>
                {revSaving ? 'Enregistrement…' : 'Confirmer la révision'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
