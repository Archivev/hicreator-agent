# Platform and SMTP mailbox reference

Mailbox setup works even before the first mailbox is connected. The server counts shared HiCreator platform mailboxes (`hicreator`) and the signed-in user's own SMTP mailboxes (`smtp`) in authorized Workspaces. Gmail and Outlook OAuth accounts and other members' SMTP mailboxes are excluded.

| Mail profile | No eligible mailbox | With an eligible mailbox |
|---|---|---|
| `core` | 1 tool (`mail_get_setup`) | 11 tools including reads and drafts |
| `full` (default) | 2 tools (`mail_get_setup`, `mail_create_mailbox`) | 24 tools including sending and follow-ups |

## Mailbox setup

Call `mail_get_setup` with the optional `workspace_id`. It returns one Workspace, defaulting to the current one. Its `accounts` have the same fields as `mail_list_mailboxes` and include only eligible accounts in that Workspace. Check for an existing match first. OAuth sessions can target an authorized Workspace from `list_workspaces`. API-key sessions stay bound to the key's Workspace.

### Create a shared platform mailbox

1. Check `mailbox_used` and `mailbox_limit`. If all slots are taken or `mail_create_mailbox` is unavailable, explain that limitation.
2. Combine the chosen prefix with `@` and the returned `platform_domain`. The prefix must contain 3–50 characters from `a-z0-9._-`, with no consecutive dots and no leading or trailing dot or hyphen.
3. Show the Workspace, complete address, used and total slots and the clickable platform mailbox terms from `terms_url`. Explain that members share this mailbox, creating it uses a slot and the address cannot be changed. Ask the user to confirm this exact address and accept the terms together.
4. Only after both are explicit, call `mail_create_mailbox` with `workspace_id` from setup, the full `email` and `terms_accepted: true`. A change of address or Workspace requires fresh confirmation. The response contains `{ workspace_id, email }`. If the outcome is unclear, recheck setup. Never retry creation automatically.

### Connect SMTP privately

Check `personal_mailbox_allowed`. When allowed, share the exact `smtp_setup_url` as a clickable link. The user opens it and completes setup privately. Never inspect or fill in the form, request screenshots, or collect or transmit credentials.

Give this notice in the user’s language once per conversation, with the link or before first use of an SMTP mailbox, without a separate acknowledgment.

> External agents or models may process or retain your messages, contacts and attachments. Check the sender and recipients to avoid misdirected mail. Notify the people concerned and obtain any required authorization. Never share your password or app authorization code with the agent.

### Verify the result

