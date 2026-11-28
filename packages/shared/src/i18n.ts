export type AppLanguage = "en" | "yo" | "ig" | "es" | "fr";

export interface AppStrings {
  tabs: { speak: string; activity: string; vault: string };
  speak: {
    title: string;
    hiPrefix: string;
    subtitle: string;
    balance: string;
    spentToday: string;
    ready: string;
    frozen: string;
    noFunds: string;
    holdToSpeak: string;
    holdHintWeb: string;
    holdHintMobile: string;
    listening: string;
    letGo: string;
    checking: string;
    checkingSub: string;
    paid: string;
    paidSub: string;
    stopped: string;
    stoppedSub: string;
    frozenSub: string;
    emptyVault: string;
    addFunds: string;
  };
  activity: {
    all: string;
    paid: string;
    stopped: string;
    frozen: string;
    today: string;
    yesterday: string;
    live: string;
    empty: string;
  };
  settings: {
    profile: string;
    yourProfile: string;
    username: string;
    avatarColour: string;
    voice: string;
    liveWords: string;
    security: string;
    fingerprint: string;
    lockNow: string;
    appearance: string;
    matchDevice: string;
    darkMode: string;
    language: string;
    wallet: string;
    disconnect: string;
    support: string;
    help: string;
    about: string;
    devnetNote: string;
  };
  onboarding: {
    chooseLanguage: string;
    languageSub: string;
    continueBtn: string;
  };
}

const EN: AppStrings = {
  tabs: { speak: "Speak", activity: "Activity", vault: "Vault" },
  speak: {
    title: "Speak to pay",
    hiPrefix: "Hi",
    subtitle: "Say what you want to pay for. I check the page and your limits first.",
    balance: "Balance",
    spentToday: "Spent today",
    ready: "Ready",
    frozen: "Frozen",
    noFunds: "No funds",
    holdToSpeak: "Hold to speak",
    holdHintWeb: "Hold the button (or Space), speak, then let go",
    holdHintMobile: "Press and hold, speak, then let go",
    listening: "Listening…",
    letGo: "Let go when you're done",
    checking: "Checking…",
    checkingSub: "Transcribing, verifying the page and your limits",
    paid: "Paid",
    paidSub: "Inside your limits · receipt saved",
    stopped: "Stopped",
    stoppedSub: "Nothing was sent",
    frozenSub: "Your agent can no longer spend",
    emptyVault: "Your vault is empty. Add funds before your first payment.",
    addFunds: "Add funds",
  },
  activity: {
    all: "All",
    paid: "Paid",
    stopped: "Stopped",
    frozen: "Frozen",
    today: "Today",
    yesterday: "Yesterday",
    live: "Live",
    empty: "Nothing yet. Payments, stops and freezes show up here.",
  },
  settings: {
    profile: "Profile",
    yourProfile: "Your profile",
    username: "Username",
    avatarColour: "Avatar colour",
    voice: "Voice",
    liveWords: "Show my words as I speak",
    security: "Security",
    fingerprint: "Unlock with fingerprint",
    lockNow: "Lock now",
    appearance: "Appearance",
    matchDevice: "Match my device",
    darkMode: "Dark mode",
    language: "Language",
    wallet: "Wallet",
    disconnect: "Disconnect",
    support: "Support",
    help: "Help & support",
    about: "About SpeakPay",
    devnetNote: "Devnet · no real funds",
  },
  onboarding: {
    chooseLanguage: "Choose your language",
    languageSub: "You can change it any time in Settings.",
    continueBtn: "Continue",
  },
};

