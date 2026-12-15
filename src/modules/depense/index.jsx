// Module Dépenses — routes internes.
import { Routes, Route, Navigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import Dashboard from './Dashboard'
import Depenses from './Depenses'
import RecettesDepenses from './RecettesDepenses'
import SuiviJournalier from '../comptabilite/SuiviJournalier'
import { COULEUR_MODULE } from '../../utils/color'
import SommesRecues from './SommesRecues'
import Analyses from './Analyses'
import Flux from './Flux'
import Journal from './Journal'
import Params from './Params'
import Partenaires from '../../shared/partenaires/Partenaires'
import { useAuth } from '../../hooks/useAuth'
import { isFullAccessRole, canViewFinance, canViewAnalysesDepense, depenseRoleEffectif, peutVoirVoletsAdmin } from '../../core/roles'

function AccesRefuseAdmin() {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
      <Lock className="mx-auto mb-3 text-amber-600" size={32} />
      <p className="font-bold text-amber-900">Accès réservé à l'administration</p>
      <p className="mt-1 text-sm text-amber-700">Ce volet n'est accessible qu'aux membres de l'administration.</p>
    </div>
  )
}

function AccesRefuse() {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
      <Lock className="mx-auto mb-3 text-amber-600" size={32} />
      <p className="font-bold text-amber-900">Accès réservé à la hiérarchie</p>
      <p className="mt-1 text-sm text-amber-700">Ce volet financier n'est pas accessible avec votre profil.</p>
    </div>
  )
}

export default function DepenseModule() {
  // super_admin/admin/directeur sont traités comme un agent DANS CE MODULE
  // uniquement (cf. depenseRoleEffectif) — seuls pau, ge et info gardent l'accès
  // complet à E-DÉPENSES. Le reste des rôles n'est pas affecté par la substitution.
  const { role: roleReel } = useAuth()
  const role = depenseRoleEffectif(roleReel)
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="liste" element={<Depenses />} />
      <Route path="recettes-depenses" element={canViewFinance(role) ? <RecettesDepenses /> : <AccesRefuse />} />
      {/* Sources de revenus : administration + secrétaire (accès explicitement accordé). */}
      <Route path="revenus" element={isFullAccessRole(role) || role === 'secretaire' ? <SuiviJournalier key="revenus" page="recettes" couleur={COULEUR_MODULE.depense} epure /> : <AccesRefuseAdmin />} />
      {/* Ancien écran « Budgets » fusionné dans « Bilan par secteur » — redirige les liens existants. */}
      <Route path="budgets" element={<Navigate to="/depense/recettes-depenses" replace />} />
      {/* Le circuit de validation (PAU, GE, Info, direction) n'existe plus : « Demandes » est remplacé par le suivi des sommes reçues. */}
      <Route path="sommes-recues" element={<SommesRecues />} />
      <Route path="demandes" element={<Navigate to="/depense/sommes-recues" replace />} />
      <Route path="autorisations" element={<Navigate to="/depense/sommes-recues" replace />} />
      {/* Secrétaire explicitement exclue (contrairement à Flux de trésorerie ci-dessous) —
          décision explicite du 09/09/2026 : cf. ANALYSES_DEPENSE_ROLES. */}
      <Route path="analyses" element={canViewAnalysesDepense(role) ? <Analyses /> : <AccesRefuse />} />
      {/* Ancien écran « Rentabilité » fusionné dans « Analyses » — redirige les liens existants. */}
      <Route path="rentabilite" element={<Navigate to="/depense/analyses" replace />} />
      <Route path="flux" element={canViewFinance(role) ? <Flux /> : <AccesRefuse />} />
      {/* « Compte bancaire » retiré d'ici — éclaté par secteur dans MAXI-AGRO,
          MAXI LOGISTIQUE, MAXI-GYM et E-GARDERIE (cf. shared/banque/CompteBancaire.jsx). */}
      <Route path="partenaires" element={<Partenaires module="depense" />} />
      <Route path="journal" element={peutVoirVoletsAdmin(role) ? <Journal /> : <AccesRefuseAdmin />} />
      <Route path="params" element={peutVoirVoletsAdmin(role) ? <Params /> : <AccesRefuseAdmin />} />
    </Routes>
  )
}
