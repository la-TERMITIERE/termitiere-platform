// Paramètres Logistique — export/import JSON + export multi-sections + réinitialisation.
import { useRef, useState } from 'react'
import { FileSpreadsheet, Trash2, AlertTriangle, Download, Upload, Settings } from 'lucide-react'
import { ParamsGrille, ParamsCarte } from '../../shared/ui/ParamsVerre'
import ObjectifParam from '../comptabilite/ObjectifParam'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { useLogistiqueStore } from './store/referentielStore'
import { isFullAccessRole } from '../../core/roles'
import { getAll, setItem, removeItem } from '../../core/db'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { exportRapportExcel } from '../../utils/excelReport'
import { formatDateShort, todayStr } from '../../utils/formatters'
import { useSite, matchSite, siteLabel } from './site/useSite'
import { COULEUR_MODULE } from '../../utils/color'
import { ParamsAvecPromotions } from '../../shared/promotions/PromotionsParams'
import { cleCategorie, cleArticle } from '../../shared/promotions/promotions'

// Collections logistique sauvegardées/restaurées par l'export/import JSON.
const JSON_COLS = ['logistique_inventaires', 'logistique_factures', 'logistique_prestations', 'logistique_demandes', 'logistique_retours', 'logistique_clients']

const EXPORT_OPTIONS = [
  { id: 'inventaires', label: 'Saisies magasin', emoji: '📦' },
  { id: 'factures', label: 'Factures', emoji: '🧾' },
  { id: 'prestations', label: 'Prestations', emoji: '🎪' },
  { id: 'demandes', label: 'Autorisations sortie', emoji: '📤' }
]

const RESET_COLLECTIONS = [
  { id: 'logistique_inventaires', label: 'Saisies magasin' },
  { id: 'logistique_factures', label: 'Factures' },
  { id: 'logistique_prestations', label: 'Prestations' },
  { id: 'logistique_demandes', label: 'Autorisations sortie' },
  { id: 'logistique_retours', label: 'Retours matériel' }
]

