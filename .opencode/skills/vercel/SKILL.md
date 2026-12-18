---
name: vercel
description: Combined Vercel skill for reviewing and building React/Next.js interfaces. Use when auditing UI against the Web Interface Guidelines (accessibility, focus, forms, animation, typography, touch, navigation, copy), optimizing React and Next.js performance (waterfalls, bundle size, server-side performance, client data fetching, re-renders, rendering, JavaScript, advanced patterns), or refactoring component architecture with composition patterns (compound components, lifted state, context interfaces, explicit variants, children over render props, and React 19 APIs such as `use()` and ref-as-prop). Triggers on "review my UI", "audit design", "check accessibility", React performance, Next.js App Router, bundle optimization, boolean prop proliferation, context providers, or component libraries.
metadata:
  author: vercel
  version: "1.0.0"
---

# Vercel UI, React, and Next.js

Combined workflow for three Vercel skills. Use the bundled references for details; do not fetch the rules from the network.

## Bundled References

| Reference | Use for | Source |
| --- | --- | --- |
| [references/web-interface-guidelines.md](references/web-interface-guidelines.md) | UI, accessibility, interaction, responsive, typography, forms, and copy review | `vercel-labs/web-interface-guidelines` at commit `434b7f91364665f2f733b310ec54809bf8f37937`; SHA-256 `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234` |
| [references/react-best-practices.md](references/react-best-practices.md) | React/Next.js performance audit and refactoring | `vercel-react-best-practices` reference guide |
| [references/composition-patterns.md](references/composition-patterns.md) | Component architecture, state lifting, context, and React 19 APIs | `vercel-composition-patterns` reference guide |

Read `web-interface-guidelines.md` before every UI review. Read the relevant rule sections of the other two references before changing React architecture or performance behavior.

## Workflow

1. Scope the request.
   - For a review, take the named files or pattern. If none were given, ask which files to review.
   - For a build or refactor, read the surrounding components, tests, and project conventions first.
2. Read the bundled references that apply.
3. Review against all three lenses:
   - **Web Interface Guidelines:** accessibility, focus states, forms, animation, typography, content handling, images, performance, navigation/state, touch, safe areas, theming, locale/i18n, hydration, hover states, copy, and anti-patterns.
   - **React Best Practices:** waterfalls, bundle size, server-side performance, client-side fetching, re-render optimization, rendering performance, JavaScript performance, and advanced patterns.
   - **React Composition Patterns:** component architecture, state management, implementation patterns, and React 19 APIs.
4. Prioritize high-signal findings. Fix real user-visible or measurable problems; skip stylistic preferences unless they violate a rule.
5. For fixes, preserve the project's existing patterns and add or update tests for the changed behavior.
6. Verify with the project's test, typecheck, and lint commands when code changed.

## React Best Practices Quick Reference

| Priority | Category | Impact | Prefix |
| --- | --- | --- | --- |
| 1 | Eliminating Waterfalls | CRITICAL | `async-` |
| 2 | Bundle Size Optimization | CRITICAL | `bundle-` |
| 3 | Server-Side Performance | HIGH | `server-` |
| 4 | Client-Side Data Fetching | MEDIUM-HIGH | `client-` |
| 5 | Re-render Optimization | MEDIUM | `rerender-` |
| 6 | Rendering Performance | MEDIUM | `rendering-` |
| 7 | JavaScript Performance | LOW-MEDIUM | `js-` |
| 8 | Advanced Patterns | LOW | `advanced-` |

High-value checks:

- Check cheap synchronous conditions before awaiting remote values.
- Defer `await` into branches that need the result.
- Run independent async work with `Promise.all()`.
- Start promises early and await late in API routes.
- Import directly instead of through barrel files; use `next/dynamic` only for genuinely heavy components.
- Authenticate server actions like API routes.
- Use `React.cache()` for per-request deduplication; avoid module-level mutable request state.
- Pass only what client components need across the RSC boundary.
- Deduplicate global listeners; use passive listeners for scroll work.
- Derive state during rendering instead of synchronizing it in an effect.
- Use functional state updates, lazy state initialization, `startTransition`, and `useDeferredValue` where they fit.
- Do not define components inside components; hoist static JSX.
- Use explicit conditional rendering (`condition ? <View /> : null`) so falsy numbers do not render accidentally.
- Use maps/sets for repeated lookups and `toSorted()` for immutable sorting.
- Do not put `useEffectEvent` results in dependency arrays.

## React Composition Quick Reference

| Priority | Category | Impact | Prefix |
| --- | --- | --- | --- |
| 1 | Component Architecture | HIGH | `architecture-` |
| 2 | State Management | MEDIUM | `state-` |
| 3 | Implementation Patterns | MEDIUM | `patterns-` |
| 4 | React 19 APIs | MEDIUM | `react19-` |

High-value checks:

- Replace boolean prop proliferation with composition or explicit variants.
- Use compound components when siblings share state and structure.
- Keep state implementation inside the provider so consumers do not know how it is stored.
- Define a generic context interface with state, actions, and metadata for dependency injection.
- Lift state into providers when siblings need shared access.
- Prefer explicit variant components over boolean modes.
- Prefer children composition over `renderX` props.
- In React 19+, accept `ref` as a regular prop instead of using `forwardRef`, and use `use(Context)` instead of `useContext(Context)`.

## Web Interface Guidelines Quick Reference

Read the bundled reference for the full rule list. Always check:

- **Accessibility:** icon-only buttons have `aria-label`; controls have labels; decorative icons use `aria-hidden`; async updates use `aria-live`; headings are hierarchical; include a skip link to main content; semantic HTML before ARIA.
- **Focus:** every interactive element has a visible `:focus-visible` state; do not remove outlines without a replacement; use `:focus-within` for compound controls.
- **Forms:** inputs have `autocomplete` and meaningful `name`; correct `type`/`inputMode`; visible labels; inline errors; do not block paste.
- **Animation:** honor `prefers-reduced-motion`; animate `transform`/`opacity`; list transition properties explicitly; never `transition: all`.
- **Typography:** use real ellipses and curly quotes where appropriate; `tabular-nums` for numbers; `text-wrap: balance` or `text-pretty` on headings.
- **Content handling:** long user text must wrap or truncate; flex children need `min-w-0`; handle empty states.
- **Performance:** large lists need virtualization or `content-visibility`; avoid layout reads in render; avoid `transition: all`.
- **Navigation/state:** filters, tabs, and panels should reflect URL state where practical; links use `<a>`/`<Link>`; destructive actions need confirmation or undo.
- **Touch:** `touch-action: manipulation`; intentional tap highlight; keyboard and tap alternatives to gestures; modal/drawer scroll containment.
- **Theming/locale:** explicit `color-scheme`; theme color matches page background; use `Intl.*` for dates and numbers.
- **Hydration:** controlled inputs have `onChange`; guard client-only date/time rendering against mismatches.
- **Copy:** active voice, specific button labels, second person, errors that say how to fix the problem.

## Review Output Format

Group findings by file. Use clickable `file:line` entries and terse statements of issue plus location. Skip explanations unless the fix is non-obvious.

```text
## src/Path/File.tsx

src/Path/File.tsx:42 - icon-only button missing aria-label
src/Path/File.tsx:55 - transition: all; list properties explicitly
src/Path/File.tsx:67 - immediate destructive action needs confirmation or undo

## src/Other/File.tsx

src/Other/File.tsx:12 - pass
```

For fix work, report what changed and what verification ran. Do not add unrelated refactors to a review pass.
