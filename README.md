# Merchant AI & MCP Adoption Tracker

A vendor-neutral, static GitHub Pages site tracking **AI and Model Context Protocol (MCP) adoption** across the software restaurants, shops and SMEs run on: payments/POS, restaurant reservations, ordering & delivery, website/ecommerce builders, marketing/CRM, booking, back office, and reviews/support.

**Live site:** https://0xlucasliao-g.github.io/merchant-ai-tracker/

For each platform it records, with sources and a `last_checked` date:

- **Client type & regions**: who it serves (restaurants, retail, services, ecommerce…), SMB vs enterprise.
- **Scale**: customer/merchant count with unit, as-of date and source; third-party figures flagged as estimates; `null` = undisclosed. Shown as bubble/card size and a colour tier (<10k, 10k–100k, 100k–1M, 1M+).
- **MCP, three dimensions**: native (official first-party server), client-facing (customers or their AI agents can transact via MCP / agent commerce such as ChatGPT apps, ACP, UCP), and internal/operator (owners run their business from their own AI tools). States: Live, Beta, Partner-only, Announced, Community only, None, Unknown.
- **Broader AI**: customer chatbot, merchant AI assistant, AI voice/phone, AI content/marketing/personalisation, ChatGPT/Claude/Gemini integrations, agentic checkout/booking.
- **AI score (0–100) and level** (Leading ≥65, Active ≥40, Early ≥15, Minimal ≥1, None) from a transparent rubric shown on the site.

## Layout

```
index.html              page shell
assets/app.js           renders everything from the JSON (no build step, no dependencies)
assets/styles.css       dark/light theme, responsive
data/merchant-ai.json   source of truth: rubric, segments, tiers, platforms
data/changelog.json     dated changes, newest first
tools/validate.py       schema + evidence rules (--links checks every URL, --summary prints stats)
UPDATE_GUIDE.md         how to maintain it (daily routine instructions)
.nojekyll               serve files as-is
```

## Local preview

```
python3 -m http.server 8000   # then open http://localhost:8000
python3 tools/validate.py --summary
python3 tools/validate.py --links
```

Independent; not affiliated with or endorsed by any platform listed. "None" means no public evidence found on the check date, not proof of absence.
