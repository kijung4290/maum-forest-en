# 🌿 Maum Forest (English Edition) — Genogram, Ecomap & Living 3D Clay Village

**Maum Forest** is a local-first, offline desktop application for social work case management.
Alongside standard **Genogram** and **Ecomap** charting and report export, Maum Forest turns your family members, external support systems, and emotional ties into a **living 3D paper-clay village** where expressive animal characters walk, greet, visit community agencies, and act out relationships in real time.

> Looking for the Korean edition? See [kijung4290/maum-forest](https://github.com/kijung4290/maum-forest).

---

## ✨ Key Features

### 1. 📐 Standard Genogram & Animated Export
- Standard social work symbols: Male (`□`), Female (`○`), Other (`◇`), Client / CT (double border), Deceased (`✕`), age inside nodes
- Structural family ties: Marriage (solid), Cohabitation (dashed), Separation (`/`), Divorce (`//`), orthogonal parent–child trees, and automatic **dashed household boundaries**
- Emotional relationship lines: Very Close / Fused (triple), Close (double), Normal (solid), Conflict / Tension (red zigzag), Distant (dashed), Cutoff (`─||─`)
- **Live 3D Portrait Badges & Two-Way Dialogues**: Each node shows a real-time 3D clay avatar badge (toggle off for formal reports) and cycling role-aware two-way relationship speech bubbles with custom dialogue editing
- **Animated Export (3 formats)** + Print-Ready **PNG / PDF**:
  - **Interactive Offline HTML (`.html`)**: Self-contained single file running the exact same Genogram, Ecomap, and 3D Clay Village engine offline in any browser
  - **Looping GIF (`.gif`)**: Drop directly into PowerPoint, Google Slides, Notion, or messaging apps
  - **HD Video (`.webm`)**: Smooth 30fps 6-second clips for case conferences and presentations

### 2. 🌐 Standard Ecomap
- Cohabiting household members from the Genogram automatically populate the central Family System circle
- Place and auto-arrange external resource systems (Welfare Center, Medical Clinic, School, Work, Neighbors, Faith/Community, Public Benefits, Legal/Protection, etc.)
- Map relationship strength (Strong, Moderate, Weak, Stressful, Cutoff) and **resource/energy flow arrows** (`←` inflow, `→` drain/effort, `↔` mutual exchange) to either the whole family or individual members

### 3. 🌳 Living 3D Paper-Clay Village (Three.js + One-Click 2D Mode)
- **100% live-synced** with your Genogram and Ecomap — zero double data entry (**3D / 2D Village** one-click toggle)
- **10 handmade matte paper-clay animal species**: Dog, Cat, Bear, Rabbit, Fox, Squirrel, Duck, Deer, Panda, and Penguin — with age-aware details (gold glasses for elders, smaller proportions for children, spinning leaf badge for the client, soft golden halo & memorial garden for deceased loved ones)
- **Interactive 3D Camera**: Drag to orbit, scroll to zoom, or jump between 4 presets (Default / Close / Top / Side)
- **Autonomous Relationship Simulation**:
  - **Close / Very Close**: Residents walk together, wave with hearts (`❤️`) and musical notes (`🎵`), and share warm two-way dialogues
  - **Conflict / Tension**: Encounters spark (`⚡`) as characters step back
  - **Cutoff**: Residents avoid one another and look away
  - **Ecological Visits**: Residents walk to community buildings (welfare center, clinic, school, neighbors) as glowing energy orbs arc back to the family home
- Click any resident to greet, drag residents next to one another to observe reactions, gather everyone in the central plaza, shift time of day (Morning / Afternoon / Sunset / Night with fireflies), and toggle cozy BGM & SFX

### 4. 🔒 Private by Design — 100% Local Storage
- All case records stay strictly on your local computer; no personal client data is ever transmitted to external servers
- Export and import individual cases as portable `.maum.json` files

---

## 💻 Development & Build

```bash
# Install dependencies
npm install

# Run in development mode (Electron desktop window)
npm run dev

# Run web preview only (Vite dev server)
npm run dev:web

# Production build & launch Electron
npm start

# Build Windows installer (.exe setup + portable .exe)
npm run dist:win

# Automated release (bump version + build + push + GitHub Release)
npm run release:publish
```

---

## 🔄 Auto-Updates (GitHub Releases)

1. **Publishing a Release**:
   - Run `npm run release:publish` to bump the version, build `MaumForest-EN-Setup-x.x.x.exe`, `MaumForest-EN-Portable-x.x.x.exe`, and `latest.yml`, push to GitHub, and publish to **GitHub Releases**.
   - *(Optional)* Copy `docs/github-actions-release.yml` to `.github/workflows/release.yml` for cloud builds on Windows runners.
2. **End-User Updates**:
   - Packaged desktop builds automatically check GitHub Releases on launch and show a one-click **Restart Now to Update** banner when a new version is downloaded.
