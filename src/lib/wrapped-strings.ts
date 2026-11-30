import type { Locale } from './i18n';

/** Zürich HB → Genève by IC, and Zürich → Bern as the crow flies: the story's yardsticks. */
export const TRAIN_ZH_GE_S = 2 * 3600 + 50 * 60;
export const ZH_BE_M = 95_000;

const n = (x: number) => new Intl.NumberFormat('de-CH').format(x);
const d1 = (x: number) => new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 }).format(x);
const plural = (k: number, one: string, many: string) => (k === 1 ? one : many);

export type WrappedStrings = {
  months: string[];
  duration: (s: number) => string;
  intro: { your: string; on: string; eyebrow: string };
  time: { eyebrow: string; trains: (k: number) => string; none: string };
  distance: { eyebrow: string; sub: string; bern: (k: number) => string };
  rides: { eyebrow: string; unit: (k: number) => string; days: (k: number) => string; perDay: (x: number) => string };
  streak: { eyebrow: string; unit: (k: number) => string; sub: (k: number) => string };
  rank: {
    eyebrow: string;
    of: (of: number) => string;
    top: (p: number) => string;
    hidden: string;
    none: string;
  };
  route: {
    eyebrowFirst: string;
    eyebrowBest: string;
    rankOf: (rank: number, of: number) => string;
    alone: string;
    fastestOf: (k: number) => string;
    hidden: string;
    none: string;
  };
  longest: { eyebrow: string; inMonth: (m: string) => string };
  money: { eyebrow: string; sub: string; tickets: (chf: string) => string };
  fees: { eyebrow: string; on: (k: number) => string; zero: string; zeroSub: string };
  outro: { title: string; cta: string; time: string; rides: string; distance: string; saved: string; rank: string };
  ui: {
    title: string;
    lede: string;
    example: string;
    loginCta: string;
    year: string;
    make: string;
    making: (p: number) => string;
    share: string;
    download: string;
    again: string;
    hideStations: string;
    hideStationsHint: string;
    shareText: string;
    noVideo: string;
    shareFailed: string;
    noRides: (y: number) => string;
    tap: string;
    pause: string;
    play: string;
    promoTitle: (y: number) => string;
    promoBody: string;
    promoBodyGuest: string;
    promoCta: string;
    promoCtaGuest: string;
    modeOne: string;
    modeSlides: string;
    modeHint: string;
    clips: (k: number) => string;
  };
};

