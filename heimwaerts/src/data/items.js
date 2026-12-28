// Ausrüstung der Charaktere. Jeder Charakter hat sechs Plätze (SLOTS).
// Ausrüstung wirkt, solange der Charakter einen Posten hat.
// Texte: Sprachdateien, `item.<id>` und `item.<id>.desc`; Plätze `islot.<id>`.
//
//   slot   Platz ('implant' passt in implant1 und implant2)
//   mods   Boni wie bei Technologien
//   cost   Herstellung im Assembler (leer = nur als Fund)
//   tech   nötige Technologie; flag = nötige Fähigkeit

export const INV_SLOTS = ['suit', 'tool', 'sidearm', 'pack', 'implant1', 'implant2'];
export const slotKind = (slot) => (slot.startsWith('implant') ? 'implant' : slot);

export const ITEMS = {
  // Anzüge
  envsuit: { slot: 'suit', mods: { survey: 0.03 }, cost: { parts: 20 } },
  hardsuit: { slot: 'suit', mods: { casualty: -0.03, defense: 0.02 }, cost: { parts: 60, metal: 40 }, tech: 'exo1' },
  stealthsuit: { slot: 'suit', mods: { stealth: 0.03, salvage: 0.03 }, cost: { parts: 90, crystal: 40 }, tech: 'stealth1' },
  buildersuit: { slot: 'suit', mods: { artifact: 0.08, survey: 0.05 } },
  // Werkzeug
  scanner: { slot: 'tool', mods: { survey: 0.04 }, cost: { parts: 25, crystal: 10 } },
  toolkit: { slot: 'tool', mods: { build: 0.03 }, cost: { parts: 30, metal: 20 } },
  medkit: { slot: 'tool', mods: { heal: 0.15, moraleTarget: 1 }, cost: { parts: 25, supplies: 40 }, tech: 'fieldmed1' },
  xenoscanner: { slot: 'tool', mods: { artifact: 0.06 }, cost: { parts: 60, crystal: 50 }, tech: 'xenoarch1' },
  translator: { slot: 'tool', mods: { diplomacy: 3, trade: 0.03 }, cost: { parts: 50, crystal: 40 }, tech: 'xenoling2' },
  buildertool: { slot: 'tool', mods: { research: 0.05, build: 0.04 } },
  // Seitenwaffen
  sidearm: { slot: 'sidearm', mods: { attack: 0.01 }, cost: { parts: 15, metal: 10 } },
  carbine: { slot: 'sidearm', mods: { attack: 0.02, defense: 0.01 }, cost: { parts: 40, metal: 30 }, tech: 'massdriver2' },
  plasmapistol: { slot: 'sidearm', mods: { attack: 0.04 }, cost: { parts: 90, crystal: 40, exotic: 2 }, tech: 'plasma2' },
  // Gepäck
  fieldpack: { slot: 'pack', mods: { cap: 0.01, mining: 0.02 }, cost: { parts: 15, metal: 15 } },
  dronecase: { slot: 'pack', mods: { mining: 0.04 }, cost: { parts: 50, crystal: 20 }, tech: 'swarm2' },
  commandset: { slot: 'pack', mods: { production: 0.01, xp: 0.05 }, cost: { parts: 70, crystal: 40 }, tech: 'sim1' },
  // Implantate
  neurallink: { slot: 'implant', mods: { research: 0.03, xp: 0.05 }, cost: { parts: 80, crystal: 60 }, tech: 'implants1' },
  reflex: { slot: 'implant', mods: { fighter: 0.04, evade: 0.02 }, cost: { parts: 80, crystal: 50 }, tech: 'implants1' },
  optics: { slot: 'implant', mods: { survey: 0.06 }, cost: { parts: 70, crystal: 60 }, tech: 'implants1' },
  servoarm: { slot: 'implant', mods: { build: 0.04, robots: 0.04 }, cost: { parts: 120, metal: 60, crystal: 40 }, tech: 'implants2' },
  empathy: { slot: 'implant', mods: { diplomacy: 4, moraleTarget: 2 }, cost: { parts: 110, crystal: 90 }, tech: 'implants2' },
  cortex: { slot: 'implant', mods: { production: 0.02, research: 0.04 }, cost: { parts: 220, crystal: 160, exotic: 10 }, tech: 'implants4' },
};

/** Zufälliger Fund (nur Stücke, die sich nicht herstellen lassen, oder einfache Ausrüstung). */
export const FIND_POOL = ['buildersuit', 'buildertool', 'scanner', 'toolkit', 'envsuit', 'fieldpack', 'sidearm'];
