// Tableau de bord d'un projet : tout le projet sur une page, sur toute la largeur de l'écran.
// Il s'adapte au profil du projet (culture, élevage, chantier…) : icône, étapes, chiffres et ordre des blocs.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Camera, CalendarDays, CircleCheck, ClipboardList, FileText, Images, ListChecks, Package, Route as IconeParcours, TriangleAlert, Users, Wallet, ListTodo } from 'lucide-react'
import Badge from '../../shared/ui/Badge'
import ModuleLoadingSpinner from '../../shared/ui/ModuleLoadingSpinner'
import { useCollection } from '../../hooks/useFirestore'
import { useAuthStore } from '../../core/auth'
import { formatMoney, formatDateShort } from '../../utils/formatters'
import { STATUTS_PROJET, PRIORITES } from './data'
import { avancementProjet, projetsVisibles, projetEnRetard, secteurEffectif } from './logic'
import useDepensesProjet from './useDepensesProjet'
import BoutonTerminer from './BoutonTerminer'
import { resumerProjet } from './resumeProjet'
import { PROFILS, profilDe, parcoursDe, chiffresDuProfil } from './profilProjet'
import CycleProjet from './CycleProjet'
import { modeleCycle, situerCycle } from './modelesCycle'
import { basculerEtape } from './etapesTerminees'
import { isReadOnlyRole, isFullAccessRole } from '../../core/roles'
import SuiviElevage from './SuiviElevage'
import { bilanElevage, bilanDepuisAgro, jourDe, observationsProjet, COLLECTION_MOUVEMENTS } from './bilanElevage'
import { useEspecesAgro } from './useEspecesAgro'
import { toast } from '../../core/notifications'
import { Bloc, Vide, GrandAnneau, Barre, BarreStatuts, LigneBarre, Chiffre, Montants, Parcours, Rythme, Observations } from './TableauBlocs'

const VERDICTS = {
  depasse: { texte: 'La date de fin est dépassée', classe: 'bg-red-100 text-red-700' },
  retard:  { texte: 'Le travail prend du retard sur le calendrier', classe: 'bg-amber-100 text-amber-800' },
  ok:      { texte: 'Le projet est dans les temps', classe: 'bg-green-100 text-green-700' },
  avance:  { texte: 'Le projet est en avance', classe: 'bg-green-100 text-green-700' }
}

// Taille de chaque tuile dans la grille bento (6 colonnes sur grand écran).
const TAILLES = {
  budget: 'lg:col-span-3 lg:row-span-2', client: 'lg:col-span-3', surveiller: 'lg:col-span-3',
  echeances: 'lg:col-span-3 xl:col-span-2', etats: 'lg:col-span-3 xl:col-span-2', equipe: 'lg:col-span-3 xl:col-span-2',
  photos: 'lg:col-span-3', notes: 'lg:col-span-3'
}

const images = (liste) => (liste || []).filter((x) => x.dataURL && (!x.type || String(x.type).startsWith('image/')))
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

