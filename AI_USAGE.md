# AI usage

This file is read by the jury for the Best AI-Native Build award. Write real entries as you work. Do not fill it in at the end from memory, and do not claim work the AI did not do or work the humans did not do.

## Tools

- Claude: research of the QoreChain docs and fest rules, the PRD, architecture, API notes, task list and threat model draft.
- Codex prepared the T-00 probes, inspected the testnet scaffolds and recorded live RPC and local test results.
- Codex adapted the official React starter, configured Foundry and CI, and verified the T-01 build and test commands in a clean local clone.
- Codex implemented the v1 contract, the browser app, and the deployment and operator scripts on 28 November 2026. The team assigned review and testing separately.
- Codex reviewed and redesigned the React frontend on 2 December 2026. The image generator produced the quantum processor illustration for the overview.
- Codex revised the frontend into a research terminal with run activity and an interactive sampling chart on 2 December 2026.

## Workflow

1. Docs were read first and condensed into docs/API_CONTRACTS.md, with an explicit list of unverified items.
2. The initial spike checked the public docs against reads on diana.
3. The coding pass compiled the contract and TypeScript app. The handoff lists the unresolved wallet and deployment checks for the reviewer.

## What the AI produced

- Solidity contract with registered-key verification, plan commitments, runs, attestations and author history.
- Browser fingerprinting, message building and QoreX integration.
- React views for readiness, record review, lookup, file verification, attestation and history.
- Foundry deployment script, ABI export, deployment recorder and operator commands.

## What the humans did

The team selected ShotLog and assigned the implementation and review work. Record the deployment, audit and live wallet contributions here after they happen.

## Mistakes the AI made and how they were caught

The TypeScript build caught inferred strings that were too broad for the result kinds and replication verdicts. The code now constrains both values to their supported options.

## Tickets log

| Ticket | Date | Who ran it | Result | Notes |
|---|---|---|---|---|
| T-00 | 28 November 2026 | Codex | In progress | Built and tested the probe and verified deterministic ML-DSA-87 on diana. The team wallet checks are pending. |
| T-01 | 28 November 2026 | Codex | Local checks pass | One app test and four probe tests passed from a clean clone. The project commit and hosted CI are pending H-1. |
