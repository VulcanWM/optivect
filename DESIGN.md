# Optivect

The public page uses the editorial direction from B2. Its purpose is to help an organiser understand the consequences of a placement decision. Keep the first screen focused on one example, one proposition and a direct path to changing the inputs.

## Colour and surfaces

Tailwind v4 design tokens, responsive variants and shared components live in `app/globals.css`. The landing page and dashboard use utility classes in JSX, with shared interaction styles scoped to `.optivect`. The concept archive is independent.

| Token | Value | Use |
| --- | --- | --- |
| ivory | #f8f6ed | Page and negative space between paths |
| ink | #1b3b30 | Headlines and navigation |
| forest | #204e3d | Primary actions and closing field |
| sage | #396954 | Italic emphasis |
| copy | #43584e | Supporting text |
| rule | #becabe | Hairline separators |
| tint | #edf0e6 | Full-width chapter background |
| blue | #275f91 | Robotics, circle and keyboard focus |
| rust | #a44324 | Music, square and explicitly labelled conflicts |
| teal | #007265 | Design and diamond |

Keep the three intersecting ellipses beside the lowercase Georgia wordmark. Use the mark alone at favicon size. Leave at least 16px around the lockup.

## Type and layout

- Georgia with Times New Roman fallback for display type. Use regular weight and one italic phrase. Hero size is 6.08vw capped at 96px on desktop and 13vw capped at 84px on narrow layouts. Use 1.01 line height and −0.058em tracking.
- Section titles span 42–70px on desktop and 34–48px on phones. Subheads span 26–36px. Set body copy in Arial at 16px with 1.6 line height. Hero copy scales from 17–21px on desktop. Use 14px controls and 16px selects.
- Menlo or system monospace at 11px with 0.08em tracking identifies figures and sections. Use full words for metrics.
- Centre an 88% measure capped at 1400px. Use 44% for copy, 5% gutter and 51% for graphics. Stack below 901px. Space on an 8, 16, 24, 32px scale with 64–128px chapter padding. Separate content with 1px rules. Corners on inputs and actions have a 3px radius.

## Interaction and data

Use a forest primary action, an outlined navigation action and underlined text links on hover. Show a 3px blue focus ring with 4px offset. Use native buttons, links and selects. Give every diagram a text equivalent and every result a visible label.

Dashed paths show eligible preferences. Longer dashes identify first choices. Fade alternatives as the selected paths draw in participant order. Pair each solid line with a fine tapered companion. Use a paper-coloured gap at crossings. Keep motion under two seconds, allow replay and show the final frame immediately for reduced motion.

Keep all metrics tied to the shared solver. Show conflicts in words and suppress results when no complete assignment exists. The six-person data is illustrative. The demo checks all 64 combinations and is only suitable for this small example. Describe planned product features separately from the working example. Never use sample metrics as evidence of customer outcomes.
