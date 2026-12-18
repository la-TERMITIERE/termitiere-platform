// CRM MAXI COM : base clients par secteur (fiches, recherche, filtres, import/export, anti-doublon).
// Appelé par index.jsx. Lit/écrit la collection com_clients via useCollection + addItem/updateItem/removeItem.
import { useMemo, useState } from 'react'
import { Users, Pencil, Trash2, Eye, Phone, Mail, Plus, Download, Upload } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import Table from '../../shared/ui/Table'
import ActionIcone from '../../shared/ui/ActionIcone'
import AvatarNom from '../../shared/ui/AvatarNom'
import ChampRecherche from '../../shared/ui/ChampRecherche'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import ClientDetailModal from './ClientDetailModal'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { isReadOnlyRole, isFullAccessRole } from '../../core/roles'
import { addItem, updateItem, removeItem } from '../../core/db'
import { toast } from '../../core/notifications'
import { glassModalProps, icone3D } from '../../utils/color'
import {
  COLLECTION_CLIENTS, COULEUR_COM, SECTEURS_COM, SOURCES, CATEGORIES,
  clientVide, cleClient, labelSecteur, couleurSecteur, labelSource, labelCategorie, couleurCategorie
} from './data'

const CHAMPS_CSV = ['nom', 'prenom', 'telephone', 'email', 'entreprise', 'secteur', 'categorie', 'source', 'adresse', 'observations']

// Échappement CSV (guillemets doublés, champ entre guillemets si besoin).
const champCsv = (v) => {
  const s = String(v ?? '')
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Découpe une ligne CSV en respectant les guillemets.
function decouperLigne(ligne) {
  const out = []
  let cur = ''
  let dansGuillemets = false
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]
    if (dansGuillemets) {
      if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') dansGuillemets = false
      else cur += c
    } else if (c === '"') dansGuillemets = true
    else if (c === ',' || c === ';') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out
}

