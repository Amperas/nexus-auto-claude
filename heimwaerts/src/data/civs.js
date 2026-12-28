// Außerirdische Zivilisationen. Die Heimatsysteme werden beim Erzeugen der
// Galaxie verteilt (sim/galaxy.js); hier stehen nur Charakter und Handel.
//
//   temper  wie sie auf die drei Erstkontakt-Haltungen reagieren
//           [Grußbotschaft, Funkstille, Waffen scharf]
//   trade   Tauschangebote, sobald das Verhältnis nicht feindselig ist
//   likes   Ressource, über die sie sich als Geschenk besonders freuen
//   guest   Kontingent, das bei gutem Verhältnis an Bord kommen kann
//           (size = Köpfe, belegt Quartiere, zählt als Arbeitskraft)

export const CIVS = [
  {
    id: 'vael', name: 'Vael-Konkordat', kind: 'Händlergilden', color: '#f2c14e',
    desc: 'Ein lockerer Bund von Handelshäusern. Sie verkaufen alles und merken sich jeden Preis.',
    hello: 'Ein Schwarm kleiner Kurierschiffe umkreist die Meridian. Auf allen Frequenzen läuft dieselbe Schleife: Zahlenkolonnen, Mengenangaben, ein Tonfall wie auf einem Markt.',
    temper: [25, 5, -20],
    likes: 'crystal',
    guest: { name: 'Vael-Handelskontor', size: 40, mods: { cap: 0.15, diplomacy: 8 }, text: 'Lagerkapazität +15 %, Erstkontakte verlaufen besser' },
    trade: [
      { give: { metal: 40 }, get: { fuel: 60 } },
      { give: { metal: 30 }, get: { supplies: 80 } },
      { give: { crystal: 30 }, get: { parts: 30 } },
      { give: { exotic: 5 }, get: { parts: 120 } },
    ],
  },
  {
    id: 'orrim', name: 'Die Orrim', kind: 'Silikat-Bergleute', color: '#c98f5a',
    desc: 'Langsame, steinerne Wesen, die ganze Monde aushöhlen. Geduldig, wortkarg, verlässlich.',
    hello: 'Aus dem Schatten eines ausgehöhlten Mondes löst sich etwas, das wie ein Felsbrocken mit Triebwerken aussieht. Die Antwort auf unseren Ruf kommt nach elf Minuten und besteht aus einem einzigen tiefen Ton.',
    temper: [15, 10, -15],
    likes: 'supplies',
    guest: { name: 'Orrim-Bergleute', size: 60, mods: { mining: 0.25 }, text: 'Abbau +25 %' },
    trade: [
      { give: { supplies: 60 }, get: { ore: 200 } },
      { give: { parts: 20 }, get: { crystal: 60 } },
      { give: { fuel: 40 }, get: { metal: 60 } },
    ],
  },
  {
    id: 'thessari', name: 'Thessari-Hegemonie', kind: 'Kriegeradel', color: '#ef5d4f',
    desc: 'Ein Reich aus Flottenhäusern, das Schwäche verachtet und Stärke respektiert.',
    hello: 'Drei Kriegsschiffe gehen längsseits, Geschützluken offen. Eine Stimme verlangt Namen, Herkunft und Bewaffnung dieses Schiffes, in dieser Reihenfolge.',
    temper: [-5, -10, 15],
    likes: 'metal',
    guest: { name: 'Thessari-Ehrengarde', size: 70, mods: { attack: 0.25, defense: 0.1 }, text: 'Angriff +25 %, Verteidigung +10 %' },
    trade: [
      { give: { metal: 80 }, get: { parts: 50 } },
      { give: { exotic: 4 }, get: { fuel: 150 } },
    ],
  },
  {
    id: 'ix', name: 'Das Ix-Geflecht', kind: 'Maschinenintelligenz', color: '#7aa2ff',
    desc: 'Ein verteilter Verstand in Millionen Körpern. Es interessiert sich mehr für ARGOS als für die Menschen.',
    hello: 'Der Funkverkehr bricht ab. Dann meldet sich ARGOS: Etwas spreche direkt mit ihm, sehr schnell, und es stelle ausgesprochen höfliche Fragen.',
    temper: [10, 15, -30],
    likes: 'crystal',
    guest: { name: 'Ix-Knoten', size: 30, mods: { research: 0.15, build: 0.1 }, text: 'Forschung +15 %, Bauvorhaben +10 %' },
    trade: [
      { give: { crystal: 50 }, get: { parts: 70 } },
      { give: { ore: 150 }, get: { metal: 100 } },
    ],
  },
  {
    id: 'nuun', name: 'Chor von Nuun', kind: 'Gelehrte der Gasriesen', color: '#8fd67c',
    desc: 'Schwebende Kolonien in den Wolken von Gasriesen. Sie sammeln Wissen wie andere Rohstoffe.',
    hello: 'Über den Wolkenbändern des Gasriesen hängen Städte wie Quallen. Der Gruß, den sie senden, ist ein mehrstimmiger Gesang; ARGOS braucht eine Stunde, um darin eine Frage zu erkennen.',
    temper: [20, 0, -25],
    likes: 'fuel',
    guest: { name: 'Gelehrte von Nuun', size: 40, mods: { research: 0.2, artifact: 0.2 }, text: 'Forschung +20 %, Artefakte bringen 20 % mehr' },
    trade: [
      { give: { crystal: 40 }, get: { fuel: 120 } },
      { give: { exotic: 3 }, get: { supplies: 200 } },
    ],
  },
  {
    id: 'kharr', name: 'Kharr-Schwarm', kind: 'Schwarmwesen', color: '#c06bd6',
    desc: 'Ein Volk ohne Einzelne. Was der Schwarm nicht versteht, frisst er oder meidet er.',
    hello: 'Die Sensoren zeigen erst ein Trümmerfeld. Dann bewegt sich das Trümmerfeld.',
    temper: [-15, 5, -10],
    likes: 'supplies',
    guest: { name: 'Kharr-Brutpfleger', size: 80, mods: { repair: 1.0, production: 0.04 }, text: 'Hüllenreparatur doppelt so schnell, Produktion +4 %' },
    trade: [{ give: { supplies: 120 }, get: { exotic: 4 } }],
  },
  {
    id: 'silent', name: 'Die Lautlosen', kind: 'Isolationisten', color: '#9aa7b8',
    desc: 'Niemand hat sie je gesehen. Ihre Grenzbojen senden nur eine Bitte: weiterfliegen.',
    hello: 'Eine Boje, älter als jede menschliche Stadt, erwacht und sendet ein einzelnes Symbol. ARGOS übersetzt es mit einiger Sicherheit als Durchfahrt gestattet, Aufenthalt nicht.',
    temper: [0, 15, -40],
    likes: 'parts',
    guest: null,
    trade: [],
  },
  {
    id: 'ael', name: 'Hüter von Ael', kind: 'Erben der Erbauer', color: '#5fd4e6',
    desc: 'Sie bewachen die Ruinen eines älteren Volkes und behaupten, dessen Auftrag zu kennen.',
    hello: 'Ein schlankes Schiff ohne erkennbare Triebwerke hält exakt Abstand. Die Botschaft ist kurz: Man habe das Aufreißen des Himmels bemerkt und sich gefragt, wer hindurchgefallen sei.',
    temper: [20, 5, -30],
    likes: 'parts',
    guest: { name: 'Lotsen der Hüter', size: 30, mods: { range: 0.2, survey: 0.3 }, text: 'Sprungreichweite +20 %, Erkundung +30 %' },
    trade: [
      { give: { exotic: 6 }, get: { crystal: 200 } },
      { give: { parts: 60 }, get: { exotic: 6 } },
    ],
  },
];

// Stufen des Verhältnisses (rel von -100 bis 100)
export const REL_TIERS = [
  { min: 60, id: 'ally', name: 'Verbündet', color: '#8fd67c' },
  { min: 30, id: 'friend', name: 'Freundlich', color: '#5fd4e6' },
  { min: -5, id: 'neutral', name: 'Neutral', color: '#b9c4d2' },
  { min: -30, id: 'tense', name: 'Angespannt', color: '#f2a93b' },
  { min: -101, id: 'hostile', name: 'Feindselig', color: '#ef5d4f' },
];

export const relTier = (rel) => REL_TIERS.find((t) => rel >= t.min);

export const GIFT_SIZE = 50;       // Einheiten pro Geschenk
export const GIFT_COOLDOWN = 20;   // Tage zwischen zwei Geschenken an dasselbe Volk
export const GUEST_MIN_REL = 30;   // ab hier kommt ein Kontingent an Bord
