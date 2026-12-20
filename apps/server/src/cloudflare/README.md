# Cloudflare room persistence

This module has no rule engine or player transport. A production Durable Object can pass its real storage object to DurableRoomStore. The local probe verifies the storage shape against workerd. nodejs_compat is required for crypto and gzip.

The caller authenticates the actor, checks receipt(actor, requestId, command) before executing Runtime, and constructs a candidate state. commit atomically writes the immutable pack on first use, one encrypted row per new history payload, the hot state, authenticated head, actor-scoped receipt and counters. A failed commit requires discarding the candidate Runtime instance. Never mutate the live authoritative state and then continue after a failed commit.

A head contains a constant number of fields and binds both the immutable pack digest and hot-state digest. This does not authenticate an externally restored database against replacement by an older, complete, valid database. Backups and migrations need a separate trusted generation policy.

Only nonempty history batches of at most 32 records are accepted. A rejected operation increments failure counters in a separate transaction after rollback. Metrics cover commit attempts, not all HTTP requests. rowsWritten counts committed platform SQL row mutations, including index writes and the one-row INTEGER PRIMARY KEY metrics table. Writes in rolled-back transactions are excluded, so this counter is not a billing estimate. io.writes is a process-local diagnostic including attempted writes.

maxAdvanceMs comes from the trusted Runtime caller. It is elapsed time, not measured CPU time. No caller or transport is implemented here yet.

page returns private server records. Player endpoints must apply the real per-viewer projection and must not expose these records. To avoid trusting detached old roots, a page walks backwards from the authenticated current head, verifying every chain link. Returned plaintext is capped at 1 MiB, payload count at 32 and verification work at 2048 rows. Requests beyond that budget fail explicitly. This preserves authenticity with bounded memory but is not constant-cost random access. Authenticated skip links or a Merkle index would require a separately reviewed format.

Encryption is AES-256-GCM over gzip bytes with a random 96-bit nonce. AAD binds room ID, codec version and row ID. The caller supplies a 32-byte server key and must manage its lifetime. Plaintext UTF-8 JSON and ciphertext are capped below SQLite row limits. Keys and private raw state must stay out of player responses and logs.

Prefix delta encoding is exported independently. The caller must choose explicit anchor records, preserve original ordering and verify the reconstructed Runtime checkpoint seal. This module does not remove Runtime logs, receipts or history.

Local verification uses an installed Wrangler, without deploying.

    cd apps/server
    npx vitest run src/cloudflare
    cd ../..
    npx tsc -p apps/server/src/cloudflare/tsconfig.json --noEmit
    cd apps/server/src/cloudflare
    wrangler dev --local --port 18997 --inspector-port 18998
    node verify-workerd.mjs

The probe creates fresh test objects and checks actual SQLite row accounting, encryption, restore, idempotency, paging and rollback. Its router is a local fixture and must never be deployed publicly. Production Worker routes, MatchRoom/MatchSession integration, AI batching, seven-seat projections and WebSocket Hibernation remain outside the current implementation.
