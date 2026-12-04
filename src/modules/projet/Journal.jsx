// Journal d'activité du module Projet.
// Filtré par module, pas par une liste d'actions à maintenir à la main : toute nouvelle action
// journalisée via audit('projet', ...) apparaît ici, avec un libellé générique tant qu'elle n'a
// pas d'entrée dédiée dans EVENTS.
//
// On choisit d'abord un type d'action (cartes) ; la recherche et les filtres montrent la liste directement.
//
// Deux vues complémentaires :
//  - « Journal »    : les 100 actions les plus récentes ;
//  - « Historique » : toute l'archive, rangée par jour, filtrable par projet et par type d'action.
import { useEffect, useMemo, useState } from 'react'
import {
  Activity, History, Newspaper, Plus, Pencil, Trash2, Wallet, Paperclip, Camera, FileDown, MessageSquare,
  Package, Wrench, CheckCircle2, Ban, Play, RotateCcw, AlertTriangle, ArrowDownToLine, ArrowUpFromLine,
  Warehouse, Lightbulb, Settings, SlidersHorizontal, ChevronDown, Loader2,
  FolderKanban, ListChecks
} from 'lucide-react'
import Card from '../../shared/ui/Card'
import MetaDetail from '../../shared/ui/MetaDetail'
import BandeauVolet, { OngletsBande, BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { useCollection } from '../../hooks/useFirestore'
import JournalFerme, { useJournalRefuse } from '../../shared/ui/JournalFerme'
import { parCreationDesc } from './logic'
import CartesSecteur, { EnTeteChoix, carteTous, TOUS } from './CartesSecteur'

const TEAL = '#0d9488'
const VERT = '#16a34a'
const ROUGE = '#dc2626'
const AMBRE = '#d97706'
const BLEU = '#0284c7'
const GRIS = '#64748b'
const VIOLET = '#7c3aed'

const ev = (label, icone, color) => ({ label, icone, color })

const EVENTS = {
  projet_cree:          ev('Projet créé', Plus, VERT),
  projet_modifie:       ev('Projet modifié', Pencil, TEAL),
  projet_supprime:      ev('Projet supprimé', Trash2, ROUGE),
  projet_budget_revise: ev('Budget révisé', Wallet, AMBRE),
  projet_versement_client:          ev('Versement reçu', Wallet, VERT),
  projet_versement_client_supprime: ev('Versement supprimé', Trash2, ROUGE),
  tache_creee:          ev('Tâche créée', Plus, VERT),
  tache_modifiee:       ev('Tâche modifiée', Pencil, TEAL),
  tache_supprimee:      ev('Tâche supprimée', Trash2, ROUGE),
  tache_montant_revise: ev('Montant de tâche révisé', Wallet, AMBRE),
  document_ajoute:      ev('Document ajouté', Paperclip, BLEU),
  photos_ajoutees:      ev('Photo(s) ajoutée(s)', Camera, BLEU),
  depense_ajoutee:      ev('Dépense enregistrée', Wallet, AMBRE),
  depense_justificatif_ajoute: ev('Justificatif ajouté', Paperclip, BLEU),
  depenses_purgees:     ev('Dépenses purgées', Trash2, ROUGE),
  PAU_REMBOURSEMENT:    ev('Remboursement au PAU', Wallet, VERT),
  rapport_pdf_genere:   ev('Rapport PDF généré', FileDown, GRIS),
  commentaire_ajoute:   ev('Commentaire ajouté', MessageSquare, BLEU),
  besoin_cree:          ev('Besoin signalé', Package, VIOLET),
  besoin_modifie:       ev('Besoin modifié', Pencil, TEAL),
  besoin_supprime:      ev('Besoin supprimé', Trash2, ROUGE),
  besoin_en_cours:      ev('Besoin pris en charge', Play, AMBRE),
  besoin_satisfait:     ev('Besoin satisfait', CheckCircle2, VERT),
  besoin_annule:        ev('Besoin annulé', Ban, GRIS),
  besoin_valide:        ev('Besoin validé', CheckCircle2, VERT),
  besoin_refuse:        ev('Besoin refusé', Ban, ROUGE),
  besoin_piece_ajoutee: ev('Pièce jointe à un besoin', Paperclip, BLEU),
  proposition_creee:     ev('Proposition créée', Lightbulb, VIOLET),
  proposition_modifiee:  ev('Proposition modifiée', Pencil, TEAL),
  proposition_supprimee: ev('Proposition supprimée', Trash2, ROUGE),
  magasin_ajoute:       ev('Magasin ajouté', Warehouse, VERT),
  magasin_modifie:      ev('Magasin modifié', Warehouse, TEAL),
  magasin_supprime:     ev('Magasin supprimé', Trash2, ROUGE),
  materiel_ajoute:      ev('Matériel ajouté', Wrench, VERT),
  materiel_modifie:     ev('Matériel modifié', Pencil, TEAL),
  materiel_entree:      ev('Entrée de stock', ArrowDownToLine, VERT),
  materiel_sortie:      ev('Sortie de stock', ArrowUpFromLine, AMBRE),
  materiel_epuise:      ev('Stock déclaré épuisé', Ban, ROUGE),
  materiel_mouvement_corrige:  ev('Mouvement corrigé', Pencil, TEAL),
  materiel_mouvement_supprime: ev('Mouvement supprimé', Trash2, ROUGE),
  materiel_sur_site:    ev('Matériel remis sur site', RotateCcw, TEAL),
  materiel_retourne:    ev('Matériel retourné', RotateCcw, GRIS),
  materiel_perdu:       ev('Matériel signalé perdu', AlertTriangle, ROUGE),
  seuils_modifies:      ev('Seuils d’alerte modifiés', Settings, GRIS),
  retention_modifiee:   ev('Conservation modifiée', Settings, GRIS),
  reinitialisation:     ev('Module réinitialisé', AlertTriangle, ROUGE),
  SUPPRESSION:          ev('Suppression', Trash2, ROUGE)
}

// Les cartes d'entrée : le premier type qui reconnaît l'action la prend.
const TYPES = [
  { id: 'suppressions', label: 'Suppressions', color: ROUGE,  icone: Trash2,       test: (a) => a === 'SUPPRESSION' || /supprim|purge|reinitialisation/.test(a) },
  { id: 'argent',       label: 'Argent',       color: AMBRE,  icone: Wallet,       test: (a) => /^depense|versement|budget|montant|PAU_/.test(a) },
  { id: 'projets',      label: 'Projets',      color: TEAL,   icone: FolderKanban, test: (a) => a.startsWith('projet_') },
  { id: 'taches',       label: 'Tâches',       color: BLEU,   icone: ListChecks,   test: (a) => a.startsWith('tache_') },
  { id: 'besoins',      label: 'Besoins',      color: VIOLET, icone: Package,      test: (a) => /^(besoin|proposition)_/.test(a) },
  { id: 'materiel',     label: 'Matériel',     color: VERT,   icone: Wrench,       test: (a) => /^(materiel|magasin)_/.test(a) },
  { id: 'documents',    label: 'Documents',    color: '#0891b2', icone: Paperclip, test: (a) => /^(document|photos|commentaire|rapport)_/.test(a) },
  { id: 'autres',       label: 'Autres',       color: GRIS,   icone: Settings,     test: () => true }
]
const typeDe = (e) => TYPES.find((t) => t.test(String(e.action || ''))).id

const infos = (action) => EVENTS[action] || ev(String(action || 'Action').replace(/_/g, ' '), Activity, GRIS)
const quand = (e) => e.timestamp || e.createdAt || 0
const recentDabord = (a, b) => quand(b) - quand(a)
const heure = (ms) => (ms ? new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const jourDe = (ms) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })

