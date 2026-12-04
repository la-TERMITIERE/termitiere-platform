// Toutes les dépenses des projets : saisies dans E-G.Pro + besoins décaissés par E-DÉPENSES (refus exclus).
// À utiliser partout où un TOTAL est affiché, pour que tous les écrans donnent le même chiffre.
import { useMemo } from 'react'
import { useCollection } from '../../hooks/useFirestore'
import { toutesDepensesProjet } from './logic'

export default function useDepensesProjet() {
  const { data: directes } = useCollection('projet_depenses')
  const { data: depenseDepenses } = useCollection('depense_depenses')
  return useMemo(() => toutesDepensesProjet(directes, depenseDepenses), [directes, depenseDepenses])
}