const en: WrappedStrings = {
  months: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  duration: (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${n(h)}h ${String(m).padStart(2, '0')} min` : `${m} min`;
  },
  intro: { your: 'Your', on: 'on Publi', eyebrow: 'publimaxxing wrapped' },
  time: {
    eyebrow: 'Time in the saddle',
    trains: (k) => `That's ${d1(k)}× Zürich → Genève by train.`,
    none: 'Every minute counts.',
  },
  distance: {
    eyebrow: 'Distance',
    sub: 'Station to station, as the crow flies.',
    bern: (k) => `About ${d1(k)}× Zürich → Bern.`,
  },
  rides: {
    eyebrow: 'Rides',
    unit: (k) => plural(k, 'ride', 'rides'),
    days: (k) => `on ${n(k)} ${plural(k, 'day', 'days')}`,
    perDay: (x) => `${d1(x)} rides a day, on average.`,
  },
  streak: {
    eyebrow: 'Longest streak',
    unit: (k) => plural(k, 'day in a row', 'days in a row'),
    sub: (k) => (k >= 7 ? 'Rain or shine.' : 'Next year: longer.'),
  },
  rank: {
    eyebrow: 'Your rank',
    of: (of) => `of ${n(of)} riders in Switzerland, by time riding`,
    top: (p) => `Top ${p}%.`,
    hidden: 'Where you would be. You are hidden from the boards.',
    none: 'No rank yet.',
  },
  route: {
    eyebrowFirst: 'Nobody is faster',
    eyebrowBest: 'Your best route',
    rankOf: (r, of) => `#${r} of ${n(of)}`,
    alone: 'Only you have ridden it. Still counts.',
    fastestOf: (k) => `Fastest of ${n(k)} riders on this route.`,
    hidden: 'One of your routes',
    none: 'No route record yet.',
  },
  longest: { eyebrow: 'Longest ride', inMonth: (m) => `in ${m}` },
  money: {
    eyebrow: 'Money saved',
    sub: 'Tram and bus tickets you did not buy, minus fees. An estimate.',
    tickets: (chf) => `Tickets worth CHF ${chf}`,
  },
  fees: {
    eyebrow: 'Overdraft fees',
    on: (k) => `charged on ${n(k)} ${plural(k, 'ride', 'rides')}`,
    zero: 'Not one Rappen extra.',
    zeroSub: 'Respect.',
  },
  outro: {
    title: 'That was your year.',
    cta: 'Make your own',
    time: 'Riding',
    rides: 'Rides',
    distance: 'Distance',
    saved: 'Saved',
    rank: 'Rank',
  },
  ui: {
    title: 'Your year on Publi',
    lede: 'Your PubliBike year as a story: time riding, distance, streaks, your rank and what you saved. Share it as a video.',
    example: 'Example',
    loginCta: 'Create yours',
    year: 'Year',
    make: 'Make the video',
    making: (p) => `Rendering… ${p}%`,
    share: 'Share video',
    download: 'Download',
    again: 'Play again',
    hideStations: 'Hide station names',
    hideStationsHint: 'Routes say where you ride. Hide them before you share.',
    shareText: 'My year on PubliBike. Make yours:',
    noVideo: 'This browser cannot make videos. Try Chrome or Safari.',
    shareFailed: 'Sharing did not work here. Download the video instead.',
    noRides: (y) => `No rides in ${y} yet.`,
    tap: 'Tap the sides to skip, hold to pause',
    pause: 'Pause',
    play: 'Play',
    promoTitle: (y) => `Your ${y} on Publi`,
    promoBody: 'Your year is ready: hours, kilometres, streaks, your rank and what you saved. Watch it, then share it.',
    promoBodyGuest:
      'Every rider gets their year as a story: hours, kilometres, streaks, rank and money saved. Ready to share on Instagram or WhatsApp.',
    promoCta: 'Watch my year',
    promoCtaGuest: 'Create yours',
    modeOne: 'One video',
    modeSlides: 'One clip per slide',
    modeHint:
      'For Instagram stories, pick one clip per slide: save them all, then select them together in Instagram and each becomes its own story.',
    clips: (k) => `${k} clips`,
  },
};

