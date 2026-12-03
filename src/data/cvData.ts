export type Locale = 'fr' | 'en';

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
  detail?: string;
}

export interface SoftwareItem {
  code: string;
  name: string;
}

export interface ProfileCopy {
  firstName: string;
  lastName: string;
  edition: string;
  domain: string;
  headlineLead: string;
  objective: string;
  motto: string;
  email: string;
  phone: string;
  phoneHref: string;
  location: string;
  country: string;
  mobility: string;
  pdfUrl: string;
}

export interface UiCopy {
  pageTitle: string;
  curriculumLabel: string;
  navAriaLabel: string;
  heroKickerPresentation: string;
  heroKickerSchool: string;
  listenCv: string;
  pauseReading: string;
  pauseShort: string;
  liveInterview: string;
  askOutLoud: string;
  orbTitle: string;
  orbSubtitle: string;
  orbBadge: string;
  vocalSummaryTitle: string;
  vocalSummarySubtitle: string;
  chaptersCount: string;
  printableVersion: string;
  downloadPdf: string;
  openOriginalPdf: string;
  copied: string;
  copyEmailAria: string;
  copyPhoneAria: string;
  sectionExperiences: string;
  sectionEducationAndSkills: string;
  sectionEducation: string;
  skillsHeading: string;
  languagesHeading: string;
  sectionSoftware: string;
  softwareSubtitle: string;
  sectionContact: string;
  contactBody: string;
  sendEmail: string;
  emailLabel: string;
  phoneLabel: string;
  locationLabel: string;
  listenSection: string;
  loadingAudio: string;
  footerCopyright: string;
  backToTop: string;
  player: {
    ariaLabel: string;
    seekAria: string;
    prevSection: string;
    nextSection: string;
    playSection: string;
    pauseSection: string;
    retry: string;
    errorLabel: string;
    synthesizing: string;
    playing: string;
    paused: string;
    rateAria: string;
    rateTitle: string;
    closeAria: string;
    closeTitle: string;
    genericAudioError: string;
  };
  live: {
    kicker: string;
    title: string;
    closeAria: string;
    subtitle: string;
    languageLabel: string;
    statusConnecting: string;
    statusSpeaking: string;
    statusMuted: string;
    statusListening: string;
    statusError: string;
    statusReady: string;
    startBtn: string;
    muteBtn: string;
    unmuteBtn: string;
    endBtn: string;
    micUnavailableWarning: string;
    wsError: string;
    startError: string;
    sessionError: string;
    quickQuestionsLabel: string;
    quickQuestionsHintIdle: string;
    quickQuestionsHintLive: string;
    transcriptEmpty: string;
    speakerUser: string;
    speakerAssistant: string;
  };
}

const SHARED_CONTACT = {
  firstName: 'Joseph',
  lastName: 'Achard',
  email: 'joseph.achard@icloud.com',
  phone: '07 87 71 12 30',
  phoneHref: '+33787711230',
  pdfUrl: `${import.meta.env.BASE_URL}assets/aistudio/CV_Joseph_Achard_6d0e7502.pdf`,
};

export const CV_PROFILE_BY_LOCALE: Record<Locale, ProfileCopy> = {
  fr: {
    ...SHARED_CONTACT,
    edition: 'N° 01 — Édition 2026',
    domain: 'Communication & Marketing',
    headlineLead:
      "Designer graphique de formation, étudiant en communication : je relie la stratégie et la création, de l'identité visuelle au contenu vidéo.",
    objective:
      'Recherche un stage de 4 à 6 mois en communication / marketing, dès mars 2027.',
    motto: '« Curieux, rigoureux, engagé. »',
    location: 'Paris 6e',
    country: 'France',
    mobility: 'Paris 6e',
  },
  en: {
    ...SHARED_CONTACT,
    edition: 'No. 01 — 2026 Edition',
    domain: 'Communication & Marketing',
    headlineLead:
      'Trained in graphic design, studying communication: I bridge strategy and creative craft, from visual identity to video content.',
    objective:
      'Looking for a 4 to 6-month internship in communication / marketing, from March 2027.',
    motto: '“Curious, rigorous, committed.”',
    location: 'Paris 6th',
    country: 'France',
    mobility: 'Paris 6th',
  },
};

