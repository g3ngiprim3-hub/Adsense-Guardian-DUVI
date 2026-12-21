import { AdPlatformProfile } from '../types';

export const AD_PLATFORMS: AdPlatformProfile[] = [
  {
    id: 'adsense',
    name: 'Google AdSense',
    shortName: 'AdSense',
    aliasNote: 'Monetización web y YouTube (no confundir con Google Ads, que es para anunciantes)',
    ecosystem: 'Google Display & Search',
    tier: 'easy',
    tierLabel: 'Fácil acceso',
    minTraffic: 'Sin mínimo oficial (recomendado 1,000+ visitas/mes)',
    minTrafficNumeric: 1,
    revenueSharePublisher: 68,
    revenueShareNote: '68% contenido display (tras transición a modelo por impresión eCPM)',
    rpmLowUsd: 3,
    rpmHighUsd: 16,
    minPayoutUsd: 100,
    paymentCycle: 'NET-21 (del 21 al 26 de cada mes)',
    approvalTime: '2 días a 2 semanas',
    uxImpactScore: 80,
    cwvScore: 76,
    approvalEaseScore: 82,
    policyStrictnessScore: 88,
    controlScore: 78,
    formats: ['Display responsivo', 'In-article', 'In-feed', 'Anuncios automáticos', 'Viñetas', 'Multiplex'],
    strengths: [
      'Mayor demanda global de anunciantes vía Google Ads en todos los idiomas y países.',
      'No exige un tráfico mínimo oficial para solicitar aprobación.',
      'Pago puntual y confiable mediante transferencia bancaria o cheque al llegar a $100 USD.',
      'Integración directa con Google Analytics 4, Search Console y Privacy & Messaging (CMP certificada).',
      'Modelo eCPM por impresión que estabiliza ingresos frente a variaciones de CTR.'
    ],
    weaknesses: [
      'RPM más bajo que redes premium (Mediavine / Raptive) en nichos competitivos.',
      'Proceso de revisión estricto ante "contenido de poco valor" o sitios recién creados.',
      'Soporte humano limitado para editores pequeños y medios.'
    ],
    policies: [
      'Contenido original, útil y profundo que cumpla con directrices E-E-A-T.',
      'Páginas obligatorias visibles: Política de Privacidad, Contacto, Acerca de nosotros y aviso de cookies.',
      'CMP certificada por Google obligatoria para tráfico del EEE, Reino Unido y Suiza (TCF v2.2).',
      'Archivo ads.txt correctamente configurado en la raíz del dominio.'
    ],
    prohibitions: [
      'Tráfico inválido, clics incentivados o intercambio artificial de visitas.',
      'Contenido raspado (scraped), duplicado o generado masivamente sin revisión editorial.',
      'Promesas engañosas, malware, descargas ilegales o temáticas restringidas para adultos/apuestas sin licencia.'
    ],
    userBenefits: [
      'Anuncios adaptables y relevantes según idioma y contexto sin saturar la lectura.',
      'Controles de categoría para bloquear anunciantes molestos o de baja reputación.',
      'Transparencia con la etiqueta "Anuncios Google" y opciones de privacidad de usuario.'
    ],
    bestFor: 'Sitios informativos, blogs nuevos o en crecimiento, portales de noticias y tráfico global.',
    officialUrl: 'https://adsense.google.com/',
    accentColor: '#0284c7'
  },
  {
    id: 'meta-audience',
    name: 'Meta Audience Network',
    shortName: 'Meta (FB)',
    aliasNote: 'Conocido como "Facebook AdSense" (apps/juegos) · Para anunciar usa Meta Ads Manager',
    ecosystem: 'Meta (Facebook & Instagram)',
    tier: 'medium',
    tierLabel: 'Apps y móvil',
    minTraffic: 'App iOS/Android activa (en web, Instant Articles fue descontinuado)',
    minTrafficNumeric: 15,
    revenueSharePublisher: 70,
    revenueShareNote: 'Variable por subasta in-app (aprox. 60%-70% efectivo tras comisiones)',
    rpmLowUsd: 4,
    rpmHighUsd: 18,
    minPayoutUsd: 100,
    paymentCycle: 'NET-21 mensual',
    approvalTime: '3 a 10 días',
    uxImpactScore: 74,
    cwvScore: 86,
    approvalEaseScore: 60,
    policyStrictnessScore: 90,
    controlScore: 68,
    formats: ['Video recompensado (Rewarded Video)', 'Intersticial', 'Banner nativo', 'Native ads in-app'],
    strengths: [
      'Segmentación social de alta intención proveniente de anunciantes de Facebook e Instagram.',
      'Excelente rendimiento en formatos de video recompensado y monetización de apps móviles.',
      'Integración directa con mediación (bidding) junto a AdMob, AppLovin MAX o Unity LevelPlay.',
      'Complemento ideal cuando se combina con Meta Ads para adquirir y monetizar audiencia móvil.'
    ],
    weaknesses: [
      'Enfocado principalmente en apps móviles; ya no sustituye a AdSense en sitios web estándar tras el cierre de Instant Articles.',
      'Revisiones frecuentes de calidad de app y política de privacidad en Meta Business Manager.',
      'Exige SDK y cumplimiento estricto de políticas de Apple ATT / Google Play.'
    ],
    policies: [
      'Propiedad verificada en Meta Business Manager y cuenta fiscal válida.',
      'Solo inventario móvil aprobado en Google Play o App Store con política de privacidad activa.',
      'Cumplimiento estricto de formatos no intrusivos y transparencia de consentimiento (ATT/GDPR).'
    ],
    prohibitions: [
      'Intersticiales inesperados que provoquen clics accidentales al abrir o cerrar pantallas.',
      'Uso de anuncios en apps web empaquetadas sin valor nativo ni experiencia propia.',
      'Incentivar clics fuera del formato oficial de video recompensado.'
    ],
    userBenefits: [
      'Anuncios recompensados opcionales que permiten desbloquear beneficios sin pagar.',
      'Alta relevancia visual y mejor integración estética con interfaces móviles modernas.'
    ],
    bestFor: 'Aplicaciones móviles, juegos HTML5/nativos y ecosistemas integrados con campañas en Facebook e Instagram.',
    officialUrl: 'https://www.facebook.com/audiencenetwork/',
    accentColor: '#2563eb'
  },
  {
    id: 'ezoic',
    name: 'Ezoic',
    shortName: 'Ezoic',
    aliasNote: 'Socio certificado de Google Publishing (compatible con AdSense vía Mediation)',
    ecosystem: 'Google AdX + Header Bidding',
    tier: 'easy',
    tierLabel: 'Fácil acceso',
    minTraffic: 'Sin mínimo rígido (Access Now para <10k visitas/mes)',
    minTrafficNumeric: 10,
    revenueSharePublisher: 90,
    revenueShareNote: '90% en plan estándar (o 100% con retención de un espacio publicitario en tiers bajos)',
    rpmLowUsd: 6,
    rpmHighUsd: 24,
    minPayoutUsd: 20,
    paymentCycle: 'NET-30 mensual (umbral bajo de $20 USD)',
    approvalTime: '1 a 3 semanas',
    uxImpactScore: 66,
    cwvScore: 60,
    approvalEaseScore: 76,
    policyStrictnessScore: 80,
    controlScore: 84,
    formats: ['Display multiauction', 'Anclas/Sticky', 'Placeholder testing', 'Video Humix', 'Mediación AdSense'],
    strengths: [
      'Permite acceder a demanda Google AdX y Header Bidding desde tráfico inicial.',
      'Pruebas multivariantes automáticas de ubicación y densidad publicitaria por sesión.',
      'Umbral mínimo de pago muy bajo ($20 USD) vía PayPal, Wise o transferencia.',
      'Permite conservar AdSense activo mediante la función de Mediación.'
    ],
    weaknesses: [
      'Puede impactar LCP/INP si no se configuran correctamente los scripts de carga diferida y caché.',
      'La curva de aprendizaje técnica (DNS/Cloudflare/placeholders) es mayor que AdSense.',
      'Los anuncios automáticos agresivos pueden deteriorar la estética si no se limitan.'
    ],
    policies: [
      'Cumplir políticas de Google AdSense/AdX (originalidad, seguridad de marca y ads.txt actualizado).',
      'Integración mediante DNS/Cloudflare o plugin oficial con scripts activos.',
      'Superar verificación de calidad de dominio y tráfico orgánico legítimo.'
    ],
    prohibitions: [
      'Tráfico comprado de baja calidad, bots o redirecciones forzadas.',
      'Páginas vacías, contenido con copyright o temáticas prohibidas por Google.'
    ],
    userBenefits: [
      'Ajuste progresivo de densidad según rebote y tiempo de permanencia por visitante.',
      'Mejor control de velocidad cuando se optimiza con placeholders manuales limpios.'
    ],
    bestFor: 'Sitios de contenido en crecimiento (5k–50k visitas/mes) que desean superar el RPM básico de AdSense.',
    officialUrl: 'https://www.ezoic.com/',
    accentColor: '#059669'
  },
  {
    id: 'mediavine',
    name: 'Mediavine / Journey',
    shortName: 'Mediavine',
    aliasNote: 'Mediavine (50k sesiones) · Journey by Mediavine (desde ~10k sesiones)',
    ecosystem: 'Red Gestionada + SSPs Premium',
    tier: 'medium',
    tierLabel: 'Tráfico medio',
    minTraffic: '50,000 sesiones/mes (o ~10,000 con Journey by Mediavine)',
    minTrafficNumeric: 50,
    revenueSharePublisher: 75,
    revenueShareNote: '75% base hasta 80%-85% por volumen y lealtad',
    rpmLowUsd: 16,
    rpmHighUsd: 42,
    minPayoutUsd: 25,
    paymentCycle: 'NET-65 mensual',
    approvalTime: '2 a 6 semanas',
    uxImpactScore: 86,
    cwvScore: 84,
    approvalEaseScore: 44,
    policyStrictnessScore: 92,
    controlScore: 76,
    formats: ['Display optimizado lazy-load', 'Adhesion/Sticky', 'Video player nativo', 'Grow identity'],
    strengths: [
      'Altos RPM consistentes especialmente con tráfico Tier-1 (EE. UU., Reino Unido, Canadá, Australia).',
      'Fuerte enfoque en Core Web Vitals con carga diferida inteligente.',
      'Herramienta Grow integrada para preparar datos de primera mano ante la era sin cookies de terceros.',
      'Excelente relación ingresos vs experiencia de lectura.'
    ],
    weaknesses: [
      'Requisito estricto de tráfico en mercados Tier-1 y contenido largo/editorial.',
      'Ciclo de pago NET-65 más largo que AdSense o Ezoic.',
      'No acepta fácilmente portales de noticias breves ni agregadores.'
    ],
    policies: [
      'Mínimo 50k sesiones/mes verificadas en GA4 (o elegibilidad en Journey mediante Grow).',
      'Contenido 100% original de estilo editorial (recetas, hogar, viajes, finanzas, estilo de vida).',
      'Buen estado de cumplimiento previo con Google AdSense (sin bans activos).'
    ],
    prohibitions: [
      'Plagio, tráfico artificial o contenido masivo de baja curaduría.',
      'Infracciones de seguridad de marca o exceso de enlaces afiliados engañosos.'
    ],
    userBenefits: [
      'Anuncios ligeros con reserva de espacio CSS que minimiza saltos visuales (CLS).',
      'Menor saturación de pantalla gracias a RPM altos que no obligan a llenar cada párrafo.'
    ],
    bestFor: 'Blogs consolidados de nicho editorial (recetas, tech, viajes, educación) con audiencia de alto valor.',
    officialUrl: 'https://www.mediavine.com/',
    accentColor: '#0d9488'
  },
  {
    id: 'raptive',
    name: 'Raptive (antes AdThrive)',
    shortName: 'Raptive',
    aliasNote: 'Orientado a editores consolidados con fuerte audiencia de EE. UU.',
    ecosystem: 'Gestión Premium Multi-SSP',
    tier: 'premium',
    tierLabel: 'Premium',
    minTraffic: '100,000 visitas de página/mes (mayoría tráfico Tier-1)',
    minTrafficNumeric: 100,
    revenueSharePublisher: 75,
    revenueShareNote: '75% estándar con garantías y soporte dedicado',
    rpmLowUsd: 22,
    rpmHighUsd: 55,
    minPayoutUsd: 25,
    paymentCycle: 'NET-45 mensual',
    approvalTime: '2 a 5 semanas',
    uxImpactScore: 88,
    cwvScore: 82,
    approvalEaseScore: 30,
    policyStrictnessScore: 95,
    controlScore: 80,
    formats: ['Display premium', 'Video sticky optimizado', 'Newsletter monetization', 'Acuerdos PMP directos'],
    strengths: [
      'Uno de los RPM más altos de la industria gracias a acuerdos directos (PMP) con grandes marcas.',
      'Equipo dedicado de optimización de ingresos, rendimiento y estrategia de correo/comunidad.',
      'Pago garantizado e historial sólido de transparencia con editores.',
      'Protección avanzada de identidad y cookies de primera parte.'
    ],
    weaknesses: [
      'Barrera de entrada muy alta (100k páginas vistas/mes y alta proporción de EE. UU./UK/CA).',
      'Proceso selectivo de aprobación y permanencia.',
      'Menor utilidad para audiencias exclusivamente hispanohablantes sin tráfico anglosajón.'
    ],
    policies: [
      '100,000+ visitas/mes verificadas en Google Analytics y mayoría de audiencia en países Tier-1.',
      'Sitio libre de infracciones en Google AdSense y reputación editorial probada.',
      'Contenido original, actualizado frecuentemente y seguro para marcas premium.'
    ],
    prohibitions: [
      'Picos inexplicables de tráfico social/pagado sin retención orgánica.',
      'Sitios de descargas, foros sin moderación o contenido polémico no apto para marcas.'
    ],
    userBenefits: [
      'Anuncios de marcas reconocidas de alta calidad visual y baja intrusividad.',
      'Mejor velocidad percibida gracias a optimización continua por ingenieros dedicados.'
    ],
    bestFor: 'Medios digitales consolidados, sitios de autoridad y marcas editoriales de alto tráfico.',
    officialUrl: 'https://raptive.com/',
    accentColor: '#4f46e5'
  },
  {
    id: 'taboola',
    name: 'Taboola / Redes Nativas',
    shortName: 'Taboola',
    aliasNote: 'Publicidad nativa de descubrimiento (funciona para monetizar y para captar tráfico)',
    ecosystem: 'Native Discovery Network',
    tier: 'premium',
    tierLabel: 'Alto tráfico',
    minTraffic: 'Aprox. 500,000+ visitas/mes (red directa; alternativas como MGID desde 3k/día)',
    minTrafficNumeric: 120,
    revenueSharePublisher: 55,
    revenueShareNote: 'Modelo negociado CPC/CPM (aprox. 50%-65% para editor según volumen)',
    rpmLowUsd: 3,
    rpmHighUsd: 12,
    minPayoutUsd: 100,
    paymentCycle: 'NET-45 mensual',
    approvalTime: '1 a 3 semanas',
    uxImpactScore: 52,
    cwvScore: 68,
    approvalEaseScore: 48,
    policyStrictnessScore: 76,
    controlScore: 64,
    formats: ['Widgets "También te puede interesar"', 'Feed continuo inferior', 'Intercambio de tráfico editorial'],
    strengths: [
      'Excelente como complemento adicional al final del artículo junto a AdSense o Mediavine.',
      'Potente herramienta bidireccional: permite recircular lectores internos y comprar tráfico escalable.',
      'Buen desempeño en noticias virales, entretenimiento y portales de actualidad.'
    ],
    weaknesses: [
      'Impacto visual notable en percepción de marca si no se filtran anunciantes sensacionalistas.',
      'Contratos de exclusividad habituales en widgets nativos.',
      'Requisitos elevados para editores directos en Taboola (MGID/Revcontent son más accesibles).'
    ],
    policies: [
      'Volumen alto y constante de lectores recurrentes verificados.',
      'Aprobación editorial de titulares y páginas de destino.',
      'Etiquetado claro de contenido patrocinado según normas de transparencia.'
    ],
    prohibitions: [
      'Clickbait engañoso que no cumpla la promesa de la página de aterrizaje.',
      'Páginas de suplantación, productos milagro o claims médicos no verificados.'
    ],
    userBenefits: [
      'Recomendaciones de lectura relacionadas que pueden extender el descubrimiento al final del texto.',
      'Integración visual adaptable al diseño del feed cuando el editor cura las fuentes.'
    ],
    bestFor: 'Portales de noticias de alto volumen, medios digitales y campañas nativas de descubrimiento.',
    officialUrl: 'https://www.taboola.com/',
    accentColor: '#d97706'
  }
];
