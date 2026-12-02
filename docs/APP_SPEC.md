# App specification

React, Vite, TypeScript strict, viem. Static site, no backend. Plain, readable UI. Use the QoreChain scaffold (`create-qorechain-dapp`) and credit it.

## Pages

| Route | Purpose |
|---|---|
| `/` | Ledger activity, recent runs, sampling-bound chart, lookup, wallet readiness and links to record and plan |
| `/submit` | Author flow |
| `/run/:idOrHash` | Run page, file check, attest |
| `/history` | List of runs |
| `/about` | What is proven and not proven, links to threat model, audit, repo |

## Modules in `app/src/lib`

| File | Job |
|---|---|
| `canonical.ts` | Normalize circuit text, serialize counts and manifest with sorted keys, no whitespace |
| `hash.ts` | keccak256 of bytes (viem) |
| `message.ts` | Build the signed data for submit and attest in the variant chosen in T-02 |
| `qorex.ts` | EIP-6963 discovery, `window.qorex.native`, capability checks, account listing, `signArbitrary` |
| `chain.ts` | viem public client for chain 9800, contract reads, log queries from the deployment block |
| `rest.ts` | Key status and window reads from the REST API, with timeouts and a clear "unavailable" state |
| `errors.ts` | Map window codes 26, 27, 28 and contract custom errors to plain messages and a fix |
| `config.ts` | Contract address, deployment block, chain id, URLs, read from `deployments/testnet.json` at build time |

Shared test vectors live in `test/vectors.json` and are read by vitest and Foundry.

## Wallet and network rules