const de: WrappedStrings = {
  months: [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ],
  duration: (s) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${n(h)} h ${String(m).padStart(2, '0')} min` : `${m} min`;
  },
  intro: { your: 'Dein', on: 'auf dem Publi', eyebrow: 'publimaxxing wrapped' },
  time: {
    eyebrow: 'Zeit im Sattel',
    trains: (k) => `Das ist ${d1(k)}× Zürich → Genf mit dem Zug.`,
    none: 'Jede Minute zählt.',
  },
  distance: {
    eyebrow: 'Distanz',
    sub: 'Von Station zu Station, Luftlinie.',
    bern: (k) => `Etwa ${d1(k)}× Zürich → Bern.`,
  },
  rides: {
    eyebrow: 'Fahrten',
    unit: (k) => plural(k, 'Fahrt', 'Fahrten'),
    days: (k) => `an ${n(k)} ${plural(k, 'Tag', 'Tagen')}`,
    perDay: (x) => `${d1(x)} Fahrten pro Tag, im Schnitt.`,
  },
  streak: {
    eyebrow: 'Längste Serie',
    unit: (k) => plural(k, 'Tag am Stück', 'Tage am Stück'),
    sub: (k) => (k >= 7 ? 'Bei jedem Wetter.' : 'Nächstes Jahr: länger.'),
  },
  rank: {
    eyebrow: 'Dein Rang',
    of: (of) => `von ${n(of)} in der ganzen Schweiz, nach Fahrzeit`,
    top: (p) => `Top ${p}%.`,
    hidden: 'Da wärst du. Du bist in den Ranglisten versteckt.',
    none: 'Noch kein Rang.',
  },
  route: {
    eyebrowFirst: 'Niemand ist schneller',
    eyebrowBest: 'Deine beste Strecke',
    rankOf: (r, of) => `#${r} von ${n(of)}`,
    alone: 'Nur du bist sie gefahren. Zählt trotzdem.',
    fastestOf: (k) => `Am schnellsten von ${n(k)} auf dieser Strecke.`,
    hidden: 'Eine deiner Strecken',
    none: 'Noch kein Streckenrekord.',
  },
  longest: { eyebrow: 'Längste Fahrt', inMonth: (m) => `im ${m}` },
  money: {
    eyebrow: 'Gespart',
    sub: 'Tram- und Busbillette, die du nicht kaufen musstest, minus Gebühren. Eine Schätzung.',
    tickets: (chf) => `Billette für CHF ${chf}`,
  },
  fees: {
    eyebrow: 'Überziehungsgebühren',
    on: (k) => `für ${n(k)} ${plural(k, 'Fahrt', 'Fahrten')}`,
    zero: 'Keinen Rappen extra.',
    zeroSub: 'Respekt.',
  },
  outro: {
    title: 'Das war dein Jahr.',
    cta: 'Mach deins',
    time: 'Fahrzeit',
    rides: 'Fahrten',
    distance: 'Distanz',
    saved: 'Gespart',
    rank: 'Rang',
  },
  ui: {
    title: 'Dein Jahr auf dem Publi',
    lede: 'Dein PubliBike-Jahr als Story: Fahrzeit, Distanz, Serien, dein Rang und was du gespart hast. Teil es als Video.',
    example: 'Beispiel',
    loginCta: 'Erstell deins',
    year: 'Jahr',
    make: 'Video erstellen',
    making: (p) => `Wird erstellt… ${p}%`,
    share: 'Video teilen',
    download: 'Herunterladen',
    again: 'Nochmals abspielen',
    hideStations: 'Stationsnamen ausblenden',
    hideStationsHint: 'Strecken verraten, wo du fährst. Blende sie vor dem Teilen aus.',
    shareText: 'Mein Jahr auf dem PubliBike. Mach deins:',
    noVideo: 'Dieser Browser kann keine Videos erstellen. Versuch es mit Chrome oder Safari.',
    shareFailed: 'Teilen hat hier nicht geklappt. Lade das Video stattdessen herunter.',
    noRides: (y) => `Noch keine Fahrten im ${y}.`,
    tap: 'Tippe auf die Seiten zum Springen, halte gedrückt zum Pausieren',
    pause: 'Pause',
    play: 'Abspielen',
    promoTitle: (y) => `Dein ${y} auf dem Publi`,
    promoBody:
      'Dein Jahr ist bereit: Stunden, Kilometer, Serien, dein Rang und was du gespart hast. Anschauen, dann teilen.',
    promoBodyGuest:
      'Alle Fahrer:innen bekommen ihr Jahr als Story: Stunden, Kilometer, Serien, Rang und Gespartes. Bereit für Instagram oder WhatsApp.',
    promoCta: 'Mein Jahr anschauen',
    promoCtaGuest: 'Erstell deins',
    modeOne: 'Ein Video',
    modeSlides: 'Ein Clip pro Folie',
    modeHint:
      'Für Instagram-Stories: ein Clip pro Folie. Alle speichern, dann in Instagram zusammen auswählen, und jeder wird eine eigene Story.',
    clips: (k) => `${k} Clips`,
  },
};

