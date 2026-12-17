// Parcours en entonnoir du volet « Projets » : secteur → projet → catégorie de
// tâches (la « phase » de la tâche, propre à CE projet) → tâches — plutôt qu'une
// liste plate de tous les projets mélangés. La fiche projet complète (création,
// budget, client…) reste accessible via « Voir la liste complète des projets ».
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, ChevronDown, FolderKanban, ListChecks, Plus, Pencil, Trash2, Info, LayoutDashboard } from 'lucide-react'
import { useCollection } from '../../hooks/useFirestore'
import { useAuthStore } from '../../core/auth'
import CarteProjet from './CarteProjet'
import { iconeSecteur } from './iconesSecteur'
import TuileChoix, { PuceChoix, GRILLE_TUILES } from './TuileChoix'
import BasculeVue from './BasculeVue'
import Button from '../../shared/ui/Button'
import DetailProjetModal from './DetailProjetModal'
import ProjetFormModal from './ProjetFormModal'
import { removeItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { projetsVisibles, scopeParProjets, secteurEffectif, secteursAExplorer, totalDepensesParProjet, peutSupprimerEgpro, champsRechercheProjet } from './logic'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { SECTEURS } from '../depense/data'
import { OngletTaches } from './Taches'
import { iconeCategorie, emojiCategorie, NON_CLASSEES, PALETTE_CATEGORIES } from './categoriesTaches'
import { marquerVoletVu } from './vues'
import { isReadOnlyRole, PROJET_ROLES_CLOISONNES } from '../../core/roles'
import useContenuProjet from './useContenuProjet'

// Les rôles cloisonnés (chef de projet) ne travaillent que sur des chantiers BTP —
// pas d'écran de choix de secteur pour eux : accès direct à MAXI BAT.
const SECTEUR_CLOISONNE = 'bat'

function EnTete({ icon: Icon, accent, titre, sousTitre }) {
  return (
    // Bande en verre teinté de la couleur du secteur, bien visible : le sous-titre s'affiche en entier.
    <div className="tb-verre-fin relative flex items-center gap-4 overflow-hidden rounded-3xl px-4 py-4 sm:px-5 sm:py-5"
      style={{ backgroundImage: `linear-gradient(120deg, ${accent}2e, rgba(255,255,255,.28) 60%)` }}>
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-white/70 sm:h-14 sm:w-14" style={{ background: `${accent}26`, color: accent }}>
        <Icon size={24} />
      </div>
      <div className="min-w-0">
        <h2 className="text-lg font-extrabold leading-tight sm:text-xl text-gray-900 dark:text-gray-100">{titre}</h2>
        {sousTitre && <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{sousTitre}</p>}
      </div>
    </div>
  )
}

// Retour en verre : une flèche ronde remonte d'un niveau, puis le chemin en pastilles ; la page actuelle
// est teintée de la couleur du secteur.
function FilDAriane({ items, couleur = '#0d9488' }) {
  const retour = [...items].reverse().find((it) => it.to)
  return (
    <nav aria-label="Chemin" className="flex min-w-0 items-center gap-2">
      {retour && (
        <Link to={retour.to} aria-label={`Retour : ${retour.label}`} title={`Retour : ${retour.label}`}
          className="tb-verre-fin flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:-translate-x-0.5 active:scale-95"
          style={{ color: couleur }}>
          <ArrowLeft size={18} strokeWidth={2.4} aria-hidden="true" />
        </Link>
      )}
      <ol className="tb-verre-fin flex min-w-0 flex-wrap items-center gap-0.5 rounded-full p-1 text-sm">
        {items.map((it, i) => (
          <li key={i} className="flex min-w-0 items-center gap-0.5">
            {i > 0 && <ChevronRight size={13} className="shrink-0 text-gray-400" aria-hidden="true" />}
            {it.to
              ? <Link to={it.to} className="rounded-full px-2.5 py-1 font-semibold text-gray-600 transition-colors hover:bg-white/70 dark:text-gray-300">{it.label}</Link>
              : <span aria-current="page" className="truncate rounded-full px-3 py-1 font-bold text-white shadow-sm" style={{ background: couleur }}>{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export default function ProjetsExplorer() {
  const { secteurId, projetId, phase: phaseParam } = useParams()
  const navigate = useNavigate()
  const { user, role } = useAuthStore()
  const { data: projetsTous }  = useCollection('projets')
  const { data: tachesTous }   = useCollection('projet_taches')
  const { data: depensesTous } = useCollection('projet_depenses')
  const { data: depenseDepensesTous } = useCollection('depense_depenses')
  const { data: users }        = useCollection('users')
  const { data: notificationsTous } = useCollection('notifications')
  const [detailProjet, setDetailProjet] = useState(null)
  const refusSuppression = useContenuProjet()
  // Édition d'un projet SANS quitter cet écran (cf. bouton ✏️ sur sa carte) — même
  // formulaire que Projets.jsx, partagé via ProjetFormModal.
  const [editProjet, setEditProjet] = useState(null)
  // Création d'un projet SANS quitter cet écran non plus — avant, le bouton
  // « Nouveau projet » naviguait vers /projet/projets/liste (la liste TOUS
  // secteurs confondus), ce qui affichait cette page bien plus lourde en fond
  // derrière la fenêtre de création. On reste maintenant sur la vue du secteur.
  const [creationOuverte, setCreationOuverte] = useState(false)
  const [recherche, setRecherche] = useState('')
  // Une recherche ne suit pas d'un écran à l'autre : changer de secteur repart d'une case vide.
  const [toutAfficher, setToutAfficher] = useState(false)
  useEffect(() => { setRecherche(''); setToutAfficher(false) }, [secteurId])

  useEffect(() => { marquerVoletVu(user?.uid, 'projetProjets') }, [user?.uid])

  const peutSupprimer = !isReadOnlyRole(role) && peutSupprimerEgpro(role)

  async function supprimerProjet(p) {
    const refus = refusSuppression(p)
    if (refus) { toast.error(refus); return }
    if (!window.confirm(`Supprimer le projet "${p.nom}" ?`)) return
    await removeItem('projets', p.id)
    const notifsLiees = notificationsTous.filter((n) => n.projetId === p.id)
    await Promise.all(notifsLiees.map((n) => removeItem('notifications', n.id)))
    await audit('projet', 'projet_supprime', `${p.nom} (${p.id})`)
    toast.success(`« ${p.nom} » supprimé ✓`)
  }

  // Cloisonnement (chef de projet) déjà géré ici — identique à Projets.jsx/Taches.jsx.
  const projets = useMemo(() => projetsVisibles(projetsTous, user, role), [projetsTous, user, role])

  // Étape 1 : compteurs par secteur — Caisse Commune (divers) exclue, ce n'est pas
  // un secteur de projet parcourable (cf. SECTEURS_PROJET).
  const secteursAvecCompte = useMemo(() => secteursAExplorer(projets).map((s) => {
    const projetsSecteur = projets.filter((p) => secteurEffectif(p)?.id === s.id)
    const tachesSecteur = scopeParProjets(tachesTous, projetsSecteur)
    return { ...s, nbProjets: projetsSecteur.length, nbTaches: tachesSecteur.length }
  }), [projets, tachesTous])

  // Étape 2 : projets du secteur sélectionné.
  const projetsDuSecteur = useMemo(
    () => (secteurId ? projets.filter((p) => secteurEffectif(p)?.id === secteurId) : []),
    [projets, secteurId]
  )
  const tachesDuSecteur = useMemo(
    () => scopeParProjets(tachesTous, projetsDuSecteur),
    [tachesTous, projetsDuSecteur]
  )
  const projetsDuSecteurAvecCompte = useMemo(
    () => projetsDuSecteur.map((p) => ({ ...p, nbTaches: tachesDuSecteur.filter((t) => t.projetId === p.id).length }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [projetsDuSecteur, tachesDuSecteur]
  )

  const depenseParProjet = useMemo(() => totalDepensesParProjet(depensesTous, depenseDepensesTous), [depensesTous, depenseDepensesTous])

  // Étape 3 & 4 : le projet choisi + ses tâches uniquement (pas tout le secteur).
  const projetActuel = useMemo(() => projetsDuSecteur.find((p) => p.id === projetId) || null, [projetsDuSecteur, projetId])
  const tachesDuProjet = useMemo(
    () => (projetId ? tachesDuSecteur.filter((t) => t.projetId === projetId) : []),
    [tachesDuSecteur, projetId]
  )
  const depensesDuProjet = useMemo(
    () => (projetId ? depensesTous.filter((d) => d.projetId === projetId) : []),
    [depensesTous, projetId]
  )

  // Étape 3 : catégories = valeurs distinctes de `tache.phase` PARMI LES TÂCHES DE CE
  // PROJET UNIQUEMENT (ex. « Préparation du sol », « Semis »… selon le type de projet).
  const categories = useMemo(() => {
    const map = new Map()
    tachesDuProjet.forEach((t) => {
      const cle = t.phase || NON_CLASSEES
      map.set(cle, (map.get(cle) || 0) + 1)
    })
    return [...map.entries()]
      .map(([phase, count], i) => ({ phase, count, color: PALETTE_CATEGORIES[i % PALETTE_CATEGORIES.length] }))
      .sort((a, b) => {
        if (a.phase === NON_CLASSEES) return 1
        if (b.phase === NON_CLASSEES) return -1
        return a.phase.localeCompare(b.phase)
      })
  }, [tachesDuProjet])

  // Étape 4 : tâches de la catégorie choisie, pour ce projet (passées telles quelles à
  // OngletTaches, qui garde tous ses propres filtres/actions/modales).
  const tachesDeLaCategorie = useMemo(() => {
    if (!phaseParam) return []
    if (phaseParam === NON_CLASSEES) return tachesDuProjet.filter((t) => !t.phase)
    return tachesDuProjet.filter((t) => t.phase === phaseParam)
  }, [tachesDuProjet, phaseParam])

  const secteurActuel = SECTEURS.find((s) => s.id === secteurId)

  // Chef de projet : pas de choix de secteur, direction MAXI BAT — le cloisonnement
  // (projetsVisibles) filtre déjà à ses seuls projets, cette redirection lui évite
  // de voir/choisir des secteurs où il n'a de toute façon jamais rien. Placée après
  // tous les hooks pour ne jamais changer leur nombre d'un rendu à l'autre.
  if (PROJET_ROLES_CLOISONNES.includes(role) && secteurId !== SECTEUR_CLOISONNE) {
    return <Navigate to="/projet/projets/bat" replace />
  }

  // ── Étape 4 : tâches de la catégorie, pour le projet ──
  if (secteurId && projetId && phaseParam) {
    return (
      <div className="space-y-5">
        <FilDAriane items={[
          { label: 'Projets', to: '/projet/projets' },
          { label: secteurActuel?.label || secteurId, to: `/projet/projets/${secteurId}` },
          { label: projetActuel?.nom || 'Projet', to: `/projet/projets/${secteurId}/${projetId}` },
          { label: phaseParam === NON_CLASSEES ? 'Non classées' : phaseParam }
        ]} couleur={secteurActuel?.color} />
        {/* On passe TOUTES les tâches du projet (pas seulement celles de la catégorie) :
            le sélecteur « Phase » d'OngletTaches sert alors à basculer vers les autres
            catégories du même projet sans revenir en arrière. Exception : catégorie
            « Non classées », qu'on ne peut pas représenter dans ce sélecteur (il ne liste
            que les phases non vides) — on y reste donc limité aux tâches sans catégorie. */}
        <OngletTaches
          taches={phaseParam === NON_CLASSEES ? tachesDeLaCategorie : tachesDuProjet}
          projets={projetActuel ? [projetActuel] : []}
          users={users}
          depenses={depensesDuProjet}
          initialFiltrePhase={phaseParam === NON_CLASSEES ? '' : phaseParam}
          initialProjetId={projetActuel?.id || ''}
        />
      </div>
    )
  }

  // ── Étape 3 : catégories de tâches du projet ──
  if (secteurId && projetId) {
    // Ouvre directement le formulaire de création de tâche (même mécanisme que
    // TachesExplorer → « Nouvelle tâche »), sur la catégorie « Non classées » —
    // le formulaire permet de choisir la vraie phase à la volée.
    const nouvelleTache = () => navigate(
      `/projet/projets/${secteurId}/${projetId}/${NON_CLASSEES}`,
      { state: { openCreate: true } }
    )
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilDAriane items={[
            { label: 'Projets', to: '/projet/projets' },
            { label: secteurActuel?.label || secteurId, to: `/projet/projets/${secteurId}` },
            { label: projetActuel?.nom || 'Projet' }
          ]} couleur={secteurActuel?.color} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => navigate(`/projet/tableau/${projetId}`)}><LayoutDashboard size={16} /> Tableau de bord</Button>
            {!isReadOnlyRole(role) && (
              <Button onClick={nouvelleTache}><Plus size={16} /> Nouvelle tâche</Button>
            )}
          </div>
        </div>
        <EnTete icon={ListChecks} accent={secteurActuel?.color || '#0d9488'}
          titre={`${projetActuel?.nom || 'Projet'} : Catégories de tâches`}
          sousTitre="Choisissez une catégorie pour voir les tâches correspondantes" />
        {categories.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-400">
            <p>Aucune tâche enregistrée pour ce projet pour l'instant.</p>
            {!isReadOnlyRole(role) && (
              <Button onClick={nouvelleTache} size="sm"><Plus size={14} className="mr-1" />Ajouter la première tâche</Button>
            )}
          </div>
        ) : (
          <>
            {/* Menu déroulant — accès direct à une catégorie */}
            <div className="relative max-w-md">
              <select
                defaultValue=""
                onChange={(e) => { if (e.target.value) navigate(`/projet/projets/${secteurId}/${projetId}/${encodeURIComponent(e.target.value)}`) }}
                className="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-3 pr-10 text-sm font-semibold text-gray-700 shadow-sm focus:outline-none focus:ring-2"
                style={{ '--tw-ring-color': secteurActuel?.color || '#0d9488' }}
              >
                <option value="" disabled>▾ Choisir une catégorie de tâches…</option>
                {categories.map((c) => (
                  <option key={c.phase} value={c.phase}>
                    {emojiCategorie(c.phase)} {c.phase === NON_CLASSEES ? 'Non classées' : c.phase} : {c.count} tâche{c.count > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
            </div>

            <div className={GRILLE_TUILES}>
              {categories.map((c) => (
                <TuileChoix key={c.phase} to={`/projet/projets/${secteurId}/${projetId}/${encodeURIComponent(c.phase)}`}
                  color={c.color} icon={iconeCategorie(c.phase)}
                  titre={c.phase === NON_CLASSEES ? 'Non classées' : c.phase}
                  valeur={`${c.count} tâche${c.count > 1 ? 's' : ''}`} />
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  const enRecherche = recherche.trim() !== ''
  const filtrer = (liste) => liste.filter((p) => correspond(recherche, ...champsRechercheProjet(p)))

  // Les projets restent masqués tant qu'on n'a rien cherché ni demandé à tout voir.
  const champRecherche = (couleur) => (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-[200px] flex-1 sm:max-w-md">
        <ChampRecherche value={recherche} onChange={setRecherche} couleur={couleur}
          placeholder="Rechercher : nom, numéro, client, responsable, lieu…" />
      </div>
      <button type="button" onClick={() => setToutAfficher((v) => !v)} data-actif={toutAfficher}
        aria-pressed={toutAfficher} className="puce-verre pj-puce rounded-xl px-3.5 py-2 text-sm font-bold"
        style={couleur ? { '--puce': couleur } : undefined}>
        {toutAfficher ? 'Masquer' : 'Afficher tous'}
      </button>
    </div>
  )

  const aucunResultat = (
    <p className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-400">
      Aucun projet ne correspond à « {recherche.trim()} ».
    </p>
  )

  const carte = (p, { color, secteur }) => (
    <CarteProjet key={p.id} projet={p} secteur={secteur} color={color}
      taches={tachesTous.filter((t) => t.projetId === p.id)}
      depense={depenseParProjet[p.id] || 0} voirBudget={role !== 'agent'}
      actions={(
        <>
          <button onClick={() => setDetailProjet(p)}
            title="Voir les détails (budget / dépenses)" className="pj-ico pj-gris">
            <Info size={15} />
          </button>
          {!isReadOnlyRole(role) && (
            <>
              <button onClick={() => setEditProjet(p)}
                title="Modifier" className="pj-ico pj-teal">
                <Pencil size={15} />
              </button>
              {peutSupprimer && (
                <button onClick={() => supprimerProjet(p)}
                  title="Supprimer" className="pj-ico pj-rouge">
                  <Trash2 size={15} />
                </button>
              )}
            </>
          )}
        </>
      )} />
  )

  const fenetres = (
    <>
      {detailProjet && (
        <DetailProjetModal projet={detailProjet} depensesProjetTous={depensesTous} taches={tachesTous}
          depenseDepensesTous={depenseDepensesTous} onClose={() => setDetailProjet(null)} icon={FolderKanban} />
      )}
      <ProjetFormModal
        open={!!editProjet || creationOuverte}
        onClose={() => { setEditProjet(null); setCreationOuverte(false) }}
        editingProjet={editProjet} secteurIdDefaut={secteurId || ''}
        projets={secteurId ? projetsDuSecteur : projets} users={users}
      />
    </>
  )

  // ── Étape 2 : projets du secteur ──
  if (secteurId) {
    const projetsAffiches = enRecherche || toutAfficher ? filtrer(projetsDuSecteurAvecCompte) : null
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilDAriane items={[{ label: 'Projets', to: '/projet/projets' }, { label: secteurActuel?.label || secteurId }]} couleur={secteurActuel?.color} />
          <div className="flex flex-wrap items-center gap-2">
            <BasculeVue vue="secteur" />
            {!isReadOnlyRole(role) && (
              <Button onClick={() => setCreationOuverte(true)}>
                <Plus size={16} /> Nouveau projet
              </Button>
            )}
          </div>
        </div>
        <EnTete icon={iconeSecteur(secteurId)} accent={secteurActuel?.color || '#0d9488'}
          titre={`${secteurActuel?.label || secteurId} : Projets`}
          sousTitre="Avancement, budget et retards de chaque projet. Cliquez pour ouvrir ses tâches." />
        {projetsDuSecteurAvecCompte.length > 0 && champRecherche(secteurActuel?.color)}
        {projetsDuSecteurAvecCompte.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-400">
            Aucun projet enregistré pour ce secteur pour l'instant.
          </p>
        ) : !projetsAffiches ? (
          <p className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-400">
            {projetsDuSecteurAvecCompte.length} projet{projetsDuSecteurAvecCompte.length > 1 ? 's' : ''} dans ce secteur. Recherchez, ou cliquez sur « Afficher tous ».
          </p>
        ) : projetsAffiches.length === 0 ? aucunResultat : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {projetsAffiches.map((p) => carte(p, {
              color: secteurActuel?.color || '#0d9488'
            }))}
          </div>
        )}
        {fenetres}
      </div>
    )
  }

  // ── Étape 1 : choix du secteur ──
  const secteursOccupes = secteursAvecCompte.filter((s) => s.nbProjets > 0)
  const secteursVides = secteursAvecCompte.filter((s) => s.nbProjets === 0)
  const nbSansSecteur = projets.filter((p) => !secteursAvecCompte.some((s) => s.id === secteurEffectif(p)?.id)).length
  const montrer = enRecherche || toutAfficher
  const resultats = montrer ? filtrer(projets).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)) : []
  const carteResultat = (p) => {
    const s = secteursAvecCompte.find((x) => x.id === secteurEffectif(p)?.id)
    return carte(p, s
      ? { color: s.color, secteur: s.label }
      : { color: '#94a3b8', secteur: 'Sans secteur' })
  }
  return (
    <div className="space-y-5">
      <BasculeVue vue="secteur" />
      <EnTete icon={FolderKanban} accent="#0d9488" titre="Projets"
        sousTitre="Choisissez un secteur pour explorer ses projets et leurs tâches" />
      {champRecherche()}
      {montrer && (resultats.length === 0 ? aucunResultat : (
        <div>
          <p className="mb-2 text-xs font-bold text-gray-500">{resultats.length} projet{resultats.length > 1 ? 's' : ''} trouvé{resultats.length > 1 ? 's' : ''}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{resultats.map(carteResultat)}</div>
        </div>
      ))}
      {!montrer && secteursOccupes.length > 0 && (
        <div className={GRILLE_TUILES}>
          {secteursOccupes.map((s) => (
            <TuileChoix key={s.id} to={`/projet/projets/${s.id}`} color={s.color} icon={iconeSecteur(s.id)} titre={s.label}
              valeur={`${s.nbProjets} projet${s.nbProjets > 1 ? 's' : ''}`}
              sousTitre={`${s.nbTaches} tâche${s.nbTaches > 1 ? 's' : ''}`} />
          ))}
        </div>
      )}
      {!montrer && secteursVides.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold text-gray-500">Secteurs sans projet pour l'instant</p>
          <div className="flex flex-wrap gap-2">
            {secteursVides.map((s) => (
              <PuceChoix key={s.id} to={`/projet/projets/${s.id}`} color={s.color} icon={iconeSecteur(s.id)} titre={s.label} />
            ))}
          </div>
        </div>
      )}
      {!montrer && nbSansSecteur > 0 && (
        <p className="text-sm text-gray-500">
          {nbSansSecteur} projet{nbSansSecteur > 1 ? 's' : ''} sans secteur : <Link to="/projet/projets/liste" className="font-bold text-teal-700 underline">voir dans la liste</Link>
        </p>
      )}
      {fenetres}
    </div>
  )
}
