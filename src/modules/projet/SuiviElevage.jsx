// Bloc « Suivi de la bande » d'un projet d'élevage : arrivées, ventes, décès, sujets restants,
// coût par sujet, recettes, revenu possible et résultat prévu face aux dépenses déjà faites.
// Les montants restent cachés à l'agent ; seule l'administration supprime un mouvement.
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { ExternalLink, PawPrint, Plus, Skull, ShoppingCart, Trash2, Truck } from 'lucide-react'
import Modal from '../../shared/ui/Modal'
import Button from '../../shared/ui/Button'
import { addItem, removeItem, updateItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { formatDateShort, formatMoney } from '../../utils/formatters'
import { COLLECTION_MOUVEMENTS, TYPES_MOUVEMENT } from './bilanElevage'
import FormVenteAgro from './FormVenteAgro'

const ACTIONS = [['arrivee', Truck], ['vente', ShoppingCart], ['deces', Skull]]
const aujourdhui = () => new Date().toISOString().slice(0, 10)
const champ = 'w-full rounded-xl border border-white/70 bg-white/60 px-3 py-2 text-sm backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-emerald-400'

function Tuile({ label, valeur, sous, alerte, couleur }) {
  return (
    <div className="tb-verre-fin min-w-0 rounded-2xl px-2.5 py-2">
      <p className="truncate text-[10px] font-bold uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`truncate text-lg font-black leading-tight ${alerte ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`} style={!alerte && couleur ? { color: couleur } : undefined}>{valeur}</p>
      {sous && <p className="truncate text-[10px] text-gray-500">{sous}</p>}
    </div>
  )
}

function FormMouvement({ type, restants, onFermer, onEnregistrer }) {
  const [form, setForm] = useState({ nombre: '', date: aujourdhui(), prixUnitaire: '', note: '' })
  const [envoi, setEnvoi] = useState(false)
  const nombre = Math.round(Number(form.nombre))
  const sortie = type !== 'arrivee'
  const erreur = !(nombre > 0) ? 'Indiquez un nombre supérieur à 0.'
    : sortie && nombre > restants ? `Il ne reste que ${restants} sujet${restants > 1 ? 's' : ''}.`
    : type === 'vente' && !(Number(form.prixUnitaire) > 0) ? 'Indiquez le prix de vente par sujet.'
    : !form.date ? 'Indiquez la date.' : null
  const valider = async () => {
    if (erreur || envoi) return
    setEnvoi(true)
    try { await onEnregistrer({ nombre, date: new Date(form.date).getTime(), prixUnitaire: type === 'vente' ? Number(form.prixUnitaire) : null, note: form.note.trim() }) }
    finally { setEnvoi(false) }
  }
  return (
    <Modal open onClose={onFermer} title={`${TYPES_MOUVEMENT[type].label} de sujets`} size="sm"
      footer={<><Button variant="ghost" onClick={onFermer}>Annuler</Button><Button onClick={valider} disabled={!!erreur || envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</Button></>}>
      <div className="space-y-3">
        <label className="block text-xs font-medium text-gray-600">Nombre de sujets
          <input type="number" inputMode="numeric" min="1" step="1" className={`${champ} mt-1`} value={form.nombre} autoFocus
            onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))} />
        </label>
        {type === 'vente' && (
          <label className="block text-xs font-medium text-gray-600">Prix de vente par sujet (FCFA)
            <input type="number" inputMode="numeric" min="0" className={`${champ} mt-1`} value={form.prixUnitaire}
              onChange={(e) => setForm((f) => ({ ...f, prixUnitaire: e.target.value }))} />
          </label>
        )}
        <label className="block text-xs font-medium text-gray-600">Date
          <input type="date" className={`${champ} mt-1`} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        </label>
        <label className="block text-xs font-medium text-gray-600">Observation (facultatif)
          <input type="text" maxLength={140} className={`${champ} mt-1`} value={form.note} placeholder={type === 'deces' ? 'Cause supposée' : type === 'vente' ? 'Client' : 'Fournisseur'}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </label>
        {form.nombre !== '' && erreur && <p className="text-xs font-semibold text-red-600">{erreur}</p>}
      </div>
    </Modal>
  )
}

// Libellés du journal lu dans MAXI-AGRO (les mouvements du projet gardent TYPES_MOUVEMENT).
const LIBELLES_AGRO = { arrivee: 'Arrivée', vente: 'Vente', deces: 'Décès', transfert: 'Transfert' }

