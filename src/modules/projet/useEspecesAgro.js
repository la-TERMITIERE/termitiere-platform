// Espèces animales du référentiel MAXI-AGRO, en lecture seule (sans démarrer le store d'MAXI-AGRO,
// qui peut amorcer ou migrer le référentiel). Valeurs d'usine tant que la base n'a pas répondu.
import { useMemo } from 'react'
import { useCollection } from '../../hooks/useFirestore'
import { ESPECES } from '../agro/data'

export function useEspecesAgro() {
  const { data } = useCollection('agro_referentiel')
  return useMemo(() => {
    const lues = data.filter((r) => r.type === 'espece' && r.id && r.nom)
    return lues.length ? lues : ESPECES
  }, [data])
}