const STYLE_FILTRE = 'w-full min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'
const PREMIERS = 100
const JOURS_PAR_PAGE = 20

export default function Journal() {
  const { data: events, loading } = useCollection('audit_global')
  const { data: projetsTous } = useCollection('projets')
  const [onglet, setOnglet] = useState('journal')
  const [recherche, setRecherche] = useState('')
  const [filtresOuverts, setFiltresOuverts] = useState(false)
  const [nom, setNom] = useState('')
  const [projetId, setProjetId] = useState('')
  const [action, setAction] = useState('')
  const [type, setType] = useState('') // '' : les cartes ; sinon un type d'action ou « tous »
  const [jours, setJours] = useState(JOURS_PAR_PAGE)
  const refuse = useJournalRefuse(events.length)

  // « projets » : les suppressions de projets sont journalisées sous le nom de la collection.
  const duModule = useMemo(() => events.filter((e) => e.module === 'projet' || e.module === 'projets').sort(recentDabord), [events])
  const projets = useMemo(() => [...projetsTous].sort(parCreationDesc), [projetsTous])
  const noms = useMemo(() => [...new Set(duModule.map((e) => e.userNom).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [duModule])
  const actions = useMemo(() => [...new Set(duModule.map((e) => e.action).filter(Boolean))]
    .sort((a, b) => infos(a).label.localeCompare(infos(b).label)), [duModule])

  const lignes = useMemo(() => {
    const projet = projets.find((p) => p.id === projetId)
    return duModule
      .filter((e) => !nom || e.userNom === nom)
      .filter((e) => !action || e.action === action)
      .filter((e) => !projet || (e.details || '').includes(projet.nom) || (e.details || '').includes(projet.id))
      .filter((e) => correspond(recherche, infos(e.action).label, e.details, e.userNom))
  }, [duModule, nom, action, projetId, projets, recherche])

  useEffect(() => { setJours(JOURS_PAR_PAGE) }, [nom, action, projetId, recherche, type])

  const historique = onglet === 'historique'
  const duType = useMemo(() => lignes.filter((e) => !type || type === TOUS || typeDe(e) === type), [lignes, type])
  const groupes = useMemo(() => {
    const parJour = new Map()
    ;(historique ? duType : duType.slice(0, PREMIERS)).forEach((e) => {
      const cle = jourDe(quand(e))
      if (!parJour.has(cle)) parJour.set(cle, [])
      parJour.get(cle).push(e)
    })
    return [...parJour.entries()]
  }, [duType, historique])

  const montres = historique ? groupes.slice(0, jours) : groupes
  const restants = groupes.length - montres.length
  const nbFiltres = [nom, projetId, action].filter(Boolean).length
  const aujourdhui = jourDe(Date.now())

  const surLesCartes = !type && !recherche.trim() && !nbFiltres
  const base = historique ? duModule : duModule.slice(0, PREMIERS)
  const cartes = [
    ...TYPES.map((t) => {
      const nb = base.filter((e) => typeDe(e) === t.id).length
      return { ...t, nb, sous: nb > 1 ? 'actions' : 'action' }
    }).filter((c) => c.nb > 0),
    { ...carteTous, nb: base.length, sous: base.length > 1 ? 'actions' : 'action' }
  ]
  const carteChoisie = type === TOUS ? carteTous : TYPES.find((t) => t.id === type)

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={TEAL} icone={historique ? History : Newspaper} titre={historique ? 'Historique' : 'Journal'}
        sous={historique
          ? `${lignes.length} action${lignes.length > 1 ? 's' : ''} : toute l’activité des projets`
          : 'Les dernières actions sur les projets'}
        pied={!refuse && <>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Action, détail, personne…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          <BoutonBande icone={SlidersHorizontal} plein={filtresOuverts || nbFiltres > 0} onClick={() => setFiltresOuverts((v) => !v)}>
            Filtres{nbFiltres > 0 ? ` (${nbFiltres})` : ''}
          </BoutonBande>
        </>}>
        <OngletsBande valeur={onglet} onChange={setOnglet}
          options={[{ id: 'journal', label: 'Journal' }, { id: 'historique', label: 'Historique' }]} />
      </BandeauVolet>

      {filtresOuverts && !refuse && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select aria-label="Filtrer par personne" className={STYLE_FILTRE} value={nom} onChange={(e) => setNom(e.target.value)}>
            <option value="">Toutes les personnes</option>
            {noms.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select aria-label="Filtrer par projet" className={STYLE_FILTRE} value={projetId} onChange={(e) => setProjetId(e.target.value)}>
            <option value="">Tous les projets</option>
            {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
          <select aria-label="Filtrer par action" className={STYLE_FILTRE} value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Toutes les actions</option>
            {actions.map((a) => <option key={a} value={a}>{infos(a).label}</option>)}
          </select>
        </div>
      )}

      {!surLesCartes && carteChoisie && !refuse && (
        <EnTeteChoix carte={carteChoisie} retour="Types" onRetour={() => { setType(''); setRecherche('') }} />
      )}

      {refuse ? (
        <JournalFerme chemin="/projet/journal" types={TYPES.filter((t) => t.id !== 'autres')} />
      ) : loading ? (
        <Card><p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400"><Loader2 size={15} className="animate-spin" />Chargement…</p></Card>
      ) : surLesCartes && duModule.length > 0 ? (
        <CartesSecteur cartes={cartes} onChoisir={setType} />
      ) : !groupes.length ? (
        <Card><p className="py-10 text-center text-sm text-gray-400">{duModule.length ? 'Aucune action ne correspond.' : 'Aucune activité enregistrée pour les projets.'}</p></Card>
      ) : (
        <div className="space-y-3">
          {montres.map(([jour, evenements]) => (
            <section key={jour} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
              <h3 className="flex items-center justify-between gap-2 bg-teal-50/70 px-3 py-1.5 text-xs font-extrabold text-teal-800 first-letter:uppercase dark:bg-white/5 dark:text-teal-300">
                <span className="first-letter:uppercase">{jour === aujourdhui ? 'Aujourd’hui' : jour}</span>
                <span className="rounded-full bg-white px-2 text-[11px] dark:bg-white/10">{evenements.length}</span>
              </h3>
              <ul className="divide-y divide-gray-100 dark:divide-white/10">
                {evenements.map((e, i) => <Ligne key={e.id || i} e={e} />)}
              </ul>
            </section>
          ))}
          {restants > 0 && (
            <button type="button" onClick={() => setJours((n) => n + JOURS_PAR_PAGE)}
              className="pj-pilule pj-pilule--contour pj-teal pj-pilule--grande mx-auto">
              Voir les jours plus anciens ({restants})
            </button>
          )}
          {!historique && duType.length > PREMIERS && (
            <button type="button" onClick={() => setOnglet('historique')}
              className="pj-pilule pj-pilule--contour pj-teal pj-pilule--grande mx-auto">
              Tout voir dans l’historique
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Ligne({ e }) {
  const [ouvert, setOuvert] = useState(false)
  const { label, icone: Icone, color } = infos(e.action)
  return (
    <li className="px-3 py-2">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${color}1f`, color }}>
          <Icone size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-gray-800 dark:text-gray-100">{label}</p>
          {e.details && <p className="break-words text-xs text-gray-600 dark:text-gray-300">{e.details}</p>}
          <p className="text-[11px] text-gray-400">{e.userNom || 'Système'} · {heure(quand(e))}</p>
        </div>
        {e.meta && (
          <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} className="pj-ico pj-gris shrink-0" title="Détail" aria-label={`Détail : ${label}`}>
            <ChevronDown size={14} className={`transition-transform ${ouvert ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {ouvert && e.meta && <div className="mt-2 overflow-x-auto text-xs"><MetaDetail meta={e.meta} /></div>}
    </li>
  )
}
