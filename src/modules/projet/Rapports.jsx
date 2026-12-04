import '../../utils/chartSetup'
import { useMemo, useState } from 'react'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import { BarChart3, TrendingUp, Wallet, CheckSquare, Clock, FileDown, Table2 } from 'lucide-react'

const Titre = ({ label, formule, description }) => (
  <div>
    <span className="font-bold">{label}</span>
    {description && <p className="mt-0.5 text-[11px] font-normal text-gray-500">{description}</p>}
    {formule && (
      <details className="mt-0.5 text-[11px] font-normal text-gray-400">
        <summary className="cursor-pointer select-none">Comment c’est calculé</summary>
        {formule}
      </details>
    )}
  </div>
)
import Card from '../../shared/ui/Card'
import BandeauVolet, { OngletsBande, BoutonBande } from '../../shared/ui/BandeauVolet'
import Badge from '../../shared/ui/Badge'
import { useCollection } from '../../hooks/useFirestore'
import { formatMoney, formatNumber } from '../../utils/formatters'
import { avancementProjet, tachesEnRetard, projetsVisibles, scopeParProjets, echeanceDepassee } from './logic'
import { STATUTS_PROJET, PRIORITES } from './data'
import { startOfMonth, endOfMonth, subMonths, format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useAuthStore } from '../../core/auth'
import useDepensesProjet from './useDepensesProjet'
import BoutonTerminer from './BoutonTerminer'
import CartesSecteur, { EnTeteChoix, grouperParSecteur, idSecteur, avecTous, carteTous, TOUS } from './CartesSecteur'

const TEAL   = '#0d9488'
const TEAL2  = '#0f766e'
const AMBER  = '#f59e0b'
const RED    = '#ef4444'
const GREEN  = '#16a34a'
const GRAY   = '#94a3b8'

// ─── Options Chart.js communes ─────────────────────────────────────────────

const baseOpts = (title) => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' },
    title: { display: !!title, text: title, font: { size: 13, weight: '600' }, color: '#374151' }
  }
})

const barOpts = (title, stacked = false) => ({
  ...baseOpts(title),
  scales: {
    x: { stacked, grid: { display: false } },
    y: { stacked, beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } }
  }
})

// ───────────────────────────────────────────────────────────────────────────

