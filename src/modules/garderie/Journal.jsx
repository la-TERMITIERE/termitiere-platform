// Journal d'activité de la Garderie. Deux vues :
//  - « Journal »    : les actions de la période choisie, avec export Excel ;
//  - « Historique » : toute l'archive, sans limite de période.
// On choisit d'abord un type d'action (cartes) ; la recherche et les filtres montrent la liste directement.
import { useEffect, useMemo, useState } from 'react'
import {
  Activity, History, BookOpen, Baby, CalendarCheck, Wallet, AlertTriangle, Users, ListChecks,
  Settings, Trash2, LayoutGrid, FileSpreadsheet, SlidersHorizontal, ChevronDown, ArrowLeft, Loader2
} from 'lucide-react'
import Card from '../../shared/ui/Card'
import MetaDetail from '../../shared/ui/MetaDetail'
import Select from '../../shared/forms/Select'
import BandeauVolet, { OngletsBande, BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import JournalFerme, { useJournalRefuse } from '../../shared/ui/JournalFerme'
import { usePeriodSelect } from '../../shared/ui/PeriodSelect'
import { useCollection } from '../../hooks/useFirestore'
import { exportRapportExcel } from '../../utils/excelReport'
import { formatDateTime, formatDateShort, extraireMontantFCFA } from '../../utils/formatters'

const ORANGE = '#E8390E'
const VERT = '#16a34a'
const AMBRE = '#d97706'
const BLEU = '#0284c7'
const ROUGE = '#dc2626'
const VIOLET = '#7c3aed'
const GRIS = '#64748b'

const EVENTS = {
  ENFANT_CREATE:              'Enfant inscrit',
  ENFANT_EDIT:                'Fiche enfant modifiée',
  PERSONNEL_CREATE:           'Personnel ajouté',
  PERSONNEL_EDIT:             'Personnel modifié',
  PERSONNEL_POINTAGE_ARRIVEE: 'Arrivée personnel',
  PERSONNEL_POINTAGE_DEPART:  'Départ personnel',
  PRESENCE_ARRIVEE:           'Arrivée enfant',
  PRESENCE_DEPART:            'Départ enfant',
  PRESENCE_STATUT:            'Statut présence',
  PAIEMENT_CREATE:            'Paiement enregistré',
  PAIEMENT_EDIT:              'Paiement modifié',
  INCIDENT_CREATE:            'Incident signalé',
  INCIDENT_EDIT:              'Incident modifié',
  INCIDENT_RESOLU:            'Incident résolu',
  PARAMS_SAVE:                'Paramètres modifiés',
  TACHE_ROUTINE_COCHEE:       'Tâche routinière vérifiée',
  TACHE_ROUTINE_CREATE:       'Tâche routinière ajoutée',
  TACHE_ROUTINE_EDIT:         'Tâche routinière modifiée',
  TACHE_ROUTINE_DELETE:       'Tâche routinière supprimée',
  TACHES_ROUTINE_SEED:        'Tâches routinières importées',
  BANQUE_MOUVEMENT_CREATE:    'Mouvement bancaire enregistré',
  BANQUE_MOUVEMENT_EDIT:      'Mouvement bancaire modifié',
  BANQUE_MOUVEMENT_DELETE:    'Mouvement bancaire supprimé',
  BANQUE_SOLDE_INITIAL:       'Solde d’ouverture modifié',
  SUPPRESSION:                'Suppression'
}

// Les cartes : le premier type qui reconnaît l'action la prend.
const TYPES = [
  { id: 'suppressions', label: 'Suppressions', color: ROUGE,  icone: Trash2,        test: (a) => /SUPPRESSION|DELETE/.test(a) },
  { id: 'enfants',      label: 'Enfants',      color: ORANGE, icone: Baby,          test: (a) => a.startsWith('ENFANT_') },
  { id: 'presences',    label: 'Présences',    color: VERT,   icone: CalendarCheck, test: (a) => /^PRESENCE_|POINTAGE/.test(a) },
  { id: 'paiements',    label: 'Paiements',    color: AMBRE,  icone: Wallet,        test: (a) => /^(PAIEMENT|BANQUE)_/.test(a) },
  { id: 'incidents',    label: 'Incidents',    color: VIOLET, icone: AlertTriangle, test: (a) => a.startsWith('INCIDENT_') },
  { id: 'personnel',    label: 'Personnel',    color: BLEU,   icone: Users,         test: (a) => a.startsWith('PERSONNEL_') },
  { id: 'taches',       label: 'Tâches',       color: '#0891b2', icone: ListChecks, test: (a) => /^TACHES?_/.test(a) },
  { id: 'autres',       label: 'Autres',       color: GRIS,   icone: Settings,      test: () => true }
]
const TOUS = { id: 'tous', label: 'Tous', color: '#0d9488', icone: LayoutGrid }

const typeDe = (e) => TYPES.find((t) => t.test(String(e.action || '')))
const libelle = (a) => EVENTS[a] || String(a || 'Action').replace(/_/g, ' ').toLowerCase()
const quand = (e) => (typeof e.timestamp === 'number' ? e.timestamp : (e.createdAt || 0))
const jourISO = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '')
const jourDe = (ms) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
const heure = (ms) => (ms ? new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
// Détail lisible, même quand un ancien enregistrement contient un objet utilisateur.
const texte = (v) => {
  if (v == null) return ''
  if (typeof v !== 'object') return String(v)
  if (v.nom) return `par ${v.nom}`
  if (v.login) return v.login
  try { return JSON.stringify(v) } catch { return '' }
}

const JOURS_PAR_PAGE = 20

export default function Journal() {
  const { data: events, loading } = useCollection('audit_global')
  const refuse = useJournalRefuse(events.length)
  const [onglet, setOnglet] = useState('journal')
  const [recherche, setRecherche] = useState('')
  const [filtresOuverts, setFiltresOuverts] = useState(false)
  const [qui, setQui] = useState('')
  const [type, setType] = useState('') // '' : les cartes
  const [jours, setJours] = useState(JOURS_PAR_PAGE)
  const { start, end, node: choixPeriode } = usePeriodSelect('mois')
  const historique = onglet === 'historique'

  const duModule = useMemo(() => events
    .filter((e) => e.module === 'garderie' && e.action !== 'CONNEXION')
    .sort((a, b) => quand(b) - quand(a)),
  [events])
  const personnes = useMemo(() => [...new Set(duModule.map((e) => e.userNom).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [duModule])
  const base = useMemo(() => (historique ? duModule : duModule.filter((e) => {
    const jour = jourISO(quand(e))
    return jour >= start && jour <= end
  })), [duModule, historique, start, end])
  const lignes = useMemo(() => base
    .filter((e) => !qui || e.userNom === qui)
    .filter((e) => correspond(recherche, libelle(e.action), texte(e.details), e.userNom)),
  [base, qui, recherche])

  useEffect(() => { setJours(JOURS_PAR_PAGE) }, [qui, recherche, type, onglet, start, end])

  const carteChoisie = type === TOUS.id ? TOUS : TYPES.find((t) => t.id === type)
  const surLesCartes = !type && !recherche.trim() && !qui
  const montrees = useMemo(() => lignes.filter((e) => !type || type === TOUS.id || typeDe(e).id === type), [lignes, type])
  const groupes = useMemo(() => {
    const parJour = new Map()
    montrees.forEach((e) => {
      const cle = jourDe(quand(e))
      if (!parJour.has(cle)) parJour.set(cle, [])
      parJour.get(cle).push(e)
    })
    return [...parJour.entries()]
  }, [montrees])
  const cartes = [
    ...TYPES.map((t) => ({ ...t, nb: base.filter((e) => typeDe(e) === t).length })).filter((c) => c.nb > 0),
    { ...TOUS, nb: base.length }
  ]
  const aujourdhui = jourDe(Date.now())

  function exporterExcel() {
    const rows = montrees.map((l) => ({
      'Date / Heure': formatDateTime(quand(l)),
      Utilisateur: l.userNom || 'Non renseigné',
      Rôle: l.userRole || 'Non renseigné',
      Événement: libelle(l.action),
      Détails: texte(l.details),
      'Montant (FCFA)': extraireMontantFCFA(l.details)
    }))
    const periode = historique ? 'Tout l’historique' : `du ${formatDateShort(start)} au ${formatDateShort(end)}`
    exportRapportExcel({
      theme: 'garderie',
      filename: historique ? 'journal-garderie-complet.xlsx' : `journal-garderie-${start}_${end}.xlsx`,
      sections: [{
        id: 'journal', name: 'Journal Garderie',
        title: 'Journal d\'activité : Garderie',
        subtitle: `Période : ${periode} · ${rows.length} événement(s)`,
        columns: [
          { key: 'Date / Heure', label: 'Date / Heure', width: 20 },
          { key: 'Utilisateur', label: 'Utilisateur', width: 20 },
          { key: 'Rôle', label: 'Rôle', width: 14 },
          { key: 'Événement', label: 'Événement', width: 28 },
          { key: 'Détails', label: 'Détails', width: 40 },
          { key: 'Montant (FCFA)', label: 'Montant (FCFA)', width: 16, type: 'number' }
        ],
        rows
      }]
    })
  }

  const attente = loading && !events.length

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={ORANGE} icone={historique ? History : BookOpen} titre={historique ? 'Historique' : 'Journal'}
        sous={refuse || attente ? 'Les actions enregistrées dans la Garderie'
          : `${base.length} action${base.length > 1 ? 's' : ''} ${historique ? 'depuis le début' : 'sur la période'}`}
        pied={!refuse && <>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Action, détail, personne…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          <BoutonBande icone={SlidersHorizontal} plein={filtresOuverts || !!qui} onClick={() => setFiltresOuverts((v) => !v)}>
            {historique ? 'Filtres' : 'Période et filtres'}
          </BoutonBande>
          <BoutonBande icone={FileSpreadsheet} plein={false} disabled={!montrees.length} onClick={exporterExcel}>Excel</BoutonBande>
        </>}>
        <OngletsBande valeur={onglet} onChange={setOnglet}
          options={[{ id: 'journal', label: 'Journal' }, { id: 'historique', label: 'Historique' }]} />
      </BandeauVolet>

      {filtresOuverts && !refuse && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-orange-100 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-white/5">
          {!historique && choixPeriode}
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-600">Personne</label>
            <Select className="w-auto" value={qui} onChange={(e) => setQui(e.target.value)}>
              <option value="">Toutes</option>
              {personnes.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </div>
        </div>
      )}

      {!refuse && !surLesCartes && carteChoisie && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => { setType(''); setRecherche(''); setQui('') }}
            className="inline-flex items-center gap-1 rounded-full border border-orange-200 px-3 py-1.5 text-xs font-bold text-orange-600 hover:bg-orange-100">
            <ArrowLeft size={13} aria-hidden="true" /> Types
          </button>
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold" style={{ color: carteChoisie.color }}>
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: carteChoisie.color }}>
              <carteChoisie.icone size={14} aria-hidden="true" />
            </span>
            {carteChoisie.label}
          </span>
        </div>
      )}

      {refuse ? (
        <JournalFerme chemin="/garderie/journal" types={TYPES.filter((t) => t.id !== 'autres')} />
      ) : attente ? (
        <Card><p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400"><Loader2 size={15} className="animate-spin" />Chargement…</p></Card>
      ) : !base.length ? (
        <Vide texte={historique ? 'Aucune action enregistrée pour le moment.' : 'Aucune action sur la période. Changez la période ou ouvrez l’historique.'} />
      ) : surLesCartes ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {cartes.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setType(c.id)} aria-label={`${c.label} : ${c.nb} action${c.nb > 1 ? 's' : ''}`}
                className="flex h-full w-full flex-col items-center gap-1 rounded-2xl border bg-white px-1.5 py-3 text-center shadow-sm transition-transform hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 dark:bg-white/5"
                style={{ borderColor: `${c.color}55`, backgroundImage: `linear-gradient(160deg, ${c.color}26 0%, ${c.color}0a 55%, transparent 100%)` }}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: c.color, boxShadow: `0 8px 16px -6px ${c.color}` }}>
                  <c.icone size={19} aria-hidden="true" />
                </span>
                <span className="w-full truncate text-xs font-extrabold text-gray-800 dark:text-gray-100">{c.label}</span>
                <span className="text-lg font-extrabold leading-none" style={{ color: c.color }}>{c.nb}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : !groupes.length ? (
        <Vide texte="Aucune action ne correspond." />
      ) : (
        <div className="space-y-3">
          {groupes.slice(0, jours).map(([jour, liste]) => (
            <section key={jour} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/5">
              <h3 className="flex items-center justify-between gap-2 bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-orange-800 dark:bg-white/5 dark:text-orange-300">
                <span className="first-letter:uppercase">{jour === aujourdhui ? 'Aujourd’hui' : jour}</span>
                <span className="rounded-full bg-white px-2 text-[11px] dark:bg-white/10">{liste.length}</span>
              </h3>
              <ul className="divide-y divide-gray-100 dark:divide-white/10">
                {liste.map((e, i) => <Ligne key={e.id || i} e={e} />)}
              </ul>
            </section>
          ))}
          {groupes.length > jours && (
            <button type="button" onClick={() => setJours((n) => n + JOURS_PAR_PAGE)}
              className="mx-auto block rounded-full border border-orange-200 px-4 py-2 text-xs font-bold text-orange-600 hover:bg-orange-100">
              Voir les jours plus anciens ({groupes.length - jours})
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Vide({ texte: message }) {
  return (
    <Card>
      <div className="flex flex-col items-center gap-2 py-10 text-gray-400">
        <Activity size={30} className="opacity-30" />
        <p className="px-4 text-center text-sm">{message}</p>
      </div>
    </Card>
  )
}

function Ligne({ e }) {
  const [ouvert, setOuvert] = useState(false)
  const { color, icone: Icone } = typeDe(e)
  const nom = libelle(e.action)
  const detail = texte(e.details)
  const aUnDetail = e.meta && typeof e.meta === 'object' && Object.keys(e.meta).length > 0
  return (
    <li className="px-3 py-2">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${color}1f`, color }}>
          <Icone size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-gray-800 first-letter:uppercase dark:text-gray-100">{nom}</p>
          {detail && <p className="break-words text-xs text-gray-600 dark:text-gray-300">{detail}</p>}
          <p className="text-[11px] text-gray-400">{e.userNom || 'Système'}{e.userRole ? ` · ${e.userRole}` : ''} · {heure(quand(e))}</p>
        </div>
        {aUnDetail && (
          <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} title="Détail" aria-label={`Détail : ${nom}`}
            className="shrink-0 rounded-full border border-gray-200 p-1.5 text-gray-500 hover:bg-gray-100 dark:border-white/10">
            <ChevronDown size={14} className={`transition-transform ${ouvert ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {ouvert && aUnDetail && <div className="mt-2 overflow-x-auto text-xs"><MetaDetail meta={e.meta} /></div>}
    </li>
  )
}
