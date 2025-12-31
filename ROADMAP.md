# 🚀 NEXUS Auto-Claude Roadmap

> **Fork von:** [FlorentPRABEL/autoclaude](https://github.com/FlorentPRABEL/autoclaude)
> **Maintainer:** Andreas Morczinek (@Amperas)
> **Erstellt:** 2025-12-31
> **Status:** 🟢 Active Development

---

## 🎯 Vision

NEXUS Auto-Claude erweitert das AutoClaude Framework um:
- **Multi-LLM Support:** Claude Code + Gemini CLI + OpenAI Codex
- **Intelligentes Task Routing:** Automatische Agent-Auswahl basierend auf Task-Komplexität
- **NEXUS Integration:** Optional Sync mit NEXUS Backend (10.0.0.21)
- **MCP Tools:** Integration von Home Assistant, Proxmox, etc.

---

## 📊 Phasen-Übersicht

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         2-WOCHEN IMPLEMENTATION PLAN                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ✅ PHASE 0: Foundation (Tag 1) - COMPLETE                                  │
│  └── GitHub Repo + AutoClaude Fork                                          │
│                                                                             │
│  🔄 PHASE 1: Local Setup (Tag 2-3)                                          │
│  └── AutoClaude auf Mac zum Laufen bringen                                  │
│                                                                             │
│  ⏳ PHASE 2: Multi-LLM Integration (Tag 4-7)                                │
│  └── Gemini + Codex als alternative Agents                                  │
│                                                                             │
│  ⏳ PHASE 3: NEXUS Bridge (Tag 8-10)                                        │
│  └── Verbindung zu NEXUS Backend                                            │
│                                                                             │
│  ⏳ PHASE 4: Stabilization (Tag 11-14)                                      │
│  └── Tests, Doku, Refinement                                                │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 📦 Phase 0: Foundation ✅ COMPLETE

- [x] GitHub Account Setup (Amperas)
- [x] SSH Key konfiguriert
- [x] Repository erstellt
- [x] AutoClaude als Upstream hinzugefügt
- [x] Initial Merge durchgeführt

---

## 🖥️ Phase 1: Local Setup (Tag 2-3)

### Ziel
AutoClaude auf dem Mac zum Laufen bringen, verstehen wie es funktioniert.

### Tasks
- [ ] #1 - Python Backend installieren
- [ ] #2 - Electron Frontend installieren  
- [ ] #3 - FalkorDB (Docker) starten
- [ ] #4 - Erster Test-Run mit Claude Code

### Voraussetzungen (bereits erfüllt)
```bash
✅ node --version    # Node.js 18+
✅ python3 --version # Python 3.12
✅ docker --version  # Für FalkorDB
✅ claude --version  # Claude Code CLI
✅ gemini --version  # Gemini CLI
✅ codex --version   # OpenAI Codex CLI
```

### Befehle
```bash
cd ~/Documents/WorkSpace/nexus-auto-claude

# Backend Setup
cd auto-claude
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Frontend Setup
cd ../auto-claude-ui
npm install

# FalkorDB starten
docker compose up -d

# App starten
npm run dev
```

---

## 🤖 Phase 2: Multi-LLM Integration (Tag 4-7)

### Ziel
Gemini CLI und Codex als alternative Agents hinzufügen.

### Tasks
- [ ] #5 - BaseAgent Interface abstrahieren
- [ ] #6 - GeminiAgent implementieren
- [ ] #7 - CodexAgent implementieren
- [ ] #8 - TaskRouter implementieren

### Architektur
```
auto-claude/
└── agents/
    ├── base_agent.py      # Abstract Base Class
    ├── claude_agent.py    # Original (angepasst)
    ├── gemini_agent.py    # NEU
    ├── codex_agent.py     # NEU
    └── router.py          # Task Router
```

### Task Router Logik
```python
if complexity == "high" or type == "architecture":
    return ClaudeAgent()      # Best für komplexe Aufgaben
elif type in ["documentation", "research"]:
    return GeminiAgent()      # Schnell für Recherche
elif complexity == "low":
    return CodexAgent()       # Schnell für einfache Tasks
else:
    return ClaudeAgent()      # Default
```

---

## 🌉 Phase 3: NEXUS Bridge (Tag 8-10)

### Ziel
Optionale Verbindung zu NEXUS Backend auf 10.0.0.21.

### Tasks
- [ ] #9 - NexusSync Klasse implementieren
- [ ] #10 - Task Push/Pull API
- [ ] #11 - UI Toggle für NEXUS Sync

### API Endpunkte
```
NEXUS API: http://10.0.0.21:3002
- POST /api/tasks     - Task erstellen
- GET  /api/tasks     - Tasks abrufen
- PUT  /api/tasks/:id - Task updaten
```

---

## 🔧 Phase 4: Stabilization (Tag 11-14)

### Tasks
- [ ] #12 - Unit Tests für neue Agents
- [ ] #13 - Integration Tests
- [ ] #14 - README aktualisieren
- [ ] #15 - Installation Guide schreiben

---

## 🔗 Links

- **Original AutoClaude:** https://github.com/FlorentPRABEL/autoclaude
- **NEXUS Backend:** http://10.0.0.21:3002
- **NEXUS Docs:** ~/Documents/WorkSpace/0011_NEXUS/docs/

---

## 📋 Conventions

### Commit Messages
```
feat: Neue Features
fix: Bug Fixes
docs: Dokumentation
refactor: Code Refactoring
test: Tests
chore: Maintenance
```

### Branch Naming
```
feature/agent-gemini
feature/agent-codex
feature/nexus-sync
fix/router-logic
```

---

*Letzte Aktualisierung: 2025-12-31*
