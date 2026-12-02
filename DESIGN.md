# ShotLog interface

ShotLog lets researchers sign and timestamp fingerprints of quantum experiments on the QoreChain diana testnet. Readers can match shared files against a signed record. Researchers who rerun an experiment can attach a signed verdict.

The overview leads with recording and browsing. Lookup and wallet readiness share one workspace because readers can open records without connecting a wallet. Run preparation and plan commitments have separate routes and a shared workflow guide. History shows an empty state until a deployment is configured.

The visual system uses graphite, muted mint and a locally bundled quantum processor illustration. Space Grotesk handles headings, Inter handles interface text, and fingerprints use system monospace. Both fonts ship with their Open Font License. Dark mode is the default. The footer switches the interface to light mode and saves the choice in the browser. [Stylesheet](app/src/styles.css).

File selection and signing review stay separate so authors can inspect the canonical bytes before approving. Status, error and empty states sit beside the relevant action. Fingerprints have a copy control and show the full value on hover or when clipboard access is unavailable.

On narrow screens, panels stack and the history table scrolls horizontally. Form labels, keyboard focus and textual status stay visible in both color schemes. [App specification](docs/APP_SPEC.md).
