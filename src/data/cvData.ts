export type SectionId =
  | 'presentation'
  | 'experiences'
  | 'formation'
  | 'logiciels'
  | 'contact';

export interface AudioSection {
  id: SectionId;
  index: string;
  label: string;
  shortTitle: string;
  durationHint: string;
  speechText: string;
}

export interface ExperienceItem {
  period: string;
  organization: string;
  role: string;
  location?: string;
  summary: string;
  highlights: string[];
}

export interface EducationItem {
  period: string;
  degree: string;
  school: string;
  location: string;
  detail: string;
}

export interface SoftwareItem {
  code: string;
  name: string;
  category: string;
  description: string;
  application: string;
}

export const CV_PROFILE = {
  firstName: 'Joseph',
  lastName: 'Achard',
  edition: 'N° 01 — Édition 2026',
  domain: 'Communication & Marketing',
  headlineLead:
    "Designer graphique de formation, étudiant en communication : je relie la stratégie et la création, de l'identité visuelle au contenu vidéo.",
  objective:
    'Recherche une alternance ou un stage en communication / marketing.',
  motto: '« Curieux, rigoureux, engagé. »',
  email: 'joseph.achard@icloud.com',
  phone: '07 87 71 12 30',
  phoneHref: '+33787711230',
  location: 'Paris 6e',
  pdfUrl: '/assets/aistudio/CV_Joseph_Achard_6d0e7502.pdf',
};

export const EXPERIENCES: ExperienceItem[] = [
  {
    period: '2026',
    organization: 'M6',
    role: 'Communication interne',
    location: 'Paris',
    summary:
      'Portraits de collaborateurs pendant la Coupe du monde 2026.',
    highlights: [
      'Conception éditoriale et mise en valeur des équipes internes',
      'Production de formats portraits rythmés par un temps fort médias & sport',
    ],
  },
  {
    period: '2025',
    organization: 'Campus Plex',
    role: 'Stage création graphique',
    location: 'Avril – juin',
    summary:
      'Visuels GoodBarber pour de nouveaux secteurs, adaptation des identités graphiques, cohérence des interfaces.',
    highlights: [
      "Déclinaison d'univers visuels sur mesure pour des applications mobiles et web",
      'Harmonisation des grilles, typographies et composants graphiques',
    ],
  },
  {
    period: '2023–24',
    organization: 'Ibento',
    role: 'Création graphique',
    location: 'Ajaccio',
    summary:
      "Supports print et digital, contraintes clients et délais, vie d'une structure créative.",
    highlights: [
      'Création de supports de communication imprimés et numériques',
      'Travail direct sur briefs clients avec respect strict des plannings',
    ],
  },
  {
    period: 'Dès 2019',
    organization: "Jobs d'été",
    role: 'Cappai Jet & Il Gelato',
    location: 'Ajaccio',
    summary:
      'Accueil client, écoute, réactivité dans des environnements saisonniers exigeants.',
    highlights: [
      'Sens du service, gestion de forte affluence et relationnel client',
      'Autonomie, esprit d’équipe et sang-froid opérationnel',
    ],
  },
];

export const EDUCATION: EducationItem[] = [
  {
    period: '2025–26',
    degree: 'Master 1 Communication, Full English',
    school: 'EFAP',
    location: 'Paris',
    detail:
      'Stratégie de marque, communication corporate et digitale, cursus intégralement enseigné en anglais.',
  },
  {
    period: '2022–25',
    degree: 'Bachelor Design graphique',
    school: 'ESDAC',
    location: 'Aix-en-Provence',
    detail:
      'Identité visuelle, direction artistique, édition, typographie, création numérique et motion design.',
  },
  {
    period: '2019–22',
    degree: "Baccalauréat, option Histoire de l'art",
    school: 'Lycée Fesch',
    location: 'Ajaccio',
    detail:
      "Culture visuelle, analyse d'œuvres et sensibilité éditoriale.",
  },
];

