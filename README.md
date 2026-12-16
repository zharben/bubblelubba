# BubbleLubba — Steampunk Bubble Shooter

A responsive, tablet-optimized steampunk bubble shooter built with **TypeScript**, **Vite.js**, and HTML5 Canvas 2D.

## Features

- **Core Bubble Shooter Loop**: Invisible hexagonal snapping grid, exact billiard-style wall-bounce bank shots, 3+ color matching, and high-bonus avalanche drops when clusters are severed from the ceiling.
- **Steampunk Launcher**: Dark mahogany & riveted brass directional pointer with rotating meshing gears, active bubble cradle, next-bubble queue hopper, clockwork shot-timer dial (auto-fires on expiry), and ceiling pressure gauge.
- **Ceiling Drop Pressure**: Hydraulic brass ceiling pistons shudder as a warning before slamming down a row after a stage- and difficulty-dependent shot count.
- **Special Bubbles & Hazards (12 Hand-Crafted Stages)**:
  - **Star Bubbles (`★`)**: Pop all bubbles on screen matching the color of the bubble that hits them.
  - **Rainbow Bubbles (`◈`)**: Transform into the color of whatever bubble pops adjacent to them.
  - **Indestructible Stone Bubbles (`◆`)**: Riveted iron orbs that can only be cleared by severing the bubbles supporting them.
  - **Pulley / Fulcrum Blocks (`⚖`)**: Counterbalanced pivoting beams suspended in the arena that tilt dynamically based on the weight attached to each arm (with Stone bubbles weighing extra).
- **10-Inch Tablet & Multi-Modal Controls**:
  - Optimized for 10" tablets in both **landscape** (3-column workbench with Field Manual & brass thumb controls) and **portrait** (compact top bar + full-height playfield + bottom thumb controls).
  - Supports **touch drag-to-aim & lift-to-fire** (drag below the launcher to cancel), **mouse aim & click**, and **keyboard** (`←`/`→` or `A`/`D`, `Shift` for precision aim, `Space`/`↑`/`W` to fire, `P`/`Esc` to pause, `R` to restart, `M` to mute).

## Development

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest unit test suite
npm run build    # Type-check & build production bundle to dist/
```

## GitHub Pages Deployment

The included workflow at `.github/workflows/deploy.yml` runs unit tests, builds the Vite bundle, and deploys `dist/` to GitHub Pages automatically on every push to `main` (ensure **Settings → Pages → Source** is set to **GitHub Actions**).
