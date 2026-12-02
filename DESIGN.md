# ShotLog interface

ShotLog lets researchers sign and timestamp fingerprints of quantum experiments on the QoreChain diana testnet. Readers can match shared files against a signed record. Researchers who rerun an experiment can attach a signed verdict.

The overview is a compact research terminal. Run activity and recent records come from the same batch of Diana events. The activity chart groups submissions by outcome and block range. It shows deployment, loading and error states alongside the relevant controls. Lookup and wallet readiness share the workspace because readers can open records without connecting a wallet.

The sampling chart uses the same 99% bound as the replication comparison. It calculates the curve for two runs with equal shot counts. A qubit selector and a keyboard-operable shot slider change the calculation. Run preparation and plan commitments have separate routes and a shared workflow guide.

The visual system uses near-black blue, a restrained teal accent, Inter and tabular monospace numerals. The signing standard has a pair of decorative ledger coins. One rolls on entry and stops. Reduced-motion settings show them at rest. Dark mode is the default, and the footer saves the appearance choice. [Terminal styles](app/src/terminal.css).

File selection and signing review stay separate so authors can inspect the canonical bytes before approving. Status, error and empty states sit beside the relevant action. Fingerprints have a copy control and show the full value on hover or when clipboard access is unavailable.

On narrow screens, panels stack and the history table scrolls horizontally. Form labels, keyboard focus and textual status stay visible in both color schemes. [App specification](docs/APP_SPEC.md).
