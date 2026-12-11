# Ландшафтний острів — Forest & Sage
Design direction for the default style for all users. Classic stays intact. This file describes styling, not business rules. Test before production promotion.

## Visual language
Calm, refined, nature-inspired operational UI: forest-green actions, warm off-white backgrounds, sage surfaces, subdued semantic colors. No decorative gradients on every card: subtle tonal hierarchy and one primary action. Use the existing system font stack with Cyrillic support.

## Canonical tokens
`apps/miniapp-web/src/design.css` owns new-theme semantic variables:
- Canvas #F4F5F0; surface #FDFDF9; text #193128; secondary #4D6055; line #D4DDD3.
- Primary #1D513B with upper gradient #326B4E; sage #E4EDE1.
- Status pairs: success #21613C/#DCEFE1; warning #845516/#F7EAD2; info #285875/#E4EDF5; danger #A62834/#F6E2E2 (foreground/background).
- Dark tokens use the same roles with a dark forest-neutral base. Keep all semantic variants token-based.
- 4px spacing basis; typical 12–16px margins/padding; 12px action and 16px card radii. Primary action 48px, common interactive control 44px where practical. Title 24px, section 17px, primary row text 15px, support 13–14px, short badges 11–12px.
- Share `.design-action`, `.main-button`, `.chip`, `.cell`, `.list`, `.badge`, `.compact-dialog`, `.unit-tab`, `.design-controls`; use `RoadIcon` for common outline iconography. Screen CSS owns layout only. Avoid separate colors or typography for each screen or button.
- Use text/shape as well as color for statuses; inactive/loading and focus-visible states must be distinct. Respect reduced-motion. Keep long names and values visible; verify 320–430px and dark/light screens.

## Design research
- Material Design 3: semantic primary/secondary and neutral surfaces; https://developer.android.com/design/ui/mobile/guides/styles/color
- Apple HIG: prominent action, clear labels and comfortable hit areas; https://developer.apple.com/design/human-interface-guidelines/buttons
- WCAG 2.2: minimum contrast normal text 4.5:1, large 3:1; https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html

These are design targets, not a claim of comprehensive accessibility conformance. Review actual rendered screens and interaction states before release. Never change behavior or permissions as part of a visual change.

## Icons and avatars
Use the shared RoadIcon outline collection and iconText for legacy UI labels; stroke 1.75, currentColor and 1.15em sizing. New theme shows SVGs, classic keeps original pictographs. Semantic accent colors distinguish warning and danger; initials use subdued sage variants. Do not convert user content, stored reports, or Telegram messages.


## Global rollout and rollback
The persisted app feature `newDesign` defaults to true. Clients refresh it every 15 seconds and on resume; prior per-user local preferences no longer apply. Classic CSS stays in the bundle. Only admins can change this global setting; the normal menu hides it. Emergency access: open the admin menu and tap its heading five times in succession; the global design switch appears until the menu closes. Changing it never reloads or unmounts an active trip.

### Landscape Island brand layer (test)
The new-design palette uses forest green (#06452E), lime (#83AD18),
sage and warm-white surfaces, with a matching dark palette in `brand.css`.
The home header, startup identity check, empty lists, progress, saved toast,
calendar trip markers, and destination pins carry the brand motif. The original
logo is reserved for startup and the full avatar for the favicon. GPS location
remains blue; semantic warnings/errors and all trip/payroll behavior are unchanged.
The legacy-theme rollback remains available. Verify light/dark and map markers on
a real phone before promoting this change to production.
