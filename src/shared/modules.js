// Configuration centrale des modules de la plateforme et de leur navigation interne.
import {
  Leaf, Truck, BrickWall, Calculator, MapPin, Baby, FolderKanban,
  LayoutDashboard, ClipboardList, FileText, TrendingUp, Stethoscope, Send, BookOpen, Settings,
  Boxes, BadgeDollarSign, UserCircle, RotateCcw, Factory, Package,
  Users, CreditCard, CalendarCheck, UtensilsCrossed, BarChart2, ListChecks, CalendarDays, PieChart, Paperclip, Images,
  Wallet, Gauge, Receipt, Landmark, Banknote, Stamp, Waves, PackagePlus, Handshake, HandCoins, Wrench, Scale, HardHat, Lightbulb, Coins, Repeat, Dumbbell, Ticket, Tag, Plane, UserCog, CalendarHeart, Gift, Target, Archive, Repeat as RoutineIcon, BookUser, Briefcase, Layers, Megaphone, Warehouse, Globe, Inbox, Share2
} from 'lucide-react'
import { cheminsDuGroupe } from '../modules/rh/groupes'
import { NIVEAUX_VUE } from '../modules/taches/data'
import { FINANCE_VIEW_ROLES, PROJET_PILOTAGE_ROLES, PROJET_DEPENSES_ROLES, FULL_ACCESS_ROLES, ADMIN_VOLETS_ROLES, BANQUE_ROLES, BTP_ROLES, ANALYSES_DEPENSE_ROLES } from '../core/roles'

export const MODULES = [
  {
    id: 'agro',
    nom: 'MAXI-AGRO',
    description: 'Élevage & gestion de stock',
    icon: Leaf,
    emoji: '🌿',
    color: '#2EAA3F',
    path: '/agro',
    statut: 'actif',
    logo: '/maxi-agro-logo.png'
  },
  {
    id: 'logistique',
    nom: 'MAXI LOGISTIQUE',
    description: 'Matériel, location & prestations',
    icon: Truck,
    emoji: '🚛',
    color: '#BC3C31',
    sidebarGradient: 'linear-gradient(180deg, #BC3C31 0%, #6B1A10 50%, #1A1A1A 100%)',
    path: '/logistique',
    statut: 'actif',
    logo: '/logo_maxi_logistique.png'
  },
  {
    id: 'evenementiel',
    nom: 'E-BRIQUETERIE',
    description: 'Production & vente de briques',
    icon: BrickWall,
    emoji: '🧱',
    color: '#475569',
    path: '/evenementiel',
    statut: 'actif'
  },
  {
    id: 'foncier',
    nom: 'E-FONCIER',
    description: 'Titres fonciers, morcellement & mutation',
    icon: MapPin,
    emoji: '📍',
    color: '#059669',
    path: '/foncier',
    statut: 'actif'
  },
  {
    id: 'garderie',
    nom: 'E-GARDERIE',
    description: 'Enfants, personnel, présences & paiements',
    icon: Baby,
    emoji: '🍼',
    color: '#E8390E',
    path: '/garderie',
    statut: 'actif',
    logo: '/garderie-logo.png'
  },
  {
    id: 'comptabilite',
    nom: 'COMPTABILITÉ',
    description: 'Comptabilité générale : écritures, balance, grand livre, TVA, immobilisations',
    icon: Calculator,
    emoji: '📊',
    color: '#ea580c',
    path: '/comptabilite',
    statut: 'actif'
  },
  {
    id: 'rh',
    nom: 'RESSOURCES HUMAINES',
    description: 'Employés, contrats, congés, paie, recrutement & compétences',
    icon: Users,
    emoji: '🧑‍💼',
    color: '#0284c7',
    path: '/rh',
    statut: 'actif'
  },
  {
    id: 'projet',
    nom: 'E-G.Pro',
    description: 'Projets, tâches, équipes & avancement',
    icon: FolderKanban,
    emoji: '📋',
    color: '#0d9488',
    path: '/projet',
    statut: 'actif'
  },
  {
    id: 'depense',
    nom: 'E-DÉPENSES',
    description: 'Budget mensuel et suivi des dépenses par secteur',
    icon: Landmark,
    emoji: '💰',
    color: '#B45309',
    path: '/depense',
    statut: 'actif'
  },
  {
    id: 'gym',
    nom: 'MAXI-GYM',
    description: 'Salle de sport : séances et abonnements clients',
    icon: Dumbbell,
    emoji: '🏋️',
    // Couleurs reprises directement du logo (orange du ruban + rouge de l'icône) —
    // pas de couleur inventée, cf. moduleTheme.js pour le dégradé complet.
    color: '#E8850F',
    path: '/gym',
    statut: 'actif',
    logo: '/Maxi_Gym.png'
  },
  {
    id: 'taches',
    nom: 'E-TACHES',
    description: 'Tâches, routines, objectifs & rapports de l\'équipe',
    icon: ListChecks,
    emoji: '✅',
    color: '#7c3aed',
    path: '/taches',
    statut: 'actif'
  },
  {
    id: 'com',
    nom: 'MAXI COM',
    description: 'Communication, clients & visibilité numérique',
    icon: Megaphone,
    emoji: '📣',
    color: '#C8114E',
    logo: '/logo_maxicom.png',
    path: '/com',
    statut: 'actif'
  }
]