After creation or once the user finishes SMTP setup, call `mail_get_setup` with the same `workspace_id`. In `accounts`, match the requested email and `provider` (`hicreator` for platform, `smtp` for the user's connected account). Check `status` and report success only if active. If missing or inactive, report that state and let the user finish or correct setup. Reload MCP tool discovery if the first active mailbox has not unlocked the other tools.

For mailbox operations, use the account's `id` as `mailbox_id`. Only `mail_get_setup`, `mail_create_mailbox` and `mail_list_mailboxes` omit `mailbox_id`. Never send `userId` or use an email address or Workspace ID as `mailbox_id`.

Check `can_send` and `mail_get_mailbox` before sending. Mailbox tools do not consume Developer API credits. Platform sends follow the Workspace's free/credit rules. Each SMTP address shares a daily limit of 300 messages across Web and Skill, including replies, with no credit charge. The limit resets at 00:00 UTC. Provider limits also apply.

## Tool catalog

| Tool | Profile | Purpose | Key inputs / notes |
|---|---|---|---|
| `mail_get_setup` | core | Check setup for one Workspace | Optional `workspace_id`. Returns `{ workspace_id, platform_domain, mailbox_limit, mailbox_used, personal_mailbox_allowed, terms_url, smtp_setup_url, accounts }`. |
| `mail_create_mailbox` | full | Create a shared platform mailbox | Required `workspace_id`, full `email`, `terms_accepted: true`. Requires explicit confirmation of the address and acceptance of terms. Returns `{ workspace_id, email }`. |
| `mail_list_mailboxes` | core | List available mailboxes | Optional `workspace_id` for OAuth. Returns `{ accounts }` with `id`, `email`, `provider`, `status`, `can_send`, `capabilities`. Use `id` as `mailbox_id`. |
| `mail_get_mailbox` | core | Quota and default signature | `mailbox_id`. Returns `{ quota, signature }`. Quota can include `free_limit`, `free_used`, `free_remaining`, `reset_at`, `unit_price_units`, `paid_workspace`, `personal_*`, `account_daily_limit`, `account_sent`, `account_remaining`, `task_recipient_limit`. |
| `mail_list_threads` | core | List/search conversations | `mailbox_id` plus optional `scope`, `page`, `pageSize` (max 100), `cursor`, `keyword`, `subjectKeyword`, `contentKeyword`, `emailKeyword`, `creatorKeyword`, `direction`, `hasUnread`, `hasReply`, `tagIds`, `tagMatch`, `dateRange: { since, before }` (epoch ms). Each thread item includes `web_url`. |
| `mail_read_thread` | core | Read one conversation | `mailbox_id`, `threadId`. Returns `{ thread, messages, total_count, tags?, web_url }`. Reading does not mark it read. |
| `mail_list_drafts` | core | List active drafts | `mailbox_id`. Returns `{ drafts }`; each has editor metadata and `editor_path`. |
| `mail_get_draft` | core | Read one draft | `mailbox_id`, `draftId`. Returns recipients, body, attachments, reply target, and `editor_path`. |
| `mail_save_draft` | core | Create or replace a draft | `mailbox_id`, `to`, `subject`, `html`; optional `id`, `cc`, `bcc`, `attachmentIds`, `signatureHtml`, `autoFollowup`, `recipientScheduleLocal`, `replyThreadId`, `replyToMessageId`. |
| `mail_attachment` | core | Upload or download an attachment | `action: "upload"` with `filename`, optional `mimeType`, `contentBase64`. Use `action: "download"` with `threadId`, `messageId`, `index` and, for SMTP, `messageKey`. Download returns filename, MIME type, size, base64 bytes. |
| `mail_list_tasks` | core | List send tasks | `mailbox_id`; optional `scope: "all" \| "scheduled"`, `page`, `pageSize`. Each task item includes `web_url`. |
| `mail_get_task` | core | Read one task | `mailbox_id`, `taskId`. Returns task, per-recipient items, stats, follow-up history, and `web_url`. |
| `mail_update_signature` | full | Change default signature | `mailbox_id`, `html`, `enabled`. Affects Web composition; confirm first. |
| `mail_update_thread` | full | Rename, read state, star | `action: "rename"` (`threadId`, `title`), `mark_read`/`mark_unread` (`threadIds`, up to 20), or `star`/`unstar` (`threadId`). |
| `mail_delete_email` | full | Permanently delete one email (platform only) | `mailbox_id`, `threadId`, `emailId`. Other messages remain. Confirm explicitly. |
| `mail_trash_thread` | full | Trash or restore conversations | `action: "trash" \| "restore"`, `threadIds` (up to 20). Local Workspace trash; reversible. |
| `mail_update_thread_tags` | full | Add or remove thread tags | `threadIds` (up to 20), `tagIds` (up to 20), `action: "add" \| "remove"`. |
| `mail_tags` | full | List, create, or delete tags | `action: "list"`; `create` (`name`, optional `color`); `delete` (`tagId`). Deleting removes associations. |
| `mail_delete_draft` | full | Permanently discard a draft | `mailbox_id`, `draftId`. Confirm explicitly. |
| `mail_forward_draft` | full | Create a quoted forward draft | `mailbox_id`, `threadId`, `messageId`, `messageKey` for SMTP, and `draft: { to, cc, bcc, html, attachmentIds }`. Does not send. Re-upload original attachments first. |
| `mail_send_task` | full | Send, reply, schedule, or bulk send | `mailbox_id`, `kind`, `idempotencyKey` (UUID), `subject`, `html`, `recipients`; optional `cc`, `bcc`, `attachmentIds`, `scheduledAt`, `replyThreadId`, `replyToMessageId`, `sourceDraft`, `signatureHtml`, `autoFollowup`, `name`, `concurrencyChoice`, `templateIds`. See send semantics below. |
| `mail_stop_task` | full | Cancel remaining items or recall | `mailbox_id`, `taskId`, `action: "cancel" \| "recall"`. Recall only inside the recall window. |
| `mail_create_followup` | full | Manual follow-up | `mailbox_id`, `taskId` (completed **bulk** root task), `idempotencyKey` (UUID), `intervalMinutes`, `recipients` from task `itemId` values; every item needs its own `html` (`subject` optional, defaults to the original subject); optional signature/name/schedule. |
| `mail_manage_followups` | full | Automatic follow-up plans | `action: "list"`; `configure` with exactly one of `id`/`taskId`/`threadId` (a `threadId` also needs `messageId`), `delayDays` 1–30 or `delayHours` 1–720, content mode; `cancel` with `id`. |

## Reading

Check the selected mailbox's `capabilities` first. SMTP uses IMAP for `inbox` and `sent` and supports marking threads read or unread. Use `creatorKeyword` for linked creators when `creatorSearch` is true. SMTP lacks general keyword search, stars, tags, thread renaming, reply filters and permanent email deletion. Do not scan the entire mailbox or switch accounts to work around these limits.

`mail_list_threads` returns the mailbox page shape: `threads`, `total`, `page`, `page_size`, and, when applicable, `has_more`, `next_cursor`, `exact_total`, or `truncated`. For a continuation, pass `next_cursor` unchanged with the same mailbox, page size, and filters. Never reuse a cursor with different filters. `scope` values are `inbox`, `sent`, `unlinked_inbound`, `unlinked`, `starred`, `archive`, `spam`, and `trash`.

A thread summary can include `id`, `subject`, `custom_title`, `thread_title`, `last_message_at` (epoch ms), `last_content`, `unread_count`, `email_count`, `tags`, `is_starred`, `has_draft`, `last_direction`, and `has_reply`. Missing fields are unknown, not false or zero. `last_direction` can be `null` when a conversation contains both inbound and outbound messages; that is not an error.

Use IDs from the selected mailbox only. An IMAP UID identifies a message within one folder. The first message in Inbox and the first message in Sent can both have `id: "1"` in the same conversation.

When `capabilities.search` is true, `keyword`, `subjectKeyword`, `contentKeyword`, and `emailKeyword` match tokenized text. Punctuation-heavy terms such as `0.6.0` may fail to match even when present in the subject or body. Use a plain word token and filter the returned page client-side.

`mail_read_thread` returns `{ thread, messages, total_count, tags? }`. Each message can include `id`, `thread_id`, `direction` (`in`/`out`), `from_email`, `from_email_name`, `to_email`, `cc`, `bcc`, `subject`, `text_content`, `html_content`, `attachments`, `is_read`, and `create_at`. Preserve these values; do not reconstruct recipients from the summary when the message has them.

Reading preserves unread state. For both SMTP and platform mailboxes, use `mail_update_thread` with `mark_read` or `mark_unread` if the user asks to change state. Mark operations return per-thread results.

### Select the original message

On platform mailboxes use the message's `id` for `replyToMessageId` and `messageId`. On SMTP, keep `id`, `message_key` (such as `inbox:1` or `sent:1`) and `message_id_header` (such as `<abc@host>`) from the same message in `mail_read_thread`. Headers can retain their angle brackets.

- For an SMTP reply or reply draft, set `replyThreadId` = `thread_id` and `replyToMessageId` = `message_id_header`.
- For `mail_manage_followups` by `threadId` (`list` or `configure`), select the original sent message and set `messageId` = `message_id_header`.
- For `mail_attachment` downloads and `mail_forward_draft`, use the original `threadId`, `messageId` = `id` and `messageKey` = `message_key`. For example, to forward the sent copy with UID 1, pass `messageId: "1"` and `messageKey: "sent:1"`.

## Drafts

`mail_save_draft` creates a draft when `id` is absent and replaces that draft when `id` is present. Required: `to` (array of recipient objects), `subject`, `html`. Optional: `cc`, `bcc`, `attachmentIds`, `signatureHtml`, `autoFollowup`, `recipientScheduleLocal`, `replyThreadId`, `replyToMessageId`.

- A reply draft requires both `replyThreadId` and `replyToMessageId`; providing only one is rejected.
- On update, omit `signatureHtml` to keep the stored signature, or send `null` to clear it.
- Draft recipient objects use `email` (valid address), optional `name`, `creatorId`, `vars`, `listId`, `listName`, `sources`, `personalizedSnapshot`, and `personalizedDelivery`.
- A draft can be reviewed in Web with `editor_path`. `mail_delete_draft` is permanent.
- `mail_forward_draft` quotes the original message into a new draft. Download the original attachments with `mail_attachment` and upload them to the selected mailbox before including their new attachment IDs.

## Sending

`mail_send_task` builds a task for the Worker to send. Show the sender, final recipients, subject, body/preview, attachment names, and schedule to the user and obtain explicit confirmation before calling it.

- `kind: "single"` sends one message. For multiple To addresses on that one message, put them in the recipient item's `to` array.
- `kind: "bulk"` sends separate messages, one recipient per item, and requires `intervalMinutes`. Do not put `to` arrays in bulk items.
- `recipients` items require `email`; optional `name`, `creatorId`, `creatorSource`, `subject`, `html`, `to`, and `templateId` can personalize a bulk item. A personalized item's `subject`/`html` overrides the task-level content.
- When contacting creators from search or a folder, carry their `platform` and stable `id` into the recipient. Set `creatorId` to `<platform>:<id>` (for example, `instagram:123`) and `creatorSource` to `selected`. On a single message with several To addresses, use `creator_id` and `creator_source` on each corresponding address. Use the creator's display name or handle in the confirmation.
- For recipients provided as email addresses only, let the send tool match stored creator profiles. It links a unique match automatically and leaves an unmatched address as email only. If `MAIL_RECIPIENT_CREATOR_CONFIRMATION_REQUIRED` is returned, no task was created. Present the returned candidates by name, platform and handle. Ask the user to choose before proceeding. Use the chosen `creatorId` with `creatorSource: "selected"`, show the updated recipients, and get confirmation before submitting with a new idempotency key. If a candidate list is incomplete, use the user's known creator result or profile to identify the selection. If no candidate is listed, ask the user for a known creator or for confirmation to send by email alone. For an email-only retry, remove the unresolved creator ID and source. Keep creator IDs internal.
- A reply must include both `replyThreadId` and `replyToMessageId`. The server verifies the pair against the selected mailbox.
- `idempotencyKey` is required and must be a UUID. Reuse it only for an exact retry of the same request. Any change to recipients, content, attachments, or schedule needs a new key.
- To send an existing draft, pass `sourceDraft: { id, updatedAt }`; `updatedAt` must be the draft's exact `updated_at`. The server validates the version and consumes the draft atomically. A `409` means it changed or was already used; reload it.
- `scheduledAt` schedules the task. `intervalMinutes` spaces bulk items. `autoFollowup` can attach automatic follow-up settings.
- If a scheduled recipient's email match changes before dispatch, the affected item fails before sending. Check the item in the original task, confirm the intended creator and address, then create a new send for that item. Check item statuses so recipients already sent by the original task are left alone.
- Immediate sends normally retain a 30-second recall window: the task stays `running` with `next_send_at` and `recall_until` set until then. This is normal; do not treat it as stuck or resubmit. `mail_stop_task` with `recall` returns recoverable editor content; `cancel` only stops items that have not sent.
- Never automatically retry after a timeout, disconnect, or uncertain result. `MAIL_SEND_UNCERTAIN` means the outcome is unknown; inspect the task and sent mailbox first.

## Tasks and follow-ups

Include the recipients, message, timing and conditions of manual or automatic follow-ups in the send confirmation.

`mail_list_tasks` lists recent tasks in reverse creation order (each task includes `web_url`); `scope: "scheduled"` selects tasks with pending scheduled items. `mail_get_task` returns `{ task, items, stats, followups, web_url }` (and `mail_send_task` also attaches `web_url` for the created task). Per-recipient item statuses include sent, failed, skipped, and uncertain. `uncertain` is not a failure and is not a success: do not resend.

Items can include `delivery` with `tracked`, `delivered`, `opened`, `clicked`, `bounced`, and `replied`. `tracked: true` with `delivered: false` only means no delivery/open event has been recorded yet; internal mailbox deliveries may never register tracking. An item `subject` of `null` means the task-level subject was used.

Manual follow-up (`mail_create_followup`) selects `itemId` values from a completed **bulk** root task, requires a new UUID idempotency key, and returns a new task. A single-message root task is not supported by this tool and returns `MAIL_TASK_NOT_FOUND`. Use a positive `intervalMinutes`; `scheduledAt` is optional. Provide `html` for every selected recipient (`subject` is optional and defaults to the original subject); MCP input validation rejects a missing or empty `html` before task creation.

Automatic follow-up (`mail_manage_followups`):

- `list` filters by `taskId`, `threadId`, `messageId`, `page`, or `query`.
- `configure` requires exactly one of `id`, `taskId`, or `threadId`. A `threadId` must be paired with its `messageId`; `itemId` requires `taskId`. Delay is `delayDays` 1–30 or `delayHours` 1–720. Content is `previous` (reuse the prior message) or `custom` with nonempty `html`. An optional `id` edits an existing plan.
- `cancel` only works before the plan starts sending.
- `list` also returns canceled plans (`status: "canceled"`); they will not send.

## Organization and attachments

`mail_update_thread` marks up to 20 conversations read or unread. Platform mailboxes also support starring and renaming a conversation. An empty title clears the custom name. `mail_trash_thread` trashes or restores up to 20 conversations in the local Workspace trash. It is not the provider's permanent delete.

On platform mailboxes, `mail_delete_email` permanently deletes one email from a conversation using the exact `threadId` and `emailId`; the rest of the conversation remains. Require explicit confirmation and a specific target. Do not infer an email ID from a thread ID.

When `capabilities.tags` is true, `mail_tags` lists, creates, or deletes tags. `mail_update_thread_tags` adds or removes tags on threads; both arrays are capped at 20. Deleting a tag removes its conversation associations. Tags are scoped to one mailbox: list, create, delete, and apply them with the same `mailbox_id`, and use only tag IDs returned for that mailbox. A tag ID from another mailbox is rejected with `MAIL_TAG_NOT_FOUND`.

`mail_update_signature` changes the mailbox's default signature used by Web composition. Confirm the exact HTML and enabled state before calling it.

`mail_attachment` uploads bytes as base64 and returns an attachment ID for drafts or sends. Download requires the original `threadId`, `messageId`, and zero-based attachment `index`; never pass an arbitrary URL. A download result's `mime_type` can be `null` when unknown; rely on the filename and byte content. Server limits on attachment count, size, and type still apply.

## Quota, rate limits, and errors

`mail_get_mailbox` exposes the mailbox quota. `free_limit`/`free_used`/`free_remaining` and `reset_at` describe the Workspace's shared free allowance; `account_daily_limit`/`account_remaining` and `task_recipient_limit` describe the selected mailbox. The reset is UTC. A definitive failure may release its allowance; an uncertain send may continue to count. Do not assume a failed send freed capacity.

Default MCP limits are 120 reads/minute per user (600 per Workspace), 60 writes/minute per user (300 per Workspace), and 30 sends/minute per user (120 per Workspace). Deployment settings can differ. A `429` / `MAIL_RATE_LIMITED` requires waiting; do not fan out requests to bypass it.

Errors are structured with `error.code`, `error.message`, and `error.requestId` (and sometimes `details`). Preserve `requestId` when reporting a failure. Common codes:

| Code | Meaning |
|---|---|
| `MAIL_ACCOUNT_NOT_FOUND` | The mailbox ID is absent, inaccessible, or unsupported. |
| `MAIL_NO_MAILBOX` | The user/mailbox is no longer bound or usable; the operation cannot proceed. |
| `MAIL_THREAD_NOT_FOUND` | The conversation is not in this mailbox or is no longer available. |
| `MAIL_MESSAGE_NOT_FOUND` | The email/message ID is not in the conversation. |
| `MAIL_MESSAGE_AMBIGUOUS` | Multiple SMTP messages have the same UID and no `messageKey` was supplied. Call `mail_read_thread` again to select the exact message. Never guess. |
| `MAIL_DRAFT_NOT_FOUND` | The draft is not in this mailbox. |
| `MAIL_TASK_NOT_FOUND` | The task is absent, not in this mailbox, or unsupported for the operation. |
| `MAIL_TAG_NOT_FOUND` | A tag ID does not exist in the selected mailbox. |
| `MAIL_SEND_NOT_AUTHORIZED` | The mailbox cannot send; reconnect/authorize it. |
| `MAIL_SEND_UNCERTAIN` | The outcome is unknown; check the task/sent mailbox before any further action. |
| `MAIL_PERSONAL_DAILY_LIMIT` | The SMTP address has reached its daily limit. Check `personal_remaining` and `reset_at` before scheduling more. |
| `MAIL_SEND_RATE_LIMITED` | The provider or mailbox is rate-limiting sends; wait. |
| `MAIL_RATE_LIMITED` | The MCP mailbox limiter rejected the request; wait. |
| `MAIL_BAD_REQUEST` | The mail service rejected the input, such as follow-up content that fails its validation. |
| `MAIL_UPSTREAM_ERROR` | The underlying mail service failed or rejected the operation. Inspect the message; do not blindly retry sends or destructive calls. |

## Validation checklist

Use a dedicated internal test mailbox, never customer conversations, and do not expose credentials.

1. With no eligible mailbox, check that `tools/list` offers setup only in `core` and adds platform creation in `full`. Check that setup returns only the selected Workspace. Verify the address and terms confirmation before any creation.
2. Confirm an SMTP-only owner sees mail tools. Check that `mail_list_mailboxes` omits other members' SMTP mailboxes and Gmail and Outlook OAuth accounts. Give the SMTP notice before using the selected mailbox and verify its quota and signature with `mail_get_mailbox`.
3. List inbox and sent threads, then read one thread. Confirm reading does not change unread state. Test a cursor continuation with the same filters when a cursor is returned.
4. Save a reply draft with `replyThreadId` and `replyToMessageId` using the SMTP header or platform ID. Read it back and confirm signature preservation when `signatureHtml` is omitted. Send it with `sourceDraft`, then verify the task is sent and the draft is consumed. Reusing the draft should return a conflict.
5. Send a single message with multiple To addresses. Send a two-recipient bulk task with an interval; cancel the remaining items. Test recall within the window and confirm the returned editor content.
6. Use an SMTP conversation with the same UID in Inbox and Sent. Verify that downloading or forwarding without `messageKey` returns `MAIL_MESSAGE_AMBIGUOUS`. Read the thread again, download and re-upload the chosen attachment, then check that the forward draft quotes the chosen message. Send only after review.
7. Mark threads read/unread, trash and restore. On a platform mailbox, star and add/remove tags. A tag ID from a different mailbox must be rejected. Delete a platform test email and a test draft only after explicit confirmation.
8. Complete a bulk task, create a manual follow-up from one `itemId`, and confirm a single-task follow-up is rejected. Configure and list an automatic follow-up using the SMTP sent message's `message_id_header`, then cancel it before sending.
9. Trigger a rate limit or invalid mailbox ID and confirm the `MAIL_*` code and `requestId` survive. Never automatically retry a send or destructive operation.
