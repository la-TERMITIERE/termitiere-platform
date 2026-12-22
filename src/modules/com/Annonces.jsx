// Annonces MAXI COM (Phase 2) : rédiger, programmer et publier des annonces sur les sites vitrines.
// Appelé par index.jsx. Lit/écrit com_annonces via useCollection + addItem/updateItem/removeItem.
import { useMemo, useState } from 'react'
import { Megaphone, Plus, Pencil, Trash2, Pin, Eye, CalendarClock, Send, Undo2 } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import Table from '../../shared/ui/Table'
import ActionIcone from '../../shared/ui/ActionIcone'
import ChampRecherche from '../../shared/ui/ChampRecherche'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import PiecesJointes from '../../shared/ui/PiecesJointes'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { isReadOnlyRole, isFullAccessRole } from '../../core/roles'
import { addItem, updateItem, removeItem } from '../../core/db'
import { toast } from '../../core/notifications'
import { glassModalProps, icone3D } from '../../utils/color'
import { formatDateShort } from '../../utils/formatters'
import {
  COLLECTION_ANNONCES, COULEUR_COM, SECTEURS_COM, STATUTS_ANNONCE,
  annonceVide, statutAnnonce, labelSecteur, couleurSecteur
} from './data'

export default function Annonces() {
  const { data: annonces } = useCollection(COLLECTION_ANNONCES)
  const role = useAuth((s) => s.role)
  const user = useAuth((s) => s.user)
  const peutEcrire = !isReadOnlyRole(role)

  const [recherche, setRecherche] = useState('')
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)

  const liste = useMemo(
    () => [...(annonces || [])].sort((a, b) => (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || (b.dateReception || b.createdAt || 0) - (a.dateReception || a.createdAt || 0)),
    [annonces]
  )

  const champ = (k, v) => setModal((m) => ({ ...m, data: { ...m.data, [k]: v } }))

  async function save(statutVoulu) {
    if (saving) return
    const a = modal.data
    if (!a.titre.trim()) return toast.error('Le titre est requis')
    setSaving(true)
    try {
      const donnees = { ...a, statut: statutVoulu || a.statut }
      if (modal.id) await updateItem(COLLECTION_ANNONCES, modal.id, donnees)
      else await addItem(COLLECTION_ANNONCES, { ...donnees, vues: 0, createdAt: Date.now(), createdBy: user?.nom || '', createdByUid: user?.uid || '' })
      toast.success(statutVoulu === 'publie' ? 'Annonce publiée ✓' : 'Annonce enregistrée ✓')
      setModal(null)
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  async function basculerStatut(a) {
    const nouveau = a.statut === 'publie' ? 'depublie' : 'publie'
    try { await updateItem(COLLECTION_ANNONCES, a.id, { statut: nouveau }); toast.success(nouveau === 'publie' ? 'Publiée ✓' : 'Dépubliée ✓') }
    catch (e) { toast.error(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />

        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <Megaphone size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Annonces</h2>
            <p className="text-sm text-white/80">{(annonces || []).length} annonce(s)</p>
          </div>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Rechercher une annonce…" />
        </div>

        {peutEcrire && (
          <div className="relative mt-3 flex justify-end">
            <button type="button" onClick={() => setModal({ data: annonceVide(), id: null })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3.5 py-1.5 text-sm font-bold shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white"
              style={{ color: COULEUR_COM }}>
              <Plus size={15} />Nouvelle annonce
            </button>
          </div>
        )}
      </div>

      <p className="text-sm text-gray-500">Les annonces publiées s'afficheront sur les sites vitrines une fois ceux-ci reliés (Phase 3).</p>

      <Card className="p-0">
        <Table searchBy={['titre', 'description', 'site']} searchQuery={recherche}
          columns={[
            { key: 'titre', label: 'Titre', render: (r) => (
              <span className="flex items-center gap-2">
                {r.epingle && <Pin size={14} style={{ color: COULEUR_COM }} />}
                <span className="font-semibold">{r.titre}</span>
              </span>
            ) },
            { key: 'secteur', label: 'Secteur', render: (r) => r.secteur
              ? <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: couleurSecteur(r.secteur) }}>{labelSecteur(r.secteur)}</span>
              : <span className="text-gray-300">:</span> },
            { key: 'periode', label: 'Période', render: (r) => (
              <span className="text-xs text-gray-600">{r.dateDebut ? formatDateShort(r.dateDebut) : '—'}{r.dateFin ? ` : ${formatDateShort(r.dateFin)}` : ''}</span>
            ) },
            { key: 'vues', label: 'Vues', align: 'right', render: (r) => <span className="inline-flex items-center gap-1 text-xs text-gray-600"><Eye size={12} />{r.vues || 0}</span> },
            { key: 'statut', label: 'Statut', render: (r) => {
              const s = statutAnnonce(r.statut)
              return <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: s.color }}>{s.label}</span>
            } },
            { key: 'actions', label: '', align: 'right', render: (r) => peutEcrire ? (
              <div className="flex justify-end gap-1">
                <ActionIcone icone={r.statut === 'publie' ? Undo2 : Send} tone={r.statut === 'publie' ? 'modifier' : 'valider'} title={r.statut === 'publie' ? 'Dépublier' : 'Publier'} onClick={() => basculerStatut(r)} />
                <ActionIcone icone={Pencil} tone="modifier" title="Modifier" onClick={() => setModal({ data: { ...annonceVide(), ...r }, id: r.id })} />
                {isFullAccessRole(role) && <ActionIcone icone={Trash2} tone="supprimer" title="Supprimer" onClick={() => { if (confirm(`Supprimer « ${r.titre} » ?`)) removeItem(COLLECTION_ANNONCES, r.id) }} />}
              </div>
            ) : null }
          ]}
          rows={liste}
          empty="Aucune annonce pour le moment." emptyIcon={Megaphone}
        />
      </Card>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Modifier l\'annonce' : 'Nouvelle annonce'} size="lg"
        {...glassModalProps(COULEUR_COM)}
        footer={modal && (
          <>
            <Button variant="ghost" onClick={() => setModal(null)}>Annuler</Button>
            <Button variant="secondary" onClick={() => save('brouillon')} loading={saving}>Brouillon</Button>
            <Button onClick={() => save('publie')} loading={saving}><Send size={16} />Publier</Button>
          </>
        )}>
        {modal && (
          <div className="space-y-1">
            <FormGroup label="Titre" required><Input value={modal.data.titre} onChange={(e) => champ('titre', e.target.value)} /></FormGroup>
            <FormGroup label="Description"><textarea className="input-base min-h-[96px]" value={modal.data.description} onChange={(e) => champ('description', e.target.value)} placeholder="Texte de l'annonce…" /></FormGroup>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <FormGroup label="Secteur">
                <Select value={modal.data.secteur} onChange={(e) => champ('secteur', e.target.value)}>
                  <option value="">Tous</option>
                  {SECTEURS_COM.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Site vitrine"><Input value={modal.data.site} onChange={(e) => champ('site', e.target.value)} placeholder="Nom ou adresse du site" /></FormGroup>
              <FormGroup label="Début"><Input type="date" value={modal.data.dateDebut} onChange={(e) => champ('dateDebut', e.target.value)} /></FormGroup>
              <FormGroup label="Fin"><Input type="date" value={modal.data.dateFin} onChange={(e) => champ('dateFin', e.target.value)} /></FormGroup>
            </div>
            <label className="flex items-center gap-2 py-1 text-sm font-medium text-gray-700">
              <input type="checkbox" checked={!!modal.data.epingle} onChange={(e) => champ('epingle', e.target.checked)} />
              Mettre en avant sur la page d'accueil du site
            </label>
            <PiecesJointes label="Images, vidéos et documents" pieces={modal.data.pieces || []}
              onAdd={(p) => champ('pieces', [...(modal.data.pieces || []), p])}
              onRemove={(p) => champ('pieces', (modal.data.pieces || []).filter((x) => x !== p))} />
          </div>
        )}
      </Modal>
    </div>
  )
}