1. Discover QoreX with EIP-6963 (rdns `network.qore.qorex`) and `window.qorex`. Read `capabilities` before enabling features.
2. If QoreX is missing, link to the [extension installation guide](https://docs.qorechain.io/qorex/browser-extension/). To switch the extension to diana, tap the version number at the bottom of the popup seven times to enable Developer mode, then choose **Switch to testnet (diana)**. On the phone, enable Developer mode and choose **Use testnet (developers)** in Settings. Open the app in the QoreX in-app browser over HTTPS.
3. Check `eth_chainId` equals `0x2648` (9800). Block writes on other networks and direct the user to switch inside QoreX.
4. List accounts from QoreX's native lane and the selected EVM provider. Require a matching account before enabling writes. Do not trust `accounts[0]`.
5. The browser uses the sender selected by T-00 and recorded in `AGENTS.md` and D-11 in `docs/DECISIONS.md`. Show the active wallet and confirm it is using the same 20-byte account as the QoreX ML-DSA signer. See [ARCHITECTURE.md](ARCHITECTURE.md) for the send sequence.
6. Never ask for or show a private key or seed phrase.

## Readiness panel (FR-1)

| Row | Source | Failing state shows |
|---|---|---|
| Key registered, algorithm id 1 | REST `/qorechain/pqc/v1/account/{address}` or EVM `pqcKeyStatus` call | "No post-quantum key registered. Register it as the first transaction of this account." plus link to the first-transaction guide |
| Possession proven | same | "Key is registered but not proven. ShotLog will refuse this account." |
| Window live | REST `/qorechain/pqc/v1/evm_window/{address}` | "No EVM window for ShotLog." Link to the documented scoped-window setup. Explicit window controls stay in QoreX or the CLI. |
| Window remaining transactions and value | same | Show numbers, warn when under 2 transactions |
| Balance | EVM `eth_getBalance` | Link to faucet, mention once per 24 hours |

The browser uses EVM reads for the registered key and balance. The window row reports unavailable when REST blocks the origin. Record the proven-key and live-window responses in T-02.

## Submit page

Inputs: circuit file, counts file, backend (text), shots (integer, must equal the sum of counts, show a warning if not), software (text), seed (optional integer), notes (optional text, not signed, not stored).
Validation: counts must parse as a JSON object of bitstrings to non-negative integers, all keys the same length, no empty object. Circuit file under 1 MB.
Preview: three hashes, the manifest JSON as it will be hashed, and the message in readable form with the contract address, account and nonce.
Buttons: Sign, Send. Send is disabled until the signature has been verified locally against the registered key.

Outcome selector on the submit page: Completed (default), Failed, Aborted, each with one line of help. For Failed and Aborted the counts file is optional and the result hash may be the hash of the error log.

Plan commit (P1 UI, T-20): enter the plan fields, see the plan hash, sign and send `commitPlan`. The submit page offers "attach plan" from the author's committed plans.

## Attest page: agreement suggestion

Inputs: original counts file (its hash must equal the run's `resultHash`, otherwise stop), replica counts file. Output: TVD, sampling bound, chi-square p-value, and one of consistent, inconsistent, inconclusive, cannot certify, with one sentence of plain explanation each. The signer picks agree or disagree. Never auto-select.

## Transaction states (every write)

Waiting for wallet, Signing, Verifying signature locally, Sending, Confirming (with hash and explorer link), Confirmed, Failed (decoded reason, what to do, raw error expandable).

Check that the scoped window covers the transaction's native value and maximum fee (`gasLimit × feeCap`). Open or replace the window first, then refresh the EVM account nonce and sign the replay-protected transaction for chain `9800`. If QoreX opens the window during approval, verify in T-00 and T-02 that it uses the resulting window scope and nonce. The EVM nonce and ShotLog's signed-message nonce are separate counters.

## Error table

| Source | Meaning | Message to show |
|---|---|---|
| Window code 26 | no live window | "Your account has no open EVM window. Open one and try again." |
| Window code 27 | window used up or expired | "Your window ran out of blocks or transactions." |
| Window code 28 | value or target not allowed | "This window does not allow this transaction. Check allowed targets and the value cap." |
| `NotRegistered` | no PQ key | "Register your post-quantum key first." |
| `WrongAlgorithm` | key is not ML-DSA-87 | "ShotLog needs an ML-DSA-87 key." |
| `PossessionNotProven` | registered without proof | "Your key has no proof of possession." |
| `BadSignature` | signature did not verify | "The signature does not match this message. Sign again." |
| `PrecompileUnavailable` | precompile inactive | "The chain's post-quantum check is not available on this network." |
| `NoSuchRun` | bad id | "No run with this id." |
| `AuthorCannotAttest` | own run | "You cannot attest your own run." |
| `AlreadyAttested` | duplicate | "You already attested this run." |
| `EmptyHash` | zero hash | "A fingerprint is empty." |
| EVM RPC `nonce too low` | The account nonce advanced, for example when a window opened after the transaction was signed | "Your transaction nonce changed. Refresh the account and approve a new transaction." |
| EVM RPC `only replay-protected (EIP-155) Ethereum transactions are accepted` | The transaction was signed without chain ID replay protection | "Approve a new replay-protected transaction on QoreChain diana (9800)." |
| Wallet rejected | user cancelled | "You cancelled in the wallet." |
| Network error | RPC down | "Could not reach the testnet. Try again shortly." |

Implement these mappings in `app/src/lib/errors.ts`. Confirm the window codes and EVM refusal text with the diana responses in T-02 and T-08. Use the [official deployment error guide](https://docs.qorechain.io/getting-started/deploy-in-5-minutes/#common-errors) for the documented nonce and replay-protection fixtures.

## Run page

Shows run id, author (0x and qor1), block, time, manifest hash, result hash, key hash, agree and disagree counts, and an explorer link. Readers can upload the manifest or paste its JSON. The manifest fingerprint must match before it supplies the expected circuit fingerprint. The result fingerprint can be checked directly. Each check shows match or mismatch with both hashes. The attestation panel displays eligibility and any reason an account cannot attest.

## History page

Query `RunSubmitted` logs from the deployment block in chunks (check the RPC's log range limit in T-11). Show newest first, with attestation counts from `Attested` logs. Empty state: "No runs yet."

## UI and accessibility checklist

- Every input has a visible label. Errors are text, not only color.
- Keyboard: all actions reachable, visible focus ring.
- Contrast at least 4.5:1 for text. Light and dark mode.
- Hashes are shown shortened with a copy button and the full value on hover or in a details block.
- Loading and empty states for every list.
- Works at 1280 px and 390 px width.
- No placeholder data, no fake runs.