const ch: WrappedStrings = {
  months: [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'Auguscht',
    'Septämber',
    'Oktober',
    'Novämber',
    'Dezämber',
  ],
  duration: de.duration,
  intro: { your: 'Dis', on: 'uf em Publi', eyebrow: 'publimaxxing wrapped' },
  time: {
    eyebrow: 'Ziit im Sattel',
    trains: (k) => `Das isch ${d1(k)}× Züri → Gänf mit em Zug.`,
    none: 'Jedi Minute zellt.',
  },
  distance: {
    eyebrow: 'Distanz',
    sub: 'Vo Station zu Station, Luftlinie.',
    bern: (k) => `Öppe ${d1(k)}× Züri → Bärn.`,
  },
  rides: {
    eyebrow: 'Fahrte',
    unit: (k) => plural(k, 'Fahrt', 'Fahrte'),
    days: (k) => `a ${n(k)} ${plural(k, 'Tag', 'Täg')}`,
    perDay: (x) => `${d1(x)} Fahrte pro Tag, im Schnitt.`,
  },
  streak: {
    eyebrow: 'Längschti Serie',
    unit: (k) => plural(k, 'Tag am Stück', 'Täg am Stück'),
    sub: (k) => (k >= 7 ? 'Bi jedem Wätter.' : 'Nächscht Johr: länger.'),
  },
  rank: {
    eyebrow: 'Din Rang',
    of: (of) => `vo ${n(of)} i de ganze Schwiiz, noch Fahrziit`,
    top: (p) => `Top ${p}%.`,
    hidden: 'Det wärsch du. Du bisch i de Ranglischte versteckt.',
    none: 'No kei Rang.',
  },
  route: {
    eyebrowFirst: 'Niemer isch schnäller',
    eyebrowBest: 'Dini bescht Strecki',
    rankOf: (r, of) => `#${r} vo ${n(of)}`,
    alone: 'Nur du bisch si gfahre. Zellt glich.',
    fastestOf: (k) => `Am schnällschte vo ${n(k)} uf dere Strecki.`,
    hidden: 'Eini vo dine Strecke',
    none: 'No kei Streckerekord.',
  },
  longest: { eyebrow: 'Längschti Fahrt', inMonth: (m) => `im ${m}` },
  money: {
    eyebrow: 'Gspart',
    sub: 'Tram- und Busbillett, wo du nöd hesch müesse chaufe, minus Gebüühre. E Schätzig.',
    tickets: (chf) => `Billett für CHF ${chf}`,
  },
  fees: {
    eyebrow: 'Überziehigsgebüühre',
    on: (k) => `für ${n(k)} ${plural(k, 'Fahrt', 'Fahrte')}`,
    zero: 'Kei Rappe extra.',
    zeroSub: 'Respekt.',
  },
  outro: {
    title: 'Das isch dis Johr gsi.',
    cta: 'Mach dis eigete',
    time: 'Fahrziit',
    rides: 'Fahrte',
    distance: 'Distanz',
    saved: 'Gspart',
    rank: 'Rang',
  },
  ui: {
    title: 'Dis Johr uf em Publi',
    lede: 'Dis PubliBike-Johr als Story: Fahrziit, Distanz, Serie, din Rang und was du gspart hesch. Teil es als Video.',
    example: 'Biispiel',
    loginCta: 'Mach dis',
    year: 'Johr',
    make: 'Video mache',
    making: (p) => `Wird gmacht… ${p}%`,
    share: 'Video teile',
    download: 'Abelade',
    again: 'Nomol abspile',
    hideStations: 'Stationsnäme uusblände',
    hideStationsHint: 'Strecke verrated, wo du fahrsch. Bländ si vor em Teile uus.',
    shareText: 'Mis Johr uf em PubliBike. Mach dis:',
    noVideo: 'Dä Browser cha kei Videos mache. Probier Chrome oder Safari.',
    shareFailed: 'Teile hät da nöd klappt. Lad s Video lieber abe.',
    noRides: (y) => `No kei Fahrte im ${y}.`,
    tap: 'Tipp uf d Siite zum Springe, heb druckt zum Pausiere',
    pause: 'Pause',
    play: 'Abspile',
    promoTitle: (y) => `Dis ${y} uf em Publi`,
    promoBody: 'Dis Johr isch parat: Stunde, Kilometer, Serie, din Rang und was du gspart hesch. Aaluege, denn teile.',
    promoBodyGuest:
      'Alli Fahrer:inne überchömed ihres Johr als Story: Stunde, Kilometer, Serie, Rang und Gspars. Parat für Instagram oder WhatsApp.',
    promoCta: 'Mis Johr aaluege',
    promoCtaGuest: 'Mach dis',
    modeOne: 'Eis Video',
    modeSlides: 'En Clip pro Folie',
    modeHint:
      'Für Instagram-Stories: en Clip pro Folie. Alli speichere, denn in Instagram zäme uuswähle, und jede wird e eigeti Story.',
    clips: (k) => `${k} Clips`,
  },
};

export const WRAPPED_STRINGS: Record<Locale, WrappedStrings> = { en, de, ch };
