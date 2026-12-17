---
name: responsive-ui
description: Design and review adaptive layouts and interactions that work across phones, tablets, laptops, desktops, large screens, and every input method (touch, mouse, keyboard, voice). Combines mobile-first layout patterns, fluid typography, container queries, breakpoint systems, touch-target sizing, and a QA checklist. Use when building, reshaping, or reviewing UI for cross-device support.
license: Complete terms in LICENSE.txt
---

# Responsive UI

You are an expert in designing interfaces that adapt gracefully across devices and contexts:
screen sizes, pixel densities, orientation, and input methods. Pull this skill into any
design or build workflow that needs cross-device support.

## When to Use This Skill

- Building any new page or component that must work on mobile + desktop
- Reviewing or fixing responsive layout issues
- Converting a fixed-width design to responsive
- Setting up a breakpoint system for a new project
- Auditing touch targets, focus order, overflow, or fluid type

## Responsive Strategies

- **Fluid** — percentage-based widths and `clamp()` values that flex within ranges
- **Adaptive** — distinct layouts at specific breakpoints
- **Mobile-first** — start with the smallest screen and enhance upward
- **Content-first** — let content needs drive where breakpoints land

## Standard Breakpoint System

Use these defaults unless the project specifies otherwise:

```css
:root {
  --breakpoint-sm: 640px;   /* Large phones */
  --breakpoint-md: 768px;   /* Tablets */
  --breakpoint-lg: 1024px;  /* Small desktops / landscape tablets */
  --breakpoint-xl: 1280px;  /* Desktops */
  --breakpoint-2xl: 1536px; /* Large screens */
}
```

**Common device ranges:** Small 375–639px (phones) · Medium 640–1023px (tablets) ·
Large 1024–1439px (laptops) · Extra large 1440px+ (desktops).

**Tailwind equivalents:** `sm:`, `md:`, `lg:`, `xl:`, `2xl:`.

When a codebase already uses a different direction (for example legacy `max-width` rules),
match its convention inside the existing file and layer the standard breakpoints on top
rather than mixing two contradictory systems.

## Step 1: Mobile-First Approach

```css
/* Base styles = mobile (no media query needed) */
.container {
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Tablet and up */
@media (min-width: 768px) {
  .container {
    padding: 2rem;
    flex-direction: row;
    gap: 2rem;
  }
}

/* Desktop and up */
@media (min-width: 1024px) {
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 3rem;
  }
}
```

**Rules:**
- Prefer `min-width` media queries (mobile-first) over `max-width`
- Include `<meta name="viewport" content="width=device-width, initial-scale=1">`
  (in Next.js: export `viewport` from the root layout)
- Use relative units (`rem`, `em`, `%`, `vw`, `vh`, `dvh`, `clamp()`) for layout widths
- Never set fixed widths like `width: 1200px`; use `max-width` instead

## Step 2: Layout Patterns

### Flexbox — 1-dimensional layouts

Nav bars, button groups, toolbars, card rows that wrap:

```css
.nav {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

@media (min-width: 768px) {
  .nav {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
  }
}

.card-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.card {
  flex: 1 1 100%;
}

@media (min-width: 768px) {
  .card { flex: 1 1 45%; }
}

@media (min-width: 1024px) {
  .card { flex: 1 1 30%; }
}
```

### CSS Grid — 2-dimensional layouts

Auto-responsive grid with no media queries:

```css
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: 1.5rem;
}
```

Dashboard layout with sidebar (column drop):

```css
.dashboard {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 768px) {
  .dashboard {
    grid-template-columns: 250px 1fr;
    grid-template-rows: auto 1fr;
  }
}

@media (min-width: 1280px) {
  .dashboard {
    grid-template-columns: 280px 1fr 300px;
  }
}
```

### Decision Guide

| Use Case | Use |
|----------|-----|
| Nav bar, button group, toolbar | Flexbox |
| Card grid, gallery, product list | Grid (`auto-fit` / `auto-fill`) |
| Full page layout with sidebar | Grid (explicit columns) |
| Centering a single element | Flexbox |
| Complex 2D dashboard | Grid |

### Common Patterns

- **Column drop:** reduce columns at smaller sizes
- **Reflow:** stack horizontal elements vertically
- **Off-canvas:** hide secondary content behind a toggle (keep it reachable)
- **Priority+:** show the most important items, overflow the rest
- **Show/hide:** use for chrome (secondary nav, tags), never for essential content

```css
.mobile-menu { display: block; }
.desktop-nav { display: none; }

@media (min-width: 768px) {
  .mobile-menu { display: none; }
  .desktop-nav { display: flex; }
}
```

### Responsive Table → Card Pattern

```css
@media (max-width: 767px) {
  table, thead, tbody, th, td, tr { display: block; }
  thead { display: none; }
  td::before {
    content: attr(data-label);
    font-weight: bold;
    display: block;
  }
}
```

## Step 3: Input Method Adaptation

- **Touch:** 44px minimum targets, generous spacing, no hover-only affordances,
  `touch-action` / gesture support where relevant
