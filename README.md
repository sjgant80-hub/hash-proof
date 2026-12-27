**Live: https://sjgant80-hub.github.io/hash-proof/**

# Hash Proof

Drop in any JavaScript. Hash Proof finds the hand-written SHA in it, runs it alone on 589 inputs, and names every
length where it is wrong. It covers SHA-1, SHA-256, SHA-384 and SHA-512, in your browser or from the command line.

| | |
| --- | --- |
| **107 of 110** | of our own distinct files with a hand-written hash are right on every input (259 copies) |
| **2** | of our own files were wrong, and the page says so in red |
| **11 of 11** | planted mistakes caught and named |
| **14 of 14** | correct hashes, in different shapes, cleared |
| **182 of 182** | bugs planted in the checker itself, caught by its tests ([the record](data/gates.json)) |

```
node bin/hash-proof.mjs your-folder                      # exits 1 when a hash is wrong
node bin/hash-proof.mjs your-folder --json report.json   # and writes the report
```

In a GitHub workflow:

```yaml
- uses: actions/checkout@v4
- uses: sjgant80-hub/hash-proof@main
  with: { path: src }
```

It runs the hash code it finds, in a worker with a time limit. Point it at code you would run anyway.

<details><summary>How it is built</summary>

| Where | What |
| --- | --- |
| `src/slice.mjs` | cuts each hash out of the code with only what it needs to run |
| `src/probe.mjs` | the 589 inputs, and how a piece of code wants to be called |
| `src/judge.mjs` | compares the answers with the platform's own crypto and names the cause |
| `src/controls.mjs` | 11 broken and 14 sound hashes with known answers |
| `src/run.mjs` | the whole check, shared by the page and the command line |

Built from [the house standard](https://github.com/sjgant80-hub/house-standard). The claims are in
[CLAIMS.md](CLAIMS.md), fixed and sealed before the run. The gate on the checker is
[witness](https://github.com/sjgant80-hub/witness).

Right means right on the inputs tested, up to 65,537 bytes. TypeScript is not read, and minified bundles are often not
reached: the checker says so when it happens.

</details>

MIT licence (holder Simon Gant). Built by Kar. Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
