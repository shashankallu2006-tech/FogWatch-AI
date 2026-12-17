# FogWatch design system

`tokens.css` defines the shared palette, spacing, radii, shadows, and motion values. `components.css` maps the existing dashboard components onto those tokens and provides focus, loading, responsive, dark theme, and reduced-motion states. It is imported after the app stylesheet from `src/main.jsx` so the design tokens are available to the dashboard.

## Component patterns

- `Sidebar` and `Topbar`: persistent workspace navigation and compact mobile drawer.
- `RouteSearch`: origin/destination autocomplete, swap, location, and compare actions.
- `Metric`: summary cards with loading skeletons.
- `RouteCard`: selectable route summary with stable route colors and score treatment.
- `MapPanel`: light/dark basemap, route overlays, checkpoint markers, and detail popups.
- Recommendation and checkpoint panels: neutral route comparison, forecast context, and explicit demo state.

Prefer token variables such as `--fw-surface`, `--fw-text-secondary`, `--fw-brand`, and `--fw-radius-md` when adding new components. Risk meaning must use both a text label and color. Keep motion subtle and respect the reduced-motion preference.