export default function Clients() {
  const { data: clients } = useCollection(COLLECTION_CLIENTS)
  const role = useAuth((s) => s.role)
  const user = useAuth((s) => s.user)
  const lectureSeule = isReadOnlyRole(role)
  const peutEcrire = !lectureSeule

  const [recherche, setRecherche] = useState('')
  const [filtreSecteur, setFiltreSecteur] = useState('')
  const [filtreCategorie, setFiltreCategorie] = useState('')
  const [modal, setModal] = useState(null)
  const [detail, setDetail] = useState(null)
  const [saving, setSaving] = useState(false)

  const liste = useMemo(() => {
    return (clients || [])
      .filter((c) => (filtreSecteur ? c.secteur === filtreSecteur : true))
      .filter((c) => (filtreCategorie ? c.categorie === filtreCategorie : true))
      .sort((a, b) => (b.dateEnregistrement || 0) - (a.dateEnregistrement || 0))
  }, [clients, filtreSecteur, filtreCategorie])

  const nbNouveaux = useMemo(() => {
    const limite = Date.now() - 30 * 24 * 3600 * 1000
    return (clients || []).filter((c) => (c.dateEnregistrement || 0) >= limite).length
  }, [clients])

  async function save() {
    if (saving) return
    const c = modal.data
    if (!c.nom.trim()) return toast.error('Le nom est requis')
    if ((clients || []).some((x) => x.id !== modal.id && cleClient(x) === cleClient(c)))
      return toast.error('Ce client existe déjà (même nom et même téléphone)')
    setSaving(true)
    try {
      if (modal.id) await updateItem(COLLECTION_CLIENTS, modal.id, c)
      else await addItem(COLLECTION_CLIENTS, { ...c, createdBy: user?.nom || '', createdByUid: user?.uid || '' })
      toast.success('Client enregistré ✓')
      setModal(null)
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  function exporterCsv() {
    const lignes = [CHAMPS_CSV.join(',')]
    for (const c of liste) {
      lignes.push(CHAMPS_CSV.map((k) => champCsv(
        k === 'secteur' ? labelSecteur(c.secteur)
          : k === 'categorie' ? labelCategorie(c.categorie)
            : k === 'source' ? labelSource(c.source)
              : c[k]
      )).join(','))
    }
    const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `clients-maxi-com-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importerCsv(e) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    try {
      const texte = await fichier.text()
      const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
      if (lignes.length < 2) return toast.error('Fichier vide ou sans données')
      const entetes = decouperLigne(lignes[0]).map((h) => h.trim().toLowerCase())
      const idxSecteur = (v) => SECTEURS_COM.find((s) => s.label.toLowerCase() === v.toLowerCase() || s.id === v.toLowerCase())?.id || ''
      const idxCategorie = (v) => CATEGORIES.find((s) => s.label.toLowerCase() === v.toLowerCase() || s.id === v.toLowerCase())?.id || 'prospect'
      const idxSource = (v) => SOURCES.find((s) => s.label.toLowerCase() === v.toLowerCase() || s.id === v.toLowerCase())?.id || ''
      const existants = new Set((clients || []).map(cleClient))
      let ajoutes = 0, ignores = 0
      for (const ligne of lignes.slice(1)) {
        const cols = decouperLigne(ligne)
        const brut = {}
        entetes.forEach((h, i) => { brut[h] = (cols[i] || '').trim() })
        if (!brut.nom) { ignores++; continue }
        const fiche = {
          ...clientVide(),
          nom: brut.nom, prenom: brut.prenom || '', telephone: brut.telephone || '',
          email: brut.email || '', entreprise: brut.entreprise || '', adresse: brut.adresse || '',
          observations: brut.observations || '',
          secteur: idxSecteur(brut.secteur || ''),
          categorie: idxCategorie(brut.categorie || ''),
          source: idxSource(brut.source || '')
        }
        const cle = cleClient(fiche)
        if (existants.has(cle)) { ignores++; continue }
        existants.add(cle)
        await addItem(COLLECTION_CLIENTS, { ...fiche, createdBy: user?.nom || '', createdByUid: user?.uid || '' })
        ajoutes++
      }
      toast.success(`${ajoutes} client(s) importé(s)${ignores ? `, ${ignores} ignoré(s) (doublon ou sans nom)` : ''}`)
    } catch (err) { toast.error('Import impossible : ' + err.message) }
  }

  const champ = (k, v) => setModal((m) => ({ ...m, data: { ...m.data, [k]: v } }))

  return (
    <div className="space-y-4">
      <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
          <Users size={28} color="white" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">Clients</h2>
          <p className="text-sm text-white/80">{(clients || []).length} client(s) : {nbNouveaux} nouveau(x) ce mois</p>
        </div>
        <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Rechercher un client…" />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <FormGroup label="Secteur" className="mb-0 w-48">
          <Select value={filtreSecteur} onChange={(e) => setFiltreSecteur(e.target.value)}>
            <option value="">Tous les secteurs</option>
            {SECTEURS_COM.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </FormGroup>
        <FormGroup label="Catégorie" className="mb-0 w-40">
          <Select value={filtreCategorie} onChange={(e) => setFiltreCategorie(e.target.value)}>
            <option value="">Toutes</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </FormGroup>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="ghost" onClick={exporterCsv}><Download size={16} />Exporter</Button>
          {peutEcrire && (
            <label>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={importerCsv} />
              <span className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-700 transition-colors hover:bg-gray-50"><Upload size={16} />Importer</span>
            </label>
          )}
          {peutEcrire && <Button onClick={() => setModal({ data: clientVide(), id: null })}><Plus size={16} />Nouveau client</Button>}
        </div>
      </div>

      <Card className="p-0">
        <Table searchBy={['nom', 'prenom', 'telephone', 'email', 'entreprise']} searchQuery={recherche} onRowClick={(r) => setDetail(r)}
          columns={[
            { key: 'nom', label: 'Nom', render: (r) => (
              <span className="flex items-center gap-2.5">
                <AvatarNom nom={`${r.nom} ${r.prenom || ''}`} accent={couleurSecteur(r.secteur)} />
                <span>
                  <span className="block font-semibold">{r.nom}{r.prenom ? ' ' + r.prenom : ''}</span>
                  {r.entreprise && <span className="block text-xs text-gray-400">{r.entreprise}</span>}
                </span>
              </span>
            ) },
            { key: 'telephone', label: 'Téléphone', render: (r) => r.telephone
              ? <span className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/70 px-2.5 py-0.5 text-xs font-semibold text-gray-700"><Phone size={12} style={{ color: COULEUR_COM }} />{r.telephone}</span>
              : <span className="text-gray-300">:</span> },
            { key: 'email', label: 'E-mail', render: (r) => r.email
              ? <span className="inline-flex items-center gap-1.5 text-xs text-gray-600"><Mail size={12} style={{ color: COULEUR_COM }} />{r.email}</span>
              : <span className="text-gray-300">:</span> },
            { key: 'secteur', label: 'Secteur', render: (r) => (
              <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: couleurSecteur(r.secteur) }}>{labelSecteur(r.secteur)}</span>
            ) },
            { key: 'categorie', label: 'Catégorie', render: (r) => (
              <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: couleurCategorie(r.categorie) }}>{labelCategorie(r.categorie)}</span>
            ) },
            { key: 'actions', label: '', align: 'right', render: (r) => (
              <div className="flex justify-end gap-1">
                <ActionIcone icone={Eye} tone="voir" title="Voir la fiche" onClick={() => setDetail(r)} />
                {peutEcrire && <ActionIcone icone={Pencil} tone="modifier" title="Modifier" onClick={() => setModal({ data: { ...clientVide(), ...r }, id: r.id })} />}
                {isFullAccessRole(role) && <ActionIcone icone={Trash2} tone="supprimer" title="Supprimer" onClick={() => { if (confirm(`Supprimer ${r.nom} ?`)) removeItem(COLLECTION_CLIENTS, r.id) }} />}
              </div>
            ) }
          ]}
          rows={liste}
          empty="Aucun client pour le moment. Ajoutez-en un ou importez une liste CSV." emptyIcon={Users}
        />
      </Card>

      <ClientDetailModal client={detail} onClose={() => setDetail(null)} peutEcrire={peutEcrire} />

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Modifier le client' : 'Nouveau client'} size="lg"
        {...glassModalProps(COULEUR_COM)}
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Annuler</Button><Button onClick={save} loading={saving}>Enregistrer</Button></>}>
        {modal && (
          <div className="grid gap-x-4 sm:grid-cols-2">
            <FormGroup label="Nom" required><Input value={modal.data.nom} onChange={(e) => champ('nom', e.target.value)} /></FormGroup>
            <FormGroup label="Prénom"><Input value={modal.data.prenom} onChange={(e) => champ('prenom', e.target.value)} /></FormGroup>
            <FormGroup label="Téléphone"><Input value={modal.data.telephone} onChange={(e) => champ('telephone', e.target.value)} /></FormGroup>
            <FormGroup label="E-mail"><Input type="email" value={modal.data.email} onChange={(e) => champ('email', e.target.value)} /></FormGroup>
            <FormGroup label="Entreprise"><Input value={modal.data.entreprise} onChange={(e) => champ('entreprise', e.target.value)} /></FormGroup>
            <FormGroup label="Adresse"><Input value={modal.data.adresse} onChange={(e) => champ('adresse', e.target.value)} /></FormGroup>
            <FormGroup label="Secteur">
              <Select value={modal.data.secteur} onChange={(e) => champ('secteur', e.target.value)}>
                <option value="">À préciser</option>
                {SECTEURS_COM.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </FormGroup>
            <FormGroup label="Catégorie">
              <Select value={modal.data.categorie} onChange={(e) => champ('categorie', e.target.value)}
                options={CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
            </FormGroup>
            <FormGroup label="Provenance">
              <Select value={modal.data.source} onChange={(e) => champ('source', e.target.value)}>
                <option value="">À préciser</option>
                {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </FormGroup>
            <FormGroup label="Observations" className="sm:col-span-2">
              <Input value={modal.data.observations} onChange={(e) => champ('observations', e.target.value)} placeholder="Notes libres…" />
            </FormGroup>
          </div>
        )}
      </Modal>
    </div>
  )
}
