# Add animations across StudyLink

Add a polished, moderately energetic (level 7) animation system covering scroll reveals, page transitions, and micro-interactions across both the landing page and the authenticated app.

## 1. Foundation — keyframes & utility classes

Extend `src/styles.css` with new keyframes and utility classes (using Tailwind v4 `@utility`):

- `fade-in-up`, `fade-in`, `scale-in`, `slide-in-left/right`, `blur-in`
- `float` (gentle Y oscillation for hero badges/icons)
- `shimmer` (gradient sweep for skeletons & primary buttons)
- `gradient-shift` (animated hero gradient background)
- `bounce-soft` (level-7 spring on CTAs)
- Utility classes: `.animate-in-on-scroll`, `.hover-lift` (translateY + shadow), `.hover-glow`, `.press-scale` (active:scale-95), `.story-link` (underline grow)

## 2. Scroll reveal hook

Create `src/hooks/useScrollReveal.ts` — a small `IntersectionObserver` hook that toggles a `data-visible` attribute. Pair with a `<Reveal>` wrapper component in `src/components/ui/reveal.tsx` that applies fade-in-up with a configurable `delay` and `direction` prop. Respects `prefers-reduced-motion`.

## 3. Page transitions

Add a `<PageTransition>` wrapper in `src/components/app/PageTransition.tsx` that fades + slides routes on mount using the existing tw-animate-css utilities (no new deps). Wrap children inside `_authenticated/_app` layout's `<Outlet />` and inside the landing `<main>`.

## 4. Landing page polish

- **Hero**: animated gradient background, staggered fade-in-up for headline / subhead / CTAs, floating decorative blobs, shimmer on primary CTA
- **Features**: scroll-revealed cards with staggered delays, `hover-lift` on each card
- **HowItWorks**: numbered steps slide-in-left with stagger
- **Testimonials**: fade-in on scroll, subtle hover scale
- **CTA**: gradient-shift background, bounce-soft on button
- **Navbar**: blur-in on mount, link underline animation

## 5. App page micro-interactions

- **Library**: stagger fade-in on item rows, hover-lift on cards, scale-in on dialogs (already from shadcn), animated empty state icon
- **Progress**: count-up numbers on stat cards, progress bars animate width from 0, milestone badges scale-in
- **Messages**: new messages slide-in-up
- **Sidebar (AppShell)**: active route indicator slides smoothly between items

## 6. Accessibility

Add a global `@media (prefers-reduced-motion: reduce)` block in `styles.css` that disables transforms and reduces durations to near-zero. All new animations honor it.

## Files to create
- `src/hooks/useScrollReveal.ts`
- `src/components/ui/reveal.tsx`
- `src/components/app/PageTransition.tsx`

## Files to edit
- `src/styles.css` (keyframes, utilities, reduced-motion)
- `src/components/landing/*` (Hero, Features, HowItWorks, Testimonials, CTA, Navbar)
- `src/components/app/AppShell.tsx` (sidebar indicator, page transition mount)
- `src/routes/_authenticated/_app/library.tsx` (item stagger, hover-lift)
- `src/routes/_authenticated/_app/progress.tsx` (count-up, animated bars)
- `src/routes/_authenticated/_app/messages.tsx` (message entrance)

No new dependencies — everything uses CSS keyframes + the existing `tw-animate-css` already in the project.
