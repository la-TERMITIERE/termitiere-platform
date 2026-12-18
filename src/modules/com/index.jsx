// Module MAXI COM : routes internes (Phase 1 : tableau de bord + CRM clients).
import { Routes, Route } from 'react-router-dom'
import { Lock } from 'lucide-react'
import Dashboard from './Dashboard'
import Clients from './Clients'
import Annonces from './Annonces'
import Demandes from './Demandes'
import Rapports from './Rapports'
import Analytics from './Analytics'
import Reseaux from './Reseaux'
import Parametres from './Parametres'
import { useAuth } from '../../hooks/useAuth'
import { peutVoirVoletsAdmin } from '../../core/roles'

function AccesRefuseAdmin() {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
      <Lock className="mx-auto mb-3 text-amber-600" size={32} />
      <p className="font-bold text-amber-900">Accès réservé à l'administration</p>
      <p className="mt-1 text-sm text-amber-700">Ce volet n'est accessible qu'aux membres de l'administration.</p>
    </div>
  )
}

export default function ComModule() {
  const role = useAuth((s) => s.role)
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="clients" element={<Clients />} />
      <Route path="annonces" element={<Annonces />} />
      <Route path="demandes" element={<Demandes />} />
      <Route path="analytics" element={<Analytics />} />
      <Route path="reseaux" element={<Reseaux />} />
      <Route path="rapports" element={<Rapports />} />
      <Route path="parametres" element={peutVoirVoletsAdmin(role) ? <Parametres /> : <AccesRefuseAdmin />} />
    </Routes>
  )
}
