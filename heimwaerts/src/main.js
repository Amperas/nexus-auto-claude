// Einstieg. Läuft die Seite in einer Umgebung, die den Zustand über ein
// Neuladen hinweg aufbewahren kann (window.claude.hot), wird das genutzt;
// überall sonst startet das Spiel direkt.

import { createApp } from './ui/app.js';

const app = createApp(document.getElementById('app'));
window.heimwaerts = app; // für die Konsole und die Browser-Tests
const hot = window.claude && window.claude.hot;

if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => app.snapshot());
if (hot && typeof hot.ready === 'function') hot.ready((data) => app.boot(data || {}));
else app.boot((hot && hot.data) || {});