async function exporterExcel(projets, taches, depenses) {
  const XLSX = await import('xlsx')
  const { formatDateShort } = await import('../../utils/formatters')
  const { avancementProjet } = await import('./logic')
  const { STATUTS_PROJET, PRIORITES, STATUTS_TACHE } = await import('./data')

  const wb = XLSX.utils.book_new()

  // Feuille 1 — Projets
  const lignesProjets = projets.map((p) => {
    const tp = taches.filter((t) => t.projetId === p.id)
    return {
      'Numéro':        p.num || '',
      'Nom':           p.nom || '',
      'Statut':        STATUTS_PROJET[p.statut]?.label || p.statut || '',
      'Priorité':      PRIORITES[p.priorite]?.label || p.priorite || '',
      'Responsable':   p.responsable || '',
      'Date début':    p.dateDebut ? formatDateShort(p.dateDebut) : '',
      'Date fin':      p.dureeIndeterminee ? 'Durée indéterminée' : (p.dateFin ? formatDateShort(p.dateFin) : ''),
      'Budget (FCFA)': Number(p.budget)   || 0,
      'Dépenses (FCFA)': Number(p.depenses) || 0,
      'Écart (FCFA)':  (Number(p.budget) || 0) - (Number(p.depenses) || 0),
      'Avancement (%)': avancementProjet(tp, p),
      'Nb tâches':     tp.length,
      'Tâches terminées': tp.filter((t) => t.statut === 'terminee').length,
    }
  })
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignesProjets), 'Projets')

  // Feuille 2 — Tâches
  const lignesTaches = taches.map((t) => {
    const p = projets.find((x) => x.id === t.projetId)
    return {
      'Projet':      p?.nom || t.projetId || '',
      'Titre':       t.titre || '',
      'Statut':      STATUTS_TACHE[t.statut]?.label || t.statut || '',
      'Priorité':    PRIORITES[t.priorite]?.label || t.priorite || '',
      'Assigné à':   t.assignee || '',
      'Échéance':    t.echeance ? formatDateShort(t.echeance) : '',
      'En retard':   t.statut !== 'terminee' && echeanceDepassee(t.echeance) ? 'Oui' : 'Non',
      'Note':        t.note || '',
    }
  })
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignesTaches), 'Tâches')

  // Feuille 3 — Dépenses
  const lignesDepenses = depenses.map((d) => {
    const p = projets.find((x) => x.id === d.projetId)
    return {
      'Projet':      p?.nom || d.projetId || '',
      'Date':        d.date ? formatDateShort(d.date) : '',
      'Catégorie':   d.categorie || '',
      'Description': d.description || '',
      'Fournisseur': d.fournisseur || '',
      'Montant (FCFA)': Number(d.montant) || 0,
    }
  })
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lignesDepenses), 'Dépenses')

  XLSX.writeFile(wb, `rapport_projet_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

async function telechargerPDF(projets, taches, depenses, commentaires) {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const { formatMoney: fmtM, formatNumber: fmtN, formatDateShort: fmtD } = await import('../../utils/formatters')
  const { avancementProjet: avPct, tachesEnRetard: tRetard, projetEnRetard: pRetard } = await import('./logic')
  const { STATUTS_PROJET: SP, PRIORITES: PR, STATUTS_TACHE: ST } = await import('./data')

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const TEAL_C = [13, 148, 136], GRAY_C = [100, 116, 139], W = 210, M = 14
  let y = M

  doc.setFillColor(...TEAL_C)
  doc.rect(0, 0, W, 28, 'F')
  doc.setTextColor(255,255,255); doc.setFontSize(16); doc.setFont('helvetica','bold')
  doc.text('RAPPORT GLOBAL : E-G.Pro', M, 12)
  doc.setFontSize(9); doc.setFont('helvetica','normal')
  doc.text(`Généré le ${new Date().toLocaleDateString('fr-FR')}`, M, 20)
  y = 36

  projets.filter((p) => p.statut !== 'annule').forEach((projet, pi) => {
    if (pi > 0) { doc.addPage(); y = M }
    const tp = taches.filter((t) => t.projetId === projet.id)
    const dp = depenses.filter((d) => d.projetId === projet.id)
    const cp = commentaires.filter((c) => c.projetId === projet.id)
    const av = avPct(tp)
    const budget = Number(projet.budget) || 0
    const totalDep = dp.reduce((s,d) => s+(Number(d.montant)||0), 0)

    doc.setFillColor(...TEAL_C)
    doc.roundedRect(M, y, W-M*2, 14, 2, 2, 'F')
    doc.setTextColor(255,255,255); doc.setFontSize(12); doc.setFont('helvetica','bold')
    doc.text(projet.nom || 'Sans nom', M+3, y+9)
    y += 18

    doc.setFontSize(8); doc.setFont('helvetica','normal'); doc.setTextColor(...GRAY_C)
    const finTexte = projet.dureeIndeterminee ? 'Durée indéterminée' : fmtD(projet.dateFin)
    doc.text(`Statut : ${SP[projet.statut]?.label||projet.statut||'Non renseigné'}  |  Responsable : ${projet.responsable||'Non renseigné'}  |  Fin : ${finTexte}${pRetard(projet)?' ⚠ EN RETARD':''}`, M, y)
    y += 5

    // Barre
    const barW = W-M*2
    doc.setFillColor(226,232,240); doc.roundedRect(M, y, barW, 4, 1, 1, 'F')
    doc.setFillColor(...TEAL_C); doc.roundedRect(M, y, barW*(av/100), 4, 1, 1, 'F')
    doc.setTextColor(...TEAL_C); doc.text(`${av}%`, M+barW+2, y+3.5)
    y += 9

    if (tp.length) {
      autoTable(doc, {
        startY: y,
        head: [['Tâche','Assignée','Statut','Échéance']],
        body: tp.map((t) => [t.titre||'Non renseigné', t.assignee||'Non renseigné', ST[t.statut]?.label||t.statut||'Non renseigné', fmtD(t.echeance)]),
        styles:{ fontSize:7, cellPadding:1.5 },
        headStyles:{ fillColor:TEAL_C, textColor:255, fontSize:7 },
        margin:{ left:M, right:M }
      })
      y = doc.lastAutoTable.finalY + 4
    }

    if (dp.length) {
      if (y>240){doc.addPage();y=M}
      autoTable(doc, {
        startY: y,
        head: [['Date','Catégorie','Description','Montant (FCFA)']],
        body: [...dp.map((d) => [fmtD(d.date), d.categorie||'Non renseigné', d.description||'Non renseigné', fmtN(d.montant||0)]),
               ['','','TOTAL', fmtN(totalDep)]],
        styles:{ fontSize:7, cellPadding:1.5 },
        headStyles:{ fillColor:TEAL_C, textColor:255, fontSize:7 },
        margin:{ left:M, right:M }
      })
      y = doc.lastAutoTable.finalY + 4
      if (budget>0) {
        doc.setFontSize(7); doc.setTextColor(...GRAY_C)
        doc.text(`Budget : ${fmtM(budget)}  |  Dépenses : ${fmtM(totalDep)}  |  Consommé : ${Math.round((totalDep/budget)*100)}%`, M, y)
        y += 5
      }
    }
  })

  const pages = doc.getNumberOfPages()
  for (let i=1;i<=pages;i++) {
    doc.setPage(i); doc.setFontSize(7); doc.setTextColor(...GRAY_C)
    doc.text(`Page ${i}/${pages}`, W/2, 290, {align:'center'})
  }
  doc.save(`rapport_global_${new Date().toISOString().slice(0,10)}.pdf`)
}

export default function Rapports() {
  const { data: projetsTous }      = useCollection('projets')
  const { data: tachesTous }       = useCollection('projet_taches')
  const depensesTous = useDepensesProjet()
  const { data: commentairesTous } = useCollection('projet_commentaires')
  const { user, role } = useAuthStore()

  // Cloisonnement : un chef de projet ne voit les rapports que de ses projets.
  // `depenses` est recalculé ici : le champ enregistré sur le projet ne comptait pas les besoins.
  const tousProjets  = useMemo(() => {
    const totaux = {}
    depensesTous.forEach((d) => { if (d.projetId) totaux[d.projetId] = (totaux[d.projetId] || 0) + (Number(d.montant) || 0) })
    return projetsVisibles(projetsTous, user, role).map((p) => ({ ...p, depenses: totaux[p.id] || 0 }))
  }, [projetsTous, depensesTous, user, role])
  // Secteur choisi par carte : tout le rapport (et les exports) porte alors sur lui seul.
  const [secteur, setSecteur] = useState('') // '' : les cartes ; sinon un secteur ou « tous »
  const projets      = useMemo(
    () => (secteur && secteur !== TOUS ? tousProjets.filter((p) => idSecteur(p) === secteur) : tousProjets),
    [tousProjets, secteur]
  )
  const taches       = useMemo(() => scopeParProjets(tachesTous, projets), [tachesTous, projets])
  const depenses     = useMemo(() => scopeParProjets(depensesTous, projets), [depensesTous, projets])
  const commentaires = useMemo(() => scopeParProjets(commentairesTous, projets), [commentairesTous, projets])

  const [periode, setPeriode]      = useState('6')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [xlsLoading, setXlsLoading] = useState(false)

  const handlePDF = async () => {
    setPdfLoading(true)
    try { await telechargerPDF(projets, taches, depenses, commentaires) }
    catch(e) { console.error(e); alert('Erreur lors de la génération du PDF.') }
    finally { setPdfLoading(false) }
  }

  const handleExcel = async () => {
    setXlsLoading(true)
    try { await exporterExcel(projets, taches, depenses) }
    catch(e) { console.error(e); alert('Erreur lors de l\'export Excel.') }
    finally { setXlsLoading(false) }
  }

  // ── KPIs globaux ──────────────────────────────────────────────────────────

  const kpis = useMemo(() => {
    const actifs    = projets.filter((p) => p.statut === 'en_cours')
    const termines  = projets.filter((p) => p.statut === 'termine')
    const budgetTotal    = projets.reduce((s, p) => s + (Number(p.budget) || 0), 0)
    const tachesTerminees = taches.filter((t) => t.statut === 'terminee').length
    const tauxGlobal = taches.length ? Math.round((tachesTerminees / taches.length) * 100) : 0
    const enRetard   = tachesEnRetard(taches).length
    return { actifs: actifs.length, termines: termines.length, budgetTotal, tauxGlobal, enRetard }
  }, [projets, taches])

  // ── Avancement par projet (barre horizontale) ─────────────────────────────

  const avancementData = useMemo(() => {
    const ps = projets.filter((p) => p.statut !== 'annule').slice(0, 10)
    return {
      labels: ps.map((p) => p.nom.length > 22 ? p.nom.slice(0, 22) + '…' : p.nom),
      datasets: [{
        label: 'Avancement (%)',
        data: ps.map((p) => avancementProjet(taches.filter((t) => t.projetId === p.id), p)),
        backgroundColor: ps.map((p) => {
          const pct = avancementProjet(taches.filter((t) => t.projetId === p.id), p)
          return pct >= 100 ? GREEN : pct >= 50 ? TEAL : AMBER
        }),
        borderRadius: 6,
        borderSkipped: false
      }]
    }
  }, [projets, taches])

  // ── Répartition statuts (donut) ───────────────────────────────────────────

  const statutData = useMemo(() => {
    const counts = {}
    projets.forEach((p) => { counts[p.statut] = (counts[p.statut] || 0) + 1 })
    const entries = Object.entries(counts)
    const COULEURS = { planification: GRAY, en_cours: TEAL, en_pause: AMBER, termine: GREEN, annule: RED }
    return {
      labels: entries.map(([k]) => STATUTS_PROJET[k]?.label || k),
      datasets: [{ data: entries.map(([, v]) => v), backgroundColor: entries.map(([k]) => COULEURS[k] || GRAY), borderWidth: 2, borderColor: '#fff' }]
    }
  }, [projets])

  // ── Tâches par priorité (donut) ───────────────────────────────────────────

  const prioriteData = useMemo(() => {
    const counts = {}
    taches.forEach((t) => { counts[t.priorite] = (counts[t.priorite] || 0) + 1 })
    const COULEURS = { basse: GRAY, normale: TEAL, haute: AMBER, urgente: RED }
    const entries = Object.entries(counts)
    return {
      labels: entries.map(([k]) => PRIORITES[k]?.label || k),
      datasets: [{ data: entries.map(([, v]) => v), backgroundColor: entries.map(([k]) => COULEURS[k] || GRAY), borderWidth: 2, borderColor: '#fff' }]
    }
  }, [taches])

  // ── Activité mensuelle : projets créés + terminés ─────────────────────────

  const n = parseInt(periode, 10)
  const moisLabels = useMemo(() => {
    return Array.from({ length: n }, (_, i) => {
      const m = subMonths(new Date(), n - 1 - i)
      return format(m, 'MMM yy', { locale: fr })
    })
  }, [n])

  const activiteData = useMemo(() => {
    const crees    = Array(n).fill(0)
    const termines = Array(n).fill(0)
    projets.forEach((p) => {
      for (let i = 0; i < n; i++) {
        const m = subMonths(new Date(), n - 1 - i)
        const s = startOfMonth(m).getTime()
        const e = endOfMonth(m).getTime()
        if (p.createdAt >= s && p.createdAt <= e) crees[i]++
        if (p.statut === 'termine' && p.updatedAt >= s && p.updatedAt <= e) termines[i]++
      }
    })
    return {
      labels: moisLabels,
      datasets: [
        { label: 'Projets créés',    data: crees,    backgroundColor: TEAL + 'bb',  borderColor: TEAL,  borderWidth: 2, borderRadius: 4 },
        { label: 'Projets terminés', data: termines, backgroundColor: GREEN + 'bb', borderColor: GREEN, borderWidth: 2, borderRadius: 4 }
      ]
    }
  }, [projets, n, moisLabels])

  // ── Suivi budget : prévu vs réel par projet ───────────────────────────────

  const budgetData = useMemo(() => {
    const ps = projets.filter((p) => p.budget && p.budget > 0).slice(0, 8)
    return {
      labels: ps.map((p) => p.nom.length > 18 ? p.nom.slice(0, 18) + '…' : p.nom),
      datasets: [
        {
          label: 'Budget prévu (FCFA)',
          data: ps.map((p) => Number(p.budget) || 0),
          backgroundColor: TEAL + 'cc',
          borderColor: TEAL,
          borderWidth: 1,
          borderRadius: 4
        },
        {
          label: 'Dépenses réelles (FCFA)',
          data: ps.map((p) => Number(p.depenses) || 0),
          backgroundColor: AMBER + 'cc',
          borderColor: AMBER,
          borderWidth: 1,
          borderRadius: 4
        }
      ]
    }
  }, [projets])

  // ── Productivité tâches : terminées par mois ──────────────────────────────

  const productiviteData = useMemo(() => {
    const terminées  = Array(n).fill(0)
    const creees     = Array(n).fill(0)
    taches.forEach((t) => {
      for (let i = 0; i < n; i++) {
        const m = subMonths(new Date(), n - 1 - i)
        const s = startOfMonth(m).getTime()
        const e = endOfMonth(m).getTime()
        if (t.createdAt >= s && t.createdAt <= e) creees[i]++
        if (t.statut === 'terminee' && t.updatedAt >= s && t.updatedAt <= e) terminées[i]++
      }
    })
    return {
      labels: moisLabels,
      datasets: [
        { label: 'Tâches créées',    data: creees,    borderColor: GRAY,  backgroundColor: GRAY + '22',  fill: true,  tension: 0.4, pointRadius: 4 },
        { label: 'Tâches terminées', data: terminées, borderColor: TEAL,  backgroundColor: TEAL + '22',  fill: true,  tension: 0.4, pointRadius: 4 },
      ]
    }
  }, [taches, n, moisLabels])

  // ── Tableau récapitulatif budget ──────────────────────────────────────────

  const budgetTableau = useMemo(() =>
    projets
      .filter((p) => p.budget)
      .sort((a, b) => (b.budget || 0) - (a.budget || 0))
      .map((p) => {
        const budget   = Number(p.budget) || 0
        const depenses = Number(p.depenses) || 0
        const ecart    = budget - depenses
        const taux     = budget > 0 ? Math.round((depenses / budget) * 100) : 0
        return { ...p, budget, depenses, ecart, taux }
      }),
  [projets])

  const lineOpts = (title) => ({
    ...baseOpts(title),
    scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' } } }
  })

  const carte = (c, liste) => {
    const finis = liste.filter((p) => p.statut === 'termine').length
    return { ...c, nb: liste.length, sous: liste.length > 1 ? 'projets' : 'projet', alerte: '', finis }
  }
  const secteurs = grouperParSecteur(tousProjets)
  const cartes = [
    ...secteurs.map((c) => carte(c, c.projets)),
    ...(avecTous(secteurs, tousProjets) ? [carte(carteTous, tousProjets)] : [])
  ]
  const carteChoisie = secteur === TOUS ? carteTous : secteurs.find((c) => c.id === secteur)

  const tuiles = [
    { label: 'Projets actifs',    valeur: kpis.actifs,           icone: TrendingUp,  color: TEAL },
    { label: 'Terminés',          valeur: kpis.termines,         icone: CheckSquare, color: GREEN },
    { label: 'Avancement',        valeur: `${kpis.tauxGlobal} %`, icone: BarChart3,   color: TEAL2 },
    { label: 'Tâches en retard',  valeur: kpis.enRetard,         icone: Clock,       color: RED }
  ]

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={TEAL} icone={BarChart3} titre="Rapports"
        sous={`${projets.length} projet${projets.length > 1 ? 's' : ''} · ${kpis.enRetard} tâche${kpis.enRetard > 1 ? 's' : ''} en retard`}
        pied={tousProjets.length > 0 && <>
          <BoutonBande icone={Table2} onClick={handleExcel} disabled={xlsLoading} title="Trois feuilles : Projets, Tâches, Dépenses">
            {xlsLoading ? 'Export…' : 'Export Excel'}
          </BoutonBande>
          <BoutonBande icone={FileDown} plein={false} onClick={handlePDF} disabled={pdfLoading} title="Un rapport par projet : avancement, tâches, dépenses, budget">
            {pdfLoading ? 'Génération…' : 'Télécharger PDF'}
          </BoutonBande>
        </>}>
        {secteur && (
          <OngletsBande valeur={periode} onChange={setPeriode}
            options={['3', '6', '12'].map((v) => ({ id: v, label: `${v} mois` }))} />
        )}
      </BandeauVolet>

      {!secteur ? (
        cartes.length
          ? <CartesSecteur cartes={cartes} onChoisir={setSecteur} />
          : <Card><p className="py-10 text-center text-sm text-gray-400">Aucun projet pour le moment.</p></Card>
      ) : (
      <>
      {carteChoisie && <EnTeteChoix carte={carteChoisie} onRetour={() => setSecteur('')} />}

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tuiles.map((t) => (
          <li key={t.label} className="flex items-center gap-2.5 rounded-2xl border bg-white px-3 py-2 shadow-sm dark:bg-white/5" style={{ borderColor: `${t.color}40` }}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: `${t.color}1f`, color: t.color }}>
              <t.icone size={15} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-base font-extrabold leading-tight" style={{ color: t.color }}>{t.valeur}</span>
              <span className="block truncate text-[11px] text-gray-500">{t.label}</span>
            </span>
          </li>
        ))}
      </ul>

      {kpis.budgetTotal > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-2xl border border-teal-100 bg-teal-50/60 px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5">
          <Wallet size={16} className="text-teal-600" aria-hidden="true" />
          <span className="text-gray-600 dark:text-gray-300">Budget total engagé</span>
          <span className="ml-auto font-extrabold text-teal-700">{formatMoney(kpis.budgetTotal)}</span>
        </p>
      )}

      {/* Ligne 1 : Avancement + Statuts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title={<Titre label="Avancement par projet (%)" formule="Pour chaque projet : Tâches terminées ÷ Total tâches × 100. Vert = 100%, Teal ≥ 50%, Orange < 50%." description="Voir où en est chaque projet : identifier ceux qui avancent bien et ceux qui stagnent." />}>
            {!projets.length ? (
              <p className="py-8 text-center text-sm text-gray-400">Aucun projet</p>
            ) : (
              <div style={{ height: 260 }}>
                <Bar data={avancementData} options={{
                  ...barOpts(),
                  indexAxis: 'y',
                  scales: { x: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { callback: (v) => v + '%' } }, y: { grid: { display: false } } }
                }} />
              </div>
            )}
          </Card>
        </div>
        <Card title={<Titre label="Répartition des statuts" formule="Nombre de projets par statut (Planification, En cours, Terminé, Annulé). Chaque part = Projets du statut ÷ Total projets × 100." description="Voir la distribution globale du portefeuille de projets par statut." />}>
          {!projets.length ? (
            <p className="py-8 text-center text-sm text-gray-400">Aucun projet</p>
          ) : (
            <div style={{ height: 260 }}>
              <Doughnut data={statutData} options={{ ...baseOpts(), cutout: '65%' }} />
            </div>
          )}
        </Card>
      </div>

      {/* Ligne 2 : Activité + Priorités */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title={<Titre label="Activité mensuelle (projets)" formule="Créés : projets dont la date de création est dans le mois. Terminés : projets dont le statut est passé à 'Terminé' dans le mois." description="Voir le rythme de création et de clôture des projets mois par mois." />}>
            <div style={{ height: 220 }}>
              <Bar data={activiteData} options={barOpts()} />
            </div>
          </Card>
        </div>
        <Card title={<Titre label="Tâches par priorité" formule="Nombre de tâches par niveau de priorité (Basse, Normale, Haute, Urgente). Chaque part = Tâches du niveau ÷ Total tâches × 100." description="Voir si la charge de travail est bien répartie ou si trop de tâches urgentes s'accumulent." />}>
          {!taches.length ? (
            <p className="py-8 text-center text-sm text-gray-400">Aucune tâche</p>
          ) : (
            <div style={{ height: 220 }}>
              <Doughnut data={prioriteData} options={{ ...baseOpts(), cutout: '65%' }} />
            </div>
          )}
        </Card>
      </div>

      {/* Ligne 3 : Productivité tâches */}
      <Card title={<Titre label="Productivité : tâches créées vs terminées" formule="Créées : tâches dont la date de création est dans le mois. Terminées : tâches dont le statut est passé à 'Terminée' dans le mois. Un écart croissant indique un retard d'exécution." description="Voir si les équipes terminent les tâches au même rythme qu'elles en reçoivent : un écart qui se creuse est un signal d'alerte." />}>
        <div style={{ height: 220 }}>
          <Line data={productiviteData} options={lineOpts()} />
        </div>
      </Card>

      {/* Ligne 4 : Budget prévu vs réel */}
      {budgetData.labels.length > 0 && (
        <Card title={<Titre label="Suivi budgétaire : prévu vs dépenses réelles" formule="Budget prévu : valeur saisie dans le projet. Dépenses réelles : somme des dépenses enregistrées dans le module Dépenses. Écart = Budget − Dépenses." description="Comparer ce qui était prévu avec ce qui a été réellement dépensé : détecter les projets qui dépassent leur enveloppe." />}>
          <div style={{ height: 260 }}>
            <Bar data={budgetData} options={barOpts()} />
          </div>
          <p className="mt-2 text-center text-[10px] text-gray-400">
            Renseignez le budget prévu de chaque projet pour l'inclure ici : les dépenses réelles se calculent automatiquement à partir des décaissements enregistrés dans l'onglet Dépenses.
          </p>
        </Card>
      )}

      {/* Tableau détail budgets */}
      {budgetTableau.length > 0 && (
        <Card title={<Titre label="Détail budgets par projet" formule="Écart = Budget prévu − Dépenses réelles (vert si positif, rouge si négatif). Consommé = Dépenses ÷ Budget × 100." description="Vue détaillée projet par projet : voir d'un coup d'œil quels projets sont sous contrôle et lesquels ont dépassé." />}>
          <ul className="divide-y divide-gray-100 dark:divide-white/10">
            {budgetTableau.map((p) => {
              const couleur = p.taux > 100 ? RED : p.taux > 80 ? AMBER : TEAL
              return (
                <li key={p.id} className="py-2.5">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm font-bold text-gray-800 dark:text-gray-100">{p.nom}</p>
                    <Badge tone={STATUTS_PROJET[p.statut]?.tone}>{STATUTS_PROJET[p.statut]?.label}</Badge>
                    <BoutonTerminer projet={p} className="pj-ico--mini" />
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-gray-100 dark:bg-white/10">
                      <div className="h-1.5 rounded-full" style={{ width: `${Math.min(p.taux, 100)}%`, background: couleur }} />
                    </div>
                    <span className="text-xs font-bold" style={{ color: couleur }}>{p.taux} %</span>
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-gray-500">
                    <span>Budget {formatMoney(p.budget)}</span>
                    <span>Dépensé {formatMoney(p.depenses)}</span>
                    <span className={`font-bold ${p.ecart >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {p.ecart >= 0 ? 'Reste' : 'Dépassé de'} {formatMoney(Math.abs(p.ecart))}
                    </span>
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      </>
      )}
    </div>
  )
}
