# hiCreator MCP Server and Agent Skill

hiCreator is an influencer marketing tool. This repository connects its creator data for Instagram, TikTok, YouTube and X to AI agents through a remote MCP server (22 creator, report, and folder tools, plus `list_workspaces` on OAuth sessions and up to 22 platform-mailbox tools when available) and an Agent Skill.

[Website](https://hicreator.ai?utm_source=github&utm_medium=readme) · [Setup guide](https://hicreator.ai/skills?utm_source=github&utm_medium=readme) · [API docs](https://hicreator.ai/api-docs?utm_source=github&utm_medium=readme)

Connect AI agents to hiCreator creator discovery, profile and video details, recent posts, contact emails, reverse lookup by email, audience and fake-follower reports, favorite-folder workflows, and platform-mailbox reading, replies, sending, organization, and follow-ups. The installer provides verified one-step setup for Codex, Claude Code, and Cursor using browser OAuth 2.1 by default (or a Developer API key for headless environments). Any client that supports remote Streamable HTTP MCP with OAuth 2.1 or a custom `Authorization` header can use the same tools.

## Requirements

- Node.js 20 or newer.
- A hiCreator account for browser OAuth 2.1 sign-in (default), or a hiCreator Developer API key beginning with `hc_` for API-key mode.
- Codex, Claude Code, or Cursor for verified one-step setup, or another compatible MCP client for guided setup.

## Install

```bash
npx -y hicreator-agent@latest setup
```

By default, `setup` detects supported clients, verifies the remote MCP OAuth 2.1 discovery endpoints (retrying transient network or server failures up to three times), installs the hiCreator Agent Skill, and writes clean OAuth MCP entries (no static `Authorization` header) to each detected client. After setup finishes, complete browser sign-in in your client (for example `codex mcp login hicreator`, `/mcp` in Claude Code, or MCP Settings in Cursor) and start a new session. OAuth sessions can list and switch across all Workspaces the signed-in user belongs to via `list_workspaces` and optional `workspace_id` parameters; paid tools deduct Workspace credits normally.

To choose clients explicitly:

```bash
npx -y hicreator-agent@latest setup --clients codex,claude,cursor
```

### API Key mode (headless / single Workspace)

To connect with a Developer API key (`hc_...`) bound to a single paid Workspace instead of browser OAuth:

```bash
npx -y hicreator-agent@latest setup --auth api-key
```

You can also supply `HICREATOR_API_KEY` in the environment (when set, `setup` uses API-key mode automatically unless `--auth oauth` is passed). Interactive API-key setup shows masked `*` feedback, validates key format, and verifies the connection using only free protocol initialization and tool discovery before writing client configuration. The API key is stored only in the selected clients' local configuration files. On macOS/Linux the installer applies owner-only file permissions; on Windows files inherit the user profile’s access controls. It never includes the key in command arguments or output.

## Installed CLI

Install once for shorter commands:

```bash
npm i -g hicreator-agent@latest
hic setup
hic status
hic uninstall
```

`hic` is a bin alias for `hicreator-agent`; both names work. Use `hic` only after a global install. Do not run `npx hic`, which resolves an unrelated npm package. Update an installed copy explicitly:

```bash
npm i -g hicreator-agent@latest
```

## Install the Skill only

```bash
npx skills add Archivev/hicreator-agent
```

This command installs only the Agent Skill files. It does not connect the hiCreator MCP tools. Append `-g` to make the Skill available across projects.

Run `npx -y hicreator-agent@latest setup` above to configure OAuth (or `--auth api-key` for API-key mode) and connect the tools. If you already ran setup, you do not need to install again.

## Updates

For installer-managed Skills, an optional update runs once at the start of each hiCreator workflow when Node.js/npm are available:

```bash
npx -y hicreator-agent@latest prepare --json
```

`prepare` compares the bundled version and checksum, repairs missing or modified files, and atomically replaces older skill files. It does not downgrade a newer installed Skill to an older bundled version. Manual installations and clients without command execution or npm use their installed Skill directly. A failed update does not block MCP usage. On native Windows, use `npx.cmd`; keep WSL installations separate from native Windows clients. MCP business logic runs remotely. After a backend update, reload the client's MCP tool discovery or start a new session to load new parameters; updating Skill files alone does not refresh cached tool schemas.

`@latest` selects the current release. If you need to bypass npm's metadata cache immediately after a release, add `--prefer-online`.

## Status

```bash
npx -y hicreator-agent@latest status
```

Shows the installer state for each client: Skill presence and integrity, whether the MCP entry is managed, configured, unmanaged, or missing, the auth mode (`oauth` or `api-key`), and the configured URL. For OAuth entries, `status` verifies the MCP OAuth 2.1 discovery endpoints. When a stored API key or `HICREATOR_API_KEY` is available, it runs the free `initialize` + `tools/list` check and reports the tool count. API-key setup verification requires the 22 creator tools; mailbox tools appear only when the user has a platform mailbox. Use `--json` for scripts and `--skip-verify` to inspect without network access. The output never includes the API key. Installed CLI users can run `hic status`.

## Uninstall

```bash
npx -y hicreator-agent@latest uninstall
```

Removes the hiCreator MCP entry from Codex, Claude Code, and Cursor, the installed Skill directories, and the `~/.hicreator` state including update backups. Unmanaged Codex entries are left untouched and reported as skipped. The command is idempotent; use `--clients` to narrow the scope and `--json` for scripts.

## Billing

AI and similar-creator search cost 2 credits per returned creator on X and 0.5 on Instagram, YouTube, and TikTok. `filters.emailOnly: true` adds 4 credits per returned creator (default totals of 6 on X and 4.5 on the other platforms). On TikTok, `filters.videoCartOnly: true` adds 1 credit per returned creator (default total of 1.5 with the cart filter alone or 5.5 with both filters). The requested limit is reserved at the price for the selected filters, and unused slots are refunded at that price.

Recent-post queries cost 0.1 credits per successful query, including an empty list. Failed queries are refunded. Reverse email lookup accepts one `email` per call and returns all matching stored creators as flat objects, with nulls for missing fields. It costs 1 credit per matched email regardless of creator count, with unmatched emails refunded. Email lookup costs 0.5 credits for each valid creator profile URL, including when no public email is found. Creator and video details default to 0.1 credits per successful query. TikTok creator details with `include_video_cart: true` cost twice the base price (default 0.2), including an unknown result. Provider failures and timeouts are refunded in full. New audience reports cost 40 credits and fake-follower reports cost 30 credits. Eligible existing reports can be reused. Server pricing takes precedence over these defaults. The skill never automatically retries paid queries or report submissions.

Favorite-folder tools support creation, cursor pagination, folder details, rename, permanent deletion, member listing, single or batch removal, Workspace/public sharing with a stable link, and asynchronous Excel export for today, the last 7 days, or the last 30 days. Excel exports reuse hiCreator's existing 100,000-row and file-size safeguards.

## Platform mailbox

When the authenticated user has at least one HiCreator platform mailbox in an accessible Workspace, the same `/mcp` connection advertises up to 22 additional `mail_` tools. No second connector is needed. The default `full` profile exposes all 22; an operator can set `MAIL_MCP_TOOL_PROFILE=core` to expose only the 10 read/draft mailbox tools. Workspaces without a platform mailbox keep the creator tools and see no mailbox tools. Personal Gmail, Outlook, and SMTP mailboxes are not exposed through this surface.

The tools select a platform mailbox with `mail_list_mailboxes`, then read and search conversations, read messages, manage drafts and attachments, send replies and scheduled or bulk outreach, cancel or recall tasks, organize threads with tags and trash, and create manual or automatic follow-ups. Mailbox calls do not consume Developer API credits. Sending uses the selected mailbox's daily allowance and the Workspace's free/credit rules; call `mail_get_mailbox` for quota instead of assuming capacity. Sends and permanent deletes require explicit user confirmation, and manual follow-up currently requires a completed bulk root task. See the [platform mailbox guide](skills/hicreator/references/mail.md) for all tools, inputs, limits, errors, and the validation checklist.

## Platform coverage

All four platforms support AI and similar search, creator details, recent posts, contact-email lookup, audience reports, reverse email lookup, and favorites/sharing/export. Twitter/X search uses native post-view filters. Video details and fake-follower checks support Instagram, YouTube, and TikTok. The product's batch Creator Lookup page is a separate workflow, not a public MCP tool.

Both `search_creators_ai` and `find_similar_creators` accept `filters.emailOnly: true` on all four platforms to return only creators with a stored contact email. The filter defaults to `false`.

TikTok AI search and similar search support `filters.videoCartOnly: true` for stored positive cart evidence. TikTok creator details can optionally check up to 30 recent posts for cart tags and return `data.creator.platformDetails.hasVideoCart` as true, false, or null. This live sample differs from the historical flag returned by search and does not establish current shop eligibility. See the [cart-check guide](skills/hicreator/references/tiktok-video-cart.md).

Use `get_creator_recent_posts` for a bounded recent-content sample across all four platforms, including non-video posts. It accepts only `profile_url`, with no limit or pagination. See the [recent-posts guide](skills/hicreator/references/recent-posts.md).

Folder exports use `average_play_count` / `median_play_count` across platforms, with Twitter values representing post views. They support optional ordered `columns` with custom labels and Chinese/English output. The shared skill documents metric differences and does not invent values for unsupported fields.

## Analysis reports

Submit one creator profile URL, save the returned task ID and type, and query that same task with `get_creator_report`. Poll about every 5 seconds while queued or running; stop on succeeded, unavailable, or failed. Report submission and polling are separate operations. YouTube comment-account indicators do not measure the share of fake subscribers.

## Local Files

- hiCreator state: `~/.hicreator/` (Skill manifest and update backups)
- Codex skill: `~/.codex/skills/hicreator/`
- Claude Code skill: `~/.claude/skills/hicreator/`
- Cursor skill: `~/.cursor/skills/hicreator/`

Existing unrelated MCP servers and settings are preserved.

## Other AI Clients

For clients outside the verified list, add the remote MCP server using the client's official configuration:

- Transport: Streamable HTTP
- URL: `https://mcp.hicreator.ai/mcp`
- Auth: OAuth 2.1 browser sign-in (recommended; omit static headers), or `Authorization: Bearer <HICREATOR_API_KEY>` for API-key clients

Keep API keys in the client's local secret or header configuration. Do not paste them into an AI conversation. If the client also implements the Agent Skills specification, install the Skill with `npx skills add Archivev/hicreator-agent`, or copy `skills/hicreator/` manually into its supported skills directory; the MCP tools still work when Agent Skills are unavailable.

### WorkBuddy

WorkBuddy uses a custom connector configured inside the app, so the installer does not write its settings. Open 「专家 · 技能 · 连接器」→「连接器」→「自定义连接器」→「添加 MCP」and enter the URL above (with OAuth sign-in or an API key header). Once the official hiCreator Connector is listed in the WorkBuddy marketplace, install it there instead. The guided page is https://app.hicreator.ai/integrations/skills.
