// Icône de chaque secteur : la même que celle de son module (enfant pour la garderie, camion pour la logistique…).
import { Baby, BrickWall, Dumbbell, FolderKanban, HardHat, Landmark, Leaf, Megaphone, Truck } from 'lucide-react'

const ICONES = {
  agro: Leaf, logistique: Truck, bat: HardHat, evenementiel: BrickWall, garderie: Baby,
  gym: Dumbbell, communication: Megaphone, divers: Landmark
}

export const iconeSecteur = (id) => ICONES[id] || FolderKanban
