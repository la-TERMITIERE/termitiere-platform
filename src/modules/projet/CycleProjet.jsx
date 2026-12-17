// Bloc « cycle » du tableau de bord de chaque projet : ses étapes en images (la volaille grandit, la plante pousse,
// la maison monte), leur durée, où en est le projet, et un petit assistant (que faire maintenant, ce qui manque).
// Les étapes sont aussi les catégories des tâches : chacune se marque terminée à la main.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check, CircleCheck, ClipboardList, Plus, RotateCcw, Sprout, ListChecks, Search, PenTool, Code, Bug, Rocket, Factory,
  Megaphone, ShoppingCart, Truck, Music, Flag, Shovel, Trees, Sparkles, Plug, Fence, PawPrint, Wheat, Syringe, Heart, Coins
} from 'lucide-react'
import { setItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { formatDateShort, formatMoney } from '../../utils/formatters'
import PouleDessin from './PouleDessin'
import PlanteDessin from './PlanteDessin'
import ChantierDessin from './ChantierDessin'
import { dureeTexte } from './donneesCycle'
import { basculerEtape } from './etapesTerminees'
import { situerCycle } from './modelesCycle'

const cle = (s) => String(s || '').trim().toLowerCase()
const JOUR = 24 * 3600 * 1000
const ICONES = {
  'Terrassement': Shovel, 'Viabilisation': Plug, 'Espaces verts': Trees, 'Finitions': Sparkles,
  'Analyse & cadrage': Search, 'Conception': PenTool, 'Développement': Code, 'Tests & recette': Bug, 'Déploiement': Rocket,
  'Étude de marché': Search, 'Production': Factory, 'Promotion': Megaphone, 'Vente': ShoppingCart,
  'Préparation': ClipboardList, 'Logistique': Truck, 'Animation': Music, 'Clôture': Flag,
  "Préparation de l'enclos/bâtiment": Fence, 'Acquisition des animaux': PawPrint, 'Alimentation & entretien': Wheat,
  'Suivi sanitaire': Syringe, 'Reproduction': Heart, 'Vente / commercialisation': Coins
}
const PASTILLE = {
  fait: { texte: 'Terminée', classe: 'bg-green-600 text-white' },
  cloture: { texte: 'À clôturer', classe: 'bg-amber-500 text-white' },
  encours: { texte: 'En cours', classe: 'bg-orange-500 text-white' }
}

function Dessin({ modele, i, nom, couleur, className }) {
  const nbDessins = 5
  if (i < nbDessins && modele.dessin === 'poule') return <PouleDessin stade={i} pondeuse={modele.pondeuse && i === nbDessins - 1} className={className} />
  if (i < nbDessins && modele.dessin === 'plante') return <PlanteDessin stade={i} className={className} />
  if (i < nbDessins && modele.dessin === 'chantier') return <ChantierDessin stade={i} className={className} />
  const Icone = ICONES[nom] || ListChecks
  return <Icone aria-hidden="true" strokeWidth={1.7} className="h-6 w-6 sm:h-7 sm:w-7" style={{ color: couleur }} />
}

function CarteEtape({ modele, etape, i, etat, taches, couleur, peutModifier, onBasculer, enCours }) {
  const [nom, a, b] = etape
  const siennes = taches.filter((t) => cle(t.phase) === cle(nom) && t.statut !== 'annulee')
  const faites = siennes.filter((t) => t.statut === 'terminee').length
  const actif = etat === 'encours'
  const duree = a == null ? null : dureeTexte(b - a)
  return (
    <li className={`relative flex w-[6.25rem] shrink-0 snap-center flex-col items-center rounded-[1.5rem] px-1.5 pb-2 pt-2.5 text-center transition-transform duration-200 hover:-translate-y-0.5 sm:w-auto tb-verre-fin ${etat === 'avenir' ? 'opacity-70' : ''}`}
      style={actif ? { backgroundImage: `linear-gradient(170deg, rgba(255,255,255,.55), color-mix(in srgb, ${couleur} 16%, rgba(255,255,255,.12)))`, boxShadow: `0 0 0 1.5px ${couleur}, 0 14px 24px -18px ${couleur}, inset 0 1px 0 rgba(255,255,255,.9)` } : undefined}>
      {PASTILLE[etat] && <span className={`absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-px text-[9px] font-extrabold shadow-sm ${PASTILLE[etat].classe}`}>{PASTILLE[etat].texte}</span>}
      <span className="tb-medaillon mb-1 flex h-12 w-12 items-center justify-center rounded-full sm:h-14 sm:w-14" style={{ '--tb-c': couleur }}>
        <Dessin modele={modele} i={i} nom={nom} couleur={couleur} className={`h-11 w-11 sm:h-[3.25rem] sm:w-[3.25rem] ${etat === 'avenir' ? 'grayscale-[.45]' : ''}`} />
      </span>
      <h3 lang="fr" className="line-clamp-2 max-w-full hyphens-auto text-[11px] font-extrabold leading-tight [overflow-wrap:anywhere] text-gray-900 dark:text-gray-100">{nom}</h3>
      <p className="mt-0.5 text-[10px] text-gray-500">
        {duree && <b style={{ color: couleur }}>{duree}</b>}{duree && ' · '}<span className="whitespace-nowrap">{siennes.length ? `${faites}/${siennes.length} tâches` : '0 tâche'}</span>
      </p>
      {peutModifier && (
        <button type="button" onClick={() => onBasculer(nom)} disabled={enCours} title={etat === 'fait' ? `Rouvrir l'étape ${nom}` : `Marquer l'étape ${nom} terminée`}
          className={`mt-1.5 inline-flex min-h-[28px] w-full items-center justify-center gap-1 rounded-full px-2 text-[10px] font-bold disabled:opacity-50 ${etat === 'fait' ? 'border border-white/70 bg-white/30 text-gray-600 backdrop-blur-sm hover:bg-white/50 dark:bg-white/10 dark:text-gray-300' : actif ? 'text-white shadow-sm hover:brightness-110' : 'border bg-white/25 backdrop-blur-sm hover:bg-white/50 dark:bg-white/5'}`}
          style={etat === 'fait' ? undefined : actif ? { background: couleur } : { borderColor: `${couleur}55`, color: couleur }}>
          {etat === 'fait' ? <><RotateCcw size={10} aria-hidden="true" /> Rouvrir</> : <><Check size={10} aria-hidden="true" /> Terminer</>}
        </button>
      )}
    </li>
  )
}

function pastillesDe(modele, projet, s, voirBudget) {
  const t = s.temps
  const manque = 'à renseigner'
  const budget = voirBudget && projet.budget ? [['Budget', formatMoney(projet.budget)]] : []
  if (modele.infos === 'elevage') {
    return [
      ['Âge', t?.jour == null ? manque : t.jour < 0 ? 'pas encore là' : `${t.jour} jours`],
      ['Poids attendu', `environ ${String(modele.poids[Math.min(s.ici, modele.poids.length - 1)]).replace('.', ',')} kg`],
      ['Fin du cycle', t?.finLe ? formatDateShort(t.finLe) : manque], ...budget
    ]
  }
  if (modele.infos === 'culture') {
    const recolte = projet.dateDebut ? projet.dateDebut + modele.etapes[3][1] * JOUR : null
    return [
      ['Culture', modele.culture],
      ['Semée depuis', t?.jour == null ? manque : t.jour < 0 ? 'pas encore semée' : `${t.jour} jours`],
      ...(projet.superficie ? [['Surface', `${projet.superficie} ${projet.superficieUnite || 'ha'}`]] : []),
      ['Récolte vers', recolte ? formatDateShort(recolte) : manque], ...budget
    ]
  }
  const reste = projet.dateFin ? Math.ceil((projet.dateFin - Date.now()) / JOUR) : null
  return [
    ['Début', projet.dateDebut ? formatDateShort(projet.dateDebut) : manque],
    ['Fin prévue', projet.dureeIndeterminee ? 'indéterminée' : projet.dateFin ? formatDateShort(projet.dateFin) : manque],
    ...(reste != null && reste >= 0 ? [['Reste', `${reste} jours`]] : []), ...budget
  ]
}

export default function CycleProjet({ projet, modele, icone: Icone, taches, couleur, voirBudget, peutModifier, nbPhotos, lienTaches, user }) {
  const [enCours, setEnCours] = useState(false)
  const [ajout, setAjout] = useState(null)
  const [onglet, setOnglet] = useState('faire')
  const verrou = useRef(false)
  const frise = useRef(null)
  const s = situerCycle(modele, projet, taches)
  // Sur téléphone, la frise défile seule jusqu'à l'étape en cours.
  useEffect(() => {
    const ol = frise.current
    const carte = ol?.children[s.ici]
    if (ol && carte && ol.scrollWidth > ol.clientWidth) ol.scrollLeft = carte.offsetLeft - ol.offsetLeft - 12
  }, [s.ici])
  const nomIci = modele.etapes[s.ici][0]
  const fiche = { to: '/projet/projets/liste', state: { openProjetId: projet.id } }

  const verrouiller = async (action, finir) => {
    if (verrou.current) return
    verrou.current = true
    try { await action() } finally { verrou.current = false; finir() }
  }
  const basculer = (nom) => {
    setEnCours(true)
    return verrouiller(async () => {
      try {
        const fait = await basculerEtape(projet, nom)
        toast.success(fait ? `Étape « ${nom} » terminée ✓` : `Étape « ${nom} » rouverte`)
      } catch { toast.error("L'étape n'a pas pu être enregistrée.") }
    }, () => setEnCours(false))
  }
  const ajouterTache = (titre) => {
    setAjout(titre)
    return verrouiller(async () => {
      try {
        const now = Date.now()
        const id = `tache_${now}`
        await setItem('projet_taches', id, {
          id, titre, projetId: projet.id, phase: nomIci, assignee: '', priorite: 'normale', statut: 'a_faire',
          dateDebut: null, echeance: null, montantPrevu: null, note: 'Ajoutée depuis le tableau de bord', pieces: [],
          createdAt: now, updatedAt: now, createdBy: user?.uid || null
        })
        await audit('projet', 'tache_creee', titre)
        toast.success('Tâche ajoutée ✓')
      } catch { toast.error("La tâche n'a pas pu être ajoutée.") }
    }, () => setAjout(null))
  }

  const tachesEtapes = taches.filter((t) => modele.etapes.some(([n]) => cle(n) === cle(t.phase))).length
  const infos = [
    [modele.infos === 'elevage' ? "Date d'arrivée" : modele.infos === 'culture' ? 'Date de semis' : 'Date de début', projet.dateDebut, fiche],
    ['Fin prévue', projet.dateFin || projet.dureeIndeterminee, fiche],
    ['Responsable', projet.responsable, fiche],
    ...(voirBudget ? [['Budget', projet.budget, fiche]] : []),
    ...(modele.infos === 'culture' ? [['Surface', projet.superficie, fiche]] : []),
    ['Description', projet.description, fiche],
    ['Tâches par étape', tachesEtapes, { to: lienTaches }],
    ['Photos', nbPhotos, { to: '/projet/galerie' }]
  ]
  const manquantes = infos.filter(([, v]) => !v)
  const pctInfos = Math.round(((infos.length - manquantes.length) / infos.length) * 100)
  const conseils = modele.conseils[nomIci] || []
  const ouvertes = taches.filter((t) => cle(t.phase) === cle(nomIci) && !['terminee', 'annulee'].includes(t.statut))

  return (
    <section className="tb-verre tb-reflet relative overflow-hidden rounded-3xl p-3 sm:p-4">
      <span aria-hidden="true" className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full opacity-25 blur-3xl" style={{ background: couleur }} />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-6 h-56 w-56 rounded-full bg-amber-300 opacity-20 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-xl" style={{ background: `${couleur}1f`, color: couleur }}><Icone size={15} /></span>
          <h2 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">{modele.titre}</h2>
          {modele.chip && <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: `${couleur}1f`, color: couleur }}>{modele.chip}</span>}
        </div>
        <div className="tb-sans-barre -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
          {pastillesDe(modele, projet, s, voirBudget).map(([l, v]) => v === 'à renseigner' && peutModifier ? (
            // Âge, fin, récolte… se calculent depuis les dates de la fiche du projet.
            <Link key={l} to={fiche.to} state={fiche.state} title={`Saisir la ${modele.date} dans la fiche du projet`}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-orange-600">
              <Plus size={11} aria-hidden="true" /> {l}
            </Link>
          ) : (
            <span key={l} className="tb-verre-fin shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] text-gray-600 dark:text-gray-300">{l} : <b className="text-gray-900 dark:text-gray-100">{v}</b></span>
          ))}
        </div>

        <ol ref={frise} className="tb-sans-barre -mx-3 mt-1 flex snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto px-3 pb-2 pt-3.5 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] sm:gap-2.5 sm:overflow-visible sm:px-0">
          {modele.etapes.map((e, i) => (
            <CarteEtape key={e[0]} modele={modele} etape={e} i={i} etat={s.etat(e[0], i)} taches={taches} couleur={couleur}
              peutModifier={peutModifier} onBasculer={basculer} enCours={enCours} />
          ))}
        </ol>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/40 ring-1 ring-white/60 dark:bg-white/10" role="img" aria-label={`Avancement ${Math.round(s.avance)} %`}>
          <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${s.avance}%`, background: couleur }} />
        </div>

        {/* Assistant : un seul panneau à la fois pour garder le bloc compact. */}
        <div className="tb-verre-fin mt-3 rounded-2xl p-2">
          <div className="flex gap-1 rounded-full border border-white/60 bg-white/20 p-0.5 backdrop-blur-sm dark:bg-white/5" role="tablist">
            {[['faire', ClipboardList, `À faire : ${nomIci}`], ['infos', Sprout, `Fiche remplie à ${pctInfos} %`]].map(([id, I, texte]) => (
              <button key={id} type="button" role="tab" aria-selected={onglet === id} onClick={() => setOnglet(id)}
                className={`flex min-h-[30px] min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-bold transition-colors ${onglet === id ? 'bg-white/70 text-gray-900 shadow-sm ring-1 ring-white dark:bg-white/15 dark:text-white' : 'text-gray-600'}`}>
                <I size={12} aria-hidden="true" /><span className="truncate">{texte}</span>
              </button>
            ))}
          </div>
          {onglet === 'faire' ? (
            <ul className="mt-1.5 space-y-0.5 px-1">
              {conseils.map((conseil) => {
                const tache = taches.find((t) => cle(t.titre) === cle(conseil))
                return (
                  <li key={conseil} className="flex min-h-[30px] items-center gap-2 text-xs">
                    <span className={`min-w-0 flex-1 ${tache?.statut === 'terminee' ? 'text-gray-400 line-through' : 'text-gray-800 dark:text-gray-100'}`}>{conseil}</span>
                    {tache
                      ? <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold" style={{ color: couleur }}>{tache.statut === 'terminee' ? <><CircleCheck size={11} aria-hidden="true" /> Fait</> : 'Prévue'}</span>
                      : peutModifier && (
                        <button type="button" onClick={() => ajouterTache(conseil)} disabled={!!ajout} aria-label={`Ajouter la tâche ${conseil}`}
                          className="inline-flex min-h-[26px] shrink-0 items-center gap-0.5 rounded-full border bg-white/30 px-2 backdrop-blur-sm text-[10px] font-bold hover:bg-white disabled:opacity-50 dark:bg-white/5" style={{ borderColor: `${couleur}55`, color: couleur }}>
                          <Plus size={10} aria-hidden="true" /> {ajout === conseil ? '…' : 'Tâche'}
                        </button>
                      )}
                  </li>
                )
              })}
              {!conseils.length && (ouvertes.length
                ? ouvertes.slice(0, 4).map((t) => <li key={t.id} className="flex min-h-[28px] items-center text-xs text-gray-800 dark:text-gray-100">{t.titre}</li>)
                : <li className="py-1.5 text-xs text-gray-500">Aucune tâche ouverte dans cette étape.</li>)}
            </ul>
          ) : (
            <div className="mt-2 px-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-200/70 dark:bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${pctInfos}%`, background: couleur }} />
              </div>
              {manquantes.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {manquantes.map(([label, , lien]) => (
                    <Link key={label} to={lien.to} state={lien.state} className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-orange-500/90 px-2.5 text-[10px] font-bold text-white hover:bg-orange-600">
                      <Plus size={10} aria-hidden="true" /> {label}
                    </Link>
                  ))}
                </div>
              ) : <p className="mt-2 text-xs font-semibold" style={{ color: couleur }}>Toutes les informations sont renseignées.</p>}
            </div>
          )}
        </div>
        <p className="mt-2 text-[10px] text-gray-500">Durées et conseils indicatifs. Les étapes servent aussi de catégories pour les tâches.</p>
      </div>
    </section>
  )
}