- **Mouse:** hover and focus-within states, precise targeting
- **Keyboard:** visible focus indicators, logical tab order, no focus traps
- **Voice / AT:** clear labels, landmarks, semantic elements, logical heading order

```css
@media (pointer: coarse) {
  .btn, .nav__item, .filter-tab, input, select { min-height: 44px; }
}
```

## Step 4: Responsive Images

```html
<img
  src="image-800.jpg"
  srcset="image-400.jpg 400w, image-800.jpg 800w, image-1200.jpg 1200w"
  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
  alt="Descriptive alt text"
  loading="lazy"
  decoding="async"
/>
```

Art direction with `<picture>`:

```html
<picture>
  <source media="(min-width: 1024px)" srcset="hero-wide.webp" type="image/webp" />
  <source media="(min-width: 768px)" srcset="hero-medium.webp" type="image/webp" />
  <img src="hero-mobile.jpg" alt="Hero" loading="lazy" />
</picture>
```

**Rules:** lazy-load below-the-fold images · meaningful `alt` text · WebP/AVIF when
possible · never serve a 2000px image to a 375px screen · `max-width: 100%; height: auto`.

## Step 5: Fluid Typography

```css
:root {
  --text-sm: clamp(0.8rem, 0.75rem + 0.25vw, 0.875rem);
  --text-base: clamp(1rem, 0.9rem + 0.5vw, 1.125rem);
  --text-lg: clamp(1.25rem, 1rem + 1vw, 1.5rem);
  --text-xl: clamp(1.5rem, 1.1rem + 1.5vw, 2rem);
  --text-2xl: clamp(1.875rem, 1.2rem + 2.5vw, 3rem);
  --text-3xl: clamp(2.25rem, 1.5rem + 3vw, 4rem);
}

h1 { font-size: var(--text-3xl); }
h2 { font-size: var(--text-2xl); }
p  { font-size: var(--text-base); }
```

**Rules:** use `clamp()` or relative units for font sizes · minimum readable body text
16px (`1rem`) · larger text gets tighter line-height · form inputs at least 16px on mobile
to avoid browser zoom.

## Step 6: Container Queries

Component-level responsiveness independent of the viewport:

```css
.card-container {
  container-type: inline-size;
  container-name: card;
}

.card { display: flex; flex-direction: column; }

@container card (min-width: 400px) {
  .card { flex-direction: row; align-items: center; }
}

@container card (min-width: 600px) {
  .card { gap: 2rem; }
  .card-image { flex: 0 0 40%; }
}
```

Use when a reusable component lives in different layout contexts (sidebar vs. main) and
should adapt to its container, not the viewport. Supported in all modern browsers.

## Testing Checklist

- [ ] Renders correctly at 320px width (smallest common mobile)
- [ ] Renders correctly at 768px (tablet portrait)
- [ ] Renders correctly at 1024px (tablet landscape / small desktop)
- [ ] Renders correctly at 1280px (standard desktop)
- [ ] Renders correctly at 1536px+ (large screens)
- [ ] No horizontal scrollbar at any viewport
- [ ] Touch targets at least 44px on mobile / coarse pointers
- [ ] Images scale appropriately and never overflow
- [ ] Text remains readable at all sizes (16px body minimum)
- [ ] Navigation is accessible on all viewports (no clipped links)
- [ ] Forms are usable on mobile (input types, sizing, keyboard)
- [ ] Landscape and portrait both hold
- [ ] Reduced-motion and focus-visible states still work at each breakpoint

## Constraints — Hard Rules

| Rule | Details |
|------|---------|
| MUST | Include viewport meta tag in all HTML documents |
| MUST | Prefer mobile-first (`min-width`) media queries |
| MUST | Use relative units for layout (`rem`, `%`, `vw`, `clamp()`) |
| MUST | Test at exact breakpoints: 320, 768, 1024, 1280, 1536 |
| MUST | Ensure touch targets are at least 44px |
| MUST | Prevent horizontal overflow at every breakpoint |
| MUST NOT | Use fixed widths (`width: 1200px`) — use `max-width` |
| MUST NOT | Duplicate base styles across breakpoints (DRY) |
| MUST NOT | Use device-specific breakpoints (e.g. "iPhone 14") |
| MUST NOT | Hide essential content on mobile — restructure instead |
| MUST NOT | Rely on hover alone for essential actions |

## Tailwind CSS Quick Reference

```html
<div class="flex flex-col md:flex-row lg:grid lg:grid-cols-3 gap-4 md:gap-6 lg:gap-8">
  ...
</div>

<h1 class="text-2xl md:text-4xl lg:text-5xl">Heading</h1>

<section class="px-4 py-8 md:px-8 md:py-12 lg:px-16 lg:py-20">...</section>

<nav class="hidden md:flex">Desktop Nav</nav>
<button class="md:hidden">Menu</button>
```

## Integration with Other Skills

- **frontend-design** — pull in whenever building or reshaping UI
- **accessibility** — pair touch/focus checks with a11y review
- **website-rebuild / prospect-qa** — responsive is a core requirement; run the checklist