export const SOFTWARE_TOOLS: SoftwareItem[] = [
  {
    code: 'Ps',
    name: 'Photoshop',
    category: 'Retouche & Direction visuelle',
    description:
      'Retouche photographique, photomontage éditorial et habillage de visuels destinés aux réseaux sociaux et campagnes digitales.',
    application: 'Portraits collaborateurs & visuels de marque',
  },
  {
    code: 'Ai',
    name: 'Illustrator',
    category: 'Identité & Vectoriel',
    description:
      'Conception de logotypes, systèmes iconographiques, illustrations vectorielles et déclinaisons de chartes graphiques.',
    application: 'Identités visuelles & adaptations GoodBarber',
  },
  {
    code: 'Id',
    name: 'InDesign',
    category: 'Édition & Print',
    description:
      'Mise en page éditoriale, grilles typographiques, dossiers de présentation, brochures et supports imprimés prêts pour fabrication.',
    application: 'Supports print & travaux éditoriaux',
  },
  {
    code: 'Pr',
    name: 'Premiere Pro',
    category: 'Montage vidéo',
    description:
      'Montage narratif, rythme éditorial, étalonnage et formats vidéo courts pensés pour la communication interne et digitale.',
    application: 'Contenus vidéo & portraits filmés',
  },
  {
    code: 'Ae',
    name: 'After Effects',
    category: 'Motion design',
    description:
      'Animation typographique, habillage graphique, transitions fluides et micro-animations au service de la narration de marque.',
    application: 'Habillage motion & capsules sociales',
  },
];

export const SKILLS_LIST = [
  'Marketing digital',
  'Design graphique & dessin',
  'Création de contenus',
  'Travail éditorial visuel',
  'Montage vidéo & motion',
  'Culture sport & médias',
];

export const LANGUAGES_LIST = [
  { name: 'Français', level: 'Langue maternelle' },
  { name: 'Anglais', level: 'Courant — Master Full English' },
  { name: 'Italien', level: 'Notions' },
];

export const AUDIO_SECTIONS: AudioSection[] = [
  {
    id: 'presentation',
    index: '01',
    label: 'Présentation',
    shortTitle: 'Présentation & profil',
    durationHint: '~18 s',
    speechText:
      "Bonjour, je suis Joseph Achard. Designer graphique de formation et aujourd'hui étudiant en Master 1 Communication Full English à l'EFAP Paris, je relie la stratégie et la création, de l'identité visuelle au contenu vidéo. Basé dans le sixième arrondissement de Paris, je recherche actuellement une alternance ou un stage en communication et marketing.",
  },
  {
    id: 'experiences',
    index: '02',
    label: 'Expériences',
    shortTitle: 'Expériences professionnelles',
    durationHint: '~26 s',
    speechText:
      "Côté expériences professionnelles, j'ai collaboré en 2026 avec M6 en communication interne, en réalisant des portraits de collaborateurs pendant la Coupe du monde 2026. En 2025, lors de mon stage en création graphique chez Campus Plex, j'ai conçu des visuels GoodBarber pour de nouveaux secteurs en veillant à l'adaptation des identités graphiques et à la cohérence des interfaces. Entre 2023 et 2024, chez Ibento à Ajaccio, j'ai produit des supports print et digital au rythme d'une structure créative. Et dès 2019, mes jobs d'été chez Cappai Jet et Il Gelato ont forgé mon sens de l'accueil client, de l'écoute et de la réactivité.",
  },
  {
    id: 'formation',
    index: '03',
    label: 'Formation',
    shortTitle: 'Parcours académique & langues',
    durationHint: '~19 s',
    speechText:
      "Sur le plan académique, je prépare en 2025 et 2026 un Master 1 Communication en cursus Full English à l'EFAP Paris. Auparavant, j'ai obtenu mon Bachelor Design graphique à l'ESDAC d'Aix-en-Provence, de 2022 à 2025, après un baccalauréat avec option Histoire de l'art au lycée Fesch d'Ajaccio. Je parle français, anglais couramment, et j'ai des notions d'italien.",
  },
  {
    id: 'logiciels',
    index: '04',
    label: 'Logiciels',
    shortTitle: 'Suite Adobe & savoir-faire',
    durationHint: '~20 s',
    speechText:
      "Pour donner vie aux projets, je maîtrise au quotidien cinq logiciels clés de la suite Adobe : Photoshop pour la retouche et l'image, Illustrator pour l'identité vectorielle, InDesign pour l'édition print, ainsi que Premiere Pro et After Effects pour le montage vidéo et le motion design. J'associe ces outils à une solide culture sport et médias, au marketing digital et au travail éditorial visuel.",
  },
  {
    id: 'contact',
    index: '05',
    label: 'Contact',
    shortTitle: 'Me contacter',
    durationHint: '~15 s',
    speechText:
      "Curieux, rigoureux et engagé, je serais ravi d'échanger avec vous autour d'une opportunité d'alternance ou de stage en communication ou en marketing. Vous pouvez m'écrire à joseph point achard arobase icloud point com, ou me joindre au 07 87 71 12 30. À très bientôt !",
  },
];

export const LIVE_QUICK_QUESTIONS = [
  'Parle-moi de ton expérience chez M6',
  'Quels logiciels maîtrises-tu le mieux ?',
  'Pourquoi ce lien entre design graphique et communication ?',
  'Quel type de stage ou alternance recherches-tu ?',
];
