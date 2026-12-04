// Volet « Planning » : on choisit d'abord un secteur (cartes), puis le calendrier (colonne des noms, mois,
// barres des projets, losanges des tâches ; mois et légende fixes) ou la liste des échéances à venir.
import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, CalendarRange, SlidersHorizontal, CheckCircle2, FolderKanban } from 'lucide-react'
import { endOfMonth, eachMonthOfInterval, format, differenceInDays, startOfDay, addDays } from 'date-fns'
import { fr } from 'date-fns/locale'
import Card from '../../shared/ui/Card'
import PillTabs from '../../shared/ui/PillTabs'
import BandeauVolet, { OngletsBande, BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { useCollection } from '../../hooks/useFirestore'
import { useAuthStore } from '../../core/auth'
import { STATUTS_PROJET } from './data'
import { formatDateShort } from '../../utils/formatters'
import { projetsVisibles, scopeParProjets, secteurEffectif, champsRechercheProjet, projetEnRetard } from './logic'
import { iconeSecteur } from './iconesSecteur'
import CartesSecteur, { EnTeteChoix, grouperParSecteur, idSecteur, avecTous, carteTous, TOUS } from './CartesSecteur'

const TEAL = '#0d9488'
const STYLE_FILTRE = 'w-full min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'

const projetFini = (p) => p.statut === 'termine' || p.statut === 'annule'
const tacheFinie = (t) => t.statut === 'terminee' || t.statut === 'annulee'
const jourDe = (ts) => startOfDay(new Date(ts))
const debutDe = (p) => p.dateDebut || p.dateFin
const finDe = (p) => p.dateFin || p.dateDebut

const VUES = {
  actifs:   (p) => !projetFini(p),
  retard:   (p) => projetEnRetard(p),
  termines: (p) => p.statut === 'termine',
  tous:     () => true
}

export default function Planning() {
  const { data: projetsTous } = useCollection('projets')
  const { data: tachesTous }  = useCollection('projet_taches')
  const { user, role } = useAuthStore()
  // Cloisonnement : un chef de projet ne voit que le planning de ses projets.
  const projets = useMemo(() => projetsVisibles(projetsTous, user, role), [projetsTous, user, role])
  const taches  = useMemo(() => scopeParProjets(tachesTous, projets), [tachesTous, projets])

  const [onglet, setOnglet] = useState('calendrier')
  const [vue, setVue] = useState('actifs')
  const [recherche, setRecherche] = useState('')
  const [filtresOuverts, setFiltresOuverts] = useState(false)
  const [secteur, setSecteur] = useState('') // '' : les cartes ; sinon un secteur ou « tous »
  const [chef, setChef] = useState('')

  const chefs = useMemo(() => [...new Set(projets.map((p) => p.responsable).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [projets])
  const duChef = useMemo(() => projets.filter((p) => !chef || p.responsable === chef), [projets, chef])
  const secteurs = useMemo(() => grouperParSecteur(duChef), [duChef])

  // Secteur, chef et recherche d'abord : les compteurs des pastilles en tiennent compte.
  const choisis = useMemo(() => duChef
    .filter((p) => !secteur || secteur === TOUS || idSecteur(p) === secteur),
  [duChef, secteur])
  const cherches = useMemo(() => choisis.filter((p) => correspond(recherche, ...champsRechercheProjet(p))), [choisis, recherche])
  const affiches = cherches.filter(VUES[vue])
  const nbFiltres = chef ? 1 : 0
  // Sans secteur choisi ni recherche, on montre les cartes.
  const surLesCartes = !secteur && !recherche.trim()
  const carteDe = secteurs.find((s) => s.id === secteur) || carteTous
  const aFinir = (liste) => {
    const nb = liste.filter(VUES.actifs).length
    const retard = liste.filter(VUES.retard).length
    return { nb, sous: 'à finir', alerte: retard ? `${retard} en retard` : '' }
  }
  const cartes = [
    ...secteurs.map((s) => ({ ...s, ...aFinir(s.projets) })),
    ...(avecTous(secteurs, duChef) ? [{ ...carteTous, ...aFinir(duChef) }] : [])
  ]
  const nbActifs = projets.filter(VUES.actifs).length
  const nbRetard = projets.filter(VUES.retard).length

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={TEAL} icone={CalendarDays} titre="Planning"
        sous={`${nbActifs} projet${nbActifs > 1 ? 's' : ''} à finir · ${nbRetard} en retard`}
        pied={<>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Projet, tâche, responsable…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          <BoutonBande icone={SlidersHorizontal} plein={filtresOuverts || nbFiltres > 0} onClick={() => setFiltresOuverts((v) => !v)}>
            Filtres{nbFiltres > 0 ? ` (${nbFiltres})` : ''}
          </BoutonBande>
        </>}>
        <OngletsBande valeur={onglet} onChange={setOnglet}
          options={[{ id: 'calendrier', label: 'Calendrier' }, { id: 'echeances', label: 'Échéances' }]} />
      </BandeauVolet>

      {filtresOuverts && (
        <div>
          <select aria-label="Filtrer par chef de projet" className={STYLE_FILTRE} value={chef} onChange={(e) => setChef(e.target.value)}>
            <option value="">Tous les chefs de projet</option>
            {chefs.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      )}

      {!surLesCartes && secteur && <EnTeteChoix carte={carteDe} onRetour={() => { setSecteur(''); setRecherche('') }} />}

      {surLesCartes ? (
        cartes.length ? <CartesSecteur cartes={cartes} onChoisir={setSecteur} /> : <Vide texte="Aucun projet pour le moment." />
      ) : onglet === 'calendrier' ? (
        <>
          <PillTabs taille="sm" accent={TEAL} active={vue} onChange={setVue}
            className="!flex-nowrap overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&>button]:shrink-0"
            tabs={[
              { id: 'actifs',   label: `À finir (${cherches.filter(VUES.actifs).length})`,     icone: CalendarRange },
              { id: 'retard',   label: `En retard (${cherches.filter(VUES.retard).length})`,   icone: CalendarDays, accent: '#dc2626' },
              { id: 'termines', label: `Terminés (${cherches.filter(VUES.termines).length})`,  icone: CheckCircle2, accent: '#16a34a' },
              { id: 'tous',     label: `Tous (${cherches.length})`,                            icone: FolderKanban }
            ]} />
          <Calendrier projets={affiches} taches={taches} />
        </>
      ) : (
        <Echeances projets={choisis} taches={taches} recherche={recherche} />
      )}
    </div>
  )
}

function Vide({ texte }) {
  return <Card><p className="py-10 text-center text-sm text-gray-400">{texte}</p></Card>
}

// ── Calendrier : colonne « Projet / Tâche », mois, barres des projets et losanges des tâches ──
// Les mois restent en haut et la légende en bas ; seules les lignes défilent. La colonne des noms reste à gauche.
const BARRE_COULEUR = { planification: '#94a3b8', en_cours: '#0d9488', en_pause: '#f59e0b', termine: '#16a34a', annule: '#ef4444' }
const COLONNE = 'sticky left-0 shrink-0 w-[var(--col)] border-r-2'
const PUCE = 'flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-gray-600 shadow-sm dark:bg-white/10 dark:text-gray-300'

function Calendrier({ projets, taches }) {
  const avecDates = projets.filter((p) => debutDe(p))
  const sansDate = projets.length - avecDates.length

  if (!avecDates.length) {
    return <Vide texte={projets.length ? 'Ces projets n’ont pas encore de dates.' : 'Aucun projet ne correspond.'} />
  }

  const aujourdhui = startOfDay(new Date())
  const debut = startOfDay(addDays(new Date(Math.min(...avecDates.map(debutDe))), -15))
  const fin = endOfMonth(addDays(new Date(Math.max(...avecDates.map(finDe))), 15))
  const total = differenceInDays(fin, debut) + 1
  const rang = (ts) => Math.max(0, Math.min(differenceInDays(jourDe(ts), debut), total - 1))
  const place = (ts) => (rang(ts) / total) * 100
  // Le premier mois peut être entamé : on ne compte que ses jours visibles, pour que les colonnes tombent juste.
  const mois = eachMonthOfInterval({ start: debut, end: fin }).map((m) => {
    const depuis = m < debut ? debut : m
    return { cle: m.getTime(), nom: format(m, 'MMM yyyy', { locale: fr }), gauche: place(depuis.getTime()), largeur: ((differenceInDays(endOfMonth(m), depuis) + 1) / total) * 100 }
  })
  const placeAujourdhui = place(aujourdhui.getTime())
  const aujourdhuiVisible = aujourdhui >= debut && aujourdhui <= fin

  const grille = (
    <>
      {mois.map((m) => <span key={m.cle} aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-gray-100 dark:bg-white/10" style={{ left: `${m.gauche}%` }} />)}
      {aujourdhuiVisible && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-red-400/70" style={{ left: `${placeAujourdhui}%` }} />}
    </>
  )

  return (
    <div className="flex max-h-[max(280px,calc(100dvh-200px))] flex-col overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-[0_28px_56px_-20px_rgba(13,148,136,0.30)] lg:max-h-[max(320px,calc(100dvh-130px))] dark:border-white/10 dark:bg-[#1d2226]">
      <div className="min-h-0 flex-1 overflow-auto [--col:150px] sm:[--col:260px]">
        <div style={{ minWidth: `calc(var(--col) + ${Math.max(600, total * 4)}px)` }}>
          {/* En-tête des mois, figé en haut */}
          <div className="sticky top-0 z-30 flex border-b-2 border-teal-100 bg-teal-50 dark:border-white/10 dark:bg-[#223033]">
            <div className={`${COLONNE} z-10 border-teal-100 bg-teal-50 px-3 py-3 text-xs font-black uppercase tracking-wide text-teal-700 dark:border-white/10 dark:bg-[#223033] dark:text-teal-300`}>
              Projet / Tâche
            </div>
            <div className="relative flex-1">
              <div className="flex h-full">
                {mois.map((m) => (
                  <div key={m.cle} style={{ width: `${m.largeur}%` }} className="overflow-hidden whitespace-nowrap border-r border-teal-100 py-3 text-center text-xs font-bold capitalize text-teal-700 last:border-r-0 dark:border-white/10 dark:text-teal-300">
                    {m.nom}
                  </div>
                ))}
              </div>
              {aujourdhuiVisible && <span aria-hidden="true" className="pointer-events-none absolute bottom-0 h-2 w-2 -translate-x-1/2 rounded-full bg-red-500" style={{ left: `${placeAujourdhui}%` }} />}
            </div>
          </div>

          {avecDates.map((p) => {
            const d = debutDe(p), f = finDe(p)
            const couleur = BARRE_COULEUR[p.statut] || '#94a3b8'
            const siennes = taches.filter((t) => t.projetId === p.id && t.echeance).sort((a, b) => a.echeance - b.echeance)
            const largeur = Math.max(0.8, ((rang(f) - rang(d) + 1) / total) * 100)
            const dates = `${formatDateShort(d)} → ${formatDateShort(f)}`
            return (
              <div key={p.id}>
                <div className="flex min-h-[48px] border-b border-gray-100 dark:border-white/10">
                  <Link to="/projet/projets/liste" state={{ openProjetId: p.id }}
                    className={`${COLONNE} z-20 flex items-center gap-2 border-gray-200 bg-white px-3 py-2 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 dark:border-white/10 dark:bg-[#1d2226]`}>
                    {p.responsable && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white shadow-sm" style={{ background: couleur }} title={p.responsable}>
                        {p.responsable.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-xs font-semibold leading-snug text-gray-800 sm:text-sm dark:text-gray-100" title={p.nom}>{p.nom}</span>
                      <span className={`block text-[10px] ${projetEnRetard(p) ? 'font-bold text-red-600' : 'text-gray-400'}`}>
                        {STATUTS_PROJET[p.statut]?.label}{projetEnRetard(p) ? ' · En retard' : ''}
                      </span>
                    </span>
                  </Link>
                  <div className="relative flex-1">
                    {grille}
                    <div className="absolute top-1/2 h-[22px] -translate-y-1/2 rounded-lg shadow-sm" style={{ left: `${place(d)}%`, width: `${largeur}%`, background: couleur }}
                      role="img" aria-label={`${p.nom} : du ${formatDateShort(d)} au ${formatDateShort(f)}`} title={`${p.nom}\n${dates}`}>
                      <span className={largeur < 12
                        ? 'absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap text-[9px] font-bold text-gray-500'
                        : 'absolute inset-0 flex items-center justify-center overflow-hidden whitespace-nowrap px-1 text-[9px] font-bold text-white'}>
                        {dates}
                      </span>
                    </div>
                  </div>
                </div>

                {siennes.map((t) => {
                  const finie = tacheFinie(t)
                  const teinte = finie ? '#16a34a' : '#f59e0b'
                  return (
                    <div key={t.id} className="flex min-h-[36px] border-b border-gray-50 dark:border-white/5">
                      <Link to="/projet/taches/liste" state={{ openTacheId: t.id }}
                        className={`${COLONNE} z-20 flex items-center gap-2 border-gray-200 bg-white py-1 pl-6 pr-2 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 sm:pl-10 dark:border-white/10 dark:bg-[#1d2226]`}>
                        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: teinte }} />
                        <span className={`truncate text-xs ${finie ? 'text-gray-400 line-through' : 'text-gray-600 dark:text-gray-300'}`} title={t.titre}>{t.titre}</span>
                      </Link>
                      <div className="relative flex-1">
                        {grille}
                        <span aria-hidden="true" className="absolute top-[9px] h-3 w-3 -translate-x-1/2 rotate-45 rounded-[3px] shadow" style={{ left: `${place(t.echeance)}%`, background: teinte }}
                          title={`${t.titre} : échéance ${formatDateShort(t.echeance)}`} />
                        <span className="absolute bottom-0.5 -translate-x-1/2 whitespace-nowrap text-[8px] text-gray-400" style={{ left: `${place(t.echeance)}%` }}>
                          {formatDateShort(t.echeance)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      {/* Légende, figée en bas */}
      <div className="flex shrink-0 gap-2 overflow-x-auto border-t border-teal-100 bg-teal-50 px-3 py-2 [scrollbar-width:none] dark:border-white/10 dark:bg-[#223033]">
        <span className={PUCE}><span className="inline-block h-0.5 w-4 rounded bg-red-400" />Aujourd'hui</span>
        {Object.entries(BARRE_COULEUR).map(([statut, couleur]) => (
          <span key={statut} className={PUCE}><span className="inline-block h-3 w-3 rounded-sm" style={{ background: couleur }} />{STATUTS_PROJET[statut]?.label}</span>
        ))}
        <span className={PUCE}><span className="inline-block h-2.5 w-2.5 rotate-45 rounded-sm bg-amber-500" />Tâche</span>
        <span className={PUCE}><span className="inline-block h-2.5 w-2.5 rotate-45 rounded-sm bg-green-600" />Tâche terminée</span>
        {sansDate > 0 && <span className={PUCE}>{sansDate} sans date non affiché{sansDate > 1 ? 's' : ''}</span>}
      </div>
    </div>
  )
}

// ── Échéances ────────────────────────────────────────────────────────────────
const GROUPES = [
  { id: 'retard',   label: 'Dépassées',       color: '#dc2626', test: (j) => j < 0 },
  { id: 'jour',     label: "Aujourd'hui",     color: '#d97706', test: (j) => j === 0 },
  { id: 'semaine',  label: 'Dans les 7 jours', color: '#0284c7', test: (j) => j >= 1 && j <= 7 },
  { id: 'mois',     label: 'Dans le mois',    color: TEAL,      test: (j) => j >= 8 && j <= 30 },
  { id: 'apres',    label: 'Plus tard',       color: '#64748b', test: (j) => j > 30 }
]
const PREMIERS = 5

const quand = (j) => (j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : j === -1 ? 'hier' : j > 0 ? `dans ${j} j` : `il y a ${-j} j`)

function Echeances({ projets, taches, recherche }) {
  const [complets, setComplets] = useState({})
  const aujourdhui = startOfDay(new Date())

  // Seulement ce qui reste à faire : un élément terminé ou annulé n'est plus une échéance.
  const elements = [
    ...projets.filter((p) => p.dateFin && !projetFini(p))
      .map((p) => ({ id: `p_${p.id}`, date: p.dateFin, titre: p.nom, projet: p, sous: 'Fin du projet', to: '/projet/projets/liste', etat: { openProjetId: p.id } })),
    ...taches.filter((t) => t.echeance && !tacheFinie(t))
      .map((t) => ({ t, projet: projets.find((p) => p.id === t.projetId) }))
      .filter((x) => x.projet && !projetFini(x.projet))
      .map(({ t, projet }) => ({ id: `t_${t.id}`, date: t.echeance, titre: t.titre, projet, sous: projet.nom, to: '/projet/taches/liste', etat: { openTacheId: t.id } }))
  ]
    .filter((e) => correspond(recherche, e.titre, e.sous, e.projet.nom, e.projet.responsable))
    .map((e) => ({ ...e, jours: differenceInDays(jourDe(e.date), aujourdhui) }))
    .sort((a, b) => a.date - b.date)

  if (!elements.length) return <Vide texte="Aucune échéance en attente." />

  return (
    <div className="space-y-3">
      {GROUPES.map((g) => {
        let liste = elements.filter((e) => g.test(e.jours))
        if (!liste.length) return null
        // Les retards les plus récents d'abord : ce sont eux qu'on peut encore rattraper.
        if (g.id === 'retard') liste = [...liste].reverse()
        const montres = complets[g.id] ? liste : liste.slice(0, PREMIERS)
        return (
          <section key={g.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-white/5" style={{ borderColor: `${g.color}40` }}>
            <h3 className="flex items-center justify-between px-3 py-2 text-sm font-extrabold" style={{ color: g.color, background: `${g.color}12` }}>
              {g.label}<span className="rounded-full bg-white px-2 text-xs dark:bg-white/10">{liste.length}</span>
            </h3>
            <ul className="divide-y divide-gray-100 dark:divide-white/10">
              {montres.map((e) => {
                const s = secteurEffectif(e.projet)
                const Icone = iconeSecteur(s?.id)
                const color = s?.color || '#94a3b8'
                return (
                  <li key={e.id}>
                    <Link to={e.to} state={e.etat} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 dark:hover:bg-white/5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${color}1f`, color }} title={s?.label}>
                        <Icone size={14} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-gray-800 dark:text-gray-100">{e.titre}</span>
                        <span className="block truncate text-[11px] text-gray-500">{e.sous}</span>
                      </span>
                      <span className="shrink-0 text-right text-[11px] leading-tight">
                        <span className="block font-bold" style={{ color: g.color }}>{quand(e.jours)}</span>
                        <span className="block text-gray-400">{formatDateShort(e.date)}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            {liste.length > PREMIERS && (
              <button type="button" onClick={() => setComplets((c) => ({ ...c, [g.id]: !c[g.id] }))}
                className="w-full border-t border-gray-100 py-1.5 text-xs font-bold text-teal-700 hover:underline dark:border-white/10">
                {complets[g.id] ? 'Réduire' : `Voir les ${liste.length - PREMIERS} autres`}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}