export const EXPERIENCES_BY_LOCALE: Record<Locale, ExperienceItem[]> = {
  fr: [
    {
      period: '2026',
      organization: 'M6',
      role: 'Communication interne',
      location: 'Paris',
      summary:
        'Portraits de collaborateurs pendant la Coupe du monde 2026.',
      highlights: [],
    },
    {
      period: '2025',
      organization: 'Campus Plex',
      role: 'Stage création graphique',
      location: 'Avril – juin',
      summary:
        'Visuels GoodBarber pour de nouveaux secteurs, adaptation des identités graphiques, cohérence des interfaces.',
      highlights: [],
    },
    {
      period: '2023–24',
      organization: 'Ibento',
      role: 'Création graphique',
      location: 'Ajaccio',
      summary:
        "Supports print et digital, contraintes clients et délais, vie d'une structure créative.",
      highlights: [],
    },
    {
      period: 'Dès 2019',
      organization: "Jobs d'été",
      role: 'Ajaccio',
      summary:
        'Cappai Jet, Il Gelato : accueil client, écoute, réactivité.',
      highlights: [],
    },
  ],
  en: [
    {
      period: '2026',
      organization: 'M6 Group',
      role: 'Internal Communication',
      location: 'Paris',
      summary:
        'Employee portraits produced during the 2026 FIFA World Cup.',
      highlights: [],
    },
    {
      period: '2025',
      organization: 'Campus Plex',
      role: 'Graphic Design Intern',
      location: 'April – June',
      summary:
        'GoodBarber visuals for new industry verticals, brand identity adaptation, and UI consistency.',
      highlights: [],
    },
    {
      period: '2023–24',
      organization: 'Ibento',
      role: 'Graphic Design',
      location: 'Ajaccio',
      summary:
        'Print and digital deliverables, client constraints and deadlines, hands-on life inside a creative studio.',
      highlights: [],
    },
    {
      period: 'Since 2019',
      organization: 'Summer Jobs',
      role: 'Ajaccio',
      summary:
        'Cappai Jet, Il Gelato: customer service, active listening, responsiveness.',
      highlights: [],
    },
  ],
};

export const EDUCATION_BY_LOCALE: Record<Locale, EducationItem[]> = {
  fr: [
    {
      period: '2026–27',
      degree: 'Master 2 Communication, Full English',
      school: 'EFAP',
      location: 'Paris',
    },
    {
      period: '2022–25',
      degree: 'Bachelor Design graphique',
      school: 'ESDAC',
      location: 'Aix-en-Provence',
    },
    {
      period: '2019–22',
      degree: "Bac, option Histoire de l'art",
      school: 'Lycée Fesch',
      location: 'Ajaccio',
    },
  ],
  en: [
    {
      period: '2026–27',
      degree: 'Master 2 in Communication, Full English Track',
      school: 'EFAP',
      location: 'Paris',
    },
    {
      period: '2022–25',
      degree: 'Bachelor in Graphic Design',
      school: 'ESDAC',
      location: 'Aix-en-Provence',
    },
    {
      period: '2019–22',
      degree: 'French Baccalauréat, Art History Specialization',
      school: 'Lycée Fesch',
      location: 'Ajaccio',
    },
  ],
};

export const SOFTWARE_TOOLS_BY_LOCALE: Record<Locale, SoftwareItem[]> = {
  fr: [
    {
      code: 'Ps',
      name: 'Photoshop',
    },
    {
      code: 'Ai',
      name: 'Illustrator',
    },
    {
      code: 'Id',
      name: 'InDesign',
    },
    {
      code: 'Pr',
      name: 'Premiere Pro',
    },
    {
      code: 'Ae',
      name: 'After Effects',
    },
  ],
  en: [
    {
      code: 'Ps',
      name: 'Photoshop',
    },
    {
      code: 'Ai',
      name: 'Illustrator',
    },
    {
      code: 'Id',
      name: 'InDesign',
    },
    {
      code: 'Pr',
      name: 'Premiere Pro',
    },
    {
      code: 'Ae',
      name: 'After Effects',
    },
  ],
};

