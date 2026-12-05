# Update guide (for the daily maintenance routine)

The site renders entirely from `data/merchant-ai.json` and `data/changelog.json`. Never hand-edit HTML for data changes.

## Daily run checklist

1. `git pull` on `main`.
2. **Scan for news** (last ~48h) with web search. Suggested queries, adjusted to the current date:
   - `"MCP server" (Toast OR Clover OR Lightspeed OR SevenRooms OR OpenTable OR Mindbody OR Vagaro OR Booksy OR Zettle)`
   - `ChatGPT app OR "Claude connector" restaurant OR reservations OR salon OR ordering <month year>`
   - `Agentic Commerce Protocol OR "Universal Commerce Protocol" merchants <month year>`
   - `"AI voice" OR "AI receptionist" restaurant POS launch <month year>`
   - `<platform> AI assistant launch` for any platform not checked in 14+ days
   - Developer changelogs: shopify.dev changelog, docs.stripe.com/changelog, developer.squareup.com, developers.klaviyo.com, docs.bigcommerce.com changelog, developer.godaddy.com changelog, developer.woocommerce.com.
   - Quarterly results (customer counts): SEC/investor pages for Toast, Block, Shopify, Wix, GoDaddy, Klaviyo, HubSpot, Yelp, Lightspeed, Intuit, Xero.
3. **Edit `data/merchant-ai.json`** only when a primary or reputable source supports the change:
   - MCP state → `platforms[].mcp.{native|client|internal}` = `{status, note, sources[]}`.
   - AI feature → `platforms[].ai.{chatbot|assistant|voice|content|llm_apps|agentic}` = `{value, name, note, sources[]}`.
   - Scale → `platforms[].scale` = `{figure (int|null), unit, as_of, estimate (bool), sources[], display, note}`. Use the company's own unit. Set `estimate: true` for third-party numbers. Never invent a figure; use `null` + `display: "Undisclosed"`.
   - Set `last_checked` on every platform you re-verified and `meta.last_updated` to today.
   - New platform: copy an existing object, keep ids lowercase-kebab, pick an existing `segment`.
4. **Add a changelog entry** for every substantive change: `{date, platform (id or "all"), type (mcp|client|ai|scale|status|corporate|launch), summary, url}`.
5. **Validate**: `python3 tools/validate.py --links`. Fix every ERROR. 403/429/405/timeouts are WARNs (bot protection); confirm those manually with a fetch if new.
6. `python3 tools/validate.py --summary` to see headline numbers for the report.
7. Commit (`data: <short summary> (YYYY-MM-DD)`) and push to `main`. GitHub Pages redeploys in ~1 min; confirm `https://0xlucasliao-g.github.io/merchant-ai-tracker/` returns 200.
8. Report only real changes (what moved, with links). If nothing changed, a one-line "no changes" note is enough.

## Evidence rules

- Every status other than `none`/`unknown`, and every feature value `yes|beta|partner|announced`, must cite at least one URL (the validator enforces this).
- Official vs community: a server built by the vendor = native (`live`/`beta`); third-party/community only = `community`. A first-party MCP that exists only inside a partner surface (e.g. a ChatGPT app with no public endpoint) = `partner`.
- **Client-facing** means the merchant's *customers* (diners, shoppers, clients) or their AI agents can discover/book/buy via MCP or agent commerce (ChatGPT/Claude apps, ACP, UCP, per-site MCP). **Internal** means the *merchant/owner* uses MCP from their own AI tools to run their business. Docs-only MCP servers count as native but not internal.
- When evidence is unclear or conflicting, use `unknown` with a note rather than guessing.
- Prefer primary sources (vendor docs, newsroom, filings) over blogs; keep third-party sources only when no primary exists, and say so in the note.

## Scoring (mirrored in `assets/app.js` and `tools/validate.py`)

Score = Σ weight × multiplier. Weights (sum 100): native MCP 15, client-facing 20, internal 15, chatbot 10, merchant assistant 12, voice 8, content 6, LLM apps 6, agentic checkout/booking 8. Multipliers live in `mcp_states[].points` and `feature_values[].points`; level thresholds in `levels[]`. Changing them changes every score, so log rubric changes in the changelog.
