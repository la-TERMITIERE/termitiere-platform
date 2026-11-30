// E-TACHES : rappels automatiques (notification push et cloche, jamais d'e-mail), à chaque étape du calendrier d'une tâche :
//   • date de début atteinte (tâche encore « À faire ») : au destinataire et aux membres ;
//   • échéance demain, échéance aujourd'hui : au destinataire et aux membres ;
//   • tâche en retard (le premier jour, puis tous les 3 jours) : au destinataire et aux membres, ET à celui qui l'a confiée.
// Les rappels partent de N'IMPORTE QUELLE session connectée qui voit la tâche (la personne concernée, celle qui l'a confiée, la direction) : la
// personne est prévenue même si elle n'ouvre pas la plateforme ce jour-là. Chaque rappel n'est envoyé qu'UNE fois pour tout le monde (claimOnce
// sur une clé fixe par tâche et par étape).
// Correctif : les anciennes clés contenaient « # », caractère interdit dans la base ; l'écriture échouait et aucun rappel ne partait.
// Composant sans affichage, monté dans AppShell.
import { useEffect, useRef } from 'react'
import { claimOnce } from '../../core/db'
import { notify } from '../../core/notify'
import { todayStr } from '../../utils/formatters'
import { estArchivee, joursAvant, formatJour } from './data'
import { useMoi, useTaches } from './hooks'

// Clé sûre pour la base (sans . # $ [ ] /).
const cleSure = (...morceaux) => morceaux.join('__').replace(/[.#$[\]/\s]/g, '_')

export default function RelanceTaches() {
  const { moi } = useMoi()
  const { taches } = useTaches()
  const faits = useRef(new Set())

  useEffect(() => {
    if (!moi || !taches.length) return
    const jour = todayStr()
    let annule = false

    async function envoyer(cle, vers, payload) {
      const dest = [...new Set(vers.filter(Boolean))]
      if (!dest.length || faits.current.has(cle)) return
      faits.current.add(cle)
      try {
        const gagne = await claimOnce('taches_rappels', cle, { creeLe: jour }).catch(() => false)
        if (!gagne || annule) return
        await notify({ module: 'taches', forUsers: dest, ...payload })
      } catch { /* au mieux : le prochain passage réessaiera */ }
    }

    taches.filter((t) => t.statut !== 'Terminé' && !estArchivee(t, jour)).forEach((t) => {
      const executants = [t.destUid, ...(t.membres || []).map((m) => m.uid)]
      const lien = `/taches/taches?t=${t.id}`
      const reste = joursAvant(t.dateLimite, jour)
      if (t.statut === 'À faire' && t.dateDebut && t.dateDebut <= jour) {
        envoyer(cleSure(t.id, 'debut', t.dateDebut), executants, { type: 'info', title: `Tâche à démarrer : ${t.titre}`, body: `La date de début (${formatJour(t.dateDebut)}) est arrivée.`, link: lien })
      }
      if (reste === 1) envoyer(cleSure(t.id, 'veille', t.dateLimite), executants, { type: 'info', title: `Échéance demain : ${t.titre}`, body: `À rendre le ${formatJour(t.dateLimite)}.`, link: lien })
      if (reste === 0) envoyer(cleSure(t.id, 'jourJ', t.dateLimite), executants, { type: 'warning', title: `Échéance aujourd'hui : ${t.titre}`, body: "À rendre aujourd'hui.", link: lien })
      if (reste !== null && reste < 0) {
        const vague = Math.floor((-reste - 1) / 3) // un rappel le 1er jour de retard, puis tous les 3 jours
        const duree = `${-reste} jour${-reste > 1 ? 's' : ''}`
        envoyer(cleSure(t.id, 'retard', t.dateLimite, vague), executants, { type: 'warning', title: `Tâche en retard : ${t.titre}`, body: `En retard de ${duree} (échéance le ${formatJour(t.dateLimite)}).`, link: lien })
        if (t.parUid && !executants.includes(t.parUid)) {
          envoyer(cleSure(t.id, 'retardAuteur', t.dateLimite, vague), [t.parUid], { type: 'warning', title: `Tâche confiée en retard : ${t.titre}`, body: `${t.destNom || 'La personne'} a ${duree} de retard.`, link: lien })
        }
      }
    })
    return () => { annule = true }
  }, [moi, taches])

  return null
}
