# FD A-line: event-pool selection contract

The server chooses and shuffles event cards from the selected **complete deck list**, including repeated slots. Each supported pool has 20 draw slots. The client does not submit card IDs, deck order, or RNG, and does not calculate effects. The original pool is still the default when a room omits the selection. The three newly admitted sets have 49 distinct cards (15 / 16 / 18 respectively).

| ID | Label |
|---|---|
| `event-set.waxing_moon_ritual` | 盈月之仪 (default) |
| `event-set.moon_holy_grail` | 月之圣杯 |
| `event-set.witch_on_the_holy_night` | 魔法使之夜 |
| `event-set.midsummer` | 盛夏 |

- Before room creation: `GET /event-pools` returns `{defaultEventPoolId,eventPools:[{id,name,cardCount}]}`. The optional HTTP `POST /rooms` request field is `eventPoolId`. An unknown or malformed requested ID gets HTTP 400; it is not silently substituted.
- Inside a room: `server:projection.projection.eventPool` returns `{selectedId,editable,options:[{id,name,cardCount}]}`. All viewers see the selection. Only the host in lobby status sees `editable:true`; older projections may omit this field.
- Change before draft: send `{"type":"client:select_event_pool","requestId":"...","eventPoolId":"event-set.midsummer"}`. Render the server projection as confirmation; the usual `server:error` is private to the initiating socket. Selection is locked when either the roster draft or the match starts.
- During play: use the existing server-issued battlefield event projections, legal actions, pending choices and battle results. The server assigns real placements, reveal state and settlement. Never infer what a player can see or activate from this pool list.
- Resume: room snapshots retain the selection. Started rooms reconcile it against the signed opening log and restore the existing shuffled/drawn state, not a fresh deck. An old snapshot without a selection remains on the original default pool. The immediate previous production executable pack is accepted only by its exact SHA-256 and is still subject to the existing state/log/replay signatures.

This change does not add a UI or event image binding. The front-end work is to expose the lobby picker using the contract above and map the event art. The quick HTTP/WS test is part of the server suite. Use `FD_EVENT_POOL_FULL_MATCH=1` with the server workspace test `src/event-pool-full-match.test.ts` to run the additional 11-round real-WebSocket selected-pool acceptance.
