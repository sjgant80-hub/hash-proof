# Hash Proof: the claims, registered before the sealed run

This file is committed, with the seal (`SEAL.json`), before the run is made. The verdicts are worked out by
`src/claims.mjs` from the recorded run, and the bars in that file are the bars below. A claim that fails stays on the
page, failed, in red. No bar is moved after the run.

**What was already known when this was written.** The checker was tried on our own files while it was being built, and
those trials found two wrong hashes. So C5 was expected to fail when it was registered. It is here because a page that
checks other people's hashes should say how its own maker's came out.

## The claims

**C1 · Nothing was skipped.** Every distinct file on the list has a verdict in the run.

**C2 · It catches what is broken.** Every planted mistake is caught, with its cause named.

**C3 · It accuses nobody falsely.** Every correct hash, in every shape people write one, is cleared.

**C4 · It reaches real code.** The hash was cut out and run alone in at least 90% of the real files that hold one.

**C5 · Our own hashes are all right.** No hand-written hash in our own code is wrong at any tested input.

## What is not claimed

Right means right on the 589 inputs tested, up to 65,537 bytes. It is a test, not a mathematical proof.
Hashes inside minified bundles and TypeScript files are not always reached; the checker says so when it happens.
