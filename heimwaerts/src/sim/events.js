// Ereignisse. Jedes Ereignis hält die Zeit an, bis der Spieler entscheidet.
//
// Ein neues Ereignis: Eintrag in EVENTS mit `title`, `text`, `art` (Schlüssel
// für ein Bild aus assets/art, siehe art/STYLEGUIDE.md) und `choices`.
// `run` verändert den Spielstand und liefert den Ergebnistext.

import { CIVS } from '../data/civs.js';
import { RES } from '../data/resources.js';
import { derive } from './derive.js';
import { genSystem, starName, GALAXY_RADIUS, dist } from './galaxy.js';
import { rnd, gain, addResearch, fight, log, fx } from './sim.js';

const between = (state, a, b) => Math.round(a + rnd(state) * (b - a));

function loot(state, bag) {
  const parts = [];
  for (const [k, v] of Object.entries(bag)) {
    const got = Math.round(gain(state, k, v));
    if (got > 0) parts.push(`${got} ${RES[k].name}`);
  }
  return parts.length ? parts.join(', ') : 'nichts, die Lager sind voll';
}

function closeAnomaly(state, ev) {
  const ss = state.systems[ev.star];
  if (ss && !ss.a.includes(ev.a)) ss.a.push(ev.a);
}

function nextBeaconHint(state, g) {
  const next = [0, 1, 2, 3, 4].find((i) => !state.quest.frags.includes(i));
  if (next === undefined) return ' Die fünf Fragmente fügen sich zu einer Karte. Sie zeigt auf das Zentrum der Galaxie: ein Schwarzes Loch, das die Erbauer „Das Auge" nannten.';
  if (!state.quest.known.includes(next)) state.quest.known.push(next);
  return ` Im Fragment liegen Koordinaten: Das nächste Leitfeuer steht im System ${starName(g, g.beacons[next])}. ARGOS hat es auf der Karte markiert.`;
}

