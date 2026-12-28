// Sprachen des Spiels. Eine weitere Sprache: Ordner anlegen (Kopie von en/),
// die vier Dateien übersetzen und hier eintragen. Schlüssel, die in einer
// Sprache fehlen, erscheinen auf Deutsch; der Test „Sprachen“ meldet sie.

import { registerLocale } from '../core/i18n.js';
import deUi from './de/ui.js';
import deGame from './de/game.js';
import deTech from './de/tech.js';
import deEvents from './de/events.js';
import enUi from './en/ui.js';
import enGame from './en/game.js';
import enTech from './en/tech.js';
import enEvents from './en/events.js';

registerLocale('de', { name: 'Deutsch', locale: 'de-DE' }, { ...deUi, ...deGame, ...deTech, ...deEvents });
registerLocale('en', { name: 'English', locale: 'en-GB' }, { ...enUi, ...enGame, ...enTech, ...enEvents });

export { t, tx, setLang, getLang, languages, pickLang, onLangChange, num, num1, has } from '../core/i18n.js';