function LigneTache({ tache, rouge, depassee }) {
  return (
    <li className="flex items-center gap-2 py-2">
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${rouge ? 'bg-red-500' : 'bg-gray-300'}`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-gray-800 dark:text-gray-100">{tache.titre}</span>
        <span className="block truncate text-[11px] text-gray-500">{tache.assignee || 'Non assignée'}{tache.statut === 'bloquee' ? ' · Bloquée' : ''}</span>
      </span>
      {tache.echeance && <span className={`shrink-0 text-[11px] font-bold ${depassee ? 'text-red-600' : 'text-gray-500'}`}>{formatDateShort(tache.echeance)}</span>}
    </li>
  )
}

function EnTete({ projet, secteur, couleur, profil, pct, r, lienTaches }) {
  const navigate = useNavigate()
  const Icone = PROFILS[profil].icone
  const statut = STATUTS_PROJET[projet.statut] || STATUTS_PROJET.planification
  const priorite = PRIORITES[projet.priorite]
  const bouton = 'inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold shadow-sm transition-transform hover:-translate-y-0.5'
  const pourQui = projet.pourClient !== false ? (projet.clientNom ? `Client : ${projet.clientNom}` : 'Client à préciser') : (projet.usageInterne || "Projet de l'entreprise")
  const fin = projet.dureeIndeterminee ? 'Durée indéterminée' : projet.dateFin ? `Fin le ${formatDateShort(projet.dateFin)}` : 'Fin non fixée'
  return (
    <header className="relative overflow-hidden rounded-3xl px-4 py-3 text-white shadow-lg ring-1 ring-white/25 sm:px-6 sm:py-5"
      style={{ background: `linear-gradient(125deg, color-mix(in srgb, ${couleur} 82%, #fff), ${couleur} 45%, color-mix(in srgb, ${couleur} 55%, #000))` }}>
      {/* Reflets de verre et trame fine : le fond de l'en-tête a de la profondeur sans gêner la lecture. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_0%_0%,rgba(255,255,255,.28),transparent_50%),radial-gradient(60%_90%_at_100%_100%,rgba(0,0,0,.22),transparent_60%)]" />
      <span aria-hidden="true" className="tb-trame pointer-events-none absolute inset-0 opacity-30" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
      <Icone aria-hidden="true" size={180} strokeWidth={1.2} className="pointer-events-none absolute -bottom-14 right-[22rem] hidden opacity-[0.08] xl:block" />
      <div className="relative flex items-start gap-3 sm:gap-5 lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => navigate(-1)} aria-label="Retour"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-white/20 px-2.5 text-[11px] font-bold backdrop-blur-sm hover:bg-white/30">
              <ArrowLeft size={13} aria-hidden="true" /> <span className="hidden sm:inline">Retour</span>
            </button>
            <p className="inline-flex min-h-[30px] min-w-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-[11px] font-bold backdrop-blur-sm">
              <Icone size={12} aria-hidden="true" /><span className="truncate">{PROFILS[profil].nom} · {secteur?.label || 'Sans secteur'}</span>
            </p>
          </div>
          <h1 className="mt-1.5 break-words text-lg font-black leading-tight sm:text-3xl">{projet.nom}</h1>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-white/85 sm:line-clamp-none sm:text-sm">{[projet.num, projet.lieu, pourQui, projet.responsable && `Responsable : ${projet.responsable}`].filter(Boolean).join(' · ')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:mt-3">
            <Badge tone={statut.tone}>{statut.label}</Badge>
            {priorite && <Badge tone={priorite.tone}>Priorité {priorite.label.toLowerCase()}</Badge>}
            {projetEnRetard(projet) && <Badge tone="danger">En retard</Badge>}
            <span className="mx-0.5 hidden h-4 w-px bg-white/30 sm:block" aria-hidden="true" />
            <span className="flex gap-1.5">
            <Link to={lienTaches} className={bouton} style={{ color: couleur }}><ListTodo size={13} aria-hidden="true" /> Tâches</Link>
            <Link to="/projet/projets/liste" state={{ openProjetId: projet.id }} className={bouton} style={{ color: couleur }}>
              <FileText size={13} aria-hidden="true" /><span className="sm:hidden">Fiche</span><span className="hidden sm:inline">Fiche, documents et PDF</span>
            </Link>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <BoutonTerminer projet={projet} />
          <div className="flex items-center gap-3 rounded-2xl bg-white/10 p-1.5 ring-1 ring-white/20 backdrop-blur-md sm:p-2.5 sm:pr-4">
            <GrandAnneau pct={pct} couleur={couleur} sansTache={!r.total} clair />
            <div className="hidden space-y-0.5 text-sm sm:block">
              <p><b className="text-xl font-black">{r.terminees}</b> / {pluriel(r.total, 'tâche')} finie{r.terminees > 1 ? 's' : ''}</p>
              {r.enRetard.length > 0 && <p className="font-bold text-red-100">{pluriel(r.enRetard.length, 'tâche')} en retard</p>}
              <p className="text-white/80">{fin}</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}

export default function TableauProjet() {
  const { projetId } = useParams()
  const { user, role } = useAuthStore()
  const { data: projetsTous, loading } = useCollection('projets')
  const { data: taches } = useCollection('projet_taches')
  const { data: besoins } = useCollection('projet_besoins')
  const { data: versements } = useCollection('projet_versements_client')
  const { data: materiels } = useCollection('projet_materiels')
  const { data: commentaires } = useCollection('projet_commentaires')
  const { data: mouvementsTous } = useCollection(COLLECTION_MOUVEMENTS)
  const depenses = useDepensesProjet()
  const haut = useRef(null)
  const [occupe, setOccupe] = useState(false)

  // Un chef de projet n'ouvre que le tableau de bord de ses propres projets.
  const projet = useMemo(() => projetsVisibles(projetsTous, user, role).find((p) => p.id === projetId), [projetsTous, user, role, projetId])
  // Élevage relié à MAXI-AGRO : on lit sa saisie journalière et ses factures (lecture seule), sinon rien n'est chargé.
  // Élevage reconnu par son type ou par son nom (ex. « Élevage des Goliaths » saisi en type Autre).
  const idsAgro = projet && Array.isArray(projet.especesAgro) && profilDe(projet, secteurEffectif(projet)?.id) === 'elevage' ? projet.especesAgro : []
  const relie = idsAgro.length > 0
  const { data: inventaires } = useCollection(relie ? 'agro_inventaires' : null)
  const { data: facturesAgro } = useCollection(relie ? 'agro_factures' : null)
  const especesAgro = useEspecesAgro()
  const tachesProjet = useMemo(() => taches.filter((t) => t.projetId === projetId), [taches, projetId])
  const pct = projet ? avancementProjet(tachesProjet, projet) : 0
  const r = useMemo(
    () => (projet ? resumerProjet({ projet, taches, depenses, besoins, versements, pct }) : null),
    [projet, taches, depenses, besoins, versements, pct]
  )

  // La page s'ouvre en haut, pas à la hauteur où l'écran précédent avait été fait défiler.
  useEffect(() => { haut.current?.closest('main')?.scrollTo(0, 0) }, [projet?.id])

  if (!projet) {
    if (loading) return <ModuleLoadingSpinner moduleId="projet" />
    return (
      <div className="space-y-3 py-16 text-center">
        <p className="text-sm text-gray-500">Ce projet est introuvable.</p>
        <Link to="/projet" className="text-sm font-bold text-teal-700 underline">Retour à E-G.Pro</Link>
      </div>
    )
  }

  const secteur = secteurEffectif(projet)
  const couleur = secteur?.color || '#0d9488'
  const profil = profilDe(projet, secteur?.id)
  const { etapes, nonClassees } = parcoursDe(profil, tachesProjet, projet.etapesTerminees || [])
  // Le bloc des étapes en images (volailles, cultures, chantiers, autres projets) remplace le parcours simple.
  const propres = tachesProjet.filter((t) => t.statut !== 'annulee').map((t) => String(t.phase || '').trim()).filter(Boolean)
  const modele = modeleCycle(profil, projet, propres)
  const peutModifier = !isReadOnlyRole(role)
  const basculer = async (nom) => {
    if (occupe) return
    setOccupe(true)
    try {
      const fait = await basculerEtape(projet, nom)
      toast.success(fait ? `Étape « ${nom} » terminée ✓` : `Étape « ${nom} » rouverte`)
    } catch {
      toast.error("L'étape n'a pas pu être enregistrée.")
    } finally { setOccupe(false) }
  }
  // L'agent ne voit ni budget ni solde, comme partout dans E-G.Pro.
  const voirBudget = role !== 'agent'
  // Élevage : arrivées, ventes, décès et résultat prévu ; l'assistant observe tout projet.
  const mouvements = profil === 'elevage' ? mouvementsTous.filter((m) => m.projetId === projet.id) : []
  const bilan = profil !== 'elevage' ? null
    : relie ? bilanDepuisAgro({
      inventaires, factures: facturesAgro, especes: especesAgro, ids: idsAgro,
      debut: jourDe(projet.dateDebut), fin: jourDe(Math.min(projet.dateFin || Date.now(), Date.now())),
      depense: r.depense, prixPrevu: projet.prixVentePrevu, projetId: projet.id
    })
    : bilanElevage(mouvements, r.depense, projet.prixVentePrevu)
  const situation = modele ? situerCycle(modele, projet, tachesProjet) : null
  const etapeIci = situation ? { nom: modele.etapes[situation.ici][0], etat: situation.etat(modele.etapes[situation.ici][0], situation.ici) } : null
  const observations = observationsProjet({ projet, r, bilan, etape: etapeIci, argent: voirBudget })
  const cal = r.calendrier
  const photos = [...images(projet.galerie), ...images(projet.pieces), ...tachesProjet.flatMap((t) => images(t.pieces))]
    .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))
  const nbDocuments = (projet.pieces || []).length
  const nbMateriels = materiels.filter((m) => m.projetId === projet.id).length
  const comms = commentaires.filter((c) => c.projetId === projet.id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3)
  const aSurveiller = [...r.enRetard, ...r.bloquees.filter((t) => !r.enRetard.includes(t))]
  const lienTaches = secteur ? `/projet/projets/${secteur.id}/${projet.id}` : '/projet/taches/liste'
  const personnes = [
    ...(projet.responsable ? [{ nom: projet.responsable, role: 'Responsable' }] : []),
    ...(projet.collaborateurs || []).map((c) => ({ nom: c.nom, role: 'Collaborateur' })),
    ...r.intervenants.filter((n) => n !== projet.responsable).map((n) => ({ nom: n, role: 'Sur les tâches' }))
  ]
  const chiffres = [
    { label: 'Tâches finies', valeur: `${r.terminees}/${r.total}`, icone: CircleCheck },
    { label: 'En retard', valeur: r.enRetard.length, icone: TriangleAlert, alerte: r.enRetard.length > 0, sous: r.bloquees.length ? pluriel(r.bloquees.length, 'bloquée') : null },
    ...chiffresDuProfil(profil, projet, r),
    { label: 'Budget utilisé', valeur: r.budget ? `${r.pctBudget} %` : 'Non fixé', alerte: r.budget > 0 && r.reste < 0, sous: `Dépensé ${formatMoney(r.depense)}`, argent: true, icone: Wallet },
    { label: 'Besoins ouverts', valeur: r.besoinsOuverts, icone: ClipboardList, sous: r.besoinsAttente ? `${r.besoinsAttente} à valider` : null }
  ].filter((c) => voirBudget || !c.argent)

  const blocs = {
    etats: (
      <Bloc key="etats" titre="Les tâches par état" icone={ListChecks} couleur={couleur}>
        {r.total ? <BarreStatuts statuts={r.parStatut} total={r.total} /> : <Vide>Aucune tâche enregistrée.</Vide>}
      </Bloc>
    ),
    surveiller: (
      <Bloc key="surveiller" titre="À surveiller" icone={TriangleAlert} couleur={couleur}>
        {aSurveiller.length
          ? <ul className="divide-y divide-gray-100 dark:divide-white/10">{aSurveiller.slice(0, 6).map((t) => <LigneTache key={t.id} tache={t} rouge depassee={r.enRetard.includes(t)} />)}</ul>
          : <Vide>Aucune tâche en retard ni bloquée.</Vide>}
        {aSurveiller.length > 6 && <p className="mt-1 text-center text-[11px] text-gray-500">et {aSurveiller.length - 6} de plus</p>}
      </Bloc>
    ),
    echeances: (
      <Bloc key="echeances" titre="Prochaines échéances" icone={CalendarDays} couleur={couleur}>
        {r.aVenir.length
          ? <ul className="divide-y divide-gray-100 dark:divide-white/10">{r.aVenir.slice(0, 6).map((t) => <LigneTache key={t.id} tache={t} />)}</ul>
          : <Vide>Aucune échéance à venir.</Vide>}
      </Bloc>
    ),
    budget: voirBudget && (
      <Bloc key="budget" titre="Budget et dépenses" icone={Wallet} couleur={couleur}>
        <Montants lignes={[
          ['Budget', r.budget ? formatMoney(r.budget) : 'Non fixé'],
          ['Dépensé', formatMoney(r.depense)],
          ...(r.budget ? [[r.reste < 0 ? 'Dépassé de' : 'Reste', formatMoney(Math.abs(r.reste)), r.reste < 0]] : [])
        ]} />
        {r.budget > 0 && <div className="mt-3"><Barre pct={r.pctBudget} couleur={r.pctBudget >= 100 ? '#ef4444' : couleur} epaisseur="h-3" /></div>}
        {r.depensesParCategorie.length > 0 && (
          <ul className="mt-4 space-y-3">
            {r.depensesParCategorie.map((c) => (
              <LigneBarre key={c.id} nom={c.label} valeur={formatMoney(c.montant)} pct={Math.round((c.montant / r.depensesParCategorie[0].montant) * 100)} couleur={couleur} />
            ))}
          </ul>
        )}
        {r.dernieresDepenses.length > 0 && (
          <div className="mt-4 border-t border-gray-100 pt-3 dark:border-white/10">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Dernières dépenses</p>
            {r.dernieresDepenses.map((d) => (
              <p key={d.id} className="flex items-baseline justify-between gap-2 py-0.5 text-xs">
                <span className="min-w-0 truncate text-gray-600 dark:text-gray-300">{formatDateShort(d.date)} · {d.description || 'Dépense'}</span>
                <b className="shrink-0">{formatMoney(d.montant)}</b>
              </p>
            ))}
          </div>
        )}
      </Bloc>
    ),
    client: voirBudget && projet.pourClient !== false && (
      <Bloc key="client" titre="Paiements du client" icone={Wallet} couleur={couleur}>
        {r.contrat > 0 ? (
          <>
            <Montants lignes={[['Contrat', formatMoney(r.contrat)], ['Reçu', formatMoney(r.recu)], ['Reste dû', formatMoney(r.resteDu)]]} />
            <div className="mt-3"><Barre pct={r.pctRecu} couleur={couleur} epaisseur="h-3" /></div>
            <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
              Marge (contrat moins dépenses) : <b className={r.contrat - r.depense < 0 ? 'text-red-600' : 'text-green-700'}>{formatMoney(r.contrat - r.depense)}</b>
            </p>
          </>
        ) : <Vide>Montant du contrat non renseigné.</Vide>}
      </Bloc>
    ),
    equipe: (
      <Bloc key="equipe" titre="Équipe" icone={Users} couleur={couleur}>
        {personnes.length ? (
          <ul className="flex flex-wrap gap-2">
            {personnes.map((p) => (
              <li key={`${p.role}-${p.nom}`} className="flex min-w-0 items-center gap-2 rounded-full border border-gray-200 py-1 pl-1 pr-3 dark:border-white/10">
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: couleur }}>
                  {String(p.nom || '?').slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-xs font-semibold text-gray-800 dark:text-gray-100">{p.nom}</span>
                  <span className="block text-[10px] text-gray-500">{p.role}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : <Vide>Personne n'est encore désigné.</Vide>}
      </Bloc>
    ),
    photos: (
      <Bloc key="photos" titre="Photos et documents" icone={Images} couleur={couleur}
        droite={<Link to="/projet/galerie" className="text-xs font-bold" style={{ color: couleur }}>Galerie</Link>}>
        {photos.length ? (
          <div className="grid grid-cols-4 gap-2">
            {photos.slice(0, 8).map((i, n) => <img key={i.id || n} src={i.dataURL} alt={i.legende || i.nom || ''} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />)}
          </div>
        ) : <Vide><Camera size={18} className="mx-auto mb-1" aria-hidden="true" />Aucune photo pour l'instant.</Vide>}
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
          <span className="inline-flex items-center gap-1"><Images size={13} aria-hidden="true" />{pluriel(photos.length, 'photo')}</span>
          <span className="inline-flex items-center gap-1"><FileText size={13} aria-hidden="true" />{pluriel(nbDocuments, 'document')}</span>
          <span className="inline-flex items-center gap-1"><Package size={13} aria-hidden="true" />{pluriel(nbMateriels, 'matériel')}</span>
        </p>
      </Bloc>
    ),
    notes: (projet.description || comms.length > 0) && (
      <Bloc key="notes" titre="Description et commentaires" icone={FileText} couleur={couleur}>
        {projet.description && <p className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-200">{projet.description}</p>}
        {comms.map((c) => (
          <div key={c.id} className="mt-2 rounded-2xl bg-gray-50 px-3 py-2 dark:bg-white/5">
            <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200">{c.auteur}</p>
            <p className="whitespace-pre-wrap text-xs text-gray-600 dark:text-gray-300">{c.texte}</p>
          </div>
        ))}
      </Bloc>
    )
  }
  // Un chantier se suit d'abord par l'argent ; une culture ou un élevage, d'abord par le travail.
  const ordre = PROFILS[profil].argentDabord
    ? ['budget', 'client', 'surveiller', 'echeances', 'etats', 'equipe', 'photos', 'notes']
    : ['surveiller', 'echeances', 'etats', 'budget', 'client', 'photos', 'equipe', 'notes']

  return (
    <div ref={haut} className="relative isolate w-full space-y-4">
      <EnTete projet={projet} secteur={secteur} couleur={couleur} profil={profil} pct={pct} r={r} lienTaches={lienTaches} />

      <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${chiffres.length > 5 ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
        {chiffres.map((c) => <Chiffre key={c.label} {...c} couleur={couleur} />)}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        {bilan && (
          <div className="min-w-0 xl:col-span-2">
            <SuiviElevage projet={projet} mouvements={mouvements} especesAgro={especesAgro} idsAgro={idsAgro} nbFactures={facturesAgro.length} bilan={bilan} depense={r.depense} couleur={couleur} voirBudget={voirBudget}
              peutModifier={peutModifier} peutSupprimer={isFullAccessRole(role)} user={user} />
          </div>
        )}
        <Observations obs={observations} couleur={couleur} className={bilan ? '' : 'xl:col-span-3'} />
      </div>

      {modele && (
        <CycleProjet projet={projet} modele={modele} icone={PROFILS[profil].icone} taches={tachesProjet} couleur={couleur} voirBudget={voirBudget}
          peutModifier={peutModifier} nbPhotos={photos.length} lienTaches={lienTaches} user={user} />
      )}
      {modele && nonClassees > 0 && (
        <p className="tb-verre-fin -mt-2 rounded-2xl px-3 py-2 text-xs text-gray-600 dark:text-gray-300">
          {pluriel(nonClassees, 'tâche')} sans étape. Choisissez une catégorie dans chaque tâche pour suivre les étapes.
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-3">
        {!modele && <Bloc titre={PROFILS[profil].parcours} icone={IconeParcours} couleur={couleur} className="xl:col-span-2">
          {etapes.length ? <Parcours etapes={etapes} couleur={couleur} onBasculer={peutModifier ? basculer : undefined} occupe={occupe} /> : <Vide>Aucune étape pour l'instant.</Vide>}
          {nonClassees > 0 && (
            <p className="mt-3 rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">
              {pluriel(nonClassees, 'tâche')} sans étape. Choisissez une catégorie dans chaque tâche pour suivre le parcours.
            </p>
          )}
        </Bloc>}
        <Bloc titre="Calendrier" icone={CalendarDays} couleur={couleur} className={modele ? 'xl:col-span-3' : ''}>
          {cal?.verdict && <p className={`mb-3 rounded-2xl px-3 py-2 text-sm font-bold ${VERDICTS[cal.verdict].classe}`}>{VERDICTS[cal.verdict].texte}</p>}
          {cal
            ? <Rythme pct={pct} pctTemps={cal.pctTemps} couleur={couleur} />
            : <p className="text-xs text-gray-500">Fixez les dates de début et de fin du projet pour comparer le travail fait au temps écoulé.</p>}
          <p className="mt-3 flex flex-wrap justify-between gap-2 text-[11px] text-gray-500">
            <span>Début : <b>{projet.dateDebut ? formatDateShort(projet.dateDebut) : 'non fixé'}</b></span>
            <span>Fin : <b>{projet.dureeIndeterminee ? 'durée indéterminée' : projet.dateFin ? formatDateShort(projet.dateFin) : 'non fixée'}</b></span>
          </p>
        </Bloc>
      </div>

      {/* Grille bento : des tuiles de tailles différentes ; grid-flow-dense comble les trous. */}
      <div className="grid gap-4 lg:grid-flow-dense lg:grid-cols-6">
        {ordre.filter((cle) => blocs[cle]).map((cle) => <div key={cle} className={`min-w-0 ${TAILLES[cle]}`}>{blocs[cle]}</div>)}
      </div>

      {/* Fond de la page : lavis de la couleur du secteur, trame de points et taches floues derrière le verre. */}
      <div aria-hidden="true" className="tb-fond pointer-events-none absolute -inset-x-4 -bottom-6 -top-4 -z-10 overflow-hidden rounded-[2rem] md:-inset-x-6"
        style={{ '--tb-c': couleur }}>
        <span className="tb-points absolute inset-0" />
        <span className="tb-tache -right-24 -top-24" style={{ background: couleur }} />
        <span className="tb-tache -left-40 top-[22%]" style={{ background: `color-mix(in srgb, ${couleur} 45%, #38bdf8)` }} />
        <span className="tb-tache -right-32 top-[55%]" style={{ background: `color-mix(in srgb, ${couleur} 55%, #f59e0b)` }} />
        <span className="tb-tache -left-24 bottom-0" style={{ background: `color-mix(in srgb, ${couleur} 60%, #a78bfa)` }} />
      </div>
    </div>
  )
}
