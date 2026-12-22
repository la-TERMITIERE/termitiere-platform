// Rapports MAXI COM (Phase 2) : synthèse des données internes, export PDF et Excel.
// Appelé par index.jsx. Lit com_clients, com_demandes, com_annonces (aucune écriture).
import { useMemo, useState } from 'react'
import { BarChart2, FileDown, FileSpreadsheet } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import { useCollection } from '../../hooks/useFirestore'
import { toast } from '../../core/notifications'
import { icone3D } from '../../utils/color'
import { exportRapportExcel } from '../../utils/excelReport'
import { genererRapportMultiPDF } from '../../utils/exportPDF'
import {
  COLLECTION_CLIENTS, COLLECTION_DEMANDES, COLLECTION_ANNONCES, COULEUR_COM,
  SECTEURS_COM, SOURCES, STATUTS_DEMANDE, labelSecteur, labelSource, labelTypeDemande, statutDemande
} from './data'

const PERIODES = [
  { id: 'mois',      label: 'Ce mois' },
  { id: 'trimestre', label: 'Ce trimestre' },
  { id: 'annee',     label: 'Cette année' },
  { id: 'tout',      label: 'Tout' },
  { id: 'perso',     label: 'Période personnalisée' }
]

function bornesPeriode(mode, debut, fin) {
  const maintenant = new Date()
  if (mode === 'tout') return [0, Infinity]
  if (mode === 'perso') {
    const d = debut ? new Date(debut).getTime() : 0
    const f = fin ? new Date(fin + 'T23:59:59').getTime() : Infinity
    return [d, f]
  }
  let d = new Date(maintenant)
  if (mode === 'mois') d = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1)
  else if (mode === 'trimestre') d = new Date(maintenant.getFullYear(), Math.floor(maintenant.getMonth() / 3) * 3, 1)
  else if (mode === 'annee') d = new Date(maintenant.getFullYear(), 0, 1)
  return [d.getTime(), Infinity]
}

