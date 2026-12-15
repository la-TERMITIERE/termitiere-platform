// MAXI-GYM — Dashboard : KPI du mois — cliquer sur un KPI affiche le détail classé
// par catégorie (Simple/Classique/VIP), sans quitter la page.
import '../../utils/chartSetup'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar } from 'react-chartjs-2'
import { Ticket, CreditCard, Wallet, Users, User, Flame, AlertTriangle, BellRing, UserCog, X, Clock, ChevronRight, Target } from 'lucide-react'
import Card from '../../shared/ui/Card'
import StatCard from '../../shared/ui/StatCard'
import Badge from '../../shared/ui/Badge'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import FiltrePeriode from '../../shared/ui/FiltrePeriode'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { updateItem, updateAtomic } from '../../core/db'
import { sendWhatsApp } from '../../core/whatsapp'
import { notify } from '../../core/notify'
import { ROLES, peutEcrireGym } from '../../core/roles'
import { todayStr, formatMoney, formatDateShort, addDays } from '../../utils/formatters'
import { useQuotas, etatAvancement } from '../comptabilite/quotas'
import { libelleObjectif } from '../comptabilite/ObjectifKpi'
import FelicitationObjectif from '../comptabilite/FelicitationObjectif'
import { PromoBanniere } from '../../shared/promotions/PromotionsUI'
import { SEXES, indexSexeClients, sexeDe, statsSexe, CATEGORIES_GYM, CATEGORIES_STATS, dansCategorie, categorieLabel, categorieTone, abonnementActif, statutAbonnement, joursDepuis, SEUIL_RELANCE_JOURS, creneauCoach, niveauRestant, SEUIL_RENOUVELLEMENT_JOURS, minutesRetardCreneau, SEUIL_ALERTE_RETARD_MIN, FIN_ALERTE_RETARD_MIN } from './data'
import ClientDetailModal from './ClientDetailModal'
import { BoutonRenouveler } from './JoursRestants'
import CoachAbsentModal from './CoachAbsentModal'
import { CoachBoutonsStyles, BoutonPointerMini, BoutonAbsentMini } from './CoachBoutons'
import { pointerCoach, marquerCoachAbsent, estAbsent } from './coachPointage'
import { pointerAbonne } from './pointerAbonne'
import { SexeDonut, SexeBadge } from './SexeUI'
import { ParamsCarte } from '../../shared/ui/ParamsVerre'
import { glassModalProps, COULEUR_MODULE, avatarGradient, teinterHex, icone3D } from '../../utils/color'
import { useSite, matchSite, siteLabel } from './site/useSite'
import { useGymParams } from './useGymParams'
import { useAutoSuppressionGym } from './useAutoSuppression'
import { useFacturesManquantesGym } from './useFacturesManquantes'
import { useRapportMensuelGym } from './useRapportMensuel'

const COULEUR_BARRE = { simple: '#94a3b8', classique: '#0ea5e9', vip: '#d97706', perso: '#8b5cf6' }

const COULEUR = '#E8850F'
const COULEUR2 = '#A6342A'

// Podium — médaille + fond dégradé pour les 3 premiers d'un classement (clients les
// plus fréquents, top séances/abonnements) ; au-delà, simple numéro gris.
const RANG_PODIUM = [
  { medaille: '🥇', label: '1er', bg: 'bg-gradient-to-r from-amber-50 to-yellow-50', ring: 'ring-1 ring-amber-200' },
  { medaille: '🥈', label: '2e',  bg: 'bg-gradient-to-r from-slate-100 to-gray-50',  ring: 'ring-1 ring-slate-200' },
  { medaille: '🥉', label: '3e',  bg: 'bg-gradient-to-r from-orange-50 to-amber-50', ring: 'ring-1 ring-orange-200' }
]

// Regroupe une liste de séances/abonnements (ou de factures) par catégorie
// (Simple/Classique/VIP), avec le sous-total de chaque groupe — sert au détail
// affiché en cliquant un KPI.
function groupesParCategorie(liste) {
  return CATEGORIES_STATS.map((c) => {
    const lignes = liste.filter((x) => dansCategorie(x, c)).sort((a, b) => (a.date < b.date ? 1 : -1))
    // Sous-groupes séances/abonnements : une facture porte `sourceType`
    // ('seance'/'abonnement') ; à défaut (séance/abonnement bruts), un abonnement
    // porte un `dateFin`, pas une séance — sert à ne jamais mélanger les deux
    // types dans la vue « Total ».
    const estAbonnement = (x) => (x.sourceType ? x.sourceType === 'abonnement' : !!x.dateFin)
    const seancesLignes = lignes.filter((x) => !estAbonnement(x))
    const abonnementsLignes = lignes.filter(estAbonnement)
    return { ...c, lignes, seancesLignes, abonnementsLignes, total: lignes.reduce((s, x) => s + (Number(x.montant) || 0), 0) }
  })
}

const DETAIL_INFO = {
  seances:     { titre: 'Séances ce mois', icon: Ticket },
  abonnements: { titre: 'Abonnements ce mois', icon: CreditCard },
  total:       { titre: 'Total encaissé ce mois', icon: Wallet },
  clients:     { titre: 'Clients', icon: Users }
}

// Fermeture temporaire (par appareil) d'un rappel « à renouveler » — même recette
// que ActiverAlertes.jsx (report en localStorage). Revient plus vite à mesure que
// l'échéance approche : 3h dans les 3 derniers jours avant expiration (pour ne pas
// rater le renouvellement), 24h au-delà (le temps qu'une action soit prise, sans
// harceler). Se réévalue automatiquement grâce à l'horloge du bandeau (tick 60s).
const CLE_DISMISS_RENOUVELLEMENT = 'termitiere_gym_renouvellement_dismiss_'
const dismissedUntil = (id) => {
  try { return Number(localStorage.getItem(CLE_DISMISS_RENOUVELLEMENT + id) || 0) } catch { return 0 }
}
const dismissRenouvellement = (id, joursRestants) => {
  const duree = joursRestants <= 3 ? 3 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000
  try { localStorage.setItem(CLE_DISMISS_RENOUVELLEMENT + id, String(Date.now() + duree)) } catch { /* ignore */ }
}

// Même recette pour les rappels « abonné inactif » — clé par nom de client (pas
// d'id stable sur ces entrées, dérivées à la volée). Report fixe de 24h : le temps
// qu'une relance soit traitée, sans harceler à chaque rechargement du dashboard.
const CLE_DISMISS_INACTIF = 'termitiere_gym_inactif_dismiss_'
const dismissedUntilInactif = (cle) => {
  try { return Number(localStorage.getItem(CLE_DISMISS_INACTIF + cle) || 0) } catch { return 0 }
}
const dismissInactif = (cle) => {
  try { localStorage.setItem(CLE_DISMISS_INACTIF + cle, String(Date.now() + 24 * 60 * 60 * 1000)) } catch { /* ignore */ }
}