export const EVENTS = {
  intro: (state) => ({
    title: 'Tag 1 nach dem Riss',
    art: 'event.intro',
    text: [
      `Die ${state.ship.name} war auf Verlegungsfahrt, als sich vor dem Bug der Raum öffnete. Elf Sekunden später war der Rest des Geschwaders verschwunden, die Sterne standen falsch, und kein Leitstrahl antwortete mehr.`,
      'ARGOS, die Schiffs-KI, hat die Lage in vier Sätzen zusammengefasst: Wir sind in einer fremden Galaxie. Das Wurmloch ist hinter uns kollabiert. Sprungantrieb, Raffinerie, Labor und Lazarett sind ausgefallen. An Bord leben 412 Menschen.',
      'Auf einer Frequenz, die niemand benutzen sollte, wiederholt sich ein schwaches Signal. Es ist alt, und es klingt nach einer Wegbeschreibung.',
    ].join('\n\n'),
    choices: [{ label: 'An die Arbeit', run: () => null }],
  }),

  artifact: (state, g, ev) => ({
    title: 'Artefakt der Erbauer',
    art: 'event.artifact',
    text: 'Das Außenteam meldet ein Objekt aus einem Material, das die Scanner nicht einordnen können. Es ist warm, obwohl es seit Jahrtausenden im Schatten liegt, und es reagiert auf Annäherung.',
    choices: [
      {
        label: 'Bergen und im Labor untersuchen', hint: 'Forschung und Exotenmaterie',
        run: () => {
          const d = derive(state);
          const pts = Math.round(between(state, 80, 180) * d.artifactMul);
          addResearch(state, pts);
          const got = loot(state, { exotic: between(state, 2, 6) });
          closeAnomaly(state, ev);
          return `Die Wissenschaftssektion arbeitet drei Schichten durch. Ergebnis: ${pts} Forschungspunkte und ${got}.`;
        },
      },
      {
        label: 'Vor Ort zerlegen', hint: 'Bauteile und Kristalle',
        run: () => {
          const got = loot(state, { parts: between(state, 30, 60), crystal: between(state, 20, 45) });
          closeAnomaly(state, ev);
          return `Die Technik hat wenig Ehrfurcht und gutes Werkzeug. Geborgen: ${got}.`;
        },
      },
    ],
  }),

  derelict: (state, g, ev) => ({
    title: 'Treibendes Wrack',
    art: 'event.derelict',
    text: 'Ein Schiffsrumpf ohne Energiesignatur dreht sich langsam um die eigene Achse. Die Bauweise ist fremd, bis auf ein Detail: An einer Schleuse klebt der Rest einer Beschriftung in lateinischen Buchstaben.',
    choices: [
      {
        label: 'Ausschlachten', hint: 'Legierungen und Bauteile',
        run: () => {
          const got = loot(state, { metal: between(state, 60, 160), parts: between(state, 20, 60) });
          closeAnomaly(state, ev);
          return `Die Bergungstrupps schneiden heraus, was sich verwerten lässt. Geborgen: ${got}.`;
        },
      },
      {
        label: 'Nach Überlebenden und dem Datenkern suchen', hint: 'Ungewiss, mit Risiko',
        run: () => {
          closeAnomaly(state, ev);
          const roll = rnd(state);
          if (roll < 0.2) {
            const dmg = between(state, 4, 9);
            state.ship.hull = Math.max(5, state.ship.hull - dmg);
            return `Eine Sicherung im Reaktor des Wracks gibt nach, als das Team die Schotten öffnet. Die Druckwelle trifft die ${state.ship.name}: Hülle −${dmg} %.`;
          }
          if (roll < 0.6) {
            const d = derive(state);
            const n = Math.min(between(state, 5, 18), Math.max(0, d.berths - d.aboard));
            if (n <= 0) return 'In einer Kälteschlafkammer liegen Menschen, deren Schiff vor neunzehn Jahren durch denselben Riss fiel. Die Quartiere der Meridian sind voll; wir können sie nicht wecken. Baue Mannschaftsquartiere aus und kehre zurück, wenn du ihnen begegnen willst.';
            state.crew.count += n;
            return `In einer Kälteschlafkammer liegen ${n} Menschen. Ihr Schiff fiel vor neunzehn Jahren durch denselben Riss. Wir sind nicht die Ersten, und sie wollen mitkommen.`;
          }
          const pts = between(state, 60, 140);
          addResearch(state, pts);
          return `Der Datenkern ist beschädigt, aber lesbar: Sternkarten, Messreihen, ein Logbuch. ${pts} Forschungspunkte.`;
        },
      },
    ],
  }),

  ruins: (state, g, ev) => ({
    title: 'Ruinen auf der Oberfläche',
    art: 'event.ruins',
    text: 'Unter Staub und Geröll zeichnen sich Mauern ab, zu regelmäßig für Geologie. Die Anlage ist riesig und sehr alt. In den Wänden laufen noch immer Leitungen aus Kristall.',
    choices: [
      {
        label: 'Gründliche Ausgrabung', hint: 'Forschung',
        run: () => {
          const pts = Math.round(between(state, 100, 220) * derive(state).artifactMul);
          addResearch(state, pts);
          closeAnomaly(state, ev);
          return `Zwei Wochen Arbeit in Druckanzügen. Die Inschriften beschreiben ein Netz aus Leitfeuern quer durch die Galaxie. ${pts} Forschungspunkte.`;
        },
      },
      {
        label: 'Kristallleitungen herausbrechen', hint: 'Kristalle',
        run: () => {
          const got = loot(state, { crystal: between(state, 80, 180) });
          closeAnomaly(state, ev);
          return `Die Wissenschaftssektion protestiert schriftlich. Geborgen: ${got}.`;
        },
      },
    ],
  }),

  signal: (state, g, ev) => ({
    title: 'Fremdes Signal',
    art: 'event.signal',
    text: 'Eine automatische Boje sendet in regelmäßigen Abständen. Das Muster ist keine Sprache, eher ein Verzeichnis.',
    choices: [
      {
        label: 'Entschlüsseln',
        run: () => {
          closeAnomaly(state, ev);
          let best = -1, bd = Infinity;
          g.civs.forEach((c, i) => {
            const dd = dist(g, ev.star, c.home);
            if (!state.civs[i].known && !state.civs[i].met && dd < bd) { bd = dd; best = i; }
          });
          if (best < 0) {
            const pts = between(state, 40, 90);
            addResearch(state, pts);
            return `Das Verzeichnis nennt nur Orte, die wir schon kennen. Immerhin: ${pts} Forschungspunkte aus der Signalanalyse.`;
          }
          state.civs[best].known = true;
          return `Die Boje ist ein Wegweiser. ARGOS hat daraus die Lage eines bewohnten Systems errechnet: ${starName(g, g.civs[best].home)}, Heimat von „${CIVS[best].name}". Es ist jetzt auf der Karte markiert.`;
        },
      },
      { label: 'Ignorieren', run: () => { closeAnomaly(state, ev); return null; } },
    ],
  }),

  hazard: (state, g, ev) => {
    const rad = Math.hypot(g.x[ev.star], g.y[ev.star]);
    // Stärke einmal würfeln und am Ereignis merken, damit sie stabil bleibt
    if (ev.str == null) ev.str = Math.round(8 + 34 * (1 - rad / GALAXY_RADIUS) + rnd(state) * 6);
    const strength = ev.str;
    const d = derive(state);
    return {
      title: 'Unbekannter Kontakt',
      art: 'event.hazard',
      text: `Der Kontakt entpuppt sich als Rudel automatischer Wachdrohnen. Sie gehören niemandem mehr und greifen alles an, was sich bewegt. ARGOS schätzt ihre Stärke auf ${strength}, unsere Angriffsstärke liegt bei ${Math.round(d.attack)}.`,
      choices: [
        {
          label: 'Gefechtsstationen', hint: `Angriff ${Math.round(d.attack)} gegen ${strength}`,
          run: () => {
            const res = fight(state, strength);
            if (res.win) {
              closeAnomaly(state, ev);
              const got = loot(state, { metal: between(state, 40, 110), parts: between(state, 20, 50), exotic: rnd(state) < 0.3 ? 2 : 0 });
              return `Die Drohnen zerbrechen im Sperrfeuer. Hülle −${res.dmg} %. Aus den Trümmern geborgen: ${got}.`;
            }
            return `Die Drohnen sind zu viele. Die ${state.ship.name} löst sich mit Schäden vom Gegner: Hülle −${res.dmg} %, Verluste unter der Besatzung. Die Drohnen bleiben im System.`;
          },
        },
        {
          label: 'Ausweichen', hint: '10 Deuterium',
          run: () => {
            state.res.fuel = Math.max(0, state.res.fuel - 10);
            return 'Ein harter Kurswechsel auf vollem Schub bringt das Schiff außer Reichweite. Die Drohnen bleiben im System.';
          },
        },
      ],
    };
  },

  beacon: (state, g, ev) => {
    const idx = genSystem(g, ev.star).anomalies[ev.a].idx;
    return {
      title: 'Leitfeuer der Erbauer',
      art: 'event.beacon',
      text: 'Ein Obelisk, hoch wie die Meridian lang ist, hängt reglos über dem Pol des Sterns. Als das Schiff sich nähert, verändert sich das Signal, dem wir seit dem ersten Tag folgen. Es wird zu einer Einladung.',
      choices: [{
        label: 'Das Fragment sichern',
        run: () => {
          if (!state.quest.frags.includes(idx)) state.quest.frags.push(idx);
          closeAnomaly(state, ev);
          addResearch(state, 120);
          fx(state, 'dirty');
          return `Aus der Spitze des Obelisken löst sich ein faustgroßer Körper und folgt dem Außenteam bis in die Schleuse. Fragment ${state.quest.frags.length} von 5 ist an Bord. 120 Forschungspunkte.${nextBeaconHint(state, g)}`;
        },
      }],
    };
  },

  gate: (state, g, ev) => {
    const ready = state.quest.frags.length >= 5 && state.tech.done.includes('d6');
    if (!ready) {
      return {
        title: 'Das Tor',
        art: 'event.gate',
        text: `Um das Schwarze Loch kreist ein Ring, größer als ein Planet. Er ist dunkel. ARGOS meldet: Die Anlage erwartet einen Schlüssel aus fünf Teilen (an Bord: ${state.quest.frags.length}), und ohne Wurmloch-Stabilisierung würde das Schiff den Durchgang nicht überstehen.`,
        choices: [{ label: 'Wir kommen wieder', run: () => null }],
      };
    }
    return {
      title: 'Das Tor öffnet sich',
      art: 'event.gate',
      text: 'Die fünf Fragmente verlassen ihre Halterungen und nehmen ihre Plätze im Ring ein. Im Inneren des Rings erscheinen Sterne, die jeder an Bord kennt.',
      choices: [{
        label: 'Kurs nach Hause',
        run: () => {
          state.quest.won = Math.floor(state.day);
          closeAnomaly(state, ev);
          log(state, `Die ${state.ship.name} hat das Tor durchquert. Heimkehr nach ${Math.floor(state.day)} Tagen.`, 'quest');
          return `Nach ${Math.floor(state.day)} Tagen in der Fremde durchquert die ${state.ship.name} das Tor. ${Math.round(state.crew.count)} Menschen kehren heim. Das Tor bleibt offen: Du kannst weiterspielen und die Galaxie weiter erkunden.`;
        },
      }],
    };
  },

  firstContact: (state, g, ev) => {
    const def = CIVS[ev.civ];
    const bonus = derive(state).m.diplomacy;
    const meet = (i, text) => () => {
      const c = state.civs[ev.civ];
      c.met = true; c.known = true;
      c.rel = Math.max(-100, Math.min(100, def.temper[i] + (i === 0 ? bonus : 0)));
      log(state, `Erstkontakt: ${def.name} (${def.kind}).`, 'quest');
      fx(state, 'dirty');
      const mood = c.rel >= 15 ? 'Sie wirken aufgeschlossen.' : c.rel <= -10 ? 'Die Stimmung ist frostig.' : 'Sie bleiben abwartend.';
      return `${text} ${mood}`;
    };
    return {
      title: `Erstkontakt: ${def.name}`,
      art: `civ.${def.id}`,
      text: def.hello,
      choices: [
        { label: 'Grußbotschaft senden', hint: 'Friedlich', run: meet(0, 'ARGOS sendet Primzahlen, Sternkarten und eine sorgfältig formulierte Vorstellung.') },
        { label: 'Funkstille wahren', hint: 'Abwartend', run: meet(1, 'Die Meridian hält Kurs und Abstand und tut nichts, was man missverstehen könnte.') },
        { label: 'Waffen scharf machen', hint: 'Drohend', run: meet(2, 'Die Geschützluken öffnen sich, die Jäger stehen auf den Katapulten.') },
      ],
    };
  },

  patrol: (state, g, ev) => {
    const def = CIVS[ev.civ];
    if (ev.str == null) ev.str = Math.round(18 + rnd(state) * 22);
    const d = derive(state);
    return {
      title: `Grenzpatrouille: ${def.name}`,
      art: `civ.${def.id}`,
      text: `Kaum ist der Sprung beendet, schneidet ein Verband der ${def.name} den Kurs der Meridian. Unser Verhältnis ist feindselig, und das hier ist ihr Raum. Geschätzte Stärke ${ev.str}, unsere Angriffsstärke ${Math.round(d.attack)}.`,
      choices: [
        {
          label: 'Tribut anbieten', hint: '60 Legierungen',
          run: () => {
            if (state.res.metal < 60) return 'Die Lager geben keinen Tribut her. Die Patrouille eskortiert das Schiff mit entsicherten Waffen durch das System.';
            state.res.metal -= 60;
            state.civs[ev.civ].rel = Math.min(100, state.civs[ev.civ].rel + 8);
            return 'Der Tribut wird wortlos angenommen. Die Patrouille dreht ab; das Verhältnis entspannt sich etwas.';
          },
        },
        {
          label: 'Gefechtsstationen', hint: `Angriff ${Math.round(d.attack)} gegen ${ev.str}`,
          run: () => {
            const res = fight(state, ev.str);
            state.civs[ev.civ].rel = Math.max(-100, state.civs[ev.civ].rel - 10);
            return res.win
              ? `Die Patrouille zieht sich beschädigt zurück. Hülle −${res.dmg} %. Das wird man uns nicht vergessen.`
              : `Die Meridian muss unter Feuer abdrehen: Hülle −${res.dmg} %, Verluste unter der Besatzung.`;
          },
        },
      ],
    };
  },

  meteor: (state) => ({
    title: 'Trümmerfeld am Austrittspunkt',
    art: 'event.hazard',
    text: 'Der Sprung endet mitten in einer Wolke aus Gesteinssplittern. Die Kollisionswarnung heult, bevor die Brücke das Bild auf dem Schirm hat.',
    choices: [{
      label: 'Durchhalten',
      run: () => {
        const dmg = Math.max(1, Math.round(between(state, 3, 9) / (1 + derive(state).defense / 20)));
        state.ship.hull = Math.max(5, state.ship.hull - dmg);
        return `Die Hülle hält. Schäden: −${dmg} %.`;
      },
    }],
  }),

  drift: (state) => ({
    title: 'Treibgut',
    art: 'event.derelict',
    text: 'Kurz nach dem Austritt ortet ARGOS mehrere Frachtcontainer, die antriebslos durch das System treiben. Sie sind versiegelt und sehr alt.',
    choices: [{
      label: 'Einholen',
      run: () => `Die Drohnen bringen die Container in den Hangar. Inhalt: ${loot(state, { metal: between(state, 30, 80), crystal: between(state, 10, 40) })}.`,
    }],
  }),

  crew: (state) => ({
    title: 'Unruhe auf den Mannschaftsdecks',
    art: 'event.crew',
    text: 'Seit Wochen kein vertrauter Stern am Himmel. Auf Deck 7 hat jemand die Namen aller Angehörigen an ein Schott geschrieben, und jeden Tag stehen mehr Leute davor.',
    choices: [
      {
        label: 'Eine Ansprache halten und Sonderrationen ausgeben', hint: '20 Versorgung',
        run: () => {
          state.res.supplies = Math.max(0, state.res.supplies - 20);
          state.crew.morale = Math.min(100, state.crew.morale + 8);
          return 'Der Kommandant spricht über alle Decks. Die Wand bleibt, die Stimmung hebt sich. Moral +8.';
        },
      },
      {
        label: 'Dienst nach Vorschrift',
        run: () => {
          state.crew.morale = Math.max(0, state.crew.morale - 5);
          return 'Die Wand wird überstrichen. Am nächsten Morgen stehen die Namen wieder da. Moral −5.';
        },
      },
    ],
  }),
};

export function buildEvent(state, g) {
  const ev = state.event;
  if (!ev) return null;
  const make = EVENTS[ev.kind];
  return make ? make(state, g, ev) : null;
}

/** Führt eine Entscheidung aus. Liefert den Ergebnistext oder null. */
export function chooseEvent(state, g, built, index) {
  const choice = built.choices[index];
  if (!choice) return null;
  const result = choice.run();
  if (result) log(state, `${built.title}: ${result}`, 'event');
  state.event = null;
  fx(state, 'dirty');
  return result;
}
