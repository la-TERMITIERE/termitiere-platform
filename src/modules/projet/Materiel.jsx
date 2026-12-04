// Matériel projet — suivi du matériel présent sur chantier, contrôlé par le chef
// de projet (outillage, véhicules, gros équipement, consommables…). Liste
// indépendante du référentiel Maxi Logistique.
//
// Les consommables (ciment, sable…) ont un stock NUMÉRIQUE : chaque entrée
// (livraison) augmente le stock, chaque sortie (utilisation) le diminue. Le
// stock actuel = somme des entrées − somme des sorties (jamais négatif).
import { useState, useMemo, useEffect } from 'react'
import { Plus, Pencil, Trash2, Wrench, CheckCircle2, AlertTriangle, XCircle, RotateCcw, PlusCircle, MinusCircle, Ban, Warehouse, ChevronRight, FileSpreadsheet, Package, Truck, HardHat, Box } from 'lucide-react'
import Card from '../../shared/ui/Card'
import PillTabs from '../../shared/ui/PillTabs'
import BandeauVolet, { BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import Badge from '../../shared/ui/Badge'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import FormGroup from '../../shared/forms/FormGroup'
import ChampAutocomplete from '../../shared/forms/ChampAutocomplete'
import { useCollection } from '../../hooks/useFirestore'
import { addItem, setItem, removeItem, updateItem } from '../../core/db'
import { useAuth } from '../../hooks/useAuth'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { formatDateShort, formatDateTime, todayStr } from '../../utils/formatters'
import { canExportExcel, isReadOnlyRole } from '../../core/roles'
import { exportRapportExcel } from '../../utils/excelReport'
import { marquerVoletVu } from './vues'
import { projetsVisibles, scopeParProjetsOuGlobal, parCreationDesc, peutSupprimerEgpro } from './logic'
import CartesSecteur, { EnTeteChoix, grouperParSecteur, idSecteur, SANS_SECTEUR } from './CartesSecteur'

const CATEGORIES_MATERIEL = [
  { id: 'consommable',     label: 'Consommable (ciment, sable…)' },
  { id: 'outillage',       label: 'Outillage'        },
  { id: 'vehicule',        label: 'Véhicule'          },
  { id: 'gros_equipement', label: 'Gros équipement'   },
  { id: 'autre',           label: 'Autre'             }
]

const UNITES_SUGGESTIONS = ['sac', 'unité', 'm³', 'litre', 'kg', 'tonne', 'brouette']

const ETATS_MATERIEL = {
  bon_etat:     { label: 'Bon état',      tone: 'success' },
  a_reparer:    { label: 'À réparer',     tone: 'warning' },
  hors_service: { label: 'Hors service',  tone: 'danger'  }
}

const STATUTS_MATERIEL = {
  sur_site:  { label: 'Sur site',  tone: 'info'    },
  retourne:  { label: 'Retourné',  tone: 'neutral' },
  perdu:     { label: 'Perdu',     tone: 'danger'  }
}

const VIDE = {
  projetId: '', magasinId: '', nom: '', categorie: 'consommable', unite: '',
  quantiteInitiale: '', etat: 'bon_etat', dateEntree: '', note: ''
}

const VIDE_MAGASIN = { projetId: '', nom: '', description: '' }

const ICONES_CATEGORIE = { consommable: Package, outillage: Wrench, vehicule: Truck, gros_equipement: HardHat, autre: Box }
const MAGASIN_COULEUR = '#0e7490'
// Carte d'entrée pour les magasins sans projet.
const DEPOTS = 'depots'
const STYLE_FILTRE = 'min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'

// Pseudo-magasin — regroupe le matériel hérité d'avant l'introduction des
// magasins (jamais classé) afin qu'il reste visible plutôt que de disparaître.
const SANS_MAGASIN = '__sans_magasin__'

// Sentinelle des sélecteurs « Projet » : un magasin (et son matériel) peut rester
// général, sans chantier précis — ex. un dépôt central de l'entreprise. Uniquement une
// valeur d'UI ; converti en `projetId: ''` avant tout enregistrement (jamais persistée).
const SANS_PROJET = '__sans_projet__'

// Stock = somme des entrées − somme des sorties, recalculé à partir de
// l'historique des mouvements (source unique de vérité — jamais négatif).
function calculerStock(mouvements = []) {
  const total = mouvements.reduce((s, mv) => s + (mv.type === 'entree' ? Number(mv.quantite) || 0 : -(Number(mv.quantite) || 0)), 0)
  return Math.max(0, total)
}

// Total cumulé des sorties (quantité déjà utilisée/consommée) — affiché à côté du reste.
function calculerSorties(mouvements = []) {
  return mouvements.reduce((s, mv) => s + (mv.type === 'sortie' ? Number(mv.quantite) || 0 : 0), 0)
}

// Total cumulé des entrées (quantité livrée/reçue depuis le début).
function calculerEntrees(mouvements = []) {
  return mouvements.reduce((s, mv) => s + (mv.type === 'entree' ? Number(mv.quantite) || 0 : 0), 0)
}

export default function Materiel() {
  const { data: projetsTous }   = useCollection('projets')
  const { data: materielsTous } = useCollection('projet_materiels')
  const { data: magasinsTous }  = useCollection('projet_magasins')
  const { user, role } = useAuth()
  // Le superviseur crée/modifie/suit le matériel, mais ne supprime rien.
  // Accès complet pour la secrétaire/l'agent, sauf la suppression (réservée).
  const peutSupprimer = peutSupprimerEgpro(role)
  useEffect(() => { marquerVoletVu(user?.uid, 'projetMateriel') }, [user?.uid])

  // Cloisonnement : un chef de projet ne voit que le matériel de ses projets — plus les
  // magasins/matériel « généraux », sans projet (cf. scopeParProjetsOuGlobal).
  // Le plus récemment créé en premier — visible en haut des sélecteurs sans scroller.
  const projets   = useMemo(() => [...projetsVisibles(projetsTous, user, role)].sort(parCreationDesc), [projetsTous, user, role])
  const materiels = useMemo(() => scopeParProjetsOuGlobal(materielsTous, projets), [materielsTous, projets])
  // Magasins : chaque matériel doit désormais appartenir à un magasin — celui-ci peut
  // être rattaché à un projet, ou rester « général » (SANS_PROJET, sans projetId) pour
  // un dépôt/entrepôt de l'entreprise non lié à un chantier précis.
  const magasins  = useMemo(() => scopeParProjetsOuGlobal(magasinsTous, projets), [magasinsTous, projets])
  const magasinsDuProjet = (projetId) => magasins.filter((mg) => projetId === SANS_PROJET ? !mg.projetId : mg.projetId === projetId)
  const nomMagasin = (id) => magasins.find((mg) => mg.id === id)?.nom || null
  const projetDeMagasin = (mg) => projets.find((p) => p.id === mg?.projetId) || null

  // Petit récapitulatif (nb de matériels, catégories dominantes, alertes d'état)
  // affiché sur chaque vignette de magasin, avant même d'y entrer.
  const statsMagasin = (magasinId) => {
    const items = magasinId === SANS_MAGASIN
      ? materiels.filter((m) => !m.magasinId || !magasins.find((mg) => mg.id === m.magasinId))
      : materiels.filter((m) => m.magasinId === magasinId)
    const parCategorie = {}
    items.forEach((m) => { parCategorie[m.categorie] = (parCategorie[m.categorie] || 0) + 1 })
    const topCategories = Object.entries(parCategorie).sort((a, b) => b[1] - a[1]).slice(0, 3)
    const alertes = items.filter((m) => m.etat === 'a_reparer' || m.etat === 'hors_service').length
    return { total: items.length, topCategories, alertes }
  }

  const [secteur, setSecteur]             = useState('') // '' : les cartes ; sinon un secteur ou « dépôts généraux »
  const [recherche, setRecherche]         = useState('')
  // Magasin actuellement ouvert — tant qu'aucun n'est choisi, on affiche la
  // liste des magasins (avec récap) plutôt que le matériel directement.
  const [magasinActif, setMagasinActif]   = useState(null)
  const magasinCourant = magasins.find((mg) => mg.id === magasinActif) || null
  // Si le magasin ouvert vient d'être supprimé, on revient à la liste des magasins.
  useEffect(() => {
    if (magasinActif && magasinActif !== SANS_MAGASIN && !magasins.find((mg) => mg.id === magasinActif)) setMagasinActif(null)
  }, [magasinActif, magasins])
  const [filtreCategorie, setFiltreCateg] = useState('')
  const [filtreStatut, setFiltreStatut]   = useState('sur_site')
  const [triMateriel, setTriMateriel]     = useState('date') // 'date' (plus récent d'abord) | 'nom' (A→Z)
  const [modal, setModal]     = useState(false)
  const [form, setForm]       = useState(VIDE)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving]   = useState(false)
  const [mouvement, setMouvement]   = useState(null) // { materiel, type: 'entree' | 'sortie' }
  const [mvtQte, setMvtQte]         = useState('')
  const [mvtNote, setMvtNote]       = useState('')
  const [detail, setDetail] = useState(null)

  // ── Magasins (gestion complète — création/renommage/suppression) ──
  const [modalMagasins, setModalMagasins]     = useState(false)
  const [magasinProjetId, setMagasinProjetId] = useState('')
  const [formMagasin, setFormMagasin]         = useState(VIDE_MAGASIN)
  const [editingMagasin, setEditingMagasin]   = useState(null)
  const [savingMagasin, setSavingMagasin]     = useState(false)
  // Création rapide d'un magasin depuis le formulaire Matériel, quand le projet
  // choisi n'en a encore aucun — évite d'aller-retour vers la gestion complète.
  const [nouveauMagasinNom, setNouveauMagasinNom] = useState('')
  const [creationMagasinRapide, setCreationMagasinRapide] = useState(false)

  const ouvrirGestionMagasins = () => {
    setMagasinProjetId(projets[0]?.id || SANS_PROJET)
    setFormMagasin(VIDE_MAGASIN); setEditingMagasin(null)
    setModalMagasins(true)
  }
  const openEditMagasin = (mg) => { setFormMagasin({ projetId: mg.projetId || SANS_PROJET, nom: mg.nom, description: mg.description || '' }); setEditingMagasin(mg) }
  const annulerEditionMagasin = () => { setFormMagasin({ ...VIDE_MAGASIN, projetId: magasinProjetId }); setEditingMagasin(null) }

  const handleSaveMagasin = async () => {
    if (!formMagasin.nom.trim()) return
    setSavingMagasin(true)
    try {
      // SANS_PROJET n'est qu'une valeur d'UI (sélecteur) — jamais persistée telle quelle :
      // un magasin général s'enregistre avec `projetId: ''`.
      const projetId = formMagasin.projetId === SANS_PROJET ? '' : formMagasin.projetId
      if (editingMagasin) {
        await setItem('projet_magasins', editingMagasin.id, { ...editingMagasin, ...formMagasin, projetId, nom: formMagasin.nom.trim() })
        await audit('projet', 'magasin_modifie', formMagasin.nom)
      } else {
        await addItem('projet_magasins', {
          ...formMagasin, projetId, nom: formMagasin.nom.trim(), createdAt: Date.now(),
          creePar: user?.nom || user?.login || null
        })
        await audit('projet', 'magasin_ajoute', formMagasin.nom)
      }
      setFormMagasin({ ...VIDE_MAGASIN, projetId: magasinProjetId })
      setEditingMagasin(null)
    } finally { setSavingMagasin(false) }
  }

  const handleDeleteMagasin = async (mg) => {
    if (!peutSupprimer) return
    const materielsDedans = materiels.filter((m) => m.magasinId === mg.id)
    if (materielsDedans.length > 0) {
      toast.error(`Impossible : ${materielsDedans.length} matériel(s) sont encore dans "${mg.nom}".`)
      return
    }
    if (!window.confirm(`Supprimer le magasin "${mg.nom}" ?`)) return
    await removeItem('projet_magasins', mg.id)
    await audit('projet', 'magasin_supprime', mg.nom)
  }

  // Créé le magasin ET le sélectionne immédiatement dans le formulaire Matériel —
  // c'est le chemin "avant de saisir un matériel, on crée d'abord son magasin".
  const creerMagasinRapide = async () => {
    if (!nouveauMagasinNom.trim() || !form.projetId) return
    setCreationMagasinRapide(true)
    try {
      const id = `mag_${Date.now()}`
      await setItem('projet_magasins', id, {
        id, projetId: form.projetId === SANS_PROJET ? '' : form.projetId, nom: nouveauMagasinNom.trim(), description: '',
        createdAt: Date.now(), creePar: user?.nom || user?.login || null
      })
      await audit('projet', 'magasin_ajoute', nouveauMagasinNom.trim())
      setForm((f) => ({ ...f, magasinId: id }))
      setNouveauMagasinNom('')
    } finally { setCreationMagasinRapide(false) }
  }

  // Matériel du magasin actuellement ouvert (ou du panier "sans magasin").
  const materielsDuMagasinActif = useMemo(() => {
    if (magasinActif === SANS_MAGASIN) return materiels.filter((m) => !m.magasinId || !magasins.find((mg) => mg.id === m.magasinId))
    return materiels.filter((m) => m.magasinId === magasinActif)
  }, [materiels, magasins, magasinActif])

  const liste = useMemo(() =>
    materielsDuMagasinActif
      .filter((m) => !filtreCategorie || m.categorie === filtreCategorie)
      .filter((m) => !filtreStatut    || m.statut    === filtreStatut)
      .sort((a, b) => triMateriel === 'nom'
        ? (a.nom || '').localeCompare(b.nom || '')
        : (b.createdAt || 0) - (a.createdAt || 0)),
  [materielsDuMagasinActif, filtreCategorie, filtreStatut, triMateriel])

  // Scopé au magasin ouvert (pastilles de statut dans la vue détail).
  const compteur = (statut) => materielsDuMagasinActif.filter((m) => m.statut === statut).length
  // Global, tous magasins confondus (bandeau d'en-tête).
  const compteurGlobal = (statut) => materiels.filter((m) => m.statut === statut).length
  const catLabel = (id) => CATEGORIES_MATERIEL.find((c) => c.id === id)?.label || id

  // Export Excel d'un magasin : TOUS ses matériels et matériaux avec leurs mouvements.
  //  - « Récapitulatif » : une ligne par matériel (stock initial, entrées, sorties, stock actuel) ;
  //  - « Mouvements par matériel » : pour chaque matériel, dans l'ordre chronologique, chaque entrée
  //    et chaque sortie avec le stock après le mouvement, puis une ligne de total.
  // Le stock initial est le mouvement « Stock initial » créé à l'ajout du matériel.
  function exporterMateriauxExcel(portee) {
    const items = [...(portee === 'tous' ? materiels : materielsDuMagasinActif)]
      .sort((a, b) => (nomMagasin(a.magasinId) || '').localeCompare(nomMagasin(b.magasinId) || '') || (a.nom || '').localeCompare(b.nom || ''))
    const estInitial = (mv) => mv.type === 'entree' && (mv.note || '').trim().toLowerCase() === 'stock initial'
    const chrono = (m) => [...(m.mouvements || [])].sort((x, y) => (x.date || 0) - (y.date || 0))
    const qte = (mv) => Number(mv.quantite) || 0

    const recap = items.map((m) => {
      const mv = m.mouvements || []
      const initial = mv.filter(estInitial).reduce((t, x) => t + qte(x), 0)
      const entrees = mv.filter((x) => x.type === 'entree' && !estInitial(x)).reduce((t, x) => t + qte(x), 0)
      const sorties = calculerSorties(mv)
      const dernier = mv.reduce((d, x) => Math.max(d, x.date || 0), 0)
      return {
        'Matériel': m.nom || '', 'Catégorie': catLabel(m.categorie), 'Unité': m.unite || '',
        'Statut': STATUTS_MATERIEL[m.statut]?.label || m.statut || '', 'État': ETATS_MATERIEL[m.etat]?.label || '',
        'Stock initial': initial, 'Entrées': entrees, 'Sorties': sorties, 'Stock actuel': calculerStock(mv),
        'Mouvements': mv.length, 'Dernier mouvement': dernier ? formatDateShort(dernier) : ''
      }
    })

    const detail = []
    items.forEach((m) => {
      let solde = 0
      let totalEntrees = 0
      let totalSorties = 0
      chrono(m).forEach((mv) => {
        const initial = estInitial(mv)
        const entree = mv.type === 'entree'
        solde += entree ? qte(mv) : -qte(mv)
        if (entree) totalEntrees += qte(mv); else totalSorties += qte(mv)
        detail.push({
          'Matériel': m.nom || '', 'Date': mv.date ? formatDateShort(mv.date) : '',
          'Mouvement': initial ? 'Stock initial' : entree ? 'Entrée' : 'Sortie',
          'Entrée': entree ? qte(mv) : '', 'Sortie': entree ? '' : qte(mv), 'Stock après': Math.max(0, solde),
          'Unité': m.unite || '', 'Note': mv.note || '', 'Auteur': mv.auteur || ''
        })
      })
      detail.push({
        'Matériel': `TOTAL ${m.nom || ''}`, 'Date': '', 'Mouvement': 'Total',
        'Entrée': totalEntrees, 'Sortie': totalSorties, 'Stock après': calculerStock(m.mouvements || []),
        'Unité': m.unite || '', 'Note': '', 'Auteur': ''
      })
    })

    const nomPortee = portee === 'tous' ? 'Tous les magasins' : (magasinCourant?.nom || 'Matériel non classé')
    const slug = (portee === 'tous' ? 'tous-les-magasins' : (magasinCourant?.nom || 'non-classe')).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const col = (labels, largeurs) => labels.map((k, i) => ({ key: k, label: k, width: largeurs[i] }))
    exportRapportExcel({
      filename: `materiel-${slug}-${todayStr()}.xlsx`,
      sections: [
        {
          name: 'Récapitulatif', title: `Matériel & Matériaux : ${nomPortee}`,
          subtitle: `${recap.length} matériel(s) : stock initial, entrées, sorties et stock actuel`,
          columns: col(['Matériel', 'Catégorie', 'Unité', 'Statut', 'État', 'Stock initial', 'Entrées', 'Sorties', 'Stock actuel', 'Mouvements', 'Dernier mouvement'], [30, 26, 10, 12, 14, 13, 11, 11, 13, 12, 18]),
          rows: recap
        },
        {
          name: 'Mouvements par matériel', title: `Mouvements de chaque matériel : ${nomPortee}`,
          subtitle: 'Ordre chronologique, avec le stock après chaque mouvement',
          columns: col(['Matériel', 'Date', 'Mouvement', 'Entrée', 'Sortie', 'Stock après', 'Unité', 'Note', 'Auteur'], [30, 12, 14, 10, 10, 12, 10, 34, 18]),
          rows: detail
        }
      ]
    })
  }
  const openCreate = () => {
    // Ouvert depuis un magasin précis : reprend son projet (ou SANS_PROJET s'il est
    // général) — sinon retombe sur le filtre de la liste, ou rien.
    const projetId = magasinCourant ? (magasinCourant.projetId || SANS_PROJET) : ''
    const magasinId = magasinActif && magasinActif !== SANS_MAGASIN ? magasinActif : ''
    setForm({ ...VIDE, projetId, magasinId })
    setNouveauMagasinNom(''); setEditing(null); setModal(true)
  }
  const openEdit   = (m) => {
    setForm({
      projetId: m.projetId || SANS_PROJET, magasinId: m.magasinId || '', nom: m.nom || '', categorie: m.categorie || 'consommable',
      unite: m.unite || '', quantiteInitiale: '', etat: m.etat || 'bon_etat',
      dateEntree: m.dateEntree ? new Date(m.dateEntree).toISOString().slice(0, 10) : '',
      note: m.note || ''
    })
    setNouveauMagasinNom('')
    setEditing(m); setModal(true)
  }

  const handleSave = async () => {
    if (!form.nom.trim() || !form.projetId || !form.magasinId) return
    if (!editing && form.quantiteInitiale === '') return
    setSaving(true)
    try {
      const now = Date.now()
      const { quantiteInitiale, ...rest } = form
      const payload = {
        ...rest, projetId: rest.projetId === SANS_PROJET ? '' : rest.projetId,
        nom: form.nom.trim(), unite: form.unite.trim(),
        dateEntree: form.dateEntree ? new Date(form.dateEntree).getTime() : now,
        updatedAt: now
      }
      if (editing) {
        await setItem('projet_materiels', editing.id, { ...editing, ...payload })
        await audit('projet', 'materiel_modifie', payload.nom)
      } else {
        const qteInit = Number(quantiteInitiale) || 0
        const mouvements = qteInit > 0
          ? [{ id: `mvt_${now}`, type: 'entree', quantite: qteInit, note: 'Stock initial', date: now, auteur: user?.nom || user?.login || null }]
          : []
        await addItem('projet_materiels', {
          ...payload, statut: 'sur_site', quantite: qteInit, mouvements, createdAt: now,
          responsable: user?.nom || user?.login || null, ajouteParUid: user?.uid || null
        })
        await audit('projet', 'materiel_ajoute', payload.nom)
      }
      setModal(false)
    } finally { setSaving(false) }
  }

  const handleDelete = async (m) => {
    if (!peutSupprimer) return
    if (!window.confirm(`Retirer "${m.nom}" du suivi matériel ?`)) return
    await removeItem('projet_materiels', m.id)
  }

  const changerStatut = async (m, statut) => {
    await updateItem('projet_materiels', m.id, { statut, updatedAt: Date.now() })
    await audit('projet', 'materiel_' + statut, m.nom)
  }

  const changerEtat = async (m, etat) => {
    await updateItem('projet_materiels', m.id, { etat, updatedAt: Date.now() })
  }

  // ── Mouvements de stock (entrée / sortie) — ajout, correction et suppression ──
  const ouvrirMouvement = (m, type) => { setMouvement({ materiel: m, type }); setMvtQte(''); setMvtNote('') }

  const ouvrirEditionMouvement = (m, mv) => {
    setMouvement({ materiel: m, type: mv.type, edit: mv })
    setMvtQte(String(mv.quantite))
    setMvtNote(mv.note || '')
  }

  const confirmerMouvement = async () => {
    const qte = Number(mvtQte)
    if (!mouvement || !qte || qte <= 0) return
    const { materiel, type, edit } = mouvement
    const mouvementsActuels = materiel.mouvements || []
    const nouvelleEntree = { id: edit?.id || `mvt_${Date.now()}`, type, quantite: qte, note: mvtNote.trim(), date: edit?.date || Date.now(), auteur: edit?.auteur || user?.nom || user?.login || null }
    const mouvements = edit
      ? mouvementsActuels.map((mv) => mv.id === edit.id ? nouvelleEntree : mv)
      : [...mouvementsActuels, nouvelleEntree]

    // Le stock ne doit jamais devenir négatif — on vérifie le total brut (avant
    // plafonnement) pour prévenir plutôt que de masquer silencieusement l'erreur.
    const totalBrut = mouvements.reduce((s, mv) => s + (mv.type === 'entree' ? Number(mv.quantite) || 0 : -(Number(mv.quantite) || 0)), 0)
    if (totalBrut < 0) {
      toast.error(`Cette valeur ferait passer le stock sous zéro (il resterait ${totalBrut} ${materiel.unite || 'unité(s)'}).`)
      return
    }

    await updateItem('projet_materiels', materiel.id, { quantite: calculerStock(mouvements), mouvements, updatedAt: Date.now() })
    await audit('projet', edit ? 'materiel_mouvement_corrige' : (type === 'entree' ? 'materiel_entree' : 'materiel_sortie'), `${materiel.nom} : ${qte} ${materiel.unite || ''}`)
    setMouvement(null)
  }

  const supprimerMouvement = async (materiel, mv) => {
    if (!peutSupprimer) return
    if (!window.confirm('Supprimer ce mouvement ? Le stock sera recalculé automatiquement.')) return
    const mouvements = (materiel.mouvements || []).filter((x) => x.id !== mv.id)
    await updateItem('projet_materiels', materiel.id, { quantite: calculerStock(mouvements), mouvements, updatedAt: Date.now() })
    await audit('projet', 'materiel_mouvement_supprime', `${materiel.nom} : ${mv.quantite} ${materiel.unite || ''}`)
  }

  // Pour les consommables en vrac (sable, gravier…) dont la quantité restante ne peut
  // pas être estimée précisément : déclaration directe "il n'y en a plus", sans avoir
  // à saisir une quantité exacte — ramène le stock à 0.
  const marquerEpuise = async (m) => {
    const stockActuel = calculerStock(m.mouvements || [])
    if (stockActuel <= 0) return
    if (!window.confirm(`Déclarer "${m.nom}" comme épuisé ? Le stock sera ramené à 0.`)) return
    const mouvements = [
      ...(m.mouvements || []),
      { id: `mvt_${Date.now()}`, type: 'sortie', quantite: stockActuel, note: 'Déclaré épuisé', date: Date.now(), auteur: user?.nom || user?.login || null }
    ]
    await updateItem('projet_materiels', m.id, { quantite: 0, mouvements, updatedAt: Date.now() })
    await audit('projet', 'materiel_epuise', m.nom)
  }

  const peutAjouter = !isReadOnlyRole(role)
  const orphelins = statsMagasin(SANS_MAGASIN)

  // Une carte par secteur ayant des magasins, plus les dépôts généraux et le matériel à ranger.
  const secteurDeMagasin = (mg) => { const p = projetDeMagasin(mg); return p && idSecteur(p) !== SANS_SECTEUR ? idSecteur(p) : DEPOTS }
  const groupes = [
    ...grouperParSecteur(projets),
    { id: DEPOTS, label: 'Dépôts généraux', color: MAGASIN_COULEUR, icone: Warehouse }
  ]
  const cartes = groupes
    .map((g) => {
      const siens = magasins.filter((mg) => secteurDeMagasin(mg) === g.id)
      const alertes = siens.reduce((n, mg) => n + statsMagasin(mg.id).alertes, 0)
      return { ...g, nb: siens.length, sous: siens.length > 1 ? 'magasins' : 'magasin', alerte: alertes ? `${alertes} à réparer` : '' }
    })
    .filter((c) => c.nb > 0)
  if (orphelins.total > 0) {
    cartes.push({ id: SANS_MAGASIN, label: 'Non classé', color: '#d97706', icone: AlertTriangle, nb: orphelins.total, sous: 'à ranger' })
  }
  const choisirCarte = (id) => (id === SANS_MAGASIN ? setMagasinActif(SANS_MAGASIN) : setSecteur(id))
  const carteChoisie = cartes.find((c) => c.id === secteur)
  const magasinsDuSecteur = magasins
    .filter((mg) => secteurDeMagasin(mg) === secteur)
    .sort((a, b) => (a.nom || '').localeCompare(b.nom || ''))

  // La recherche porte sur tout le matériel, quel que soit le magasin.
  const enRecherche = !!recherche.trim()
  const trouves = materiels
    .filter((m) => correspond(recherche, m.nom, catLabel(m.categorie), nomMagasin(m.magasinId), projets.find((p) => p.id === m.projetId)?.nom, m.note))
    .sort((a, b) => (a.nom || '').localeCompare(b.nom || ''))

  const ligne = (m, avecMagasin) => (
    <LigneMateriel key={m.id} m={m} magasin={avecMagasin ? nomMagasin(m.magasinId) || 'Sans magasin' : ''}
      categorie={catLabel(m.categorie)} onOuvrir={() => setDetail(m)}
      actions={peutAjouter && {
        entree: () => ouvrirMouvement(m, 'entree'), sortie: () => ouvrirMouvement(m, 'sortie'),
        epuise: () => marquerEpuise(m), modifier: () => openEdit(m),
        supprimer: peutSupprimer ? () => handleDelete(m) : null
      }} />
  )
  const enListe = (elements, avecMagasin) => (
    <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
      {elements.map((m) => ligne(m, avecMagasin))}
    </ul>
  )
  const vide = (texte, action) => (
    <Card>
      <div className="flex flex-col items-center gap-3 py-10 text-gray-400">
        <Wrench size={32} className="opacity-30" />
        <p className="text-center text-sm">{texte}</p>
        {action}
      </div>
    </Card>
  )
  const nbSurSite = compteurGlobal('sur_site')

  return (
    <div className="space-y-4">
      <BandeauVolet couleur="#0d9488" icone={Wrench} titre="Matériel & Matériaux"
        sous={`${magasins.length} magasin${magasins.length > 1 ? 's' : ''} · ${nbSurSite} matériel${nbSurSite > 1 ? 's' : ''} sur site`}
        pied={<>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Matériel, magasin, projet…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          {peutAjouter && <BoutonBande icone={Plus} onClick={openCreate}>Ajouter</BoutonBande>}
          {peutAjouter && <BoutonBande icone={Warehouse} plein={false} onClick={ouvrirGestionMagasins}>Magasins</BoutonBande>}
          {canExportExcel(role) && materiels.length > 0 && (
            <BoutonBande icone={FileSpreadsheet} plein={false} title="Récapitule les matériaux et leurs mouvements"
              onClick={() => exporterMateriauxExcel(magasinActif && !enRecherche ? magasinActif : 'tous')}>Excel</BoutonBande>
          )}
        </>} />

      {enRecherche ? (
        trouves.length ? enListe(trouves, true) : vide('Aucun matériel ne correspond.')
      ) : magasinActif ? (
        <>
          <EnTeteChoix retour={secteur ? 'Magasins' : 'Secteurs'} onRetour={() => setMagasinActif(null)}
            carte={magasinActif === SANS_MAGASIN
              ? { label: 'Matériel non classé', color: '#d97706', icone: AlertTriangle }
              : { label: magasinCourant?.nom || '', color: MAGASIN_COULEUR, icone: Warehouse }}>
            {magasinCourant && peutAjouter && (
              <button type="button" onClick={() => { setMagasinProjetId(magasinCourant.projetId || SANS_PROJET); openEditMagasin(magasinCourant); setModalMagasins(true) }}
                className="pj-ico pj-cyan" title="Modifier ce magasin" aria-label="Modifier ce magasin">
                <Pencil size={14} />
              </button>
            )}
          </EnTeteChoix>

          <PillTabs taille="sm" accent="#0d9488" active={filtreStatut || 'tous'} onChange={(v) => setFiltreStatut(v === 'tous' ? '' : v)}
            className="!flex-nowrap overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&>button]:shrink-0"
            tabs={[
              { id: 'tous', label: `Tous (${materielsDuMagasinActif.length})` },
              ...Object.entries(STATUTS_MATERIEL).map(([k, v]) => ({ id: k, label: `${v.label} (${compteur(k)})` }))
            ]} />
          <div className="flex gap-2">
            <select aria-label="Filtrer par catégorie" className={STYLE_FILTRE} value={filtreCategorie} onChange={(e) => setFiltreCateg(e.target.value)}>
              <option value="">Toutes catégories</option>
              {CATEGORIES_MATERIEL.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <select aria-label="Trier la liste" className={STYLE_FILTRE} value={triMateriel} onChange={(e) => setTriMateriel(e.target.value)}>
              <option value="date">Plus récent d'abord</option>
              <option value="nom">Nom (A à Z)</option>
            </select>
          </div>

          {liste.length
            ? enListe(liste, false)
            : vide(`Aucun matériel ${magasinActif === SANS_MAGASIN ? 'non classé' : 'dans ce magasin'}.`)}
        </>
      ) : secteur && carteChoisie ? (
        <>
          <EnTeteChoix carte={carteChoisie} onRetour={() => setSecteur('')} />
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
            {magasinsDuSecteur.map((mg) => {
              const stats = statsMagasin(mg.id)
              return (
                <li key={mg.id}>
                  <button type="button" onClick={() => setMagasinActif(mg.id)}
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 dark:hover:bg-white/5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: MAGASIN_COULEUR }}>
                      <Warehouse size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-gray-900 dark:text-gray-100">{mg.nom}</span>
                      <span className="block truncate text-[11px] text-gray-500">
                        {projetDeMagasin(mg)?.nom || 'Dépôt général'} · {stats.total} matériel{stats.total > 1 ? 's' : ''}
                      </span>
                    </span>
                    {stats.alertes > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                        <AlertTriangle size={11} aria-hidden="true" /> {stats.alertes}
                      </span>
                    )}
                    <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-gray-300" />
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : cartes.length ? (
        <CartesSecteur cartes={cartes} onChoisir={choisirCarte} />
      ) : (
        vide('Aucun magasin pour l’instant.', peutAjouter && (
          <Button size="sm" onClick={ouvrirGestionMagasins}><Plus size={14} className="mr-1" />Créer un magasin</Button>
        ))
      )}

      {/* Détail matériel/matériau */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Détail"
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-300/75 backdrop-blur-2xl backdrop-saturate-200">
        {detail && (() => {
          // Version à jour (les mouvements/statut/état ajoutés depuis la fiche doivent
          // apparaître immédiatement sans fermer la modale).
          const d = materiels.find((x) => x.id === detail.id) || detail
          const projet = projets.find((p) => p.id === d.projetId)
          const st = STATUTS_MATERIEL[d.statut] || STATUTS_MATERIEL.sur_site
          const et = ETATS_MATERIEL[d.etat] || ETATS_MATERIEL.bon_etat
          const mvts = [...(d.mouvements || [])].sort((a, b) => (b.date || 0) - (a.date || 0))
          const stock = calculerStock(d.mouvements || [])
          const sorti = calculerSorties(d.mouvements || [])
          const entre = calculerEntrees(d.mouvements || [])
          return (
            <div className="space-y-4">
              {/* En-tête glassmorphism — nom bien visible */}
              <div className="relative overflow-hidden rounded-2xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45),0_28px_56px_-18px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
                style={{ background: 'linear-gradient(135deg, rgba(13,148,136,0.92) 0%, rgba(15,84,80,0.88) 100%)' }}>
                <p className="font-mono text-xs text-white/70">{catLabel(d.categorie)}</p>
                <p className="mt-0.5 text-lg font-extrabold leading-snug">{d.nom}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {st.label}
                  </span>
                  <span className="rounded-full border border-white/30 bg-white/20 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                    {et.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2"><span className="text-gray-500">Projet : </span><span className="font-semibold">{projet?.nom || 'Non renseigné'}</span></div>
                <div className="col-span-2"><span className="text-gray-500">Magasin : </span><span className="font-semibold">{nomMagasin(d.magasinId) || 'Non renseigné'}</span></div>
                <div><span className="text-gray-500">Unité : </span><span className="font-semibold">{d.unite || 'unité(s)'}</span></div>
                <div><span className="text-gray-500">Arrivé le : </span><span className="font-semibold">{d.dateEntree ? formatDateShort(d.dateEntree) : 'Non renseigné'}</span></div>
                <div className="col-span-2"><span className="text-gray-500">Suivi par : </span><span className="font-semibold">{d.responsable || 'Non renseigné'}{d.createdAt ? ` · ${formatDateTime(d.createdAt)}` : ''}</span></div>
              </div>

              {d.note && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Note</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">« {d.note} »</p>
                </div>
              )}

              {/* Suivi du stock */}
              <div className="rounded-2xl border border-teal-100/70 bg-teal-50/60 p-3.5 shadow-sm backdrop-blur-sm">
                <p className="mb-2 text-xs font-bold uppercase text-teal-700">Suivi du stock</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="text-gray-500">Reçu : <b className="text-gray-700">{entre} {d.unite || 'unité(s)'}</b></span>
                  <span className="text-gray-500">Sorti : <b className="text-amber-600">{sorti} {d.unite || 'unité(s)'}</b></span>
                  <span className="text-gray-500">Reste : <b className="text-green-600">{stock} {d.unite || 'unité(s)'}</b></span>
                </div>
              </div>

              {/* Historique complet des mouvements */}
              {mvts.length > 0 && (
                <div className="border-t border-gray-100 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Historique des mouvements</p>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto">
                    {mvts.map((mv) => (
                      <div key={mv.id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <span className={mv.type === 'entree' ? 'font-semibold text-green-600' : 'font-semibold text-red-500'}>
                            {mv.type === 'entree' ? '+ ' : '− '}{mv.quantite} {d.unite || ''} {mv.note ? `: ${mv.note}` : ''}
                          </span>
                          <span className="ml-1 text-gray-400">· {formatDateShort(mv.date)} · {mv.auteur || 'Non renseigné'}</span>
                        </div>
                        <span className="flex shrink-0 items-center gap-1">
                          <button onClick={() => ouvrirEditionMouvement(d, mv)} title="Corriger ce mouvement"
                            className="pj-ico pj-ico--mini pj-teal"><Pencil size={11} /></button>
                          {peutSupprimer && (
                            <button onClick={() => supprimerMouvement(d, mv)} title="Supprimer ce mouvement"
                              className="pj-ico pj-ico--mini pj-rouge"><Trash2 size={11} /></button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* État / statut — hors consommables (outillage, véhicules, gros équipement) */}
              {d.categorie !== 'consommable' && (
                <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                  {d.etat !== 'bon_etat' && (
                    <Button size="sm" variant="outline" onClick={() => changerEtat(d, 'bon_etat')}>
                      <CheckCircle2 size={13} /> Bon état
                    </Button>
                  )}
                  {d.etat === 'bon_etat' && (
                    <Button size="sm" variant="outline" onClick={() => changerEtat(d, 'a_reparer')}>
                      <AlertTriangle size={13} /> À réparer
                    </Button>
                  )}
                  {d.etat !== 'hors_service' && (
                    <Button size="sm" variant="outline" onClick={() => changerEtat(d, 'hors_service')}>
                      <XCircle size={13} /> Hors service
                    </Button>
                  )}
                  {d.statut === 'sur_site' ? (
                    <Button size="sm" variant="outline" onClick={() => changerStatut(d, 'retourne')}>
                      <RotateCcw size={13} /> Retourné
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => changerStatut(d, 'sur_site')}>
                      Remettre sur site
                    </Button>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
                <Button onClick={() => { setDetail(null); openEdit(d) }}>
                  <Pencil size={14} className="mr-1" />Modifier
                </Button>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Modal création/édition */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Modifier le matériel' : 'Ajouter du matériel'}
        panelClassName="bg-gradient-to-br from-teal-200/85 via-teal-100/75 to-emerald-200/75 backdrop-blur-2xl backdrop-saturate-200">
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">📋 Informations</p>
            <FormGroup label="Projet" required hint="Ou « Aucun projet » pour du matériel d'un dépôt général de l'entreprise.">
              <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                value={form.projetId} onChange={(e) => { setForm((f) => ({ ...f, projetId: e.target.value, magasinId: '' })); setNouveauMagasinNom('') }}>
                <option value="">Sélectionner</option>
                <option value={SANS_PROJET}>Aucun projet (dépôt général)</option>
                {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </FormGroup>
            <FormGroup label="Magasin" required hint="Le matériel doit être rangé dans un magasin">
              {!form.projetId ? (
                <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-400">Choisissez d'abord un projet.</p>
              ) : magasinsDuProjet(form.projetId).length > 0 ? (
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.magasinId} onChange={(e) => setForm((f) => ({ ...f, magasinId: e.target.value }))}>
                  <option value="">Sélectionner</option>
                  {magasinsDuProjet(form.projetId).map((mg) => <option key={mg.id} value={mg.id}>{mg.nom}</option>)}
                </select>
              ) : (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                  <p className="text-xs font-semibold text-amber-700">Aucun magasin pour ce projet : créez-en un d'abord.</p>
                  <div className="flex gap-2">
                    <input className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                      placeholder="ex : Dépôt chantier, Container A…"
                      value={nouveauMagasinNom} onChange={(e) => setNouveauMagasinNom(e.target.value)} />
                    <Button size="sm" onClick={creerMagasinRapide} disabled={!nouveauMagasinNom.trim() || creationMagasinRapide}>
                      {creationMagasinRapide ? '…' : 'Créer'}
                    </Button>
                  </div>
                </div>
              )}
            </FormGroup>
            <FormGroup label="Matériel" required>
              <input className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                placeholder="ex : Ciment, bétonnière, marteau-piqueur…"
                value={form.nom} onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))} />
            </FormGroup>
          </div>

          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700">📦 Détails & stock</p>
            <div className="grid grid-cols-2 gap-3">
              <FormGroup label="Catégorie">
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.categorie} onChange={(e) => setForm((f) => ({ ...f, categorie: e.target.value }))}>
                  {CATEGORIES_MATERIEL.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </FormGroup>
              <FormGroup label="État">
                <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.etat} onChange={(e) => setForm((f) => ({ ...f, etat: e.target.value }))}>
                  {Object.entries(ETATS_MATERIEL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </FormGroup>
              <FormGroup label="Unité" hint="ex : sac, m³, litre">
                <ChampAutocomplete
                  value={form.unite}
                  onChange={(v) => setForm((f) => ({ ...f, unite: v }))}
                  suggestions={UNITES_SUGGESTIONS}
                  placeholder="unité"
                />
              </FormGroup>
              {!editing && (
                <FormGroup label="Quantité initiale" required hint="Stock de départ : mettre 0 si aucun stock pour l'instant">
                  <input type="number" min="0" step="any" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                    placeholder="0"
                    value={form.quantiteInitiale} onChange={(e) => setForm((f) => ({ ...f, quantiteInitiale: e.target.value }))} />
                </FormGroup>
              )}
              <FormGroup label="Arrivé le" hint="Optionnel">
                <input type="date" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  value={form.dateEntree} onChange={(e) => setForm((f) => ({ ...f, dateEntree: e.target.value }))} />
              </FormGroup>
            </div>
            {editing && (
              <p className="text-[11px] text-gray-500">Le stock se modifie via les boutons "Entrée" / "Sortie" sur la fiche, pas ici.</p>
            )}
          </div>

          <div className="rounded-2xl border border-white/55 bg-white/60 p-4 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(13,148,136,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
            <FormGroup label="Note" hint="Optionnel">
              <textarea rows={2} className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 resize-none"
                value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
            </FormGroup>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setModal(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving || !form.nom.trim() || !form.projetId || !form.magasinId || (!editing && form.quantiteInitiale === '')}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal mouvement de stock (entrée / sortie / correction) */}
      <Modal open={!!mouvement} onClose={() => setMouvement(null)}
        title={
          mouvement?.edit
            ? `Corriger ce mouvement : ${mouvement?.materiel.nom}`
            : mouvement?.type === 'entree' ? `Entrée de stock : ${mouvement?.materiel.nom}` : `Sortie de stock : ${mouvement?.materiel.nom}`
        }>
        {mouvement && (
          <div className="space-y-3">
            <p className="text-sm text-gray-500">
              Stock actuel : <b className="text-gray-700">{calculerStock(mouvement.materiel.mouvements || [])} {mouvement.materiel.unite || 'unité(s)'}</b>
            </p>
            <FormGroup label={mouvement.type === 'entree' ? 'Quantité livrée' : 'Quantité utilisée'} required>
              <input type="number" min="0" step="any" autoFocus
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                placeholder="0"
                value={mvtQte} onChange={(e) => setMvtQte(e.target.value)} />
            </FormGroup>
            <FormGroup label="Note" hint="Optionnel">
              <input className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                placeholder={mouvement.type === 'entree' ? 'ex : Livraison fournisseur X' : 'ex : Coulage dalle RDC'}
                value={mvtNote} onChange={(e) => setMvtNote(e.target.value)} />
            </FormGroup>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setMouvement(null)}>Annuler</Button>
              <Button variant={mouvement.type === 'entree' ? 'success' : 'danger'} onClick={confirmerMouvement} disabled={!mvtQte || Number(mvtQte) <= 0}>
                {mouvement.edit ? 'Enregistrer la correction' : 'Confirmer'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Gestion des magasins — création/renommage/suppression, par projet */}
      <Modal open={modalMagasins} onClose={() => setModalMagasins(false)} title="Magasins"
        panelClassName="bg-gradient-to-br from-cyan-200/85 via-cyan-100/75 to-teal-200/75 backdrop-blur-2xl backdrop-saturate-200">
        <div className="space-y-4">
          <FormGroup label="Projet" required hint="Ou « Aucun projet » pour un dépôt général de l'entreprise, non rattaché à un chantier précis.">
            <select className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
              value={magasinProjetId}
              onChange={(e) => { setMagasinProjetId(e.target.value); setFormMagasin({ ...VIDE_MAGASIN, projetId: e.target.value }); setEditingMagasin(null) }}>
              <option value="">Sélectionner</option>
              <option value={SANS_PROJET}>Aucun projet (dépôt général)</option>
              {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </FormGroup>

          {magasinProjetId && (
            <>
              <div className="space-y-1.5">
                {magasinsDuProjet(magasinProjetId).length === 0 ? (
                  <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-400">Aucun magasin pour ce projet pour l'instant.</p>
                ) : (
                  magasinsDuProjet(magasinProjetId).map((mg) => {
                    const nb = materiels.filter((m) => m.magasinId === mg.id).length
                    return (
                      <div key={mg.id} className="flex items-center justify-between gap-2 rounded-xl border border-cyan-100 bg-cyan-50/60 px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-800">{mg.nom}</p>
                          <p className="text-xs text-gray-500">{nb} matériel(s){mg.description ? ` · ${mg.description}` : ''}</p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button onClick={() => openEditMagasin(mg)} className="pj-ico pj-cyan"><Pencil size={13} /></button>
                          {peutSupprimer && (
                            <button onClick={() => handleDeleteMagasin(mg)} className="pj-ico pj-rouge"><Trash2 size={13} /></button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="rounded-2xl border border-white/55 bg-white/60 p-4 space-y-3 backdrop-blur-md shadow-[0_10px_30px_-16px_rgba(14,116,144,0.35),inset_0_1px_0_0_rgba(255,255,255,0.55)]">
                <p className="text-[11px] font-bold uppercase tracking-wide text-cyan-800">
                  {editingMagasin ? '✏️ Modifier le magasin' : '➕ Nouveau magasin'}
                </p>
                <FormGroup label="Nom" required>
                  <input className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    placeholder="ex : Dépôt chantier, Container A…"
                    value={formMagasin.nom} onChange={(e) => setFormMagasin((f) => ({ ...f, nom: e.target.value }))} />
                </FormGroup>
                <FormGroup label="Description" hint="Optionnel">
                  <input className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    placeholder="ex : Local gardienné, à l'entrée du chantier…"
                    value={formMagasin.description} onChange={(e) => setFormMagasin((f) => ({ ...f, description: e.target.value }))} />
                </FormGroup>
                <div className="flex justify-end gap-2">
                  {editingMagasin && <Button variant="ghost" size="sm" onClick={annulerEditionMagasin}>Annuler</Button>}
                  <Button size="sm" onClick={handleSaveMagasin} disabled={savingMagasin || !formMagasin.nom.trim()}>
                    {savingMagasin ? 'Enregistrement…' : editingMagasin ? 'Enregistrer' : 'Créer le magasin'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  )
}

// Un matériel sur une ligne : catégorie, nom, stock ; les boutons dessous sur petit écran.
function LigneMateriel({ m, magasin, categorie, onOuvrir, actions }) {
  const st = STATUTS_MATERIEL[m.statut] || STATUTS_MATERIEL.sur_site
  const et = ETATS_MATERIEL[m.etat] || ETATS_MATERIEL.bon_etat
  const stock = calculerStock(m.mouvements || [])
  const Icone = ICONES_CATEGORIE[m.categorie] || Box
  const alerte = m.etat === 'a_reparer' || m.etat === 'hors_service' || m.statut === 'perdu'
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <button type="button" onClick={onOuvrir}
        className="flex min-w-0 flex-1 basis-56 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${alerte ? 'bg-amber-50 text-amber-600' : 'bg-teal-50 text-teal-700'}`} title={categorie}>
          <Icone size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-gray-900 dark:text-gray-100">{m.nom}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
            {magasin && <span className="truncate">{magasin}</span>}
            {m.statut !== 'sur_site' && <span className={`font-bold ${m.statut === 'perdu' ? 'text-red-600' : ''}`}>{st.label}</span>}
            {m.etat && m.etat !== 'bon_etat' && <span className={`font-bold ${m.etat === 'hors_service' ? 'text-red-600' : 'text-amber-600'}`}>{et.label}</span>}
            <span>Reçu {calculerEntrees(m.mouvements || [])} · Sorti {calculerSorties(m.mouvements || [])}</span>
          </span>
        </span>
        <span className="shrink-0 text-right leading-tight">
          <span className={`block text-base font-extrabold ${stock > 0 ? 'text-teal-700' : 'text-red-600'}`}>{stock}</span>
          <span className="block text-[10px] text-gray-500">{m.unite || 'unité(s)'}</span>
        </span>
      </button>
      {actions && (
        <div className="ml-auto flex shrink-0 gap-1.5">
          <button type="button" onClick={actions.entree} className="pj-ico pj-vert" title="Entrée de stock" aria-label={`Entrée de stock : ${m.nom}`}>
            <PlusCircle size={15} />
          </button>
          <button type="button" onClick={actions.sortie} className="pj-ico pj-ambre" title="Sortie de stock" aria-label={`Sortie de stock : ${m.nom}`}>
            <MinusCircle size={15} />
          </button>
          {stock > 0 && (
            <button type="button" onClick={actions.epuise} className="pj-ico pj-gris" title="Épuisé (sable, gravier : quantité restante inconnue)" aria-label={`Déclarer épuisé : ${m.nom}`}>
              <Ban size={15} />
            </button>
          )}
          <button type="button" onClick={actions.modifier} className="pj-ico pj-teal" title="Modifier" aria-label={`Modifier : ${m.nom}`}>
            <Pencil size={15} />
          </button>
          {actions.supprimer && (
            <button type="button" onClick={actions.supprimer} className="pj-ico pj-rouge" title="Supprimer" aria-label={`Supprimer : ${m.nom}`}>
              <Trash2 size={15} />
            </button>
          )}
        </div>
      )}
    </li>
  )
}