// Salutation selon l'heure du moment — relit l'horloge à chaque montage du
// Dashboard (pas besoin de la tenir à jour en temps réel pour ce simple message).
function salutation() {
  const h = new Date().getHours()
  if (h < 12) return 'Bonjour'
  if (h < 18) return 'Bon après-midi'
  return 'Bonsoir'
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, role } = useAuth()
  const peutPointer = peutEcrireGym(role)

  // Horloge en direct affichée dans le bandeau — mise à jour chaque minute (pas
  // besoin de la seconde près pour ce simple repère visuel).
  const [heureActuelle, setHeureActuelle] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setHeureActuelle(new Date()), 60000)
    return () => clearInterval(id)
  }, [])

  const site = useSite()
  const params = useGymParams(site)
  useAutoSuppressionGym(site) // libère la base des clients terminés, si l'administration l'a activé dans Paramètres
  useRapportMensuelGym(site) // une alerte par mois quand le rapport du mois précédent est prêt
  useFacturesManquantesGym(site) // facture les abonnements et séances du mois restés sans facture : ils ne comptaient pas dans les totaux
  const { data: allSeances }     = useCollection('gym_seances')
  const { data: allAbonnements } = useCollection('gym_abonnements')
  const { data: allFactures }    = useCollection('gym_factures')
  const { data: allClients }     = useCollection('gym_clients')
  const { data: allPresences }   = useCollection('gym_presences')
  const { data: allCoachs }        = useCollection('gym_coachs')
  const { data: allPointagesCoach } = useCollection('gym_pointages_coach')
  // Tout est cloisonné par salle, y compris la clientèle : les clients de Lomé
  // ne sont pas ceux de Kara.
  const seances     = useMemo(() => allSeances.filter((s) => matchSite(s, site)), [allSeances, site])
  const abonnements = useMemo(() => allAbonnements.filter((a) => matchSite(a, site)), [allAbonnements, site])
  const factures    = useMemo(() => allFactures.filter((f) => matchSite(f, site)), [allFactures, site])
  const clients     = useMemo(() => allClients.filter((c) => matchSite(c, site)), [allClients, site])
  const presences   = useMemo(() => allPresences.filter((p) => matchSite(p, site)), [allPresences, site])
  const coachs         = useMemo(() => allCoachs.filter((c) => matchSite(c, site)), [allCoachs, site])
  const pointagesCoach = useMemo(() => allPointagesCoach.filter((p) => matchSite(p, site)), [allPointagesCoach, site])
  // Jour courant recalculé à partir du tick d'horloge (60 s) plutôt que capturé une
  // seule fois : sans ça, un dashboard resté ouvert (poste d'accueil) garderait le
  // « coach du jour » — et son pointage — de la veille après minuit.
  const aujStr = heureActuelle.toISOString().split('T')[0]

  // Coach(s) programmé(s) aujourd'hui, avec leur statut de pointage du jour — cf.
  // le volet « Coachs » pour le planning complet et le pointage lui-même. Le pointage
  // affiché est STRICTEMENT celui du jour même : une arrivée d'un jour précédent ne
  // doit jamais faire croire que le coach est déjà là aujourd'hui.
  const coachsAujourdhui = useMemo(() => {
    return coachs
      .map((c) => ({ ...c, creneau: creneauCoach(c, aujStr) }))
      .filter((c) => c.creneau)
      .map((c) => ({ ...c, pointage: pointagesCoach.find((p) => p.coachId === c.id && p.date === aujStr) }))
  }, [coachs, pointagesCoach, aujStr])

  // Minutes de retard d'un coach pas encore pointé, par rapport à son heure prévue
  // (négatif tant que l'heure n'est pas encore passée). Se recalcule tout seul via
  // `heureActuelle` (tick 60s du bandeau) — pas besoin de minuteur dédié.
  async function pointerUnCoach(c) {
    setPointingCoach(c.id)
    try { await pointerCoach({ coach: c, creneau: c.creneau, site, date: aujStr, user }) } finally { setPointingCoach(null) }
  }
  // Retard (en minutes) d'un coach pas encore pointé : 0 si l'heure prévue n'est pas passée ou n'est pas valide.
  function minutesRetard(c) {
    return Math.max(0, minutesRetardCreneau(c.creneau, heureActuelle) ?? 0)
  }
  // Affichage : tout coach non pointé au-delà du seuil apparaît « en retard » sur le bandeau.
  const coachsEnRetard = useMemo(
    () => coachsAujourdhui.filter((c) => !c.pointage && minutesRetard(c) >= SEUIL_ALERTE_RETARD_MIN),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coachsAujourdhui, heureActuelle]
  )

  // Alarme coach en retard : UNE seule alerte par coach et par jour, même si plusieurs personnes ont le tableau de
  // bord ouvert (la réclamation se fait dans une transaction : un seul poste la gagne) et même si l'écran se
  // rafraîchit entre-temps. Elle ne part que dans la fenêtre « en retard » (cf. FIN_ALERTE_RETARD_MIN).
  const alertesEnvoyees = useRef(new Set())
  useEffect(() => {
    const auj = todayStr()
    for (const c of coachsEnRetard) {
      const retard = minutesRetard(c)
      const cle = `${c.id}_${auj}`
      if (retard > FIN_ALERTE_RETARD_MIN || c.derniereAlerteRetardDate === auj || alertesEnvoyees.current.has(cle)) continue
      alertesEnvoyees.current.add(cle)
      let gagne = false
      updateAtomic('gym_coachs', c.id, (cur) => {
        if (!cur || cur.derniereAlerteRetardDate === auj) { gagne = false; return undefined }
        gagne = true
        return { ...cur, derniereAlerteRetardDate: auj }
      }).then(() => {
        if (!gagne) return
        notify({
          type: 'alerte',
          title: `🔔 Coach en retard : MAXI-GYM ${siteLabel(site)}`,
          body: `${c.nom} n'a pas encore pointé son arrivée, prévue à ${c.creneau.heure} (${retard} min de retard).`,
          module: 'gym', site, forRoles: ROLES.map((r) => r.value), link: `/gym/${site}/coachs`
        }).catch(() => {})
      }).catch(() => { alertesEnvoyees.current.delete(cle) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachsEnRetard])
  const [absentCible, setAbsentCible] = useState(null)   // coach à marquer absent (modale du motif)
  const [pointingCoach, setPointingCoach] = useState(null) // id du coach en cours de pointage
  const [pointingAbonne, setPointingAbonne] = useState(null) // nom de l'abonné en cours de pointage
  const [detailModal, setDetailModal] = useState(null) // null | 'seances' | 'abonnements' | 'total' | 'clients'
  const [clientDetail, setClientDetail] = useState(null) // nom du client dont on affiche la fiche complète
  // Force une réévaluation immédiate des rappels fermés (cf. dismissRenouvellement)
  // au clic — la réévaluation « au fil du temps » vient gratuitement du tick heureActuelle.
  const [dismissTick, setDismissTick] = useState(0)
  // Liste des renouvellements repliée par défaut (trop longue affichée en entier) —
  // on ne montre que les plus urgents (déjà triés par échéance croissante), avec
  // un bouton pour dérouler le reste au besoin.
  const [voirTousRenouvellements, setVoirTousRenouvellements] = useState(false)
  const LIMITE_RENOUVELLEMENTS = 3
  const [voirTousInactifs, setVoirTousInactifs] = useState(false)
  const LIMITE_INACTIFS = 3
  const [voirToutActivite, setVoirToutActivite] = useState(false)
  const LIMITE_ACTIVITE = 5
  const [voirTousClients, setVoirTousClients] = useState(false)
  const [modeFideles, setModeFideles] = useState('tous') // 'tous' | 'seances' | 'abonnements'
  const LIMITE_CLIENTS = 5
  // Ombre « 3D » partagée par les badges/avatars de ce dashboard — liseré clair en
  // haut + ombre interne sombre en bas + ombre portée, pour un rendu bombé/glossy
  // plutôt que plat.
  const OMBRE_3D = '0 6px 14px -4px rgba(0,0,0,0.35), inset 0 2px 2px rgba(255,255,255,0.55), inset 0 -3px 5px rgba(0,0,0,0.25)'
  // Nom (clé) de la ligne « Abonnés à relancer » en plein signal lumineux — la ligne
  // flashe un court instant avant de disparaître, pour un retour visuel immédiat au clic.
  const [flashInactif, setFlashInactif] = useState(null)
  function handleDismissInactif(cle) {
    setFlashInactif(cle)
    setTimeout(() => {
      dismissInactif(cle)
      setDismissTick((t) => t + 1)
      setFlashInactif(null)
    }, 350)
  }

  // Sélecteur de période — même format Jour/Mois/Année/Plage que les autres volets
  // de MAXI-GYM (Facturation/Séances/Abonnements/Coachs), posé dans le bandeau héro.
  const [modePeriode, setModePeriode] = useState('mois')
  const [filtreJour, setFiltreJour] = useState('')
  const [filtreMois, setFiltreMois] = useState(todayStr().slice(0, 7))
  const [filtreAnnee, setFiltreAnnee] = useState('')
  const [filtreDebut, setFiltreDebut] = useState('')
  const [filtreFin, setFiltreFin] = useState('')
  const { start, end } = useMemo(() => {
    const auj = todayStr()
    if (modePeriode === 'jour') {
      const j = filtreJour || auj
      return { start: j, end: j }
    }
    if (modePeriode === 'annee') {
      const an = filtreAnnee || auj.slice(0, 4)
      return { start: `${an}-01-01`, end: an === auj.slice(0, 4) ? auj : `${an}-12-31` }
    }
    if (modePeriode === 'plage') {
      return { start: filtreDebut || auj, end: filtreFin || auj }
    }
    const mois = filtreMois || auj.slice(0, 7)
    const finMois = new Date(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0).toISOString().slice(0, 10)
    return { start: `${mois}-01`, end: mois === auj.slice(0, 7) ? auj : finMois }
  }, [modePeriode, filtreJour, filtreMois, filtreAnnee, filtreDebut, filtreFin])
  const dansPeriode = (d) => (d || '') >= start && (d || '') <= end
  // Chaque mode (jour/mois/année/plage) a toujours une période précédente bien
  // définie (plus de preset « Tout l'historique ») — la comparaison reste donc
  // systématiquement pertinente.
  const comparable = true
  const dayCount = Math.max(1, Math.round((new Date(end) - new Date(start)) / 86400000) + 1)
  const prevEnd = addDays(start, -1)
  const prevStart = addDays(prevEnd, -(dayCount - 1))
  const dansPeriodePrecedente = (d) => (d || '') >= prevStart && (d || '') <= prevEnd

  const seancesMois     = useMemo(() => seances.filter((s) => dansPeriode(s.date) && !s.annule), [seances, start, end])
  const abonnementsMois = useMemo(() => abonnements.filter((a) => dansPeriode(a.date) && !a.annule), [abonnements, start, end])
  // « Total encaissé » — calqué EXACTEMENT sur la Facturation (somme de
  // `gym_factures`, pas des séances/abonnements bruts) pour que les deux chiffres
  // soient toujours identiques sur une même période. Tant qu'une séance/un
  // abonnement n'a pas de facture, il ne compte pas ici : c'est pourquoi les
  // factures manquantes du mois sont générées automatiquement (cf.
  // useFacturesManquantesGym) et que le bouton « Générer la facture manquante »
  // reste disponible dans Séances/Abonnements pour les mois passés.
  const facturesMois = useMemo(() => factures.filter((f) => dansPeriode(f.date)), [factures, start, end])
  const totalEncaisseMois = useMemo(
    () => facturesMois.reduce((s, x) => s + (Number(x.montant) || 0), 0),
    [facturesMois]
  )
  // Progression vs objectif du mois (Paramètres) — n'a de sens que sur « Mois en
  // cours » : comparer un quota mensuel à une période perso ou « Tout » serait trompeur.
  // L'objectif se fixe dans les Paramètres de la salle (collection partagée avec la Comptabilité) ; l'ancien réglage de la salle sert de repli.
  const { quotas: objectifsSecteurs } = useQuotas()
  const objectif = objectifsSecteurs[`gym_${site}`] || params.objectifMensuel
  const pctObjectif = objectif > 0 ? Math.round((totalEncaisseMois / objectif) * 100) : null
  const afficherObjectif = modePeriode === 'mois' && filtreMois === todayStr().slice(0, 7) && objectif > 0

  const seancesMoisPrecedent     = useMemo(() => seances.filter((s) => dansPeriodePrecedente(s.date)), [seances, prevStart, prevEnd, comparable])
  const abonnementsMoisPrecedent = useMemo(() => abonnements.filter((a) => dansPeriodePrecedente(a.date)), [abonnements, prevStart, prevEnd, comparable])
  const facturesMoisPrecedent = useMemo(() => factures.filter((f) => dansPeriodePrecedente(f.date)), [factures, prevStart, prevEnd, comparable])
  const totalEncaisseMoisPrecedent = useMemo(
    () => facturesMoisPrecedent.reduce((s, x) => s + (Number(x.montant) || 0), 0),
    [facturesMoisPrecedent]
  )
  const nouveauxClientsMois = useMemo(
    () => clients.filter((c) => c.createdAt && dansPeriode(new Date(c.createdAt).toISOString().slice(0, 10))).length,
    [clients, start, end]
  )

  // Répartition séances/abonnements CLASSÉE SÉPARÉMENT (deux diagrammes en bande
  // distincts, jamais mélangés) — chaque catégorie garde sa couleur (COULEUR_BARRE).
  const parCategorieFn = (liste, total) => CATEGORIES_STATS.map((c) => {
    const lignes = liste.filter((x) => dansCategorie(x, c))
    const montant = lignes.reduce((s, x) => s + (Number(x.montant) || 0), 0)
    return { ...c, nb: lignes.length, montant, pct: total > 0 ? Math.round((montant / total) * 100) : 0 }
  })
  const totalSeancesMois = useMemo(() => seancesMois.reduce((s, x) => s + (Number(x.montant) || 0), 0), [seancesMois])
  const totalAbonnementsMois = useMemo(() => abonnementsMois.reduce((s, x) => s + (Number(x.montant) || 0), 0), [abonnementsMois])
  // Proportion femmes / hommes sur la période (personnes distinctes) — mini donut.
  const sexeStats = useMemo(
    () => statsSexe([seancesMois, abonnementsMois], indexSexeClients(clients)),
    [seancesMois, abonnementsMois, clients]
  )
  const seancesParCategorie = useMemo(() => parCategorieFn(seancesMois, totalSeancesMois), [seancesMois, totalSeancesMois])
  const abonnementsParCategorie = useMemo(() => parCategorieFn(abonnementsMois, totalAbonnementsMois), [abonnementsMois, totalAbonnementsMois])

  // Activité récente (séances + abonnements confondus) — les derniers enregistrements,
  // toujours utile même avec peu de données (contrairement à un graphique sur 7 jours,
  // vide et peu parlant tant qu'il n'y a pas assez d'historique).
  const idxSexeDash = useMemo(() => indexSexeClients(clients), [clients])
  const activiteRecente = useMemo(() => {
    const s = seances.map((x) => ({ ...x, type: 'seance' }))
    const a = abonnements.map((x) => ({ ...x, type: 'abonnement' }))
    return [...s, ...a].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).slice(0, 20)
  }, [seances, abonnements])

  // Dégradé vertical (clair → couleur pleine) par barre, calculé sur le canvas —
  // plus esthétique qu'un aplat uni, tout en gardant la couleur propre à chaque
  // catégorie (cf. COULEUR_BARRE). `chartArea` n'existe qu'une fois le premier
  // rendu fait ; on retombe sur la couleur pleine avant ça (évite un crash).
  // Dégradé vertical (clair → couleur pleine) par barre, calculé sur le canvas —
  // plus esthétique qu'un aplat uni, tout en gardant la couleur propre à chaque
  // catégorie (cf. COULEUR_BARRE). `chartArea` n'existe qu'une fois le premier
  // rendu fait ; on retombe sur la couleur pleine avant ça (évite un crash).
  const barData = (groupes) => ({
    labels: groupes.map((g) => g.label),
    datasets: [{
      data: groupes.map((g) => g.montant),
      backgroundColor: (ctx) => {
        const couleur = COULEUR_BARRE[groupes[ctx.dataIndex]?.id] || '#94a3b8'
        const { chartArea, ctx: c } = ctx.chart
        if (!chartArea) return couleur
        const gradient = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
        gradient.addColorStop(0, couleur)
        gradient.addColorStop(1, couleur + '99')
        return gradient
      },
      hoverBackgroundColor: groupes.map((g) => COULEUR_BARRE[g.id]),
      borderRadius: 10, borderSkipped: false, maxBarThickness: 56
    }]
  })
  const barOptions = {
    responsive: true, maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(30,30,30,0.9)', padding: 10, cornerRadius: 10, displayColors: false,
        titleFont: { weight: 'bold' },
        callbacks: { label: (ctx) => ` ${formatMoney(ctx.parsed.y)}` }
      }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { weight: 'bold' } } },
      y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { callback: (v) => formatMoney(v) } }
    }
  }

  // Clients les plus fréquents (toutes périodes confondues), selon le bouton choisi :
  //  - Tous        : nombre de passages (séances + abonnements) ;
  //  - Séances     : nombre de séances ponctuelles ;
  //  - Abonnements : JOURS de présence pointés des abonnés (un jour compté une fois).
  // Chaque ligne porte aussi le type (abonné / séances) et le sexe du client.
  const clientsFideles = useMemo(() => {
    const idx = indexSexeClients(clients)
    const parClient = new Map()
    const get = (nom) => {
      const cle = nom.toLowerCase()
      if (!parClient.has(cle)) parClient.set(cle, { nom, cle, nbS: 0, nbA: 0, montantS: 0, montantA: 0, jours: new Set() })
      return parClient.get(cle)
    }
    for (const x of seances) {
      const nom = (x.clientNom || '').trim(); if (!nom) continue
      const c = get(nom); c.nbS += 1; c.montantS += Number(x.montant) || 0
    }
    for (const x of abonnements) {
      const nom = (x.clientNom || '').trim(); if (!nom) continue
      const c = get(nom); c.nbA += 1; c.montantA += Number(x.montant) || 0
    }
    for (const pr of presences) {
      const nom = (pr.clientNom || '').trim(); if (!nom) continue
      const c = parClient.get(nom.toLowerCase())
      if (c) c.jours.add(pr.date)
    }
    const lignes = [...parClient.values()].map((c) => {
      const sexe = idx.get(c.cle) || ''
      if (modeFideles === 'seances') return { ...c, sexe, nb: c.nbS, montant: c.montantS, libelle: (n) => `${n} séance${n > 1 ? 's' : ''}` }
      if (modeFideles === 'abonnements') return { ...c, sexe, nb: c.jours.size, montant: c.montantA, libelle: (n) => `${n} jour${n > 1 ? 's' : ''} présent${n > 1 ? 's' : ''}` }
      return { ...c, sexe, nb: c.nbS + c.nbA, montant: c.montantS + c.montantA, libelle: (n) => `${n} passage${n > 1 ? 's' : ''}` }
    })
    const nomCle = (n) => (n || '').trim().toLowerCase()
    const dejaPointeAuj = new Set(presences.filter((pr) => pr.date === aujStr).map((pr) => nomCle(pr.clientNom)))
    const avecPointage = lignes.map((c) => {
      const actifs = abonnements.filter((a) => nomCle(a.clientNom) === c.cle && abonnementActif(a.dateFin, a.dateDebut))
      const ab = actifs.sort((x, y) => ((x.dateFin || '') < (y.dateFin || '') ? 1 : -1))[0]
      // Pas d'abonnement actif : on explique pourquoi il n'y a pas de bouton « Pointer »
      // (abonnement expiré / à venir, ou aucun abonnement : séances ponctuelles seulement).
      const tous = abonnements.filter((a) => nomCle(a.clientNom) === c.cle).sort((x, y) => ((x.dateFin || '') < (y.dateFin || '') ? 1 : -1))
      const raison = ab ? null : tous.length ? statutAbonnement(tous[0].dateDebut, tous[0].dateFin).label : 'Sans abonnement'
      return { ...c, abonnementActifId: ab?.id || null, pointeAuj: dejaPointeAuj.has(c.cle), raisonSansBouton: raison }
    })
    return avecPointage
      .filter((c) => (modeFideles === 'seances' ? c.nbS > 0 : modeFideles === 'abonnements' ? c.nbA > 0 : true))
      .sort((a, b) => b.nb - a.nb || (modeFideles === 'abonnements' ? b.nbA - a.nbA : 0))
      .slice(0, 10)
  }, [seances, abonnements, presences, clients, modeFideles, aujStr])

  // Abonnements arrivant à échéance dans les 10 prochains jours — pour renouveler les clients avant l'expiration
  // plutôt que de les perdre silencieusement. Seul le DERNIER abonnement d'un client compte : un abonnement déjà
  // renouvelé n'alerte plus.
  const abonnementsExpirentBientot = useMemo(() => {
    const aujourdhui = todayStr()
    const limiteStr = addDays(aujourdhui, SEUIL_RENOUVELLEMENT_JOURS)
    const finMax = new Map()
    for (const a of abonnements) {
      const k = (a.clientNom || '').trim().toLowerCase()
      if ((a.dateFin || '') > (finMax.get(k) || '')) finMax.set(k, a.dateFin || '')
    }
    const vus = new Set()
    return abonnements
      .filter((a) => a.dateFin && a.dateFin >= aujourdhui && a.dateFin <= limiteStr && a.dateFin >= (finMax.get((a.clientNom || '').trim().toLowerCase()) || ''))
      .sort((a, b) => (a.dateFin < b.dateFin ? -1 : 1))
      .filter((a) => { const k = (a.clientNom || '').trim().toLowerCase(); if (vus.has(k)) return false; vus.add(k); return true })
      .map((a) => ({ ...a, joursRestants: Math.round((new Date(`${a.dateFin}T00:00:00`) - new Date(`${aujourdhui}T00:00:00`)) / 86400000) }))
  }, [abonnements])
  // Retire ceux fermés récemment (cf. dismissRenouvellement) — se réévalue tout
  // seul au fil du temps via `heureActuelle` (tick 60s du bandeau), donc un rappel
  // fermé revient automatiquement dès l'expiration de son délai, sans recharger la page.
  const abonnementsARelancer = useMemo(
    () => abonnementsExpirentBientot.filter((a) => Date.now() >= dismissedUntil(a.id)),
    [abonnementsExpirentBientot, dismissTick, heureActuelle]
  )

  // Abonnés actifs qui ne sont pas venus depuis SEUIL_RELANCE_JOURS (7 j) — dernière
  // arrivée pointée dans gym_presences (Abonnements.jsx), ou date de souscription si
  // jamais pointée. Un seul abonné par nom, même s'il a plusieurs abonnements actifs.
  const abonnesInactifs = useMemo(() => {
    const dernierePresenceParClient = new Map()
    for (const p of presences) {
      const cle = (p.clientNom || '').trim().toLowerCase()
      if (!cle) continue
      if (!dernierePresenceParClient.has(cle) || p.date > dernierePresenceParClient.get(cle)) dernierePresenceParClient.set(cle, p.date)
    }
    const vus = new Set()
    const resultats = []
    for (const a of abonnements) {
      if (!abonnementActif(a.dateFin, a.dateDebut)) continue
      const cle = (a.clientNom || '').trim().toLowerCase()
      if (!cle || vus.has(cle)) continue
      vus.add(cle)
      const derniere = dernierePresenceParClient.get(cle) || a.date
      const jours = joursDepuis(derniere)
      if (jours != null && jours >= SEUIL_RELANCE_JOURS) {
        resultats.push({ clientNom: a.clientNom, jours, derniere })
      }
    }
    return resultats.sort((x, y) => y.jours - x.jours)
  }, [abonnements, presences])
  // Retire ceux fermés récemment (cf. dismissInactif) — même mécanique que
  // abonnementsARelancer ci-dessus (se réévalue seule via heureActuelle/dismissTick).
  const abonnesInactifsAffiches = useMemo(
    () => abonnesInactifs.filter((a) => Date.now() >= dismissedUntilInactif(a.clientNom.trim().toLowerCase())),
    [abonnesInactifs, dismissTick, heureActuelle]
  )

  // Alarme abonné inactif — best-effort : se déclenche quand cet écran est ouvert et
  // détecte un abonné fraîchement passé sous le seuil d'inactivité (une seule fois
  // par période d'inactivité, via `derniereRelanceLe` sur la fiche client).
  //  1. Alerte l'ÉQUIPE (cloche + push, tous les comptes ayant accès à MAXI-GYM) —
  //     fonctionne dès maintenant, sans configuration supplémentaire.
  //  2. Relance le CLIENT par WhatsApp si son numéro est connu — n'aura vraiment
  //     d'effet qu'une fois WHATSAPP_TOKEN/WHATSAPP_PHONE_ID configurés (cf.
  //     NOTIFICATIONS_WHATSAPP.md) ; ignoré silencieusement en attendant.
  useEffect(() => {
    for (const ab of abonnesInactifs) {
      const client = clients.find((c) => (c.nom || '').trim().toLowerCase() === ab.clientNom.trim().toLowerCase())
      if (!client) continue
      const dejaAlerte = client.derniereRelanceLe && client.derniereRelanceLe > new Date(ab.derniere).getTime()
      if (dejaAlerte) continue
      notify({
        type: 'alerte',
        title: `🔔 Abonné à relancer : MAXI-GYM ${siteLabel(site)}`,
        body: `${ab.clientNom} n'est pas venu depuis ${ab.jours} jours alors que son abonnement est toujours actif.`,
        module: 'gym', site, forRoles: ROLES.map((r) => r.value), link: `/gym/${site}`
      }).catch(() => {})
      if (client.telephone) {
        sendWhatsApp([client.telephone], {
          title: '👋 MAXI-GYM',
          body: `Bonjour ${ab.clientNom}, ça fait ${ab.jours} jours qu'on ne vous a pas vu à MAXI-GYM ! Votre abonnement est toujours actif : on vous attend pour votre prochaine séance. 💪`
        })
      }
      updateItem('gym_clients', client.id, { derniereRelanceLe: Date.now() })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abonnesInactifs, clients])

  const groupesModal = useMemo(() => {
    if (detailModal === 'seances')     return groupesParCategorie(seancesMois)
    if (detailModal === 'abonnements') return groupesParCategorie(abonnementsMois)
    // Vue « Total » : reprend les FACTURES du mois (cf. totalEncaisseMois), pas les
    // séances/abonnements bruts — pour que le détail affiché somme exactement au
    // même montant que le KPI cliqué.
    if (detailModal === 'total')       return groupesParCategorie(facturesMois)
    return []
  }, [detailModal, seancesMois, abonnementsMois, facturesMois])

  return (
    <div className="space-y-4">
      <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR}e6 0%, ${COULEUR2}e6 100%)` }}>
        <div style={{ position: 'relative', width: 64, height: 64, flexShrink: 0 }}>
          {/* Anneau tournant — le logo reste fixe et net, seul le halo dégradé tourne
              autour, comme un contour lumineux qui balaye le badge en continu. */}
          <style>{`
            @keyframes gym-ring-spin { to { transform: rotate(360deg); } }
          `}</style>
          <div style={{
            position: 'absolute', inset: -3, borderRadius: '50%',
            background: 'conic-gradient(from 0deg, #ffffff00, #ffffffe6 35%, #ffffff00 70%)',
            animation: 'gym-ring-spin 2.2s linear infinite'
          }} />
          <img src="/Maxi_Gym.png" alt="MAXI-GYM"
            style={{
              position: 'relative', width: 64, height: 64, borderRadius: '50%', objectFit: 'cover',
              background: 'white', padding: 4, boxShadow: '0 2px 10px rgba(0,0,0,0.3)'
            }} />
        </div>
        <div className="min-w-[11rem] flex-1">
          <h2 className="truncate text-lg font-extrabold sm:text-xl">{salutation()}, {user?.nom || user?.login || ''} 👋</h2>
          <p className="whitespace-nowrap text-sm text-white/80">
            MAXI-GYM {siteLabel(site)} · {heureActuelle.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <FiltrePeriode variant="glass" label="" mode={modePeriode} onModeChange={setModePeriode}
          valeurJour={filtreJour} onJourChange={setFiltreJour}
          valeurMois={filtreMois} onMoisChange={setFiltreMois}
          avecAnnee valeurAnnee={filtreAnnee} onAnneeChange={setFiltreAnnee}
          avecPlage valeurDebut={filtreDebut} onDebutChange={setFiltreDebut}
          valeurFin={filtreFin} onFinChange={setFiltreFin} />
      </div>

      <CoachBoutonsStyles />
      {coachsAujourdhui.length > 0 && (
        <div className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-white/60 p-3 shadow-[0_16px_36px_-18px_rgba(26,26,26,0.22)] backdrop-blur-xl backdrop-saturate-150"
          style={{ background: `linear-gradient(135deg, ${teinterHex('#ffffff', 0.55)}, ${teinterHex(COULEUR, 0.14)})` }}>
          {/* Reflet — fine lueur en haut, même recette que la nav mobile en verre. */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-2xl bg-gradient-to-b from-white/40 to-transparent" />
          <div className="relative flex shrink-0 items-center gap-2">
            <style>{`
              @keyframes gym-coach-attente {
                0%, 100% { box-shadow: ${OMBRE_3D}, 0 0 0 0 rgba(252,211,77,0.55); }
                50% { box-shadow: ${OMBRE_3D}, 0 0 12px 5px rgba(252,211,77,0.55); }
              }
            `}</style>
            {/* Halo respirant — ne s'anime que tant qu'au moins un coach du jour
                n'est ni arrivé ni en retard (état « Prévu »), pour signaler qu'on
                l'attend ; s'arrête dès qu'il pointe (ou passe en retard). Lueur douce
                qui gonfle/dégonfle (box-shadow), distincte du animate-ping déjà
                utilisé ailleurs sur ce dashboard (badges d'alerte). Icône en relief
                « 3D » (ombre interne claire/sombre + ombre portée). */}
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
              style={{
                background: `linear-gradient(135deg, ${COULEUR}, ${COULEUR2})`,
                animation: coachsAujourdhui.some((c) => !c.pointage && !coachsEnRetard.some((x) => x.id === c.id))
                  ? 'gym-coach-attente 2s ease-in-out infinite'
                  : undefined,
                boxShadow: OMBRE_3D
              }}>
              <UserCog size={15} className="relative" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wide text-gray-600">
              Coach{coachsAujourdhui.length > 1 ? 's' : ''} du jour
            </span>
          </div>
          <div className="relative flex flex-1 flex-wrap gap-2">
            {coachsAujourdhui.map((c) => {
              const absent = !!c.pointage && estAbsent(c.pointage)
              const arrive = !!c.pointage && !absent
              const pointageRetard = arrive && c.pointage.statut === 'retard'
              // Pas encore pointé ET au-delà du seuil de retard (cf. coachsEnRetard) :
              // état ROUGE, plus visible que le simple « Prévu » ambre : c'est l'alerte.
              const enRetard = !c.pointage && coachsEnRetard.some((x) => x.id === c.id)
              // « Marquer absent » : seulement tant que le coach n'a PAS pointé et que son heure est dépassée.
              const peutMarquerAbsent = !c.pointage && minutesRetard(c) > 0
              return (
                <div key={c.id} className={`flex flex-wrap items-center gap-2 rounded-2xl border py-1 pl-1 pr-2 shadow-sm backdrop-blur-sm ${
                  absent ? 'border-gray-300 bg-gray-100/90' : enRetard ? 'border-red-300 bg-red-50/90' : 'border-white/70 bg-white/80'
                }`}>
                  <button type="button" onClick={() => navigate(`/gym/${site}/coachs?coach=${c.id}`)} title="Voir la fiche du coach"
                    className="flex items-center gap-2 rounded-full text-left">
                    <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                      style={{ background: avatarGradient(c.nom) }}>
                      {(c.nom || '?').trim().charAt(0).toUpperCase() || '?'}
                      <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                        absent ? 'bg-gray-500' : enRetard ? 'bg-red-500' : arrive ? (pointageRetard ? 'bg-amber-500' : 'bg-green-500') : 'animate-pulse bg-amber-400'
                      }`} />
                    </span>
                    <span className="text-sm font-semibold text-gray-700">{c.nom}</span>
                    <span className={`text-xs font-semibold ${
                      absent ? 'text-gray-600' : enRetard ? 'text-red-600' : arrive ? (pointageRetard ? 'text-amber-600' : 'text-green-600') : 'text-gray-400'
                    }`}>
                      · {absent ? `Absent : ${c.pointage.motif || '—'}` : enRetard ? `${minutesRetard(c)} min de retard` : arrive ? `Arrivé ${c.pointage.heureArrivee}` : `Prévu ${c.creneau.heure}`}
                    </span>
                  </button>
                  {peutPointer && !c.pointage && (
                    <>
                      <BoutonPointerMini loading={pointingCoach === c.id} onClick={() => pointerUnCoach(c)} />
                      {peutMarquerAbsent && <BoutonAbsentMini onClick={() => setAbsentCible(c)} />}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <PromoBanniere secteur="gym" couleur="#E8850F" />

      <FelicitationObjectif poleId={`gym_${site}`} secteur="de la salle" couleur="#E8850F" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard glass title="Séances" value={seancesMois.length} icon={Ticket} accent={COULEUR} onClick={() => setDetailModal('seances')}
          variation={comparable ? seancesMois.length - seancesMoisPrecedent.length : undefined} variationLabel="période préc. · cliquer" />
        <StatCard glass title="Abonnements" value={abonnementsMois.length} icon={CreditCard} accent={COULEUR2} onClick={() => setDetailModal('abonnements')}
          variation={comparable ? abonnementsMois.length - abonnementsMoisPrecedent.length : undefined} variationLabel="période préc. · cliquer" />
        <StatCard glass title="Total encaissé" value={formatMoney(totalEncaisseMois)} icon={Wallet} accent={COULEUR} onClick={() => setDetailModal('total')}
          chip={comparable ? `${totalEncaisseMois >= totalEncaisseMoisPrecedent ? '+' : '−'}${formatMoney(Math.abs(totalEncaisseMois - totalEncaisseMoisPrecedent))}` : undefined} chipGood={totalEncaisseMois >= totalEncaisseMoisPrecedent}
          variationLabel={modePeriode === 'mois' && filtreMois === todayStr().slice(0, 7)
            ? libelleObjectif({ cible: objectif || 0, pct: pctObjectif, etat: etatAvancement(pctObjectif) })
            : (comparable ? `${formatMoney(totalEncaisseMoisPrecedent)} · période préc.` : undefined)} />
        <StatCard glass title="Clients" value={clients.length} icon={Users} accent={COULEUR2} onClick={() => setDetailModal('clients')}
          sub={nouveauxClientsMois > 0 ? `+${nouveauxClientsMois} nouveau${nouveauxClientsMois > 1 ? 'x' : ''} sur la période` : undefined} />
      </div>


      {abonnementsARelancer.length > 0 && (
        <ParamsCarte icone={Clock} couleur="#f59e0b" large plat titre="Abonnements à renouveler" sous="Expirent dans les 10 prochains jours" droite={<span className="rounded-full border border-white/80 bg-white/70 px-3 py-1 text-xs font-extrabold shadow-sm" style={{ color: '#b45309' }}>{abonnementsARelancer.length}</span>}>
          <div className="space-y-2">
            {(voirTousRenouvellements ? abonnementsARelancer : abonnementsARelancer.slice(0, LIMITE_RENOUVELLEMENTS)).map((a, i) => {
              const niveau = niveauRestant(a.joursRestants)
              const rouge = niveau.cle === 'rouge'
              return (
                <div key={a.id} style={{ animationDelay: `${i * 60}ms` }}
                  className="ed-entree group relative flex w-full items-center gap-1 overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-r from-amber-50/70 to-white/70 pr-1.5 shadow-[0_10px_22px_-14px_rgba(26,26,26,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <span aria-hidden="true" className="pointer-events-none absolute -inset-x-4 -top-6 h-10 -rotate-6 bg-gradient-to-b from-white/70 to-transparent" />
                  <button onClick={() => setClientDetail(a.clientNom)}
                    className="relative flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                    <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${rouge ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-600'}`}>
                      {rouge && <span className="absolute inset-0 animate-ping rounded-2xl bg-red-300 opacity-30" />}
                      <AlertTriangle size={16} className="relative" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-800">{a.clientNom}</p>
                      <p className="text-xs text-gray-500">
                        <Badge tone={categorieTone(a.categorie)}>{categorieLabel(a.categorie)}</Badge>
                        {' '}expire le {formatDateShort(a.dateFin)}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${niveau.classes}`}>
                      {a.joursRestants <= 0 ? "Aujourd'hui" : a.joursRestants === 1 ? 'Demain' : `Dans ${a.joursRestants} jours`}
                    </span>
                  </button>
                  {peutPointer && <BoutonRenouveler compact onClick={() => navigate(`/gym/${site}/abonnements`, { state: { renouveler: a.id } })} />}
                  <button
                    onClick={() => { dismissRenouvellement(a.id, a.joursRestants); setDismissTick((t) => t + 1) }}
                    title={a.joursRestants <= 3 ? 'Fermer : reviendra dans 3h' : 'Fermer : reviendra demain'}
                    className="relative shrink-0 rounded-full p-1.5 text-amber-300 hover:bg-amber-50 hover:text-amber-600">
                    <X size={14} />
                  </button>
                </div>
              )
            })}
          </div>
          {abonnementsARelancer.length > LIMITE_RENOUVELLEMENTS && (
            <button onClick={() => setVoirTousRenouvellements((v) => !v)}
              className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-amber-600 transition-colors hover:bg-amber-50">
              {voirTousRenouvellements ? 'Réduire' : `Voir les ${abonnementsARelancer.length - LIMITE_RENOUVELLEMENTS} autres`}
            </button>
          )}
        </ParamsCarte>
      )}

      {abonnesInactifsAffiches.length > 0 && (
        <ParamsCarte icone={BellRing} couleur="#ef4444" large plat titre="Abonnés à relancer" sous="Inactifs depuis 7 jours ou plus" droite={<span className="rounded-full border border-white/80 bg-white/70 px-3 py-1 text-xs font-extrabold shadow-sm" style={{ color: '#b91c1c' }}>{abonnesInactifsAffiches.length}</span>}>
          <style>{`
            @keyframes gym-signal-lumineux {
              0%, 100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
              50% { box-shadow: 0 0 0 6px rgba(239,68,68,0.45), 0 0 24px 6px rgba(239,68,68,0.5); }
            }
          `}</style>
          <div className="space-y-2">
            {(voirTousInactifs ? abonnesInactifsAffiches : abonnesInactifsAffiches.slice(0, LIMITE_INACTIFS)).map((a, i) => {
              const tresInactif = a.jours >= 14
              const cle = a.clientNom.trim().toLowerCase()
              const flashe = flashInactif === cle
              return (
                <div key={a.clientNom} style={{ animationDelay: `${i * 60}ms` }}
                  className={`ed-entree group flex w-full items-center gap-1 rounded-3xl border border-white/80 bg-gradient-to-r from-red-50/80 to-white/70 pr-1.5 shadow-[0_10px_22px_-14px_rgba(26,26,26,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${flashe ? 'animate-[gym-signal-lumineux_0.35s_ease-out]' : ''}`}>
                  <button onClick={() => setClientDetail(a.clientNom)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                    <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${tresInactif ? 'bg-red-100 text-red-600' : 'bg-red-50 text-red-500'}`}>
                      {tresInactif && <span className="absolute inset-0 animate-ping rounded-2xl bg-red-400 opacity-30" />}
                      <BellRing size={16} className="relative" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-800">{a.clientNom}</p>
                      <p className="text-xs text-gray-500">Dernière arrivée : {formatDateShort(a.derniere)}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tresInactif ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'}`}>
                      Il y a {a.jours} jours
                    </span>
                  </button>
                  <button
                    onClick={() => handleDismissInactif(cle)}
                    title="Fermer : reviendra demain"
                    className="shrink-0 rounded-full p-1.5 text-red-400 hover:bg-red-200 hover:text-red-700">
                    <X size={14} />
                  </button>
                </div>
              )
            })}
          </div>
          {abonnesInactifsAffiches.length > LIMITE_INACTIFS && (
            <button onClick={() => setVoirTousInactifs((v) => !v)}
              className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50">
              {voirTousInactifs ? 'Réduire' : `Voir les ${abonnesInactifsAffiches.length - LIMITE_INACTIFS} autres`}
            </button>
          )}
        </ParamsCarte>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ParamsCarte icone={Clock} couleur="#E8850F" titre="Activité récente" sous="Dernières séances et derniers abonnements" droite={<span className="rounded-full border border-white/80 bg-white/70 px-3 py-1 text-xs font-extrabold shadow-sm" style={{ color: '#c2410c' }}>{activiteRecente.length}</span>}>
          {activiteRecente.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-100/70 text-orange-300">
                <Clock size={22} />
              </span>
              <p className="text-sm text-gray-400">Aucune activité pour l'instant.</p>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                {(voirToutActivite ? activiteRecente : activiteRecente.slice(0, LIMITE_ACTIVITE)).map((x, i) => (
                  <button key={x.id} onClick={() => setClientDetail(x.clientNom)} style={{ animationDelay: `${i * 50}ms` }}
                    className="ed-entree group relative flex w-full items-center gap-3 overflow-hidden rounded-3xl border border-white/80 bg-white/70 px-3 py-2.5 text-left shadow-[0_10px_22px_-14px_rgba(26,26,26,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 hover:shadow-md">
                    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white" style={{ background: avatarGradient(x.clientNom), boxShadow: OMBRE_3D }}>
                      <User size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-semibold text-gray-800"><span className="truncate">{x.clientNom}</span> <SexeBadge sexe={sexeDe(x, idxSexeDash)} /></p>
                      <p className="text-[11px] text-gray-400">
                        <Badge tone={x.type === 'abonnement' ? 'purple' : 'info'}>{x.type === 'abonnement' ? 'Abonnement' : 'Séance'}</Badge>
                        {' '}{categorieLabel(x.categorie)} · {formatDateShort(x.date)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-extrabold text-green-700 ring-1 ring-green-100">{formatMoney(x.montant)}</span>
                  </button>
                ))}
              </div>
              {activiteRecente.length > LIMITE_ACTIVITE && (
                <button onClick={() => setVoirToutActivite((v) => !v)}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-orange-600 transition-colors hover:bg-orange-50">
                  {voirToutActivite ? 'Réduire' : `Voir les ${activiteRecente.length - LIMITE_ACTIVITE} autres`}
                </button>
              )}
            </>
          )}
        </ParamsCarte>

        <ParamsCarte icone={Flame} couleur="#f59e0b" titre="Clients les plus fréquents" sous="Classement selon la fréquentation">
          {/* Boutons : ce qui compte pour le classement (tous / séances / abonnements). */}
          <div className="mb-3 flex gap-1 rounded-2xl border border-amber-100 bg-white/70 p-1">
            {[['tous', 'Tous'], ['seances', '🎫 Séances'], ['abonnements', '💳 Abonnements']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => { setModeFideles(v); setVoirTousClients(false) }}
                className={`flex-1 rounded-xl px-2 py-1.5 text-xs font-bold transition-colors ${modeFideles === v ? 'text-white shadow-sm' : 'text-gray-500 hover:bg-amber-50'}`}
                style={modeFideles === v ? { background: `linear-gradient(135deg, ${COULEUR}, ${COULEUR2})` } : undefined}>
                {l}
              </button>
            ))}
          </div>
          {clientsFideles.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100/70 text-amber-300">
                <Flame size={22} />
              </span>
              <p className="text-sm text-gray-400">Aucun client pour l'instant.</p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {(voirTousClients ? clientsFideles : clientsFideles.slice(0, LIMITE_CLIENTS)).map((c, i) => {
                  const podium = RANG_PODIUM[i]
                  return (
                    <div key={c.nom} role="button" tabIndex={0} onClick={() => setClientDetail(c.nom)} onKeyDown={(e) => { if (e.key === 'Enter') setClientDetail(c.nom) }}
                      className={`group relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-left shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${podium ? `${podium.bg} ${podium.ring}` : 'border border-white/60 bg-white/65'}`}>
                      <div className="relative shrink-0">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: avatarGradient(c.nom), boxShadow: OMBRE_3D }}>
                          <User size={16} />
                        </span>
                        {podium ? (
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs leading-none shadow ring-1 ring-gray-200" title={podium.label}>
                            {podium.medaille}
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-400 text-[10px] font-extrabold text-white shadow ring-1 ring-white">
                            {i + 1}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 font-bold text-gray-800"><span className="truncate">{c.nom}</span> <SexeBadge sexe={c.sexe} /></p>
                        <p className="flex flex-wrap items-center gap-1 text-xs text-gray-500">
                          {formatMoney(c.montant)}
                          {modeFideles === 'tous' && c.nbA > 0 && <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-bold text-green-700">💳 Abonné</span>}
                          {modeFideles === 'tous' && c.nbS > 0 && <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">🎫 {c.nbS} séance{c.nbS > 1 ? 's' : ''}</span>}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="flex items-center gap-1 text-sm font-bold" style={{ color: COULEUR }}>
                          <Flame size={14} /> {c.libelle(c.nb)}
                        </span>
                        {/* Pointage direct d'un abonné actif : même action que « Pointer » dans Abonnements. */}
                        {!c.abonnementActifId && modeFideles !== 'seances' && c.raisonSansBouton && c.raisonSansBouton !== 'Sans abonnement' && (
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-500" title="Le pointage n'est possible que pour un abonnement actif">
                            {c.raisonSansBouton}
                          </span>
                        )}
                        {c.abonnementActifId && (c.pointeAuj ? (
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">✓ Pointé</span>
                        ) : peutPointer && (
                          <BoutonPointerMini loading={pointingAbonne === c.nom} title="Pointer l'arrivée de l'abonné"
                            onClick={async (e) => {
                              e.stopPropagation()
                              setPointingAbonne(c.nom)
                              try {
                                await pointerAbonne({ clientNom: c.nom, abonnementId: c.abonnementActifId, presences, site, user, client: clients.find((x) => (x.nom || '').trim().toLowerCase() === c.cle) })
                              } finally { setPointingAbonne(null) }
                            }} />
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
              {clientsFideles.length > LIMITE_CLIENTS && (
                <button onClick={() => setVoirTousClients((v) => !v)}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-amber-600 transition-colors hover:bg-amber-50">
                  {voirTousClients ? 'Réduire' : `Voir les ${clientsFideles.length - LIMITE_CLIENTS} autres`}
                </button>
              )}
            </>
          )}
        </ParamsCarte>
      </div>

      {/* Bento : deux diagrammes EN BANDE classés (séances / abonnements), jamais
          mélangés — chaque catégorie garde sa couleur (cf. COULEUR_BARRE) dans les deux. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="🎫 Séances par catégorie" className="overflow-hidden border-orange-100/60 bg-gradient-to-br from-orange-50/50 via-white to-white">
          {totalSeancesMois === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-100/70 text-orange-300">
                <Ticket size={22} />
              </span>
              <p className="text-sm text-gray-400">Aucune séance sur cette période.</p>
            </div>
          ) : (
            <div style={{ height: 220 }}>
              <Bar data={barData(seancesParCategorie)} options={barOptions} />
            </div>
          )}
        </Card>

        <Card title="💳 Abonnements par catégorie" className="overflow-hidden border-red-100/60 bg-gradient-to-br from-red-50/50 via-white to-white">
          {totalAbonnementsMois === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100/70 text-red-300">
                <CreditCard size={22} />
              </span>
              <p className="text-sm text-gray-400">Aucun abonnement sur cette période.</p>
            </div>
          ) : (
            <div style={{ height: 220 }}>
              <Bar data={barData(abonnementsParCategorie)} options={barOptions} />
            </div>
          )}
        </Card>

        {/* Mini donut femmes / hommes — aperçu rapide ; le détail est dans Pilotage & Analyses. */}
        <Card title="⚥ Femmes / Hommes" className="overflow-hidden border-pink-100/60 bg-gradient-to-br from-pink-50/40 via-white to-sky-50/40">
          {sexeStats.connus === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-100/70 text-pink-300">
                <Users size={22} />
              </span>
              <p className="text-sm text-gray-400">Sexe non renseigné sur cette période.</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-4 py-2">
              <SexeDonut stats={sexeStats} mini />
              <div className="space-y-1.5">
                {SEXES.map((sx) => (
                  <p key={sx.id} className="flex items-center gap-2 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full text-xs text-white" style={{ background: sx.couleur }}>{sx.symbole}</span>
                    <strong className="text-gray-800">{sx.id === 'F' ? sexeStats.pctF : sexeStats.pctH}%</strong>
                    <span className="text-xs text-gray-400">{sexeStats[sx.id].personnes}</span>
                  </p>
                ))}
                {sexeStats.inconnu.personnes > 0 && (
                  <p className="text-[10px] text-gray-400">+{sexeStats.inconnu.personnes} non précisé{sexeStats.inconnu.personnes > 1 ? 's' : ''}</p>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal open={!!detailModal} onClose={() => setDetailModal(null)} title={detailModal ? DETAIL_INFO[detailModal].titre : ''}
        {...glassModalProps(COULEUR_MODULE.gym)}
        footer={<>
          <Button variant="ghost" onClick={() => setDetailModal(null)}>Fermer</Button>
          {detailModal === 'clients' && <Button onClick={() => navigate(`/gym/${site}/clients`)}>Gérer les clients</Button>}
        </>}>
        {detailModal && (() => {
          const Icon = DETAIL_INFO[detailModal].icon
          return (
            <div className="space-y-4">
              {/* Bandeau héro : dégradé du module, halos flous, icône en verre qui flotte, chiffres clés. */}
              {(() => {
                const totalModal = groupesModal.reduce((t, g) => t + g.total, 0)
                const nbModal = detailModal === 'clients' ? clients.length : groupesModal.reduce((t, g) => t + g.lignes.length, 0)
                const puces = [
                  { Ic: Users, texte: `${nbModal} ${detailModal === 'clients' ? 'client' : detailModal === 'seances' ? 'séance' : detailModal === 'abonnements' ? 'abonnement' : 'encaissement'}${nbModal > 1 ? 's' : ''}` },
                  ...(detailModal !== 'clients' ? [{ Ic: Wallet, texte: formatMoney(totalModal) }] : []),
                  ...(detailModal === 'total' && objectif > 0 ? [{ Ic: Target, texte: `${Math.round(pctObjectif)}% de l'objectif` }] : [])
                ]
                return (
                  <div className="ed-entree relative overflow-hidden rounded-3xl p-4 text-white shadow-[0_18px_34px_-16px_rgba(166,52,42,0.7),inset_0_1px_0_0_rgba(255,255,255,0.35)]"
                    style={{ background: `linear-gradient(135deg, ${COULEUR}f2 0%, ${COULEUR2}f2 100%)` }}>
                    <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/25 blur-2xl" />
                    <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-amber-200/30 blur-2xl" />
                    <div className="relative flex items-center gap-4">
                      <div className="ed-flotte flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/70 bg-white/25 shadow-[0_10px_20px_-8px_rgba(0,0,0,0.5),inset_0_2px_2px_rgba(255,255,255,0.6)] backdrop-blur-md">
                        <Icon size={26} color="white" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-lg font-extrabold leading-tight">{DETAIL_INFO[detailModal].titre}</p>
                        <p className="text-sm text-white/85">Touchez un client pour ouvrir sa fiche complète</p>
                      </div>
                    </div>
                    <div className="relative mt-3 flex flex-wrap gap-2">
                      {puces.map(({ Ic, texte }) => (
                        <span key={texte} className="inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/20 px-3 py-1 text-xs font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] backdrop-blur-md">
                          <Ic size={13} /> {texte}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })()}

              {detailModal === 'clients' ? (
                <div className="space-y-2">
                  {clients.length === 0 && (
                    <p className="py-4 text-center text-sm text-gray-400">Aucun client enregistré pour l'instant.</p>
                  )}
                  {[...clients].sort((a, b) => (a.nom || '').localeCompare(b.nom || '')).map((c, i) => (
                    <button key={c.id} onClick={() => { setDetailModal(null); setClientDetail(c.nom) }}
                      className="ed-entree group flex w-full items-center gap-3 rounded-2xl border border-white/80 bg-white/65 px-3 py-2.5 text-left shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/90 hover:shadow-md"
                      style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: avatarGradient(c.nom), boxShadow: OMBRE_3D }}>
                        {(c.nom || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-800">{c.nom}</span>
                        <span className="block text-xs text-gray-500">📞 {c.telephone || '—'}</span>
                        {c.notes && <span className="block truncate text-[11px] text-gray-400">📝 {c.notes}</span>}
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-gray-300 transition-all group-hover:translate-x-0.5 group-hover:text-orange-500" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {groupesModal.every((g) => g.lignes.length === 0) && (
                    <p className="py-4 text-center text-sm text-gray-400">Rien à afficher pour l'instant.</p>
                  )}
                  {groupesModal.filter((g) => g.lignes.length > 0).map((g, gi) => {
                    const couleurG = COULEUR_BARRE[g.id] || '#94a3b8'
                    const totalModal = groupesModal.reduce((t, x) => t + x.total, 0)
                    const part = totalModal > 0 ? Math.round((g.total / totalModal) * 100) : 0
                    const ligneBtn = (l) => (
                      <button key={l.id} onClick={() => { setDetailModal(null); setClientDetail(l.clientNom) }}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-white/80 bg-white/70 px-2.5 py-2 text-left text-sm shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/95 hover:shadow-md">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: avatarGradient(l.clientNom), boxShadow: OMBRE_3D }}>
                          {(l.clientNom || '?').trim().charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-gray-800">{l.clientNom}</p>
                          <p className="text-[11px] text-gray-400">
                            {formatDateShort(l.date)}
                            {l.dateFin && <> · jusqu'au {formatDateShort(l.dateFin)}</>}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-extrabold text-green-700 ring-1 ring-green-100">{formatMoney(l.montant)}</span>
                        <ChevronRight size={15} className="shrink-0 text-gray-300 transition-all group-hover:translate-x-0.5 group-hover:text-orange-500" />
                      </button>
                    )
                    const sousTitre = (Ic, libelle, couleur, n) => (
                      <p className="mb-1.5 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wide text-gray-500">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg" style={icone3D(couleur)}><Ic size={12} /></span>
                        {libelle} <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] text-gray-500 ring-1 ring-black/5">{n}</span>
                      </p>
                    )
                    return (
                      <div key={g.id} className="ed-entree relative overflow-hidden rounded-3xl border border-white/80 p-3.5 shadow-[0_14px_30px_-18px_rgba(26,26,26,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl"
                        style={{ background: `linear-gradient(135deg, ${couleurG}26 0%, rgba(255,255,255,0.7) 60%)`, animationDelay: `${gi * 80}ms` }}>
                        <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-25 blur-3xl" style={{ background: couleurG }} />
                        <div className="relative mb-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={icone3D(couleurG)}><CreditCard size={18} /></span>
                            <div>
                              <Badge tone={g.tone}>{g.label}</Badge>
                              <p className="mt-0.5 text-[11px] text-gray-500">{g.lignes.length} ligne{g.lignes.length > 1 ? 's' : ''} · {part}% du total</p>
                            </div>
                          </div>
                          <span className="text-base font-black text-gray-800">{formatMoney(g.total)}</span>
                        </div>
                        {/* Vue « Total » : séances et abonnements classés séparément, jamais mélangés. */}
                        {detailModal === 'total' ? (
                          <div className="relative space-y-3">
                            {g.seancesLignes.length > 0 && (
                              <div>
                                {sousTitre(Ticket, 'Séances', '#0ea5e9', g.seancesLignes.length)}
                                <div className="space-y-1.5">{g.seancesLignes.map(ligneBtn)}</div>
                              </div>
                            )}
                            {g.abonnementsLignes.length > 0 && (
                              <div>
                                {sousTitre(CreditCard, 'Abonnements', '#8b5cf6', g.abonnementsLignes.length)}
                                <div className="space-y-1.5">{g.abonnementsLignes.map(ligneBtn)}</div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="relative space-y-1.5">{g.lignes.map(ligneBtn)}</div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })()}
      </Modal>

      <CoachAbsentModal coach={absentCible} creneau={absentCible?.creneau} onClose={() => setAbsentCible(null)}
        onConfirm={(motif) => marquerCoachAbsent({ coach: absentCible, creneau: absentCible.creneau, motif, site, date: aujStr, user })} />

      <ClientDetailModal clientNom={clientDetail} onClose={() => setClientDetail(null)}
        clients={clients} seances={seances} abonnements={abonnements} presences={presences} />
    </div>
  )
}
