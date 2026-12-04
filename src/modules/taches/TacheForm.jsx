// E-TACHES : création et modification d'une tâche (fenêtre en verre, champs en tuiles « bento »).
// Trois types : personnelle (pour soi), confiée à une personne, d'équipe. La fiche s'adapte au type choisi ; pour une tâche d'équipe l'ordre est :
// titre, description, membres, puis le chef (choisi parmi les membres ; par défaut, la personne qui crée la tâche, membre d'office).
// Icônes plates (pas de relief). À l'envoi, petite animation « tâche envoyée » avant de fermer.
import { useState } from 'react'
import { Users, UserCheck, Send, ListChecks, CalendarDays, CalendarClock, FileCheck2, Paperclip, Target, Tag, StickyNote, AlignLeft, User, Crown, Check } from 'lucide-react'
import Modal from '../../shared/ui/Modal'
import Button from '../../shared/ui/Button'
import Input from '../../shared/forms/Input'
import ChampAutocomplete from '../../shared/forms/ChampAutocomplete'
import PiecesJointes from '../../shared/ui/PiecesJointes'
import { glassModalProps } from '../../utils/color'
import { toast } from '../../core/notifications'
import { todayStr } from '../../utils/formatters'
import { COULEUR, joursAvant, equipeDe, progressionEquipe } from './data'
import { creerTache, modifierTache } from './actions'
import { SelecteurPersonnes, ChoixPriorite, ChoixPersonne, ChampTuile as Tuile, EnteteFiche, iconePlate, StylesEnvoi, BoutonEnvoi, CarteEnvoi } from './ui'
import { usePersonnel, useMoi } from './hooks'

const TYPES_TACHE = [
  { id: 'perso', label: 'Tâche personnelle', icone: UserCheck, couleur: '#0d9488', aide: "Pour vous-même : vous en êtes le seul responsable. Pas de destinataire ni d'équipe à choisir." },
  { id: 'confiee', label: 'Confiée à une personne', icone: Send, couleur: '#0284c7', aide: "Vous la confiez à quelqu'un : cette personne la réalise et en rend compte. Elle est prévenue tout de suite." },
  { id: 'equipe', label: "Tâche d'équipe", icone: Users, couleur: '#7c3aed', aide: "Plusieurs personnes y travaillent, sous un chef d'équipe choisi parmi les membres (vous par défaut). Chacun avance à son rythme ; la tâche se termine quand tout le monde a terminé." }
]
const typeDe = (tache, moi) => (!tache ? null : (tache.membres || []).length ? 'equipe' : tache.destUid === moi ? 'perso' : 'confiee')

const vide = () => ({
  titre: '', destUid: '', destNom: '',
  description: '', resultatAttendu: '', dateDebut: '', dateLimite: '', priorite: 'Moyenne', categorie: '', note: '', rapportRequis: false, membres: [], pieces: []
})

