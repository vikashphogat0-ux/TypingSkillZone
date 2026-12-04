# Typing Skill Zone — Design Plan

## Brand Identity
**Product**: All India Government Typing Examination Preparation Platform
**Audience**: Students preparing for government typing exams (SSC, High Courts, Police, Railways, etc.)
**Primary Job**: Provide exam-accurate typing practice with realistic simulations, detailed error analysis, and performance tracking

---

## Color System (from brief — kept as specified)

| Token | Hex | Usage |
|-------|-----|-------|
| `navy-900` | #102B4E | Primary brand, headers, nav backgrounds |
| `navy-800` | #183B63 | Secondary brand, card headers, active states |
| `blue-600` | #2563EB | Primary CTAs, links, focus rings, active indicators |
| `blue-50` | #EFF6FF | Light backgrounds, hover states, info badges |
| `white` | #FFFFFF | Card backgrounds, input surfaces |
| `slate-50` | #F5F7FB | Page background |
| `slate-900` | #172033 | Primary text, headings |
| `slate-500` | #64748B | Secondary text, placeholders, disabled states |
| `emerald-600` | #16A34A | Success states, passed indicators, positive metrics |
| `amber-500` | #F59E0B | Warning states, pending, attention needed |
| `red-600` | #DC2626 | Danger, errors, failed states, critical actions |
| `slate-200` | #E2E8F0 | Borders, dividers, input borders |

**Note**: The brief's palette is already distinctive — navy/blue educational SaaS. I'll respect it exactly.

---

## Typography

**Primary Family**: `IBM Plex Sans` — technical, legible, slightly monospaced feel appropriate for typing platform
**Display Family**: `IBM Plex Sans Condensed` — for headlines, exam names, metrics (condensed = more chars per line, fits typing context)
**Mono Family**: `IBM Plex Mono` — for passage text, code-like displays, WPM displays, error annotations

**Why IBM Plex**: Designed for technical/educational use, excellent Hindi/Devanagari support via Noto Sans Devanagari fallback, distinct from generic Inter/Roboto.

### Type Scale

| Role | Size | Weight | Line Height | Letter Spacing |
|------|------|--------|-------------|----------------|
| Display XL | 48px / 3rem | 600 | 1.1 | -0.02em |
| Display LG | 36px / 2.25rem | 600 | 1.15 | -0.01em |
| Display MD | 28px / 1.75rem | 600 | 1.2 | -0.01em |
| Heading 1 | 24px / 1.5rem | 600 | 1.3 | 0 |
| Heading 2 | 20px / 1.25rem | 600 | 1.35 | 0 |
| Heading 3 | 18px / 1.125rem | 600 | 1.4 | 0 |
| Body LG | 18px / 1.125rem | 400 | 1.6 | 0 |
| Body | 16px / 1rem | 400 | 1.6 | 0 |
| Body SM | 14px / 0.875rem | 400 | 1.5 | 0 |
| Label | 13px / 0.8125rem | 500 | 1.4 | 0.01em |
| Caption | 12px / 0.75rem | 400 | 1.4 | 0.02em |
| Mono Display | 24px / 1.5rem | 500 | 1.2 | 0 |
| Mono Body | 16px / 1rem | 400 | 1.7 | 0 |

---

## Spacing System

Base unit: **4px** (0.25rem)

| Token | Value | Usage |
|-------|-------|-------|
| `space-1` | 4px | Tight gaps, icon-text |
| `space-2` | 8px | Form fields, button padding |
| `space-3` | 12px | Card padding (mobile) |
| `space-4` | 16px | Standard padding, gaps |
| `space-5` | 20px | Card padding (desktop) |
| `space-6` | 24px | Section gaps |
| `space-8` | 32px | Major section gaps |
| `space-10` | 40px | Page margins |
| `space-12` | 48px | Hero vertical space |
| `space-16` | 64px | Large section gaps |

---

## Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `radius-none` | 0 | Passage display areas, typing input |
| `radius-sm` | 4px | Buttons, badges, inputs |
| `radius-md` | 8px | Cards, modals, dropdowns |
| `radius-lg` | 12px | Large cards, panels |
| `radius-full` | 9999px | Pills, avatars, progress rings |