export const SKILLS_BY_LOCALE: Record<Locale, string[]> = {
  fr: [
    'Marketing digital',
    'Design graphique & dessin',
    'Création de contenus',
    'Travail éditorial visuel',
    'Montage vidéo & motion',
    'Culture sport & médias',
  ],
  en: [
    'Digital marketing',
    'Graphic design & drawing',
    'Content creation',
    'Visual editorial work',
    'Video editing & motion',
    'Sports & media culture',
  ],
};

export const LANGUAGES_BY_LOCALE: Record<
  Locale,
  Array<{ name: string; level: string }>
> = {
  fr: [
    { name: 'Français', level: 'Maternelle' },
    { name: 'Anglais', level: 'Courant' },
    { name: 'Italien', level: 'Notions' },
  ],
  en: [
    { name: 'French', level: 'Native' },
    { name: 'English', level: 'Fluent' },
    { name: 'Italian', level: 'Basic' },
  ],
};

export const AUDIO_SECTIONS_BY_LOCALE: Record<Locale, AudioSection[]> = {
  fr: [
    {
      id: 'presentation',
      index: '01',
      label: 'Présentation',
      shortTitle: 'Présentation & profil',
      durationHint: '~24 s',
      speechText:
        "Bonjour, je suis Joseph Achard. Designer graphique de formation et aujourd'hui étudiant en Master 2 Communication Full English à l'EFAP Paris, je relie la stratégie et la création, de l'identité visuelle au contenu vidéo. Basé dans le sixième arrondissement de Paris, je recherche un stage de quatre à six mois en communication et marketing, à partir de mars 2027.",
    },
    {
      id: 'experiences',
      index: '02',
      label: 'Expériences',
      shortTitle: 'Expériences professionnelles',
      durationHint: '~41 s',
      speechText:
        "Côté expériences professionnelles, j'ai collaboré en 2026 avec M6 en communication interne, en réalisant des portraits de collaborateurs pendant la Coupe du monde 2026. En 2025, lors de mon stage en création graphique chez Campus Plex, j'ai conçu des visuels GoodBarber pour de nouveaux secteurs en veillant à l'adaptation des identités graphiques et à la cohérence des interfaces. Entre 2023 et 2024, chez Ibento à Ajaccio, j'ai produit des supports print et digital au rythme d'une structure créative. Et dès 2019, mes jobs d'été chez Cappai Jet et Il Gelato ont forgé mon sens de l'accueil client, de l'écoute et de la réactivité.",
    },
    {
      id: 'formation',
      index: '03',
      label: 'Formation',
      shortTitle: 'Parcours académique & langues',
      durationHint: '~25 s',
      speechText:
        "Sur le plan académique, je prépare en 2026 et 2027 un Master 2 Communication en cursus Full English à l'EFAP Paris. Auparavant, j'ai obtenu mon Bachelor Design graphique à l'ESDAC d'Aix-en-Provence, de 2022 à 2025, après un baccalauréat avec option Histoire de l'art au lycée Fesch d'Ajaccio. Je parle français, anglais couramment, et j'ai des notions d'italien.",
    },
    {
      id: 'logiciels',
      index: '04',
      label: 'Savoir-faire',
      shortTitle: 'Suite Adobe & savoir-faire',
      durationHint: '~25 s',
      speechText:
        "Pour donner vie aux projets, je maîtrise au quotidien cinq logiciels clés de la suite Adobe : Photoshop pour la retouche et l'image, Illustrator pour l'identité vectorielle, InDesign pour l'édition print, ainsi que Premiere Pro et After Effects pour le montage vidéo et le motion design. J'associe ces outils à une solide culture sport et médias, au marketing digital et au travail éditorial visuel.",
    },
    {
      id: 'contact',
      index: '05',
      label: 'Contact',
      shortTitle: 'Me contacter',
      durationHint: '~18 s',
      speechText:
        "Curieux, rigoureux et engagé, je serais ravi d'échanger avec vous autour d'un stage en communication ou en marketing. Vous pouvez m'écrire à joseph point achard arobase icloud point com, ou me joindre au 07 87 71 12 30. À très bientôt !",
    },
  ],
  en: [
    {
      id: 'presentation',
      index: '01',
      label: 'About',
      shortTitle: 'Profile & introduction',
      durationHint: '~22 s',
      speechText:
        "Hello, I'm Joseph Achard. Trained in graphic design and currently pursuing a Full English Master 2 in Communication at EFAP Paris, I bridge strategy and creative craft, from visual identity to video content. Based in the sixth arrondissement of Paris, I am looking for a four to six-month internship in communication and marketing, starting in March 2027.",
    },
    {
      id: 'experiences',
      index: '02',
      label: 'Experience',
      shortTitle: 'Work experience',
      durationHint: '~37 s',
      speechText:
        'On the professional side, in 2026 I worked with M6 Group in internal communication, producing employee portraits during the 2026 World Cup. In 2025, during my graphic design internship at Campus Plex, I designed GoodBarber visuals for new verticals while ensuring brand identity adaptation and interface consistency. From 2023 to 2024 at Ibento in Ajaccio, I created print and digital assets within a creative studio. And since 2019, summer roles at Cappai Jet and Il Gelato sharpened my customer service, listening, and responsiveness.',
    },
    {
      id: 'formation',
      index: '03',
      label: 'Education',
      shortTitle: 'Academic background & languages',
      durationHint: '~25 s',
      speechText:
        'Academically, I am completing a Full English Master 2 in Communication at EFAP Paris for 2026 to 2027. Previously, I earned my Bachelor in Graphic Design at ESDAC in Aix-en-Provence from 2022 to 2025, following a French Baccalauréat with an Art History specialization at Lycée Fesch in Ajaccio. I speak native French, fluent English, and basic Italian.',
    },
    {
      id: 'logiciels',
      index: '04',
      label: 'Skills',
      shortTitle: 'Adobe Suite & skills',
      durationHint: '~22 s',
      speechText:
        'To bring concepts to life, I work daily with five core Adobe Creative Cloud tools: Photoshop for retouching and art direction, Illustrator for vector identity, InDesign for print and editorial layouts, and Premiere Pro alongside After Effects for video editing and motion design. I pair these tools with digital marketing, visual storytelling, and a strong sports and media culture.',
    },
    {
      id: 'contact',
      index: '05',
      label: 'Contact',
      shortTitle: 'Get in touch',
      durationHint: '~15 s',
      speechText:
        'Curious, rigorous, and committed, I would be delighted to discuss an internship in communication or marketing. You can reach me by email at joseph dot achard at icloud dot com, or by phone at plus 33 7 87 71 12 30. Speak soon!',
    },
  ],
};