function ReglagesParams() {
  const { role } = useAuth()
  const site = useSite()
  const { data: allInventaires } = useCollection('logistique_inventaires')
  const { data: allFactures } = useCollection('logistique_factures')
  const { data: allPrestations } = useCollection('logistique_prestations')
  const { data: allDemandes } = useCollection('logistique_demandes')
  const { data: allRetours } = useCollection('logistique_retours')
  const saveMateriel = useLogistiqueStore((s) => s.saveMateriel)

  // Export / réinitialisation cloisonnés au site courant (Lomé / Kara).
  const inventaires = allInventaires.filter((i) => matchSite(i, site))
  const factures = allFactures.filter((f) => matchSite(f, site))
  const prestations = allPrestations.filter((p) => matchSite(p, site))
  const demandes = allDemandes.filter((d) => matchSite(d, site))
  const retours = allRetours.filter((r) => matchSite(r, site))

  const [exportChoix, setExportChoix] = useState(new Set(['inventaires', 'factures', 'prestations', 'demandes']))
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const fileRef = useRef(null)

  // Sauvegarde JSON complète (toutes les collections logistique + référentiel matériel).
  async function exportJSON() {
    try {
      const dump = { exportedAt: new Date().toISOString(), site }
      // Clients partagés entre sites ; les autres collections sont filtrées sur le site courant.
      for (const c of JSON_COLS) {
        const rows = await getAll(c)
        dump[c] = c === 'logistique_clients' ? rows : rows.filter((r) => matchSite(r, site))
      }
      dump.materiel = useLogistiqueStore.getState().materiel
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `termitiere-logistique-${site}-backup-${todayStr()}.json`
      a.click()
      toast.success('Sauvegarde JSON générée ✓')
    } catch (e) { toast.error('Erreur export : ' + e.message) }
  }

  // Restauration depuis une sauvegarde JSON (réécrit chaque enregistrement → synchronisé).
  function importJSON(e) {
    if (!isFullAccessRole(role)) return toast.error('Action réservée à l\'administrateur')
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result)
        let n = 0
        for (const c of JSON_COLS) {
          for (const row of data[c] || []) {
            if (row && row.id) { await setItem(c, row.id, row); n++ }
          }
        }
        for (const m of data.materiel || []) { if (m && m.id) { await saveMateriel(m); n++ } }
        if (n === 0) return toast.error('Aucune donnée logistique reconnue dans ce fichier')
        await audit('logistique', 'IMPORT', `Import JSON : ${n} enregistrement(s) restauré(s)`)
        toast.success(`Import réussi ✓ : ${n} enregistrement(s) restauré(s)`)
      } catch (err) { toast.error('Fichier invalide') }
      finally { if (fileRef.current) fileRef.current.value = '' }
    }
    reader.readAsText(file)
  }

  const toggleExport = (id) => setExportChoix((prev) => {
    const n = new Set(prev)
    n.has(id) ? n.delete(id) : n.add(id)
    return n
  })

  async function exportXLSX() {
    setExporting(true)
    try {
      const sections = []
      if (exportChoix.has('inventaires')) {
        sections.push({
          id: 'inventaires', name: 'Saisies magasin',
          title: 'Saisies magasin : Logistique',
          subtitle: `Exporté le ${formatDateShort(todayStr())} · ${inventaires.length} saisie(s)`,
          columns: [
            { key: 'date', label: 'Date', width: 14 },
            { key: 'agentNom', label: 'Agent', width: 22 },
            { key: 'savedAt', label: 'Enregistré à', width: 20 }
          ],
          rows: inventaires.map((i) => ({ date: i.date, agentNom: i.agentNom || '—', savedAt: i.savedAt ? new Date(i.savedAt).toLocaleString('fr-FR') : '—' }))
        })
      }
      if (exportChoix.has('factures')) {
        sections.push({
          id: 'factures', name: 'Factures',
          title: 'Factures : Logistique',
          subtitle: `${factures.length} facture(s)`,
          columns: [
            { key: 'num', label: 'N° Facture', width: 16 },
            { key: 'date', label: 'Date', width: 14 },
            { key: 'clientNom', label: 'Client', width: 28 },
            { key: 'totalTTC', label: 'Montant TTC (FCFA)', width: 22 },
            { key: 'statut', label: 'Statut', width: 14 }
          ],
          rows: factures.map((f) => ({ num: f.num, date: f.date, clientNom: f.clientNom || '—', totalTTC: f.totalTTC || 0, statut: f.statut || '—' }))
        })
      }
      if (exportChoix.has('prestations')) {
        sections.push({
          id: 'prestations', name: 'Prestations',
          title: 'Prestations : Logistique',
          subtitle: `${prestations.length} prestation(s)`,
          columns: [
            { key: 'num', label: 'N°', width: 14 },
            { key: 'date', label: 'Date', width: 14 },
            { key: 'clientNom', label: 'Client', width: 28 },
            { key: 'total', label: 'Montant (FCFA)', width: 20 },
            { key: 'statut', label: 'Statut', width: 16 }
          ],
          rows: prestations.map((p) => ({ num: p.num, date: p.date, clientNom: p.clientNom || '—', total: p.total || 0, statut: p.statut || '—' }))
        })
      }
      if (exportChoix.has('demandes')) {
        sections.push({
          id: 'demandes', name: 'Autorisations',
          title: 'Autorisations de sortie : Logistique',
          subtitle: `${demandes.length} demande(s)`,
          columns: [
            { key: 'num', label: 'N°', width: 14 },
            { key: 'date', label: 'Date', width: 14 },
            { key: 'materielNom', label: 'Matériel', width: 28 },
            { key: 'qte', label: 'Qté', width: 10 },
            { key: 'agentNom', label: 'Agent', width: 22 },
            { key: 'statut', label: 'Statut', width: 14 }
          ],
          rows: demandes.map((d) => ({ num: d.num || '—', date: d.date, materielNom: d.materielNom || '—', qte: d.qte || '—', agentNom: d.agentNom || '—', statut: d.statut || '—' }))
        })
      }
      if (sections.length === 0) return toast.warning('Sélectionnez au moins une section')
      await exportRapportExcel({ filename: `export-logistique-${todayStr()}.xlsx`, sections })
      setExportOpen(false)
    } finally {
      setExporting(false)
    }
  }

  async function resetDonnees() {
    if (!isFullAccessRole(role)) return toast.error('Action réservée au super administrateur / direction')
    setResetting(true)
    try {
      for (const col of RESET_COLLECTIONS) {
        const data = col.id === 'logistique_inventaires' ? inventaires
          : col.id === 'logistique_factures' ? factures
          : col.id === 'logistique_prestations' ? prestations
          : col.id === 'logistique_retours' ? retours
          : demandes
        for (const item of data) await removeItem(col.id, item.id)
      }
      await audit('logistique', 'RESET', `Réinitialisation des données logistique : ${siteLabel(site)}`)
      toast.success(`Données logistique (${siteLabel(site)}) réinitialisées ✓`)
      setResetOpen(false)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setResetting(false)
    }
  }

  const isAdmin = isFullAccessRole(role)

  return (
    <div className="space-y-4">
      <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl p-4 text-white shadow-[0_14px_24px_-12px_rgba(0,0,0,0.45)]"
        style={{ background: 'linear-gradient(135deg, rgba(188,60,49,0.9) 0%, rgba(26,26,26,0.85) 100%)' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: COULEUR_MODULE.logistique, boxShadow: '0 0 0 3px #ffffff, 0 0 12px 4px #ffffff55', flexShrink: 0
        }}>
          <Settings size={28} color="white" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">Paramètres</h2>
          <p className="text-sm text-white/80">Sauvegarde, export et réinitialisation : MAXI LOGISTIQUE</p>
        </div>
      </div>
      <ParamsGrille>
      <ObjectifParam poleId={`log_${site}`} couleur={COULEUR_MODULE.logistique} moduleId="logistique" large={false} />

      <ParamsCarte icone={Download} couleur="#0284c7" titre="Sauvegarde / Restauration (JSON)">
        <p className="mb-3 text-sm text-gray-500">
          Téléchargez une sauvegarde complète des données logistique (saisies, factures, prestations,
          autorisations, retours, clients + référentiel matériel){isAdmin ? ', ou restaurez une sauvegarde en cas de perte' : ''}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportJSON}><Download size={16} /> Sauvegarde JSON</Button>
          {isAdmin && (
            <>
              <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importer une sauvegarde</Button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={importJSON} />
            </>
          )}
        </div>
        {!isAdmin && <p className="mt-2 text-xs text-gray-400">L'import est réservé à l'administrateur.</p>}
      </ParamsCarte>

      <ParamsCarte icone={FileSpreadsheet} couleur="#16a34a" titre="Export des données" large>
        <p className="mb-3 text-sm text-gray-500">Sélectionnez les sections à inclure dans l'export Excel.</p>
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EXPORT_OPTIONS.map((opt) => (
            <label key={opt.id} className="flex cursor-pointer items-center gap-2 rounded-2xl border border-white/80 bg-white/60 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:bg-white/85 hover:shadow-md">
              <input type="checkbox" checked={exportChoix.has(opt.id)} onChange={() => toggleExport(opt.id)} className="rounded" />
              <span className="text-sm">{opt.emoji} {opt.label}</span>
            </label>
          ))}
        </div>
        <Button onClick={() => setExportOpen(true)} disabled={exportChoix.size === 0}>
          <FileSpreadsheet size={16} /> Exporter en Excel
        </Button>
      </ParamsCarte>

      {isAdmin && (
        <ParamsCarte icone={AlertTriangle} danger large titre={`Réinitialisation des données : ${siteLabel(site)}`}>
          <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold text-red-900">Zone dangereuse : réservée au super administrateur / direction</p>
              <p className="mt-1 text-sm text-red-700">
                Cette action supprime définitivement les saisies magasin, factures, prestations, autorisations de sortie
                et retours du site <strong>{siteLabel(site)}</strong> uniquement. L'autre site, les paramètres et le
                référentiel matériel sont conservés.
              </p>
              <Button variant="danger" size="sm" className="mt-3" onClick={() => setResetOpen(true)}>
                <Trash2 size={15} /> Réinitialiser les données
              </Button>
            </div>
          </div>
        </ParamsCarte>
      )}
      </ParamsGrille>

      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Confirmer l'export"
        footer={<><Button variant="ghost" onClick={() => setExportOpen(false)}>Annuler</Button><Button onClick={exportXLSX} loading={exporting}><FileSpreadsheet size={16} /> Exporter</Button></>}>
        <p className="text-sm text-gray-600">Sections sélectionnées : <strong>{[...exportChoix].map((id) => EXPORT_OPTIONS.find((o) => o.id === id)?.label).filter(Boolean).join(', ')}</strong></p>
      </Modal>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Confirmer la réinitialisation"
        footer={<><Button variant="ghost" onClick={() => setResetOpen(false)}>Annuler</Button><Button variant="danger" onClick={resetDonnees} loading={resetting}><Trash2 size={15} /> Confirmer la réinitialisation</Button></>}>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-red-700">Les données suivantes seront supprimées :</p>
          <ul className="ml-4 list-disc space-y-1 text-gray-700">
            {RESET_COLLECTIONS.map((c) => <li key={c.id}>{c.label}</li>)}
          </ul>
          <p className="mt-3 text-gray-500">Cette action est irréversible.</p>
        </div>
      </Modal>
    </div>
  )
}

// Paramètres : l'écran de réglages d'origine, plus l'onglet Promotions (réservé à l'administration).
export default function Params() {
  const materiel = useLogistiqueStore((s) => s.materiel)
  const cibles = [
    { groupe: 'Catégories de matériel', options: [...new Set(materiel.map((m) => m.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')).map((c) => ({ cle: cleCategorie(c), label: c })) },
    { groupe: 'Matériel', options: [...materiel].sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr')).map((m) => ({ cle: cleArticle(m.id), label: m.nom })) }
  ].filter((g) => g.options.length)
  return <ParamsAvecPromotions secteur="logistique" couleur={COULEUR_MODULE.logistique} cibles={cibles}><ReglagesParams /></ParamsAvecPromotions>
}