---

## Shadows

| Token | Value | Usage |
|-------|-------|-------|
| `shadow-sm` | 0 1px 2px rgba(16, 43, 78, 0.06) | Cards, inputs (hover) |
| `shadow-md` | 0 4px 12px rgba(16, 43, 78, 0.08) | Elevated cards, dropdowns |
| `shadow-lg` | 0 12px 28px rgba(16, 43, 78, 0.12) | Modals, drawers |
| `shadow-focus` | 0 0 0 3px #EFF6FF | Focus rings (blue-50) |

---

## Layout Concept

### Public Website (Homepage, Exams Catalogue)
- **Max width**: 1200px centered
- **Header**: Fixed, navy background, white text, 64px height
- **Sections**: Alternating white/slate-50 backgrounds for rhythm
- **Alignment**: Left-aligned content, centered headlines only in Hero

### Student Dashboard
- **Layout**: Fixed left sidebar (260px) + main content (flex-1)
- **Sidebar**: Navy background, collapsible to icon-only (72px)
- **Top bar**: White, 56px, sticky, with profile/notifications
- **Content**: 1200px max-width centered within main area

### Admin Portal
- **Layout**: Fixed left sidebar (280px) + main content
- **Sidebar**: Darker navy (#0A1F3D), more dense navigation
- **Density**: Higher information density, smaller padding

### Typing Test Interface
- **Layout**: Full viewport, no sidebar/header distraction
- **Passage area**: Top 55vh, mono font, exact formatting preserved
- **Input area**: Bottom 40vh, mono font, keyboard-first
- **Timer/Stats**: Fixed top bar, minimal

---

## ASCII Wireframes

### Homepage
```
┌─────────────────────────────────────────────────────────────┐
│ [Logo] Home  Exams  Practice  Library  Pricing  About  Contact  [Login] [Register] │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   Master Government Typing Exams                            │
│   with Real Exam Simulation                                 │
│                                                             │
│   Prepare for SSC, Delhi Police, High Court, Railway...    │
│                                                             │
│   [Start Free Practice]  [Explore Examinations]            │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐  │
│   │          [Typing Interface Illustration]            │  │
│   └─────────────────────────────────────────────────────┘  │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│  Examinations                                              │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐          │
│  │ SSC CGL │ │Delhi HC │ │ SSC CHSL│ │ BSF HCM │  ...     │
│  │ English │ │ English │ │English  │ │ Hindi   │          │
│  │ 35 WPM  │ │ 30 WPM  │ │ 35 WPM  │ │ 25 WPM  │          │
│  │ 10 min  │ │ 10 min  │ │ 10 min  │ │ 10 min  │          │
│  │ [Explore]             [Explore]  [Explore]  [Explore]  │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘          │
├─────────────────────────────────────────────────────────────┤
│  Features (8 cards, 2×4 grid)                              │
├─────────────────────────────────────────────────────────────┤
│  How It Works (7 steps, horizontal scroll on mobile)       │
├─────────────────────────────────────────────────────────────┤
│  Popular Exams | Recent Passages | Stats | Plans | FAQ     │
└─────────────────────────────────────────────────────────────┘
```

### Student Dashboard
```
┌─────┬───────────────────────────────────────────────────────┐
│     │ Typing Skill Zone    Dashboard  Practice  Mock  ...  │
│Logo │                                              [Profile]│
│     ├───────────────────────────────────────────────────────┤
│Nav  │ Welcome, Priya          Profile: 85% Complete         │
│     │                                                       │
│     │ ┌────────────┐ ┌────────────┐ ┌────────────┐          │
│     │ │SSC CGL Eng │ │Delhi Police│ │ BSF HCM    │          │
│     │ │ 12/24 pgs  │ │  8/15 pgs  │ │  3/10 pgs  │          │
│     │ │ 42 WPM     │ │  38 WPM    │ │  31 WPM    │          │
│     │ │ 94% acc    │ │  91% acc   │ │  88% acc   │          │
│     │ │[Practice]  │ │ [Practice] │ │ [Practice] │          │
│     │ └────────────┘ └────────────┘ └────────────┘          │
│     │                                                       │
│     │ Recent Activity              │  Speed Progression     │
│     │ ┌────────────────────────┐   │  ┌──────────────────┐  │
│     │ │ SSC CGL - Pg 12  42WPM │   │  │   ████████████   │  │
│     │ │ Delhi Police - Pg 8    │   │  │  ██████████████  │  │
│     │ │ BSF HCM - Pg 3    31WPM│   │  │████████████████  │  │
│     │ └────────────────────────┘   │  └──────────────────┘  │
│     │                               Wk1 Wk2 Wk3 Wk4        │
└─────┴───────────────────────────────────────────────────────┘
```

### Typing Test Interface
```
┌─────────────────────────────────────────────────────────────┐
│ SSC CGL English Typing Test          08:42    [⛶] [✕]     │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   Government of India                                       │
│   Ministry of Home Affairs                                  │
│                                                             │
│   The Staff Selection Commission conducts the              │
│   Combined Graduate Level Examination for                  │
│   recruitment to various Group B and Group C               │
│   posts in Ministries, Departments and                     │
│   Organizations of the Government of India.                │
│                                                             │
│   Candidates must possess a Bachelor's degree              │
│   from a recognized university. The                        │
│   examination consists of four tiers...                    │
│                                                             │
│   ─────────────────────────────────────────────────────    │
│                                                             │
│   The Staff Selection Commission conducts the              │
│   Combined Graduate Level Examination for                  │
│   recruitment to various Group B and Group C               │
│   posts in Ministries, Departments and                     │
│   Organizations of the Government of India.                │
│                                                             │
│   Candidates must possess a Bachelor's degree              │
│   from a recognized university. The                        │
│   examination consists of four tiers...                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Design Principles (Specific to This Brief)

1. **Keyboard-first always** — Every interactive element reachable and operable via keyboard; typing test is the core, never mouse-dependent
2. **Mono-space fidelity** — Passage rendering must be pixel-perfect; tabs, line breaks, spacing preserved exactly as exam
3. **Exam-authentic visual language** — The test interface should feel like the actual government exam software, not a "game"
4. **Information density where it matters** — Dashboard shows metrics densely; marketing pages breathe
5. **Bilingual-ready from day one** — Hindi/Devanagari text renders beautifully alongside English; RTL not needed but LTR mixed-script is
6. **Error visualization as learning** — Red/yellow/blue/green highlighting isn't decoration; it's the primary feedback mechanism
7. **No decorative motion** — Only motion that confirms action (toast appear, drawer slide, timer countdown)
8. **Trust signals everywhere** — "Official exam rules", "Verified passages", "Server-evaluated results" — this platform sells credibility

---

## Review Against Brief

✅ Colors match exactly
✅ Typography supports Hindi/English
✅ Layouts distinct for Public / Student / Admin / Test
✅ Hero uses specified copy
✅ Exam cards match specified fields
✅ Features list matches
✅ How It Works steps match
✅ Dashboard widgets match
✅ Passage library flow matches (profile → month → passages)
✅ Passage management formats (A-E) accommodated
✅ Typing interface matches spec (header, passage area, input area)
✅ Error categories match visualization needs
✅ Admin sidebar matches spec
✅ Institute management considered

---

## Implementation Order (Phase 1 - Foundation)

1. **Design Tokens CSS** — Custom properties for all colors, spacing, type, shadows
2. **Base HTML Structure** — Semantic, accessible, RTL-ready structure
3. **Header/Navigation Component** — Responsive, mobile drawer, auth states
4. **Button System** — Primary, secondary, ghost, danger, loading states
5. **Card System** — Exam cards, feature cards, profile cards, stat cards
6. **Homepage** — Hero, Exam Catalogue, Features, How It Works, Footer
7. **Exam Catalogue Page** — Grid, filters, search, exam detail link
8. **Responsive Breakpoints** — Mobile (≤640), Tablet (641-1024), Desktop (>1024)

---

## Next Steps

After Phase 1 foundation is working and reviewed, proceed to Phase 2 (Authentication & Profiles), then Phase 3 (Exam Management), etc., per the 24-phase plan.