export default function Rapports() {
  const { data: clients } = useCollection(COLLECTION_CLIENTS)
  const { data: demandes } = useCollection(COLLECTION_DEMANDES)
  const { data: annonces } = useCollection(COLLECTION_ANNONCES)

  const [periode, setPeriode] = useState('mois')
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [secteur, setSecteur] = useState('')

  const rapport = useMemo(() => {
    const [d, f] = bornesPeriode(periode, debut, fin)
    const dansSecteur = (x) => (secteur ? x.secteur === secteur : true)
    const cl = (clients || []).filter(dansSecteur)
    const clPeriode = cl.filter((c) => (c.dateEnregistrement || 0) >= d && (c.dateEnregistrement || 0) <= f)
    const dm = (demandes || []).filter(dansSecteur).filter((x) => (x.dateReception || 0) >= d && (x.dateReception || 0) <= f)

    const parSecteur = SECTEURS_COM
      .map((s) => ({ label: s.label, n: cl.filter((c) => c.secteur === s.id).length }))
      .filter((l) => l.n > 0)
    const parSource = SOURCES
      .map((s) => ({ label: s.label, n: cl.filter((c) => c.source === s.id).length }))
      .filter((l) => l.n > 0)
    const demandesParStatut = STATUTS_DEMANDE
      .map((s) => ({ label: s.label, n: dm.filter((x) => x.statut === s.id).length }))
      .filter((l) => l.n > 0)
    const annoncesTop = [...(annonces || [])]
      .filter((a) => (secteur ? a.secteur === secteur : true))
      .sort((a, b) => (b.vues || 0) - (a.vues || 0))
      .slice(0, 10)
      .map((a) => ({ titre: a.titre, vues: a.vues || 0 }))

    const traitees = dm.filter((x) => x.statut === 'traitee' || x.statut === 'cloturee').length
    return {
      totalClients: cl.length,
      nouveauxClients: clPeriode.length,
      demandesRecues: dm.length,
      demandesTraitees: traitees,
      parSecteur, parSource, demandesParStatut, annoncesTop
    }
  }, [clients, demandes, annonces, periode, debut, fin, secteur])

  const sousTitre = `${PERIODES.find((p) => p.id === periode)?.label || ''}${secteur ? ' : ' + labelSecteur(secteur) : ' : tous secteurs'}`

  function sectionsExcel() {
    return [
      { name: 'Synthèse', title: 'MAXI COM : synthèse', subtitle: sousTitre,
        columns: [{ key: 'indicateur', label: 'Indicateur', width: 32 }, { key: 'valeur', label: 'Valeur', width: 14, type: 'number' }],
        rows: [
          { indicateur: 'Clients enregistrés (total)', valeur: rapport.totalClients },
          { indicateur: 'Nouveaux clients (période)', valeur: rapport.nouveauxClients },
          { indicateur: 'Demandes reçues (période)', valeur: rapport.demandesRecues },
          { indicateur: 'Demandes traitées (période)', valeur: rapport.demandesTraitees }
        ] },
      { name: 'Clients par secteur', title: 'Clients par secteur', subtitle: sousTitre,
        columns: [{ key: 'label', label: 'Secteur', width: 28 }, { key: 'n', label: 'Clients', width: 12, type: 'number' }], rows: rapport.parSecteur },
      { name: 'Provenance', title: 'Clients par provenance', subtitle: sousTitre,
        columns: [{ key: 'label', label: 'Provenance', width: 28 }, { key: 'n', label: 'Clients', width: 12, type: 'number' }], rows: rapport.parSource },
      { name: 'Demandes', title: 'Demandes par statut', subtitle: sousTitre,
        columns: [{ key: 'label', label: 'Statut', width: 24 }, { key: 'n', label: 'Demandes', width: 12, type: 'number' }], rows: rapport.demandesParStatut },
      { name: 'Annonces', title: 'Annonces les plus consultées', subtitle: sousTitre,
        columns: [{ key: 'titre', label: 'Annonce', width: 40 }, { key: 'vues', label: 'Vues', width: 10, type: 'number' }], rows: rapport.annoncesTop }
    ]
  }

  function exporterExcel() {
    try {
      exportRapportExcel({ filename: `rapport-maxi-com-${new Date().toISOString().slice(0, 10)}.xlsx`, sections: sectionsExcel() })
    } catch (e) { toast.error('Export Excel impossible : ' + e.message) }
  }

  async function exporterPdf() {
    try {
      await genererRapportMultiPDF({
        titre: 'Rapport MAXI COM', module: 'com', fichier: `rapport-maxi-com-${new Date().toISOString().slice(0, 10)}.pdf`,
        sections: [
          { nom: 'Synthèse', sousTitre, colonnes: ['Indicateur', 'Valeur'], lignes: [
            ['Clients enregistrés (total)', String(rapport.totalClients)],
            ['Nouveaux clients (période)', String(rapport.nouveauxClients)],
            ['Demandes reçues (période)', String(rapport.demandesRecues)],
            ['Demandes traitées (période)', String(rapport.demandesTraitees)]
          ] },
          { nom: 'Clients par secteur', colonnes: ['Secteur', 'Clients'], lignes: rapport.parSecteur.map((l) => [l.label, String(l.n)]) },
          { nom: 'Clients par provenance', colonnes: ['Provenance', 'Clients'], lignes: rapport.parSource.map((l) => [l.label, String(l.n)]) },
          { nom: 'Demandes par statut', colonnes: ['Statut', 'Demandes'], lignes: rapport.demandesParStatut.map((l) => [l.label, String(l.n)]) },
          { nom: 'Annonces les plus consultées', colonnes: ['Annonce', 'Vues'], lignes: rapport.annoncesTop.map((l) => [l.titre, String(l.vues)]) }
        ]
      })
    } catch (e) { toast.error('Export PDF impossible : ' + e.message) }
  }

  const Bloc = ({ titre, lignes, colVal = 'Clients' }) => (
    <Card title={titre} className="p-4">
      {lignes.length === 0 ? <p className="py-3 text-center text-sm text-gray-400">Aucune donnée.</p> : (
        <table className="w-full text-sm">
          <tbody>
            {lignes.map((l, i) => (
              <tr key={i} className="border-b border-gray-100 last:border-0">
                <td className="py-1.5 text-gray-700">{l.label || l.titre}</td>
                <td className="py-1.5 text-right font-bold text-gray-800">{l.n ?? l.vues}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <BarChart2 size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Rapports</h2>
            <p className="text-sm text-white/80">{sousTitre}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <FormGroup label="Période" className="mb-0 w-48">
          <Select value={periode} onChange={(e) => setPeriode(e.target.value)} options={PERIODES.map((p) => ({ value: p.id, label: p.label }))} />
        </FormGroup>
        {periode === 'perso' && (
          <>
            <FormGroup label="Du" className="mb-0"><Input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} /></FormGroup>
            <FormGroup label="Au" className="mb-0"><Input type="date" value={fin} onChange={(e) => setFin(e.target.value)} /></FormGroup>
          </>
        )}
        <FormGroup label="Secteur" className="mb-0 w-48">
          <Select value={secteur} onChange={(e) => setSecteur(e.target.value)}>
            <option value="">Tous les secteurs</option>
            {SECTEURS_COM.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </FormGroup>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={exporterPdf}><FileDown size={16} />PDF</Button>
          <Button variant="ghost" onClick={exporterExcel}><FileSpreadsheet size={16} />Excel</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { t: 'Clients (total)', v: rapport.totalClients },
          { t: 'Nouveaux clients', v: rapport.nouveauxClients },
          { t: 'Demandes reçues', v: rapport.demandesRecues },
          { t: 'Demandes traitées', v: rapport.demandesTraitees }
        ].map((k) => (
          <Card key={k.t} className="p-4" style={{ background: `linear-gradient(135deg, ${COULEUR_COM}1f 0%, #ffffffcc 70%)` }}>
            <p className="text-sm text-gray-500">{k.t}</p>
            <p className="mt-1 text-2xl font-extrabold" style={{ color: COULEUR_COM }}>{k.v}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloc titre="Clients par secteur" lignes={rapport.parSecteur} />
        <Bloc titre="Clients par provenance" lignes={rapport.parSource} />
        <Bloc titre="Demandes par statut" lignes={rapport.demandesParStatut} />
        <Bloc titre="Annonces les plus consultées" lignes={rapport.annoncesTop} />
      </div>
    </div>
  )
}