export const getModule = (id) => MODULES.find((m) => m.id === id)

export const MODULE_NAV = {
  agro: [
    { label: 'Tâches Routinières', to: '/agro/routine', icon: Repeat },
    { label: 'Dashboard', to: '/agro', icon: LayoutDashboard, end: true },
    { label: 'Saisie journalière', to: '/agro/saisie', icon: ClipboardList },
    { label: 'Facturation', to: '/agro/factures', icon: FileText },
    { label: 'Points de vente', to: '/agro/points-vente', icon: Warehouse },
    { label: 'Dépense', to: '/agro/finances', icon: Scale, roles: [...FINANCE_VIEW_ROLES, 'secretaire', 'agent'] },
    { label: 'Pilotage & Analyses', to: '/agro/analyses', icon: TrendingUp, roles: FINANCE_VIEW_ROLES },
    { label: 'Santé animale', to: '/agro/sante', icon: Stethoscope },
    { label: 'Demandes de sortie', to: '/agro/demandes', icon: Send, badgeKey: 'agroDemandes' },
    // Ouvert à tout le monde, volontairement sans `roles` — n'importe qui doit pouvoir
    // signaler un besoin ; seule l'administration valide/refuse (dans l'écran lui-même).
    { label: 'Besoins', to: '/agro/besoins', icon: PackagePlus, badgeKey: 'agroBesoins' },
    { label: 'Partenaires', to: '/agro/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique', to: '/agro/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres', to: '/agro/params', icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  logistique: [
    { label: 'Tâches Routinières', to: '/logistique/routine', icon: Repeat },
    { label: 'Dashboard', to: '/logistique', icon: LayoutDashboard, end: true },
    { label: 'Saisie magasin', to: '/logistique/saisie', icon: ClipboardList },
    { label: 'Prestations / Location', to: '/logistique/prestations', icon: BadgeDollarSign },
    { label: 'Transport', to: '/logistique/transport', icon: Truck },
    { label: 'Pilotage & Analyses', to: '/logistique/pilotage', icon: TrendingUp, roles: FINANCE_VIEW_ROLES },
    { label: 'Dépense', to: '/logistique/finances', icon: Scale, roles: [...FINANCE_VIEW_ROLES, 'secretaire', 'agent'] },
    { label: 'Facturation', to: '/logistique/factures', icon: FileText },
    { label: 'Autorisations sortie', to: '/logistique/demandes', icon: Send, badgeKey: 'logistiqueDemandes' },
    { label: 'Besoins', to: '/logistique/besoins', icon: PackagePlus, badgeKey: 'logistiqueBesoins' },
    { label: 'Retours matériel', to: '/logistique/retours', icon: RotateCcw },
    { label: 'Référentiel matériel', to: '/logistique/referentiel', icon: Boxes },
    { label: 'Clients', to: '/logistique/clients', icon: UserCircle },
    { label: 'Fournisseurs', to: '/logistique/fournisseurs', icon: Factory },
    { label: 'Partenaires', to: '/logistique/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique', to: '/logistique/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres', to: '/logistique/params', icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  evenementiel: [
    { label: 'Dashboard', to: '/evenementiel', icon: LayoutDashboard, end: true },
    { label: 'Production', to: '/evenementiel/production', icon: Factory },
    { label: 'Stock briques', to: '/evenementiel/stock', icon: Package },
    { label: 'Ventes', to: '/evenementiel/ventes', icon: FileText },
    { label: 'Transport', to: '/evenementiel/transport', icon: Truck },
    { label: 'Facturation', to: '/evenementiel/factures', icon: FileText },
    { label: 'Pilotage & Analyses', to: '/evenementiel/pilotage', icon: TrendingUp, roles: FINANCE_VIEW_ROLES },
    { label: 'Marge & Bénéfice', to: '/evenementiel/marge', icon: Scale, roles: [...FINANCE_VIEW_ROLES, 'secretaire', 'agent'] },
    // Dépense ouverte aussi aux AGENTS : ils saisissent leurs dépenses briqueterie
    // (revenus masqués, budget en lecture seule) — cf. index.jsx.
    { label: 'Dépense', to: '/evenementiel/finances', icon: Scale, roles: [...FINANCE_VIEW_ROLES, 'secretaire', 'agent'] },
    { label: 'Autorisations sortie', to: '/evenementiel/demandes', icon: Send, badgeKey: 'briqueterieDemandes' },
    { label: 'Besoins', to: '/evenementiel/besoins', icon: PackagePlus, badgeKey: 'evenementielBesoins' },
    { label: 'Matériel & Matériaux', to: '/evenementiel/materiel', icon: Wrench, badgeKey: 'evenementielMateriel' },
    { label: 'Journal et Historique', to: '/evenementiel/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    // Paramètres ouverts aux agents (ajuster prix/tarifs/rendement) ; la réinitialisation
    // des données reste réservée à l'administration (garde interne à l'écran).
    { label: 'Paramètres', to: '/evenementiel/params', icon: Settings, roles: [...ADMIN_VOLETS_ROLES, 'secretaire'] },
    { label: 'Clients', to: '/evenementiel/clients', icon: UserCircle },
    { label: 'Partenaires', to: '/evenementiel/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] }
  ],
  foncier: [
    { label: 'Dashboard', to: '/foncier', icon: LayoutDashboard, end: true },
    { label: 'Dossiers fonciers', to: '/foncier/dossiers', icon: FileText },
    { label: 'Besoins', to: '/foncier/besoins', icon: PackagePlus, badgeKey: 'foncierBesoins' },
    { label: 'Partenaires', to: '/foncier/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique', to: '/foncier/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres', to: '/foncier/params', icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  rh: [
    { label: 'Tableau de bord', to: '/rh', icon: LayoutDashboard, end: true },
    { heading: 'Personnel' },
    { label: 'Équipe', to: '/rh/employes', icon: UserCircle, groupe: cheminsDuGroupe('equipe') },
    { label: 'Contrats et dossiers', to: '/rh/contrats', icon: FileText, groupe: cheminsDuGroupe('contrats') },
    { heading: 'Temps & Paie' },
    { label: 'Congés et absences', to: '/rh/conges', icon: CalendarDays },
    { label: 'Paie', to: '/rh/paie', icon: Receipt, groupe: cheminsDuGroupe('paie') },
    { label: 'Primes et avances', to: '/rh/primes', icon: Gift, groupe: cheminsDuGroupe('primesavances') },
    { heading: 'Talents' },
    { label: 'Recrutement', to: '/rh/recrutement', icon: Send, groupe: cheminsDuGroupe('recrutement') },
    { label: 'Développement', to: '/rh/formations', icon: TrendingUp, groupe: cheminsDuGroupe('developpement') },
    { heading: "Vie de l'entreprise" },
    { label: 'Missions et frais', to: '/rh/missions', icon: Plane, groupe: cheminsDuGroupe('missions') },
    { label: "Annonces et vie de l'équipe", to: '/rh/annonces', icon: Megaphone, groupe: cheminsDuGroupe('vie') },
    // Les alertes de conformité sont dans le tableau de bord (carte « Contrats à surveiller »). Les réglages sont ici, pour l'administration.
    { heading: 'Administration' },
    { label: 'Paramètres', to: '/rh/paie-configuration', icon: Settings, roles: FULL_ACCESS_ROLES, groupe: cheminsDuGroupe('parametres') }
  ],
  comptabilite: [
    { label: 'Tableau de bord',        to: '/comptabilite',                 icon: LayoutDashboard, end: true },
    // Menu déroulant : la caisse (tous les mouvements) et les recettes (chiffre d'affaires, bénéfice).
    { label: 'Suivi journalier',       to: '/comptabilite/suivi-journalier', icon: CalendarCheck, roles: FULL_ACCESS_ROLES,
      sousMenu: [
        { label: 'Caisse', to: '/comptabilite/suivi-journalier/caisse', icon: Wallet },
        { label: 'Recettes', to: '/comptabilite/suivi-journalier/recettes', icon: TrendingUp }
      ] },
    // TRÉSORERIE (aligné FEZIRE /treasury) : réservée aux rôles qui voient les comptes bancaires.
    { heading: 'Trésorerie', roles: BANQUE_ROLES },
    { label: 'Caisses & comptes',      to: '/comptabilite/tresorerie',      icon: Coins, roles: BANQUE_ROLES, end: true },
    { label: 'Mouvements bancaires',   to: '/comptabilite/mouvements-bancaires', icon: Banknote, roles: BANQUE_ROLES },
    { label: 'Portefeuille de créances', to: '/comptabilite/tresorerie/creances', icon: HandCoins, roles: BANQUE_ROLES },
    { label: 'Recouvrements & crédits', to: '/comptabilite/tresorerie/recouvrements', icon: Wallet, roles: BANQUE_ROLES },
    { label: 'Balance âgée',           to: '/comptabilite/tresorerie/balance-agee', icon: CalendarDays, roles: BANQUE_ROLES },
    { label: 'Pilotage du recouvrement', to: '/comptabilite/tresorerie/pilotage', icon: Gauge, roles: BANQUE_ROLES },
    { label: 'Prévisions',             to: '/comptabilite/tresorerie/previsions', icon: TrendingUp, roles: BANQUE_ROLES },
    { label: 'Rapprochement bancaire', to: '/comptabilite/tresorerie/rapprochement', icon: Scale, roles: BANQUE_ROLES },
    { label: 'Avances de mission',     to: '/comptabilite/tresorerie/avances', icon: Plane, roles: BANQUE_ROLES },
    { label: 'Paramètres trésorerie',  to: '/comptabilite/tresorerie/params', icon: Settings, roles: BANQUE_ROLES },
    { heading: 'Comptabilité' },
    { label: 'Saisie d\'Écritures',    to: '/comptabilite/ecritures',       icon: ClipboardList },
    { label: 'Faits comptables',       to: '/comptabilite/faits',           icon: Repeat },
    { label: 'Automatisation d\'écriture', to: '/comptabilite/automatisation', icon: Wrench },
    { label: 'Supervision du moteur',  to: '/comptabilite/supervision',     icon: Gauge },
    { label: 'Tiers',                  to: '/comptabilite/tiers',           icon: Users },
    { label: 'Factures fournisseurs',  to: '/comptabilite/factures-fournisseurs', icon: Package },
    { label: 'Balance & Grand Livre',  to: '/comptabilite/grand-livre',     icon: Scale },
    { label: 'Comptabilité Analytique', to: '/comptabilite/analytique',     icon: PieChart },
    { label: 'États Financiers',       to: '/comptabilite/etats',           icon: BarChart2 },
    { label: 'Fiscalité & TVA',        to: '/comptabilite/tva',             icon: Receipt },
    { label: 'Stocks (valorisation)',  to: '/comptabilite/stocks',          icon: Package },
    { label: 'Immobilisations',        to: '/comptabilite/immobilisations', icon: Boxes },
    { label: 'Immobilier / Patrimoine', to: '/comptabilite/patrimoine',     icon: Landmark },
    { label: 'Plan Comptable',         to: '/comptabilite/plan',            icon: BookOpen },
    { label: 'Modèles de Plans',       to: '/comptabilite/modeles-plans',   icon: FileText },
    { label: 'Paramètres',             to: '/comptabilite/params',          icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  gym: [
    { label: 'Dashboard', to: '/gym', icon: LayoutDashboard, end: true },
    { label: 'Nos forfaits', to: '/gym/forfaits', icon: Tag },
    { label: 'Séances', to: '/gym/seances', icon: Ticket },
    { label: 'Abonnements', to: '/gym/abonnements', icon: CreditCard },
    { label: 'Facturation', to: '/gym/facturation', icon: Receipt },
    { label: 'Clients', to: '/gym/clients', icon: UserCircle },
    { label: 'Clients partenaires', to: '/gym/clients-partenaires', icon: HandCoins, roles: FINANCE_VIEW_ROLES },
    { label: 'Coachs', to: '/gym/coachs', icon: UserCog },
    { label: 'Pilotage & Analyses', to: '/gym/pilotage', icon: TrendingUp, roles: [...FINANCE_VIEW_ROLES, 'agent'] },
    { label: 'Dépense', to: '/gym/finances', icon: Scale, roles: [...FINANCE_VIEW_ROLES, 'agent'] },
    { label: 'Besoins', to: '/gym/besoins', icon: PackagePlus, badgeKey: 'gymBesoins' },
    { label: 'Partenaires', to: '/gym/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique', to: '/gym/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres', to: '/gym/params', icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  taches: [
    { label: 'Tableau de bord', to: '/taches', icon: LayoutDashboard, end: true },
    { label: 'Tâches', to: '/taches/taches', icon: ListChecks },
    { label: 'Routine journalière', to: '/taches/routine', icon: RoutineIcon },
    { label: 'Annuaire', to: '/taches/annuaire', icon: BookUser, niveaux: NIVEAUX_VUE.annuaire },
    { label: 'Pilotage', to: '/taches/pilotage', icon: Gauge, niveaux: NIVEAUX_VUE.pilotage },
    { label: 'Par employé', to: '/taches/par-employe', icon: UserCircle, niveaux: NIVEAUX_VUE.parEmploye },
    { label: 'Par directeur', to: '/taches/par-directeur', icon: Briefcase, niveaux: NIVEAUX_VUE.parDirecteur },
    { label: 'Par niveau', to: '/taches/par-niveau', icon: Layers, niveaux: NIVEAUX_VUE.parNiveau },
    { label: 'Objectifs', to: '/taches/objectifs', icon: Target },
    { label: 'Rapports', to: '/taches/rapports', icon: FileText },
    { label: 'Innovation', to: '/taches/innovation', icon: Lightbulb },
    { label: 'Archives', to: '/taches/archives', icon: Archive }
  ],
  projet: [
    { label: 'Dashboard',   to: '/projet',             icon: LayoutDashboard, end: true },
    { label: 'Pilotage & Contrôle', to: '/projet/pilotage', icon: Gauge, roles: PROJET_PILOTAGE_ROLES },
    { label: 'Projets',     to: '/projet/projets',     icon: FolderKanban, badgeKey: 'projetProjets' },
    { label: 'Tâches',      to: '/projet/taches',      icon: ListChecks, badgeKey: 'projetTaches' },
    { label: 'BTP',         to: '/projet/btp',         icon: HardHat, roles: BTP_ROLES },
    { label: 'Planning',    to: '/projet/planning',    icon: CalendarDays },
    { label: 'Documents',   to: '/projet/documents',   icon: Paperclip, badgeKey: 'projetDocuments' },
    { label: 'Galerie photos', to: '/projet/galerie',  icon: Images, badgeKey: 'projetGalerie' },
    { label: 'Dépenses',    to: '/projet/depenses',    icon: Wallet, badgeKey: 'projetDepenses', roles: PROJET_DEPENSES_ROLES },
    { label: 'Besoins',      to: '/projet/besoins',      icon: PackagePlus, badgeKey: 'projetBesoins' },
    // Ouvert à tout le monde, volontairement sans `roles` — n'importe qui doit pouvoir
    // proposer un projet ; seule l'administration approuve/rejette (dans l'écran lui-même).
    { label: 'Propositions', to: '/projet/propositions', icon: Lightbulb, badgeKey: 'projetPropositions' },
    { label: 'Matériel & Matériaux', to: '/projet/materiel', icon: Wrench, badgeKey: 'projetMateriel' },
    { label: 'Prestataires', to: '/projet/prestataires', icon: UserCircle },
    // `roles: ['agent']` en plus de `perm` : l'agent E-G.Pro voit cet onglet (en lecture
    // seule, cf. Partenaires.jsx → peutGerer) même sans la permission gerePartenaires,
    // qui reste nécessaire pour ajouter/modifier/supprimer un partenaire.
    { label: 'Partenaires', to: '/projet/partenaires', icon: Handshake, perm: 'partenaires', roles: ['agent'] },
    { label: 'Rapports',    to: '/projet/rapports',    icon: PieChart },
    { label: 'Journal et Historique', to: '/projet/journal', icon: BookOpen, roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres',  to: '/projet/params',      icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ],
  garderie: [
    { label: 'Tâches Routinières', to: '/garderie/routine',   icon: Repeat },
    { label: 'Dashboard',          to: '/garderie',           icon: LayoutDashboard, end: true },
    { label: 'Enfants inscrits',   to: '/garderie/enfants',   icon: Baby,            roles: [...FULL_ACCESS_ROLES,'gerant','gerante_garderie','superviseur','partenaire','tata'] },
    { label: 'Présences enfants',  to: '/garderie/presences', icon: CalendarCheck },
    { label: 'Personnel / Tatas',  to: '/garderie/personnel', icon: Users,           roles: [...FULL_ACCESS_ROLES,'gerant','gerante_garderie'] },
    { label: 'Paiements',          to: '/garderie/paiements', icon: CreditCard,      roles: [...FULL_ACCESS_ROLES,'gerant','gerante_garderie','superviseur','partenaire'] },
    { label: 'Cantine & Repas',    to: '/garderie/cantine',   icon: UtensilsCrossed },
    { label: 'Santé & Infirmerie', to: '/garderie/incidents', icon: Stethoscope },
    { label: 'Tâches',             to: '/garderie/taches',    icon: ListChecks },
    { label: 'Besoins',            to: '/garderie/besoins',   icon: PackagePlus,     badgeKey: 'garderieBesoins' },
    { label: 'Analyse & Pilotage', to: '/garderie/analyses',  icon: BarChart2,       roles: [...FULL_ACCESS_ROLES,'gerant','gerante_garderie','superviseur','partenaire'] },
    { label: 'Dépense', to: '/garderie/finances', icon: Scale,          roles: [...FULL_ACCESS_ROLES,'gerant','gerante_garderie','superviseur','partenaire','secretaire','agent'] },
    { label: 'Partenaires',        to: '/garderie/partenaires', icon: Handshake,     perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique', to: '/garderie/journal', icon: BookOpen,       roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres',         to: '/garderie/params',    icon: Settings,        roles: ADMIN_VOLETS_ROLES }
  ],
  depense: [
    { label: 'Dashboard',                    to: '/depense',              icon: LayoutDashboard, end: true },
    { label: 'Dépenses',                     to: '/depense/liste',        icon: Wallet, badgeKey: 'depenseDepenses' },
    { label: 'Budget',                       to: '/depense/recettes-depenses', icon: Scale, roles: FINANCE_VIEW_ROLES },
    { label: 'Sources de revenus',           to: '/depense/revenus',      icon: Coins,           roles: [...FULL_ACCESS_ROLES, 'secretaire'] },
    { label: 'Sommes reçues',                to: '/depense/sommes-recues', icon: HandCoins },
    { label: 'Analyses',                     to: '/depense/analyses',     icon: BarChart2,       roles: ANALYSES_DEPENSE_ROLES },
    { label: 'Flux de trésorerie',           to: '/depense/flux',        icon: Waves,           roles: FINANCE_VIEW_ROLES },
    { label: 'Partenaires',                  to: '/depense/partenaires',  icon: Handshake,       perm: 'partenaires', roles: ['agent'] },
    { label: 'Journal et Historique',        to: '/depense/journal',      icon: BookOpen,        roles: ADMIN_VOLETS_ROLES },
    { label: 'Paramètres',                   to: '/depense/params',       icon: Settings,        roles: ADMIN_VOLETS_ROLES }
  ],
  com: [
    { label: 'Tableau de bord', to: '/com', icon: LayoutDashboard, end: true },
    { label: "Clients et carnet d'adresses", to: '/com/clients', icon: UserCircle },
    { label: 'Annonces', to: '/com/annonces', icon: Megaphone },
    { label: 'Demandes', to: '/com/demandes', icon: Inbox },
    { label: 'Statistiques web', to: '/com/analytics', icon: Globe },
    { label: 'Réseaux sociaux', to: '/com/reseaux', icon: Share2 },
    { label: 'Rapports', to: '/com/rapports', icon: BarChart2 },
    { label: 'Paramètres', to: '/com/parametres', icon: Settings, roles: ADMIN_VOLETS_ROLES }
  ]
}