export default function TacheForm({ tache, categories = [], nbExistantes = 0, onClose, onSaved }) {
  const { moi, nom } = useMoi()
  const { personnel } = usePersonnel()
  const [f, setF] = useState(() => (tache ? { ...vide(), ...tache, membres: tache.membres || [], pieces: tache.pieces || [] } : vide()))
  const [enCours, setEnCours] = useState(false)
  const [envoyee, setEnvoyee] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const modif = !!tache

  // Type de tâche : ouvert à tout le monde.
  const [type, setType] = useState(() => typeDe(tache, moi) || 'confiee')
  // Équipe : la liste des membres (le chef compris) et le chef, choisi parmi eux. Par défaut, la personne qui crée la tâche en fait partie et la dirige.
  const [equipe, setEquipe] = useState(() => (tache && (tache.membres || []).length ? [tache.destUid, ...tache.membres.map((m) => m.uid)] : [moi]))
  const [chef, setChef] = useState(() => (tache && (tache.membres || []).length ? tache.destUid : moi))
  function changerType(nouveau) {
    setType(nouveau)
    if (nouveau === 'perso') setF((x) => ({ ...x, destUid: moi, destNom: nom, membres: [] }))
    if (nouveau === 'confiee') setF((x) => ({ ...x, destUid: x.destUid === moi ? '' : x.destUid, membres: [] }))
    if (nouveau === 'equipe' && !equipe.length) { setEquipe([moi]); setChef(moi) }
  }
  function changerEquipe(uids) {
    setEquipe(uids)
    if (!uids.includes(chef)) setChef(uids.includes(moi) ? moi : uids[0] || '')
  }
  const typeActif = TYPES_TACHE.find((x) => x.id === type)
  const nomDe = (uid) => (uid === moi ? nom : personnel.find((p) => p.uid === uid)?.nom || uid)
  const membresEquipe = personnel.filter((p) => equipe.includes(p.uid))

  async function enregistrer() {
    if (!f.titre.trim()) return toast.error('Donnez un titre à la tâche')
    let donnees = f
    if (type === 'equipe') {
      if (equipe.length < 2) return toast.error("Une tâche d'équipe compte au moins deux personnes : ajoutez des membres")
      if (!chef || !equipe.includes(chef)) return toast.error("Choisissez le chef d'équipe parmi les membres")
      // Chacun garde son avancement, y compris quand on change de chef.
      const anciens = Object.fromEntries(equipeDe(tache || {}).map((m) => [m.uid, m]))
      const fiche = (u) => ({ uid: u, nom: anciens[u]?.nom || nomDe(u), leader: false, sousStatut: anciens[u]?.sousStatut || 'À faire', lienRapport: anciens[u]?.lienRapport || '' })
      donnees = {
        ...f, destUid: chef, destNom: nomDe(chef),
        membres: equipe.filter((u) => u !== chef).map(fiche),
        sousStatutChef: fiche(chef).sousStatut, lienRapportChef: fiche(chef).lienRapport
      }
    } else if (!f.destUid) return toast.error('Choisissez le destinataire')
    if (!f.dateLimite) return toast.error('Indiquez la date limite')
    if (f.dateDebut && f.dateDebut > f.dateLimite) return toast.error('Le début ne peut pas dépasser la date limite')
    setEnCours(true)
    try {
      if (type !== 'equipe') donnees = { ...donnees, destNom: personnel.find((p) => p.uid === donnees.destUid)?.nom || donnees.destNom, membres: [] }
      if (modif) {
        await modifierTache(tache, {
          titre: donnees.titre.trim(), description: donnees.description.trim(), resultatAttendu: donnees.resultatAttendu.trim(), categorie: donnees.categorie.trim(),
          priorite: donnees.priorite, dateDebut: donnees.dateDebut, dateLimite: donnees.dateLimite, note: donnees.note.trim(), rapportRequis: !!donnees.rapportRequis,
          destUid: donnees.destUid, destNom: donnees.destNom, membres: donnees.membres, pieces: donnees.pieces,
          ...(type === 'equipe' ? {
            sousStatutChef: donnees.sousStatutChef, lienRapportChef: donnees.lienRapportChef,
            ...(tache.statut !== 'Terminé' ? { progression: progressionEquipe([{ sousStatut: donnees.sousStatutChef }, ...donnees.membres]) } : {})
          } : {})
        }, { uid: moi, nom })
        toast.success('Tâche mise à jour ✓')
        onSaved?.(tache.id)
      } else {
        const id = await creerTache(donnees, { uid: moi, nom }, nbExistantes)
        toast.success(type === 'perso' ? 'Tâche enregistrée ✓' : type === 'equipe' ? "Tâche envoyée à l'équipe ✓" : 'Tâche envoyée, la personne est prévenue ✓')
        onSaved?.(id)
      }
      // Petite animation « tâche envoyée », puis la fenêtre se ferme.
      setEnvoyee(true)
      setTimeout(onClose, 1100)
    } catch (e) {
      toast.error("Échec de l'enregistrement : " + (e?.message || e))
    } finally { setEnCours(false) }
  }

  const libelleEnvoi = modif ? 'Enregistrer' : type === 'perso' ? 'Enregistrer la tâche' : type === 'equipe' ? "Envoyer à l'équipe" : 'Envoyer la tâche'

  // Tuiles communes
  const tuileTitre = (
    <Tuile icone={ListChecks} label="Titre" requis className="sm:col-span-2">
      <Input value={f.titre} onChange={(e) => set('titre', e.target.value)} placeholder="Ex : Préparer l'inventaire de fin de mois" autoFocus />
    </Tuile>
  )
  const tuileDescription = (
    <Tuile icone={AlignLeft} label="Description" className="sm:col-span-2">
      <textarea className="input-base min-h-[5rem]" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Ce qu'il faut faire, en quelques lignes" />
    </Tuile>
  )
  const tuilePriorite = (
    <Tuile icone={Target} label="Priorité" couleur="#d97706">
      <ChoixPriorite value={f.priorite} onChange={(p) => set('priorite', p)} />
    </Tuile>
  )
  const tuilesDates = (<>
    <Tuile icone={CalendarDays} label="Début souhaité" couleur="#0d9488">
      <Input type="date" value={f.dateDebut} min={modif ? undefined : todayStr()} onChange={(e) => set('dateDebut', e.target.value)} />
    </Tuile>
    <Tuile icone={CalendarClock} label="Date limite" requis couleur="#dc2626"
      aide={f.dateLimite ? (joursAvant(f.dateLimite) === 0 ? "Pour aujourd'hui" : joursAvant(f.dateLimite) > 0 ? `Dans ${joursAvant(f.dateLimite)} jour${joursAvant(f.dateLimite) > 1 ? 's' : ''}` : 'Date déjà passée') : ''}>
      <Input type="date" value={f.dateLimite} min={modif ? undefined : todayStr()} onChange={(e) => set('dateLimite', e.target.value)} />
    </Tuile>
  </>)
  const tuileResultat = (
    <Tuile icone={FileCheck2} label="Résultat attendu" className="sm:col-span-2" couleur="#16a34a">
      <textarea className="input-base min-h-[4rem]" value={f.resultatAttendu} onChange={(e) => set('resultatAttendu', e.target.value)} placeholder="Ce qui sera concrètement obtenu : rapport validé, 50 appels passés…" />
    </Tuile>
  )
  const tuilesCategorieNote = (<>
    <Tuile icone={Tag} label="Catégorie" couleur="#7c3aed">
      {/* Au clic, les catégories déjà utilisées sont proposées ; la liste se filtre au fil de la saisie (une nouvelle catégorie reste possible). */}
      <ChampAutocomplete accent="violet" className="input-base" value={f.categorie} onChange={(v) => set('categorie', v)} suggestions={categories} maxSuggestions={50}
        placeholder="Ex : Comptabilité, Marketing" emptyLabel="Nouvelle catégorie : elle sera créée." />
    </Tuile>
    <Tuile icone={StickyNote} label="Note" couleur="#64748b">
      <Input value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Instructions complémentaires" />
    </Tuile>
  </>)
  const tuileRapport = (
    <button type="button" role="switch" aria-checked={f.rapportRequis} onClick={() => set('rapportRequis', !f.rapportRequis)}
      className="fg-tuile flex flex-col gap-1.5 text-left transition-colors sm:col-span-2"
      style={f.rapportRequis ? { borderColor: 'color-mix(in srgb, #16a34a 40%, white)', background: 'color-mix(in srgb, #16a34a 7%, rgba(255,255,255,0.7))' } : undefined}>
      <span className="flex w-full items-center gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={iconePlate('#16a34a')}><FileCheck2 size={14} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 text-sm font-extrabold text-gray-800">Rapport ou preuve requis à la clôture</span>
        <span className={`shrink-0 text-[11px] font-bold ${f.rapportRequis ? 'text-emerald-700' : 'text-gray-400'}`}>{f.rapportRequis ? 'Oui' : 'Non'}</span>
        <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full border border-white/70 transition-colors" style={{ background: f.rapportRequis ? '#16a34a' : 'rgba(148,163,184,0.45)' }}>
          <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-all duration-200" style={{ left: f.rapportRequis ? '1.35rem' : '0.12rem' }} />
        </span>
      </span>
      <span className="pl-[2.375rem] text-xs text-gray-500">La personne devra joindre un lien (rapport, photo, document) ou un fichier avant de marquer la tâche terminée.</span>
    </button>
  )
  const tuileDocuments = (
    <div className="fg-tuile sm:col-span-2">
      <p className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500"><span className="flex h-7 w-7 items-center justify-center rounded-lg" style={iconePlate('#64748b')}><Paperclip size={14} aria-hidden="true" /></span> Documents joints</p>
      <PiecesJointes pieces={f.pieces} label="" onAdd={(p) => setF((x) => ({ ...x, pieces: [...x.pieces, p] }))} onRemove={(p) => setF((x) => ({ ...x, pieces: x.pieces.filter((y) => y !== p) }))} />
    </div>
  )

  return (
    <Modal open onClose={envoyee ? () => {} : onClose} size="xl" title={modif ? `Modifier ${tache.numero || 'la tâche'}` : 'Nouvelle tâche'} {...glassModalProps(COULEUR)}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={enCours || envoyee}>Annuler</Button>
        <BoutonEnvoi libelle={libelleEnvoi} libelleFait={type === 'perso' ? 'Enregistrée' : 'Envoyée'} enCours={enCours} fait={envoyee} onClick={enregistrer} />
      </>}>
      <StylesEnvoi />
      {/* Animation « tâche envoyée » : l'avion de papier part, une coche confirme. */}
      {envoyee && <CarteEnvoi texte={modif ? 'Tâche mise à jour' : type === 'perso' ? 'Tâche enregistrée' : 'Tâche envoyée'} />}

      <EnteteFiche icone={ListChecks}
        titre={modif ? `Modifier ${tache.numero || 'la tâche'}` : type === 'perso' ? 'Nouvelle tâche personnelle' : type === 'equipe' ? "Nouvelle tâche d'équipe" : 'Confier une tâche'}
        sous={type === 'perso' ? "Notez ce qu'il faut faire et pour quand." : type === 'equipe' ? "Titre, description, membres, puis le chef d'équipe." : "Choisissez la personne, la priorité et l'échéance : elle est prévenue tout de suite."} />

      {/* Type de tâche : trois boutons, puis l'explication du type choisi */}
        <div className="mb-3">
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Type de tâche">
            {TYPES_TACHE.map((x) => {
              const actif = type === x.id
              const Icone = x.icone
              return (
                <button key={x.id} type="button" role="radio" aria-checked={actif} onClick={() => changerType(x.id)}
                  className="flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2"
                  style={actif
                    ? { background: x.couleur, borderColor: x.couleur, color: '#fff', '--tw-ring-color': x.couleur }
                    : { background: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.85)', color: '#374151', '--tw-ring-color': x.couleur }}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={actif ? { background: 'rgba(255,255,255,0.22)' } : iconePlate(x.couleur)}><Icone size={16} aria-hidden="true" /></span>
                  <span className="text-sm font-extrabold leading-tight">{x.label}</span>
                </button>
              )
            })}
          </div>
          <p className="mt-2 rounded-2xl border border-white/80 bg-white/60 px-3 py-2 text-xs text-gray-600 backdrop-blur-md" aria-live="polite">
            <strong style={{ color: typeActif?.couleur }}>{typeActif?.label} : </strong>{typeActif?.aide}
          </p>
        </div>

      {/* Même disposition qu'avant sur ordinateur : deux colonnes, les grands champs sur toute la largeur. */}
      <div className="params-verre grid gap-3 sm:grid-cols-2" style={{ '--p-accent': COULEUR }}>
        {type === 'equipe' ? (<>
          {tuileTitre}
          {tuileDescription}
          <Tuile icone={Users} label="Membres de l'équipe" requis className="sm:col-span-2" couleur="#7c3aed">
            <SelecteurPersonnes personnes={personnel} value={equipe} onChange={changerEquipe} placeholder="Ajouter un membre : tapez un nom" />
          </Tuile>
          <Tuile icone={Crown} label="Chef d'équipe" requis couleur="#d97706" aide={chef === moi ? 'Vous' : ''}>
            {/* Seuls les membres de l'équipe sont proposés. */}
            <ChoixPersonne personnes={membresEquipe} value={chef} onChange={setChef} placeholder={membresEquipe.length ? `Choisir parmi les ${membresEquipe.length} membres…` : "Ajoutez d'abord des membres"} />
          </Tuile>
          {tuilePriorite}
          {tuilesDates}
          {tuileResultat}
          {tuilesCategorieNote}
          {tuileRapport}
          {tuileDocuments}
        </>) : (<>
          {tuileTitre}
          <Tuile icone={User} label={type === 'perso' ? 'Pour' : 'Destinataire'} requis couleur={typeActif?.couleur || '#0284c7'}>
            {type === 'perso'
              ? <Input value={`${nom} (vous-même)`} disabled readOnly />
              : <ChoixPersonne personnes={personnel} value={f.destUid} onChange={(uid) => set('destUid', uid)} placeholder={`Rechercher parmi ${personnel.length} personnes…`} />}
          </Tuile>
          {tuilePriorite}
          {tuilesDates}
          {tuileDescription}
          {tuileResultat}
          {tuilesCategorieNote}
          {tuileRapport}
          {tuileDocuments}
        </>)}
      </div>
    </Modal>
  )
}