const DICTIONARY: Record<AppLanguage, AppStrings> = {
  en: EN,
  yo: {
    tabs: { speak: "Sọ̀rọ̀", activity: "Ìṣe", vault: "Àpótí" },
    speak: {
      title: "Sọ̀rọ̀ láti sanwó",
      hiPrefix: "Pẹ̀lẹ́",
      subtitle: "Sọ ohun tí o fẹ́ sanwó fún. Màá ṣàyẹ̀wò ojú-ewé náà àti ààlà rẹ lákọ̀ọ́kọ́.",
      balance: "Ìṣúra",
      spentToday: "Ìnáwó lónìí",
      ready: "Ṣetán",
      frozen: "Dì",
      noFunds: "Kò sí owó",
      holdToSpeak: "Dì mú láti sọ̀rọ̀",
      holdHintWeb: "Tẹ bọ́tìnì náà mú (tabi Space), sọ̀rọ̀, lẹ́yìn náà fi sílẹ̀",
      holdHintMobile: "Tẹ̀ ẹ́ mú, sọ̀rọ̀, lẹ́yìn náà fi sílẹ̀",
      listening: "Ń fetísílẹ̀…",
      letGo: "Fi sílẹ̀ nígbà tí o bá parí",
      checking: "Ń ṣàyẹ̀wò…",
      checkingSub: "Ń túmọ̀ ohùn, ń ṣàyẹ̀wò ojú-ewé àti ààlà rẹ",
      paid: "Ti sanwó",
      paidSub: "Nínú ààlà rẹ · ìwé-ẹ̀rí ti fipamọ́",
      stopped: "Ti dáwọ́ dúró",
      stoppedSub: "Kò sí owó tí a fi ránṣẹ́",
      frozenSub: "Aṣojú rẹ kò lè ná owó mọ́",
      emptyVault: "Àpótí rẹ ṣófo. Fi owó kún un kí o tó sanwó àkọ́kọ́.",
      addFunds: "Fi owó kún un",
    },
    activity: {
      all: "Gbogbo",
      paid: "Ti san",
      stopped: "Ti dúró",
      frozen: "Dì",
      today: "Lónìí",
      yesterday: "Àná",
      live: "Lọ́wọ́lọ́wọ́",
      empty: "Kò tíì sí ìṣẹ̀lẹ̀ kankan. Ìsanwó àti ìdádúró yóò hàn níbí.",
    },
    settings: {
      profile: "Àkọsílẹ̀",
      yourProfile: "Àkọsílẹ̀ rẹ",
      username: "Orúkọ olùmúlò",
      avatarColour: "Àwọ̀ àwòrán",
      voice: "Ohùn",
      liveWords: "Fi ọ̀rọ̀ mi hàn bí mo ṣe ń sọ̀rọ̀",
      security: "Ààbò",
      fingerprint: "Ṣí pẹ̀lú ìka",
      lockNow: "Tì í báyìí",
      appearance: "Ìrísí",
      matchDevice: "Bá ẹ̀rọ mu",
      darkMode: "Ìpo òkùnkùn",
      language: "Èdè",
      wallet: "Àpò owó",
      disconnect: "Yọ kúrò",
      support: "Ìrànlọ́wọ́",
      help: "Ìrànlọ́wọ́ & àtìlẹ́yìn",
      about: "Nípa SpeakPay",
      devnetNote: "Devnet · kì í ṣe owó gidi",
    },
    onboarding: {
      chooseLanguage: "Yan èdè rẹ",
      languageSub: "O lè yí i padà nígbàkugbà nínú Ètò.",
      continueBtn: "Tẹ̀síwájú",
    },
  },
  ig: {
    tabs: { speak: "Kwuo", activity: "Ọrụ", vault: "Igbe" },
    speak: {
      title: "Kwuo okwu iji kwụọ ụgwọ",
      hiPrefix: "Ndewo",
      subtitle: "Kwuo ihe ịchọrọ ịkwụ ụgwọ maka ya. Aga m enyocha ibe ahụ na oke gị na mbụ.",
      balance: "Ego fọdụrụ",
      spentToday: "Ego ejiri taa",
      ready: "Dị njikere",
      frozen: "Akpọchiri",
      noFunds: "Enweghị ego",
      holdToSpeak: "Jide iji kwuo okwu",
      holdHintWeb: "Jide bọtịnụ (ma ọ bụ Space), kwuo okwu, wee hapụ",
      holdHintMobile: "Pịa ma jide, kwuo okwu, wee hapụ",
      listening: "Na-ege ntị…",
      letGo: "Hapụ mgbe ị mechara",
      checking: "Na-enyocha…",
      checkingSub: "Na-asụgharị okwu, na-enyocha ibe na oke gị",
      paid: "Akwụọla",
      paidSub: "N'ime oke gị · echekwara akwụkwọ nnata",
      stopped: "Akwụsịla",
      stoppedSub: "Enweghị ego e zipụrụ",
      frozenSub: "Onye nnọchiteanya gị enweghịzi ike imefu ego",
      emptyVault: "Igbe gị tọgbọ chakoo. Tinye ego tupu ịkwụ ụgwọ mbụ gị.",
      addFunds: "Tinye ego",
    },
    activity: {
      all: "Niile",
      paid: "Akwụọla",
      stopped: "Akwụsịla",
      frozen: "Akpọchiri",
      today: "Taa",
      yesterday: "Ụnyaahụ",
      live: "Ugbu a",
      empty: "Enwebeghị ihe ọ bụla. Ịkwụ ụgwọ na nkwụsị ga-apụta ebe a.",
    },
    settings: {
      profile: "Profaịlụ",
      yourProfile: "Profaịlụ gị",
      username: "Aha njirimara",
      avatarColour: "Agba foto",
      voice: "Olu",
      liveWords: "Gosi okwu m ka m na-ekwu",
      security: "Nchedo",
      fingerprint: "Mepee na mkpịsị aka",
      lockNow: "Kpọchie ugbu a",
      appearance: "Ọdịdị",
      matchDevice: "Dakọọ na ngwaọrụ",
      darkMode: "Ọnọdụ gbara ọchịchịrị",
      language: "Asụsụ",
      wallet: "Obere akpa ego",
      disconnect: "Kwụpụ",
      support: "Nkwado",
      help: "Enyemaka & nkwado",
      about: "Gbasara SpeakPay",
      devnetNote: "Devnet · ọ bụghị ezigbo ego",
    },
    onboarding: {
      chooseLanguage: "Họrọ asụsụ gị",
      languageSub: "Ị nwere ike ịgbanwe ya mgbe ọ bụla na Ntọala.",
      continueBtn: "Gaa n'ihu",
    },
  },
  es: {
    tabs: { speak: "Hablar", activity: "Actividad", vault: "Bóveda" },
    speak: {
      title: "Habla para pagar",
      hiPrefix: "Hola",
      subtitle: "Di qué quieres pagar. Primero verifico la página y tus límites.",
      balance: "Saldo",
      spentToday: "Gastado hoy",
      ready: "Listo",
      frozen: "Congelada",
      noFunds: "Sin fondos",
      holdToSpeak: "Mantén para hablar",
      holdHintWeb: "Mantén pulsado (o Espacio), habla y suelta",
      holdHintMobile: "Mantén presionado, habla y suelta",
      listening: "Escuchando…",
      letGo: "Suelta cuando termines",
      checking: "Verificando…",
      checkingSub: "Transcribiendo, verificando la página y tus límites",
      paid: "Pagado",
      paidSub: "Dentro de tus límites · recibo guardado",
      stopped: "Detenido",
      stoppedSub: "No se envió nada",
      frozenSub: "Tu agente ya no puede gastar",
      emptyVault: "Tu bóveda está vacía. Añade fondos antes de tu primer pago.",
      addFunds: "Añadir fondos",
    },
    activity: {
      all: "Todo",
      paid: "Pagado",
      stopped: "Detenido",
      frozen: "Congelada",
      today: "Hoy",
      yesterday: "Ayer",
      live: "En vivo",
      empty: "Aún no hay actividad. Los pagos y bloqueos aparecerán aquí.",
    },
    settings: {
      profile: "Perfil",
      yourProfile: "Tu perfil",
      username: "Usuario",
      avatarColour: "Color de avatar",
      voice: "Voz",
      liveWords: "Mostrar mis palabras mientras hablo",
      security: "Seguridad",
      fingerprint: "Desbloquear con huella",
      lockNow: "Bloquear ahora",
      appearance: "Apariencia",
      matchDevice: "Igual que el dispositivo",
      darkMode: "Modo oscuro",
      language: "Idioma",
      wallet: "Billetera",
      disconnect: "Desconectar",
      support: "Soporte",
      help: "Ayuda y soporte",
      about: "Acerca de SpeakPay",
      devnetNote: "Devnet · sin fondos reales",
    },
    onboarding: {
      chooseLanguage: "Elige tu idioma",
      languageSub: "Puedes cambiarlo en cualquier momento en Ajustes.",
      continueBtn: "Continuar",
    },
  },
  fr: {
    tabs: { speak: "Parler", activity: "Activité", vault: "Coffre" },
    speak: {
      title: "Parlez pour payer",
      hiPrefix: "Bonjour",
      subtitle: "Dites ce que vous voulez payer. Je vérifie d'abord la page et vos limites.",
      balance: "Solde",
      spentToday: "Dépensé aujourd'hui",
      ready: "Prêt",
      frozen: "Gelé",
      noFunds: "Sans fonds",
      holdToSpeak: "Maintenir pour parler",
      holdHintWeb: "Maintenez le bouton (ou Espace), parlez, puis relâchez",
      holdHintMobile: "Appuyez et maintenez, parlez, puis relâchez",
      listening: "Écoute…",
      letGo: "Relâchez lorsque vous avez terminé",
      checking: "Vérification…",
      checkingSub: "Transcription, vérification de la page et de vos limites",
      paid: "Payé",
      paidSub: "Dans vos limites · reçu enregistré",
      stopped: "Bloqué",
      stoppedSub: "Rien n'a été envoyé",
      frozenSub: "Votre agent ne peut plus dépenser",
      emptyVault: "Votre coffre est vide. Ajoutez des fonds avant votre premier paiement.",
      addFunds: "Ajouter des fonds",
    },
    activity: {
      all: "Tout",
      paid: "Payé",
      stopped: "Bloqué",
      frozen: "Gelé",
      today: "Aujourd'hui",
      yesterday: "Hier",
      live: "En direct",
      empty: "Rien pour le moment. Paiements et blocages apparaîtront ici.",
    },
    settings: {
      profile: "Profil",
      yourProfile: "Votre profil",
      username: "Nom d'utilisateur",
      avatarColour: "Couleur d'avatar",
      voice: "Voix",
      liveWords: "Afficher mes mots pendant que je parle",
      security: "Sécurité",
      fingerprint: "Déverrouiller par empreinte",
      lockNow: "Verrouiller maintenant",
      appearance: "Apparence",
      matchDevice: "Suivre l'appareil",
      darkMode: "Mode sombre",
      language: "Langue",
      wallet: "Portefeuille",
      disconnect: "Déconnecter",
      support: "Assistance",
      help: "Aide et support",
      about: "À propos de SpeakPay",
      devnetNote: "Devnet · aucun fonds réel",
    },
    onboarding: {
      chooseLanguage: "Choisissez votre langue",
      languageSub: "Vous pouvez la modifier à tout moment dans les Paramètres.",
      continueBtn: "Continuer",
    },
  },
};

export function getStrings(lang?: string | null): AppStrings {
  if (lang && lang in DICTIONARY) return DICTIONARY[lang as AppLanguage];
  return EN;
}
