# Marketing Claim Ledger

| Marketing claim | Supporting functionality | Verification status |
| --- | --- | --- |
| Customers can open a shared selection without an account | Public session routes resolve a share token; customer actions are submitted through the session API | Code verified; deployed link check remains owner-run |
| Customers can compare products and save selections | Shared session comparison, shortlist actions, and persisted session events | Code verified |
| Showroom teams can create estimate PDFs using entered product prices | Estimate worksheet, calculation, and PDF document services | Code verified; FAQ now describes showroom-entered pricing |
| A customer returned to a shared selection | Repeat `session_opened` events with the same browser `visitorKey` create a `revisit` event | Code exists; human attribution, preview/bot filtering, and deployed WhatsApp/email behavior require owner verification. No 30-minute inactivity threshold is implemented. |
| Salesperson notifications are delivered | No separate notification delivery mechanism was found; activity is available in the application | Unverified; do not claim alerts or notifications |

## Tracking behavior audit

- Collaborative sessions create one open request per component mount and send a browser-stored visitor key when storage is available.
- The database request table deduplicates repeated requests by request ID. Revisit classification checks for an earlier open with the same visitor key on that selection.
- The current code does not apply a 30-minute inactivity threshold or explicitly filter bots and link-preview fetches. No production tracking semantics or database schema were changed for this landing-page work.
- The shared-selection UI now discloses that a browser identifier can be used to recognize repeat opens and that selection activity may be shown to the showroom.

## Image ownership and hosting

Existing image placements were retained at the owner's request. Several remain hotlinked from `tryjuice.ai`; their usage rights and continued availability are unverified. No images were copied or redistributed as part of this change.
