# Hill Country HVAC Repair

Static lead-generation site for [hillcountryhvacrepair.com](https://hillcountryhvacrepair.com/). The homepage is plain HTML, CSS, and `js/leads.js` (no build step). Blog pages, `sitemap.xml`, and `robots.txt` are published as committed files.

## Deploys

Production deploys come from Git `main` only, through the Vercel Git integration. Do not run `vercel --prod` or any other CLI production deploy.

## Voice and chat widget

The public pages no longer include a Retell API key. Chat and browser calls go through `/api/retell`, which reads `RETELL_API_KEY` from the Vercel project environment. Also set `RETELL_CHAT_AGENT_ID`, `RETELL_VOICE_AGENT_ID`, and `RETELL_ALLOWED_HOSTS` as listed in `.env.example`.