export const LIVE_QUICK_QUESTIONS_BY_LOCALE: Record<Locale, string[]> = {
  fr: [
    'Parle-moi de ton expérience chez M6',
    'Quels logiciels maîtrises-tu le mieux ?',
    'Pourquoi ce lien entre design graphique et communication ?',
    'Quel stage recherches-tu ?',
  ],
  en: [
    'Tell me about your experience at M6',
    'Which Adobe tools are your strongest?',
    'How does your graphic design background support communication?',
    'What kind of internship are you looking for?',
  ],
};

export const UI_COPY: Record<Locale, UiCopy> = {
  fr: {
    pageTitle: 'Joseph Achard — CV Vocal | Communication & Design Graphique',
    curriculumLabel: 'Curriculum Vitae',
    navAriaLabel: 'Navigation principale',
    heroKickerPresentation: 'Présentation',
    heroKickerSchool: 'Master 2 EFAP Paris',
    listenCv: 'Écouter mon CV',
    pauseReading: 'Mettre la lecture en pause',
    pauseShort: 'Mettre en pause',
    liveInterview: 'Poser une question à voix haute',
    askOutLoud: 'Parler à mon CV',
    orbTitle: 'Posez-moi une question',
    orbSubtitle: 'Je vous réponds à voix haute, en direct. Cliquez et parlez.',
    orbBadge: 'En direct · FR / EN',
    vocalSummaryTitle: 'Écouter mon CV',
    vocalSummarySubtitle: 'Cinq chapitres lus à voix haute, environ 2 min.',
    chaptersCount: '5 chapitres',
    printableVersion: 'Version imprimable',
    downloadPdf: 'Télécharger le PDF',
    openOriginalPdf: 'Ouvrir le PDF original',
    copied: 'Copié',
    copyEmailAria: "Copier l'adresse e-mail",
    copyPhoneAria: 'Copier le numéro de téléphone',
    sectionExperiences: 'Expériences',
    sectionEducationAndSkills: 'Formation & savoir-faire',
    sectionEducation: 'Formation',
    skillsHeading: 'Savoir-faire',
    languagesHeading: 'Langues',
    sectionSoftware: 'Outils',
    softwareSubtitle:
      'Suite Adobe Creative Cloud · Identité visuelle, édition print, montage vidéo et motion design.',
    sectionContact: 'Contact',
    contactBody:
      'Je cherche un stage de 4 à 6 mois en communication / marketing à Paris, dès mars 2027. Écrivez-moi, appelez-moi, ou posez-moi vos questions à voix haute : mon CV vous répond.',
    sendEmail: 'Envoyer un e-mail',
    emailLabel: 'E-mail',
    phoneLabel: 'Téléphone',
    locationLabel: 'Localisation',
    listenSection: 'Écouter',
    loadingAudio: 'Chargement...',
    footerCopyright: '© 2026 Joseph Achard',
    backToTop: 'Haut de page',
    player: {
      ariaLabel: 'Lecteur audio du CV',
      seekAria: 'Position dans la lecture audio',
      prevSection: 'Section précédente',
      nextSection: 'Section suivante',
      playSection: 'Lire la section',
      pauseSection: 'Mettre en pause',
      retry: 'Réessayer',
      errorLabel: 'Erreur de lecture',
      synthesizing: 'Synthèse vocale...',
      playing: 'Lecture en cours',
      paused: 'En pause',
      rateAria: 'Vitesse de lecture',
      rateTitle: 'Changer la vitesse de lecture',
      closeAria: 'Fermer le lecteur audio',
      closeTitle: 'Fermer le lecteur',
      genericAudioError: 'Impossible de lire cette section audio.',
    },
    live: {
      kicker: 'Entretien vocal, en français ou en anglais',
      title: 'Échanger en direct avec le CV de Joseph Achard',
      closeAria: "Fermer l'entretien vocal",
      subtitle:
        'Parlez librement en français ou en anglais à propos de ses expériences, de sa formation ou de ses outils.',
      languageLabel: 'Langue de l’entretien',
      statusConnecting: 'Connexion en cours...',
      statusSpeaking: 'Joseph répond à l’oral',
      statusMuted: 'Connecté · Micro coupé',
      statusListening: 'À l’écoute · Parlez librement',
      statusError: 'Connexion interrompue',
      statusReady: 'Prêt pour un échange vocal en direct',
      startBtn: 'Démarrer l’entretien vocal',
      muteBtn: 'Couper le micro',
      unmuteBtn: 'Réactiver le micro',
      endBtn: 'Terminer',
      micUnavailableWarning:
        'Microphone indisponible ou non autorisé. Vous pouvez tout de même poser une question en cliquant sur une suggestion ci-dessous.',
      wsError:
        'Impossible d’établir la connexion WebSocket avec le serveur vocal.',
      startError: 'Erreur lors du démarrage de la session vocale.',
      sessionError: 'Erreur de connexion à la conversation vocale.',
      quickQuestionsLabel: 'Questions rapides',
      quickQuestionsHintIdle: '(démarrez l’entretien pour cliquer)',
      quickQuestionsHintLive: '(cliquez pour poser à l’oral)',
      transcriptEmpty:
        'La transcription en direct de votre échange apparaîtra ici dès que la conversation aura démarré.',
      speakerUser: 'Recruteur',
      speakerAssistant: 'Joseph Achard',
    },
  },
  en: {
    pageTitle: 'Joseph Achard — Vocal CV | Communication & Graphic Design',
    curriculumLabel: 'Curriculum Vitae',
    navAriaLabel: 'Primary navigation',
    heroKickerPresentation: 'Profile',
    heroKickerSchool: 'Master 2 EFAP Paris',
    listenCv: 'Listen to my CV',
    pauseReading: 'Pause playback',
    pauseShort: 'Pause',
    liveInterview: 'Ask a question out loud',
    askOutLoud: 'Talk to my CV',
    orbTitle: 'Ask me a question',
    orbSubtitle: 'I answer out loud, live. Click and talk.',
    orbBadge: 'Live · FR / EN',
    vocalSummaryTitle: 'Listen to my CV',
    vocalSummarySubtitle: 'Five chapters read aloud, about 2 min.',
    chaptersCount: '5 chapters',
    printableVersion: 'Printable version',
    downloadPdf: 'Download the PDF',
    openOriginalPdf: 'Open original PDF',
    copied: 'Copied',
    copyEmailAria: 'Copy email address',
    copyPhoneAria: 'Copy phone number',
    sectionExperiences: 'Experience',
    sectionEducationAndSkills: 'Education & expertise',
    sectionEducation: 'Education',
    skillsHeading: 'Expertise',
    languagesHeading: 'Languages',
    sectionSoftware: 'Tools',
    softwareSubtitle:
      'Adobe Creative Cloud · Visual identity, editorial print, video editing, and motion design.',
    sectionContact: 'Contact',
    contactBody:
      'I am looking for a 4 to 6-month internship in communication / marketing in Paris, from March 2027. Email me, call me, or ask your questions out loud: my CV answers.',
    sendEmail: 'Send an email',
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    locationLabel: 'Location',
    listenSection: 'Listen',
    loadingAudio: 'Loading...',
    footerCopyright: '© 2026 Joseph Achard',
    backToTop: 'Back to top',
    player: {
      ariaLabel: 'CV audio player',
      seekAria: 'Audio playback position',
      prevSection: 'Previous section',
      nextSection: 'Next section',
      playSection: 'Play section',
      pauseSection: 'Pause',
      retry: 'Retry',
      errorLabel: 'Playback error',
      synthesizing: 'Generating voice...',
      playing: 'Playing',
      paused: 'Paused',
      rateAria: 'Playback speed',
      rateTitle: 'Change playback speed',
      closeAria: 'Close audio player',
      closeTitle: 'Close player',
      genericAudioError: 'Unable to play this audio section.',
    },
    live: {
      kicker: 'Voice interview, in English or French',
      title: 'Speak live with Joseph Achard’s CV',
      closeAria: 'Close voice interview',
      subtitle:
        'Speak naturally in English or French about his experience, education, or Adobe Creative Cloud skills.',
      languageLabel: 'Interview language',
      statusConnecting: 'Connecting...',
      statusSpeaking: 'Joseph is speaking',
      statusMuted: 'Connected · Microphone muted',
      statusListening: 'Listening · Speak freely',
      statusError: 'Connection interrupted',
      statusReady: 'Ready for a live voice conversation',
      startBtn: 'Start voice interview',
      muteBtn: 'Mute mic',
      unmuteBtn: 'Unmute mic',
      endBtn: 'End call',
      micUnavailableWarning:
        'Microphone unavailable or not permitted. You can still ask a question by clicking one of the prompts below.',
      wsError: 'Unable to establish a WebSocket connection with the voice server.',
      startError: 'Error starting the live voice session.',
      sessionError: 'Connection error during the live voice conversation.',
      quickQuestionsLabel: 'Quick questions',
      quickQuestionsHintIdle: '(start the interview to click)',
      quickQuestionsHintLive: '(click to ask aloud)',
      transcriptEmpty:
        'The live transcript of your conversation will appear here once the session begins.',
      speakerUser: 'Recruiter',
      speakerAssistant: 'Joseph Achard',
    },
  },
};