export default function SuiviElevage({ projet, mouvements, especesAgro = [], idsAgro = [], nbFactures = 0, bilan, depense, couleur, voirBudget, peutModifier, peutSupprimer, user }) {
  const [saisie, setSaisie] = useState(null)
  const [prix, setPrix] = useState('')
  const verrou = useRef(false)
  const b = bilan
  // Relié à MAXI-AGRO : tout vient de sa saisie et de ses factures, rien ne se saisit ici.
  const agro = b.source === 'agro'
  const nomEspece = (id) => especesAgro.find((e) => e.id === id)?.nom || id
  const recents = agro
    ? (b.journal || []).slice(0, 6).map((m, i) => ({ ...m, id: `${m.date}-${m.type}-${m.espece}-${i}`, note: [nomEspece(m.espece), m.note].filter(Boolean).join(' · ') }))
    : [...mouvements].sort((x, y) => (y.date || 0) - (x.date || 0)).slice(0, 5)

  const enregistrer = async (type, donnees) => {
    if (verrou.current) return
    verrou.current = true
    try {
      await addItem(COLLECTION_MOUVEMENTS, { projetId: projet.id, type, ...donnees, createdBy: user?.uid || null })
      await audit('projet', 'projet_modifie', `${projet.nom} : ${TYPES_MOUVEMENT[type].label.toLowerCase()} de ${donnees.nombre} sujet${donnees.nombre > 1 ? 's' : ''}`)
      toast.success('Enregistré ✓')
      setSaisie(null)
    } catch (e) {
      toast.error(e?.message || "L'enregistrement a échoué.")
    } finally { verrou.current = false }
  }
  const enregistrerPrix = async () => {
    const valeur = Math.round(Number(prix))
    if (!(valeur > 0) || verrou.current) return
    verrou.current = true
    try {
      await updateItem('projets', projet.id, { prixVentePrevu: valeur, updatedAt: Date.now() })
      toast.success('Prix de vente prévu enregistré ✓')
      setPrix('')
    } catch (e) { toast.error(e?.message || "Le prix n'a pas pu être enregistré.") } finally { verrou.current = false }
  }
  const supprimer = async (m) => {
    try { await removeItem(COLLECTION_MOUVEMENTS, m.id) } catch (e) { if (e?.message) toast.error(e.message) }
  }

  // La fenêtre de saisie est rendue au niveau de la page : le flou du verre et la couche du tableau de bord
  // la piégeraient sous la barre du bas.
  return (
    <>
    <section className="tb-verre tb-reflet relative overflow-hidden rounded-3xl p-3 sm:p-4">
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-xl" style={{ background: `${couleur}1f`, color: couleur }}><PawPrint size={15} /></span>
          <h2 className="text-sm font-extrabold text-gray-900 dark:text-gray-100">Suivi de la bande</h2>
          {agro && peutModifier && voirBudget && (
            <button type="button" onClick={() => setSaisie('vente-agro')}
              className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11px] font-bold text-white shadow-sm" style={{ background: couleur }}>
              <Plus size={11} aria-hidden="true" /><ShoppingCart size={12} aria-hidden="true" /> Vendre
            </button>
          )}
          {agro && (
            <Link to="/agro/saisie" className={`${peutModifier && voirBudget ? '' : 'ml-auto '}inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/70 bg-white/35 px-2.5 text-[11px] font-bold backdrop-blur-sm hover:bg-white/60`} style={{ color: couleur }}>
              Données MAXI-AGRO <ExternalLink size={11} aria-hidden="true" />
            </Link>
          )}
          {!agro && peutModifier && (
            <div className="ml-auto flex gap-1.5">
              {ACTIONS.map(([type, I]) => (
                <button key={type} type="button" onClick={() => setSaisie(type)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/70 bg-white/35 px-2.5 text-[11px] font-bold backdrop-blur-sm hover:bg-white/60"
                  style={{ color: type === 'deces' ? '#b91c1c' : couleur }}>
                  <Plus size={11} aria-hidden="true" /><I size={12} aria-hidden="true" /> {TYPES_MOUVEMENT[type].label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2">
          <Tuile label="Arrivés" valeur={b.base} couleur={couleur} sous={b.depart ? `dont ${b.depart} au départ` : null} />
          <Tuile label="Vendus" valeur={b.vendus} couleur={couleur} />
          <Tuile label="Décès" valeur={b.deces} sous={b.arrives ? `${String(b.mortalite).replace('.', ',')} %` : null} alerte={b.mortalite > 5} />
          <Tuile label="Vivants" valeur={b.restants} sous={agro && b.transferes ? `${b.transferes} envoyés à la vente` : null} />
        </div>

        {voirBudget && (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tuile label="Dépensé" valeur={formatMoney(depense)} sous={b.arrives ? `${formatMoney(b.coutParSurvivant)} par sujet vivant` : null} />
            <Tuile label="Ventes encaissées" valeur={formatMoney(b.recettes)} couleur={couleur} />
            <Tuile label="Revenu possible" valeur={b.prixPrevu ? formatMoney(b.revenuPossible) : 'Prix à fixer'} sous={b.prixPrevu ? `${b.restants} × ${formatMoney(b.prixPrevu)}` : null} />
            <Tuile label="Résultat prévu" valeur={b.prixPrevu || b.recettes ? formatMoney(b.resultat) : '…'} alerte={b.resultat < 0 && (b.prixPrevu || b.recettes)} couleur={couleur}
              sous={b.restants && b.prixMinimum ? `Vendre au moins ${formatMoney(b.prixMinimum)}` : null} />
          </div>
        )}

        {voirBudget && peutModifier && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="prix-prevu" className="font-semibold text-gray-600">Prix de vente prévu par sujet :</label>
            <input id="prix-prevu" type="number" inputMode="numeric" min="0" placeholder={b.prixPrevu ? String(b.prixPrevu) : 'ex. 3500'}
              value={prix} onChange={(e) => setPrix(e.target.value)}
              className="w-28 rounded-full border border-white/70 bg-white/50 px-3 py-1.5 text-xs backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-emerald-400" />
            <button type="button" onClick={enregistrerPrix} disabled={!(Number(prix) > 0)}
              className="min-h-[30px] rounded-full px-3 text-[11px] font-bold text-white disabled:opacity-40" style={{ background: couleur }}>Enregistrer</button>
          </div>
        )}

        {recents.length > 0 && (
          <ul className="mt-3 divide-y divide-white/50 rounded-2xl border border-white/60 bg-white/20 px-2.5 text-xs backdrop-blur-sm dark:divide-white/10">
            {recents.map((m) => (
              <li key={m.id} className="flex min-h-[34px] items-center gap-2">
                <span className="w-16 shrink-0 text-gray-500">{formatDateShort(m.date)}</span>
                <span className={`shrink-0 font-bold ${m.type === 'deces' ? 'text-red-600' : ''}`} style={m.type !== 'deces' ? { color: couleur } : undefined}>{agro ? LIBELLES_AGRO[m.type] : TYPES_MOUVEMENT[m.type]?.label}</span>
                <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-200">
                  {m.nombre} sujet{m.nombre > 1 ? 's' : ''}{voirBudget && m.prixUnitaire ? ` à ${formatMoney(m.prixUnitaire)}` : ''}{m.note ? ` · ${m.note}` : ''}
                </span>
                {!agro && peutSupprimer && (
                  <button type="button" onClick={() => supprimer(m)} aria-label="Supprimer ce mouvement" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600">
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!b.base && !agro && <p className="mt-2 text-[11px] text-gray-500">Commencez par « + Arrivée », ou reliez le projet à ses espèces MAXI-AGRO dans la fiche du projet.</p>}
        {agro && b.enAttente?.length > 0 && (
          <Link to="/agro/factures" className="mt-2 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-semibold text-amber-800 backdrop-blur-sm hover:bg-amber-100/80">
            <ShoppingCart size={14} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              {b.enAttente.length} vente{b.enAttente.length > 1 ? 's' : ''} en attente dans MAXI-AGRO ({b.enAttente.map((f) => f.numero).join(', ')}) : comptée{b.enAttente.length > 1 ? 's' : ''} une fois la facture certifiée.
            </span>
            <ExternalLink size={12} aria-hidden="true" />
          </Link>
        )}
        {agro && (
          <p className="mt-2 text-[11px] text-gray-500">
            Lu dans MAXI-AGRO : {b.dernierJour ? `saisie à jour au ${formatDateShort(b.dernierJour)}` : 'aucune saisie depuis le début du projet'}. Les ventes viennent des factures certifiées.
          </p>
        )}
      </div>
    </section>
    {saisie === 'vente-agro' && createPortal(
      <FormVenteAgro projet={projet} especes={especesAgro.filter((e) => idsAgro.includes(e.id))} restants={b.restants} nbFactures={nbFactures}
        user={user} onFermer={() => setSaisie(null)} />, document.body)}
    {saisie && saisie !== 'vente-agro' && createPortal(<FormMouvement type={saisie} restants={b.restants} onFermer={() => setSaisie(null)} onEnregistrer={(d) => enregistrer(saisie, d)} />, document.body)}
    </>
  )
}
