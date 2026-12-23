// Lectures refusées par la base (droits, session expirée) : { [collection]: code d'erreur }.
// Alimenté par db.firebase.js. Les écrans qui attendent leurs données peuvent ainsi le dire au lieu de charger sans fin.
import { create } from 'zustand'

export const useLecturesStore = create(() => ({ refusees: {} }))

export function signalerRefus(nom, err) {
  useLecturesStore.setState((s) => ({ refusees: { ...s.refusees, [nom]: err?.code || 'ERREUR' } }))
}

export function leverRefus(nom) {
  if (!(nom in useLecturesStore.getState().refusees)) return
  useLecturesStore.setState((s) => {
    const { [nom]: _, ...reste } = s.refusees
    return { refusees: reste }
  })
}
