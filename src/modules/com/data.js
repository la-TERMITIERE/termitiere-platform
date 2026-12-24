// Module MAXI COM : constantes partagées (CRM clients, secteurs, sources, catégories).
// Les secteurs d'activité du client sont une liste propre au module (un client appartient
// à un secteur de l'entreprise). Couleurs alignées sur la charte des modules.

export const COULEUR_COM = '#C8114E'

// Secteurs d'activité auxquels un client peut être rattaché.
export const SECTEURS_COM = [
  { id: 'agro',        label: 'MAXI-AGRO',        color: '#2EAA3F' },
  { id: 'bat',         label: 'MAXI BAT',         color: '#0d9488' },
  { id: 'logistique',  label: 'MAXI LOGISTIQUE',  color: '#BC3C31' },
  { id: 'briqueterie', label: 'BRIQUETERIE',      color: '#475569' },
  { id: 'foncier',     label: 'FONCIER',          color: '#059669' },
  { id: 'garderie',    label: 'GARDERIE',         color: '#E8390E' },
  { id: 'gym',         label: 'MAXI-GYM',         color: '#E8850F' },
  { id: 'com',         label: 'MAXI COM',         color: '#C8114E' },
  { id: 'cosmetique',  label: 'MAXI COSMÉTIQUE',  color: '#c026d3' },
  { id: 'termitiere',  label: 'LA TERMITIÈRE',    color: '#BC3C31' },
  { id: 'autre',       label: 'AUTRE SECTEUR',    color: '#78716c' }
]

export const secteurCom = (id) => SECTEURS_COM.find((s) => s.id === id) || null
export const labelSecteur = (id) => secteurCom(id)?.label || 'Non précisé'
export const couleurSecteur = (id) => secteurCom(id)?.color || '#78716c'

// Provenance du client (cf. cahier des charges).
export const SOURCES = [
  { id: 'site',          label: 'Site web' },
  { id: 'facebook',      label: 'Facebook' },
  { id: 'instagram',     label: 'Instagram' },
  { id: 'whatsapp',      label: 'WhatsApp' },
  { id: 'tiktok',        label: 'TikTok' },
  { id: 'visite',        label: 'Visite physique' },
  { id: 'recommandation', label: 'Recommandation' },
  { id: 'autre',         label: 'Autre' }
]
export const labelSource = (id) => SOURCES.find((s) => s.id === id)?.label || 'Non précisé'

// Catégorie du client.
export const CATEGORIES = [
  { id: 'prospect',  label: 'Prospect',  color: '#64748b' },
  { id: 'nouveau',   label: 'Nouveau',   color: '#0284c7' },
  { id: 'regulier',  label: 'Régulier',  color: '#2EAA3F' },
  { id: 'vip',       label: 'VIP',       color: '#d97706' },
  { id: 'inactif',   label: 'Inactif',   color: '#9ca3af' }
]
export const categorieCom = (id) => CATEGORIES.find((c) => c.id === id) || null
export const labelCategorie = (id) => categorieCom(id)?.label || 'Non précisé'
export const couleurCategorie = (id) => categorieCom(id)?.color || '#64748b'

// Types d'échange consignés dans l'historique d'un client.
export const TYPES_ECHANGE = [
  { id: 'appel',       label: 'Appel' },
  { id: 'message',     label: 'Message' },
  { id: 'email',       label: 'E-mail' },
  { id: 'visite',      label: 'Visite' },
  { id: 'reclamation', label: 'Réclamation' },
  { id: 'autre',       label: 'Autre' }
]
export const labelTypeEchange = (id) => TYPES_ECHANGE.find((t) => t.id === id)?.label || 'Échange'

export const COLLECTION_CLIENTS = 'com_clients'

// Fiche client vierge.
export const clientVide = () => ({
  nom: '',
  prenom: '',
  telephone: '',
  email: '',
  adresse: '',
  entreprise: '',
  secteur: '',
  categorie: 'prospect',
  source: '',
  dateEnregistrement: Date.now(),
  observations: '',
  echanges: []
})

// Clé anti-doublon : nom + téléphone (téléphone sans espaces).
export const cleClient = (c) =>
  `${String(c.nom || '').trim().toLowerCase()}|${String(c.telephone || '').replace(/\s/g, '')}`

// ── Phase 2 : Annonces ────────────────────────────────────────────────────
export const COLLECTION_ANNONCES = 'com_annonces'

export const STATUTS_ANNONCE = [
  { id: 'brouillon', label: 'Brouillon', color: '#9ca3af' },
  { id: 'publie',    label: 'Publiée',   color: '#2EAA3F' },
  { id: 'depublie',  label: 'Dépubliée', color: '#d97706' }
]
export const statutAnnonce = (id) => STATUTS_ANNONCE.find((s) => s.id === id) || STATUTS_ANNONCE[0]

export const annonceVide = () => ({
  titre: '',
  description: '',
  secteur: '',
  site: '',
  pieces: [],
  dateDebut: '',
  dateFin: '',
  epingle: false,
  statut: 'brouillon',
  vues: 0
})

// ── Phase 2 : Boîte de demandes ───────────────────────────────────────────
export const COLLECTION_DEMANDES = 'com_demandes'

export const TYPES_DEMANDE = [
  { id: 'renseignement', label: 'Renseignement' },
  { id: 'devis',         label: 'Demande de devis' },
  { id: 'reclamation',   label: 'Réclamation' },
  { id: 'commercial',    label: 'Demande commerciale' },
  { id: 'partenariat',   label: 'Partenariat' },
  { id: 'contact',       label: 'Formulaire de contact' },
  { id: 'autre',         label: 'Autre' }
]
export const labelTypeDemande = (id) => TYPES_DEMANDE.find((t) => t.id === id)?.label || 'Demande'

export const STATUTS_DEMANDE = [
  { id: 'nouvelle',  label: 'Nouvelle',   color: '#0284c7' },
  { id: 'en_cours',  label: 'En cours',   color: '#d97706' },
  { id: 'en_attente', label: 'En attente', color: '#9333ea' },
  { id: 'traitee',   label: 'Traitée',    color: '#2EAA3F' },
  { id: 'cloturee',  label: 'Clôturée',   color: '#64748b' }
]
export const statutDemande = (id) => STATUTS_DEMANDE.find((s) => s.id === id) || STATUTS_DEMANDE[0]

export const demandeVide = () => ({
  nom: '',
  telephone: '',
  email: '',
  type: 'renseignement',
  secteur: '',
  source: '',
  message: '',
  statut: 'nouvelle',
  responsable: '',
  notesInternes: '',
  reponse: '',
  clientId: '',
  dateReception: Date.now()
})

// ── Phase 4 : réseaux sociaux (API Meta Graph) ───────────────────────────────
// Plateformes prises en charge pour le moment (une à la fois, selon les accès).
export const PLATEFORMES = [
  { id: 'facebook',  label: 'Facebook',  color: '#1877F2', aide: 'Identifiant de la Page Facebook' },
  { id: 'instagram', label: 'Instagram', color: '#C13584', aide: 'Identifiant du compte Instagram professionnel' }
]
export const plateforme = (id) => PLATEFORMES.find((p) => p.id === id) || null
export const labelPlateforme = (id) => plateforme(id)?.label || id
export const couleurPlateforme = (id) => plateforme(id)?.color || '#64748b'

// Un compte social configuré (l'identifiant de compte est public, pas un secret).
export const compteSocialVide = () => ({ id: Math.random().toString(36).slice(2, 10), nom: '', secteur: '', plateforme: 'facebook', compteId: '' })
