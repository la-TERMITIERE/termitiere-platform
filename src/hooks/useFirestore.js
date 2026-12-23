// Hook de souscription temps réel à une collection.
// Se désinscrit automatiquement au démontage (évite les fuites / quotas).
import { useEffect, useState } from 'react'
import { subscribeCollection } from '../core/db'
import { useAuthStore } from '../core/auth'
import { profilVisible } from '../core/roles'

// `derniers` : ne télécharge que les N documents les plus récents (collections qui grossissent sans fin).
export function useCollection(name, { derniers } = {}) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(!!name)
  const role = useAuthStore((s) => s.role)

  useEffect(() => {
    if (!name) { setData([]); setLoading(false); return }
    setLoading(true)
    const unsub = subscribeCollection(name, (rows) => {
      // Les comptes du rôle Info ne sont visibles que par Info (listes d'utilisateurs, bénéficiaires, responsables…).
      setData(name === 'users' ? rows.filter((r) => profilVisible(role, r)) : rows)
      setLoading(false)
    }, { derniers })
    return () => unsub && unsub()
  }, [name, role, derniers])

  return { data, loading }
}
