# Cinema Platform 5.0 — Visual System

## Art direction

Cinema Platform uses a restrained editorial cinema direction: deep charcoal surfaces, warm muted champagne accents, real artwork supplied by catalog providers, and deliberate negative space. It does not depend on generated artwork, paid image services, or proprietary animation libraries.

## Design tokens

- Background: `#090a0c`
- Surface: `#111317`
- Elevated surface: `#171a1f`
- Border: `#292d33`
- Text: `#f1f0ec`
- Muted text: `#a0a3a8`
- Accent: `#c6a574`

## Motion principles

- Short transitions are used for focus, hover, and navigation feedback.
- The hero uses a single subtle entrance transition.
- Content reveals are restrained and do not delay interaction.
- Touch devices do not rely on hover-only interactions.
- `prefers-reduced-motion` disables non-essential motion.

## Image principles

- Prefer authentic catalog artwork returned by configured metadata providers.
- Never invent a poster or imply that a placeholder is official artwork.
- Keep poster aspect ratios consistent and crop with `object-fit: cover`.
- Use the existing neutral surface as the fallback when artwork is unavailable.

## Accessibility and responsive behavior

- Visible keyboard focus is provided for interactive controls.
- Mobile navigation respects safe-area insets.
- The grid, hero, and detail layout adapt to narrow and wide screens.
- Motion is reduced when requested by the operating system.

## Cost

The visual system is implemented with local CSS, SVG, HTML, and JavaScript. It does not require Higgsfield, paid fonts, paid animation libraries, or a paid image-generation API.
