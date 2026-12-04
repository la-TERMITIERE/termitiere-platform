// Documents : pièces jointes (du projet et de ses tâches). On choisit d'abord un secteur (cartes),
// puis ses documents s'affichent projet par projet ; la recherche les montre tous. Ajout dans une fenêtre
// avec une légende optionnelle (pour aider la direction à s'y retrouver).
import { useState, useMemo, useEffect, useRef } from 'react'
import { FileText, FolderOpen, Image as ImageIcon, Eye, Trash2, Plus, Paperclip, Loader2, ListChecks } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Modal from '../../shared/ui/Modal'
import PillTabs from '../../shared/ui/PillTabs'
import BandeauVolet, { BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { useCollection } from '../../hooks/useFirestore'
import { updateItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { useAuthStore } from '../../core/auth'
import { isReadOnlyRole } from '../../core/roles'
import { lireFichier, ouvrirPiece, formatTaille } from '../../utils/fichiers'
import { formatDateShort } from '../../utils/formatters'
import { marquerVoletVu } from './vues'
import { projetsVisibles, scopeParProjets, parCreationDesc, peutSupprimerEgpro } from './logic'
import DossierProjet from './DossierProjet'
import CartesSecteur, { EnTeteChoix, grouperParSecteur, idSecteur, carteTous, TOUS } from './CartesSecteur'

const TEAL = '#0d9488'

const RUBRIQUES = [
  { id: 'cahier_charges', label: 'Cahier des charges' },
  { id: 'contrat',        label: 'Contrat / Accord'   },
  { id: 'rapport',        label: 'Rapport'             },
  { id: 'devis',          label: 'Devis / Facture'     },
  { id: 'plan',           label: 'Plan / Schéma'       },
  { id: 'autre',          label: 'Autre'               }
]

const STYLE_CHAMP = 'w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'

export default function Documents() {
  const { data: projetsTous } = useCollection('projets')
  const { data: tachesTous }  = useCollection('projet_taches')
  const { user, role } = useAuthStore()
  // Le superviseur consulte, mais ne supprime pas.
  // Accès complet pour la secrétaire/l'agent, sauf la suppression (réservée).
  const peutSupprimer = peutSupprimerEgpro(role)
  const peutAjouter = !isReadOnlyRole(role)
  useEffect(() => { marquerVoletVu(user?.uid, 'projetDocuments') }, [user?.uid])

  // Cloisonnement : un chef de projet ne voit que ses projets et leurs tâches.
  // Le plus récemment créé en premier.
  const projets = useMemo(() => [...projetsVisibles(projetsTous, user, role)].sort(parCreationDesc), [projetsTous, user, role])
  const taches  = useMemo(() => scopeParProjets(tachesTous, projets), [tachesTous, projets])

  const [recherche, setRecherche] = useState('')
  const [rubrique, setRubrique] = useState('')
  const [ouverts, setOuverts] = useState({})
  const [secteur, setSecteur] = useState('') // '' : les cartes
  const [ajout, setAjout] = useState(null) // identifiant du projet pré-choisi, '' si aucun

  // Toutes les pièces, avec leur projet et, le cas échéant, leur tâche.
  const pieces = useMemo(() => projets.flatMap((p) => [
    ...(p.pieces || []).map((piece) => ({ piece, projet: p, tache: null })),
    ...taches.filter((t) => t.projetId === p.id)
      .flatMap((t) => (t.pieces || []).map((piece) => ({ piece, projet: p, tache: t })))
  ]), [projets, taches])

  const cherchees = pieces.filter(({ piece, projet, tache }) =>
    correspond(recherche, piece.nom, piece.legende, piece.rubriqueLabel, piece.proprietaire, projet.nom, tache?.titre))
  const duSecteur = cherchees.filter(({ projet }) => !secteur || secteur === TOUS || idSecteur(projet) === secteur)
  const affichees = duSecteur.filter(({ piece }) => !rubrique || piece.rubrique === rubrique)

  const surLesCartes = !secteur && !recherche.trim()
  const secteurs = grouperParSecteur(projets)
  const cartes = secteurs
    .map((s) => {
      const nb = pieces.filter((x) => idSecteur(x.projet) === s.id).length
      return { ...s, nb, sous: nb > 1 ? 'documents' : 'document' }
    })
    .filter((c) => c.nb > 0)
  if (cartes.length > 1 || cartes.reduce((n, c) => n + c.nb, 0) < pieces.length) {
    cartes.push({ ...carteTous, nb: pieces.length, sous: pieces.length > 1 ? 'documents' : 'document' })
  }
  const carteChoisie = cartes.find((c) => c.id === secteur)
  const revenir = () => { setSecteur(''); setRubrique(''); setRecherche('') }

  const dossiers = projets
    .map((p) => ({
      projet: p,
      lignes: affichees.filter((x) => x.projet.id === p.id).sort((a, b) => (b.piece.createdAt || 0) - (a.piece.createdAt || 0))
    }))
    .filter((d) => d.lignes.length > 0)

  // Le secteur est déjà choisi : ses documents sont montrés d'emblée.
  const deplie = (id) => ouverts[id] ?? true

  const supprimer = async ({ piece, projet, tache }) => {
    if (!peutSupprimer) return
    if (!window.confirm(`Supprimer "${piece.nom}" ?`)) return
    const cible = tache || projet
    const restantes = (cible.pieces || []).filter((pc) => pc.id !== piece.id)
    await updateItem(tache ? 'projet_taches' : 'projets', cible.id, { pieces: restantes, updatedAt: Date.now() })
  }

  const rubriquesUtiles = RUBRIQUES.filter((r) => duSecteur.some((x) => x.piece.rubrique === r.id) || rubrique === r.id)

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={TEAL} icone={FileText} titre="Documents"
        sous={`${pieces.length} document${pieces.length > 1 ? 's' : ''} : contrats, devis, plans, rapports`}
        pied={<>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Document, projet, tâche…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          {peutAjouter && projets.length > 0 && (
            <BoutonBande icone={Plus} onClick={() => setAjout('')}>Ajouter un document</BoutonBande>
          )}
        </>} />

      {!surLesCartes && carteChoisie && <EnTeteChoix carte={carteChoisie} onRetour={revenir} />}

      {!surLesCartes && rubriquesUtiles.length > 0 && (
        <PillTabs taille="sm" accent={TEAL} active={rubrique} onChange={setRubrique}
          className="!flex-nowrap overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&>button]:shrink-0"
          tabs={[
            { id: '', label: `Toutes (${duSecteur.length})` },
            ...rubriquesUtiles.map((r) => ({ id: r.id, label: `${r.label} (${duSecteur.filter((x) => x.piece.rubrique === r.id).length})` }))
          ]} />
      )}

      {surLesCartes && cartes.length > 0 ? (
        <CartesSecteur cartes={cartes} onChoisir={setSecteur} />
      ) : !dossiers.length ? (
        <Card>
          <div className="flex flex-col items-center gap-2 py-10 text-gray-400">
            <FolderOpen size={32} className="opacity-30" />
            <p className="text-center text-sm">{pieces.length ? 'Aucun document ne correspond.' : 'Aucun document pour le moment.'}</p>
          </div>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {dossiers.map(({ projet, lignes }) => (
            <DossierProjet key={projet.id} projet={projet} ouvert={deplie(projet.id)}
              onBasculer={() => setOuverts((o) => ({ ...o, [projet.id]: !deplie(projet.id) }))}
              sous={`${lignes.length} document${lignes.length > 1 ? 's' : ''}`}
              action={peutAjouter && (
                <button type="button" onClick={() => setAjout(projet.id)} className="pj-ico pj-teal shrink-0"
                  title="Ajouter un document" aria-label={`Ajouter un document à ${projet.nom}`}>
                  <Plus size={15} />
                </button>
              )}>
              <ul className="divide-y divide-gray-100 dark:divide-white/10">
                {lignes.map((x) => (
                  <LigneDocument key={`${x.tache?.id || 'p'}_${x.piece.id}`} {...x} onSupprimer={peutSupprimer ? () => supprimer(x) : null} />
                ))}
              </ul>
            </DossierProjet>
          ))}
        </div>
      )}

      {ajout !== null && (
        <AjoutDocument projets={projets} taches={taches} projetInitial={ajout} user={user}
          onClose={() => setAjout(null)}
          onAjoute={(id) => setOuverts((o) => ({ ...o, [id]: true }))} />
      )}
    </div>
  )
}

function LigneDocument({ piece, tache, onSupprimer }) {
  const estImage = (piece.type || '').startsWith('image/')
  const Icone = estImage ? ImageIcon : FileText
  return (
    <li className="flex items-center gap-2.5 px-3 py-2">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${estImage ? 'bg-sky-50 text-sky-600' : 'bg-red-50 text-red-500'}`}>
        <Icone size={15} aria-hidden="true" />
      </span>
      <button type="button" onClick={() => ouvrirPiece(piece)} className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
        <span className="block truncate text-sm font-bold text-gray-800 dark:text-gray-100" title={piece.nom}>{piece.nom}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
          {piece.rubrique && <span className="font-bold text-teal-700">{piece.rubriqueLabel || piece.rubrique}</span>}
          {tache && <span className="inline-flex min-w-0 items-center gap-1"><ListChecks size={11} aria-hidden="true" className="shrink-0" /><span className="truncate">{tache.titre}</span></span>}
          {piece.createdAt && <span>{formatDateShort(piece.createdAt)}</span>}
          {piece.taille > 0 && <span>{formatTaille(piece.taille)}</span>}
          {piece.proprietaire && <span>{piece.proprietaire}</span>}
        </span>
        {piece.legende && <span className="block truncate text-[11px] italic text-gray-500" title={piece.legende}>{piece.legende}</span>}
      </button>
      <button type="button" onClick={() => ouvrirPiece(piece)} className="pj-ico pj-teal shrink-0" title="Voir" aria-label={`Voir ${piece.nom}`}>
        <Eye size={15} />
      </button>
      {onSupprimer && (
        <button type="button" onClick={onSupprimer} className="pj-ico pj-rouge shrink-0" title="Supprimer" aria-label={`Supprimer ${piece.nom}`}>
          <Trash2 size={15} />
        </button>
      )}
    </li>
  )
}

function AjoutDocument({ projets, taches, projetInitial, user, onClose, onAjoute }) {
  const [projetId, setProjetId] = useState(projetInitial)
  const [tacheId, setTacheId] = useState('')
  const [rubrique, setRubrique] = useState('')
  const [legende, setLegende] = useState('')
  const [occupe, setOccupe] = useState(false)
  const champ = useRef(null)

  const projet = projets.find((p) => p.id === projetId) || null
  const tachesDuProjet = projet ? taches.filter((t) => t.projetId === projet.id) : []
  const tache = tachesDuProjet.find((t) => t.id === tacheId) || null

  const ajouter = async (fichiers) => {
    const liste = Array.from(fichiers || [])
    if (!projet || !liste.length) return
    setOccupe(true)
    try {
      const nouvelles = []
      for (const [i, f] of liste.entries()) {
        try {
          const piece = await lireFichier(f)
          nouvelles.push({
            ...piece,
            rubrique, rubriqueLabel: RUBRIQUES.find((r) => r.id === rubrique)?.label || '',
            proprietaire: '', legende: legende.trim(),
            id: `pj_${Date.now()}_${i}`, createdAt: Date.now(), ajouteParUid: user?.uid || null
          })
        } catch (e) { toast.error(`${f.name} : ${e.message}`) }
      }
      if (!nouvelles.length) return
      // Une seule écriture pour tout le lot : aucun fichier n'en écrase un autre.
      const cible = tache || projet
      await updateItem(tache ? 'projet_taches' : 'projets', cible.id, { pieces: [...(cible.pieces || []), ...nouvelles], updatedAt: Date.now() })
      for (const piece of nouvelles) {
        await audit('projet', 'document_ajoute', `${piece.nom} → ${projet.nom}${tache ? ` / ${tache.titre}` : ''}`)
      }
      toast.success(`${nouvelles.length} document${nouvelles.length > 1 ? 's' : ''} ajouté${nouvelles.length > 1 ? 's' : ''}`)
      onAjoute(projet.id)
      onClose()
    } finally {
      setOccupe(false)
      if (champ.current) champ.current.value = ''
    }
  }

  return (
    <Modal open onClose={onClose} title="Ajouter un document">
      <div className="space-y-3">
        <label className="block text-xs font-bold text-gray-600">Projet
          <select className={`${STYLE_CHAMP} mt-1 font-normal`} value={projetId} onChange={(e) => { setProjetId(e.target.value); setTacheId('') }}>
            <option value="">Choisir un projet</option>
            {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
        {tachesDuProjet.length > 0 && (
          <label className="block text-xs font-bold text-gray-600">Rattacher à
            <select className={`${STYLE_CHAMP} mt-1 font-normal`} value={tacheId} onChange={(e) => setTacheId(e.target.value)}>
              <option value="">Le projet en général</option>
              {tachesDuProjet.map((t) => <option key={t.id} value={t.id}>{t.titre}</option>)}
            </select>
          </label>
        )}
        <label className="block text-xs font-bold text-gray-600">Rubrique
          <select className={`${STYLE_CHAMP} mt-1 font-normal`} value={rubrique} onChange={(e) => setRubrique(e.target.value)}>
            <option value="">Sans rubrique</option>
            {RUBRIQUES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
        <label className="block text-xs font-bold text-gray-600">Commentaire (optionnel)
          <input className={`${STYLE_CHAMP} mt-1 font-normal`} value={legende} onChange={(e) => setLegende(e.target.value)} />
        </label>
        <input ref={champ} type="file" accept="image/*,application/pdf,.xlsx,.xls,.csv,.doc,.docx" multiple className="hidden"
          onChange={(e) => ajouter(e.target.files)} />
        <button type="button" onClick={() => champ.current?.click()} disabled={!projet || occupe}
          className="pj-pilule pj-teal pj-pilule--grande w-full justify-center">
          {occupe ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
          {occupe ? 'Lecture…' : projet ? 'Choisir le fichier' : 'Choisissez d’abord un projet'}
        </button>
      </div>
    </Modal>
  )
}
