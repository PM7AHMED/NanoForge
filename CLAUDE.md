# NanoForge

A virtual lab for synthesizing silver, gold and platinum nanoparticles, built for the
Nanotechnology course of a Materials Engineering department that has no nano lab. The site
is a full simulation: design the experiment, run the synthesis, examine the product
(UV-Vis / TEM), compare.

## Rules

1. **All user-facing text is Arabic, RTL.** The prompts are in English, but every label,
   message and explanation shown to the user must be natural Arabic. When a prompt gives an
   Arabic string in quotes, use it verbatim. Scientific terms show the English term next to
   the Arabic the first time.
2. **No invented numbers.** Every constant has a source; calibrated or approximate values are
   flagged `isApproximate` and show a badge in the UI.
3. **The scientific engine in `src/engine` is pure functions with no React**, covered by
   Vitest tests.
4. **Internal units:** wavelength and diameter in nm, concentration in mol/L, temperature in
   K, time in s. Convert only in the UI.
5. Empirical parts of the model are labelled in the UI as "نموذج تجريبي معاير على المراجع".
6. **Laptop first;** mobile must still work properly.
7. **Do not add features beyond what the current prompt asks.**
8. At the end of every task run `npm run test`, `npm run typecheck` and `npm run lint`, then
   give a summary of what changed.
9. Commit at the end of every prompt (message: "Prompt N: <short title>").

## Stack

Vite, React 18, TypeScript (strict), Tailwind CSS 3, React Router 6, Zustand, Vitest, KaTeX.
three, @react-three/fiber 8 and @react-three/drei 9 are installed for the 3D views.
Fonts are self-hosted through @fontsource: IBM Plex Sans Arabic (UI) and JetBrains Mono
(numbers and units).

## Commands

- `npm run dev` starts the dev server on port 5173
- `npm run test` runs Vitest once
- `npm run typecheck` runs `tsc --noEmit`
- `npm run lint` runs ESLint
- `npm run build` typechecks and builds for production

## Layout

```
src/data/           metals.ts, reagents.ts, experiments.ts, types.ts (sourced constants)
src/engine/         mie/, synthesis/, color/, analysis/ (pure TypeScript, no React)
src/features/       home/, designer/, reactor/, uvvis/, tem/, compare/, references/
src/components/ui/  design-system components
src/app/            router, AppShell, navigation, placeholder page
src/lib/            units.ts (UI unit conversion, number formatting), numeric.ts, cx.ts
src/store/          Zustand stores
src/styles/         tokens.css (CSS variables), index.css (Tailwind layers)
```

Routes: `/` `/designer` `/reactor` `/uvvis` `/tem` `/compare` `/references`.

## Conventions

- **Data shapes** (`src/data/types.ts`): a number is never bare. Use `Quantity`
  (`value`, `unit`, `source`, `isApproximate`), `QuantityRange`, `Sourced<T>` or `Param`
  (`default`, `min`, `max`, `step`, `unit`, `displayUnit`, `source`, `isApproximate`).
  `src/data/__tests__/sources.test.ts` fails if any value lacks a source.
- In a `Param`, `source` describes the default. `min`, `max` and `step` are the simulator's
  control limits, not literature values.
- **Units:** volumes are stored in L, so moles = concentration × volume. Convert with
  `toDisplay` / `fromDisplay` from `src/lib/units.ts`, only in components.
- **Digits:** always Western (0-9). Format numbers with `formatNumber`; never call
  `toLocaleString` with an Arabic locale.
- **Bidi:** any Latin term, chemical formula, unit or number inside Arabic text must render
  isolated left to right.
  - Render every Arabic string that comes from the data files with `<BidiText>`. It finds
    the Latin runs (`src/lib/bidi.ts`, `segmentBidi`), wraps each in `<Ltr>`, and keeps
    short parentheticals such as "(نمط Creighton)" on one line.
  - The UI components (`WarningBanner`, `Tooltip`, `StatReadout`, `ParamSlider`, `Select`,
    `PlaceholderPage`) do this automatically for string props via `bidi()`.
  - Where markup is impossible (`<option>`, `title`, `aria-label`), use `isolateLatin()`,
    which inserts Unicode isolate marks.
  - Use `<Ltr>` directly for a standalone value or unit, and `<Formula>` for KaTeX.
- **Numeric controls and chart axes run left to right** (small values on the left) even
  though the page is RTL.
- **Design tokens** live in `src/styles/tokens.css` and are exposed to Tailwind in
  `tailwind.config.ts` (`bg-bg`, `text-ink`, `border-line`, `bg-glass`, `text-accent`, ...).
  Setting `data-metal="Ag|Au|Pt"` on an element (or `metal` on `GlassPanel`) switches
  `accent` to that metal's colour for everything inside.
- Use logical Tailwind utilities (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`, `text-start`)
  rather than left/right ones, so layouts follow the RTL direction.
- ESLint forbids importing React, the router or Zustand inside `src/engine` and `src/data`.
