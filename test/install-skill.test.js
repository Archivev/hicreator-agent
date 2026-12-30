import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { clientSkillPath, syncSkill } from "../src/install-skill.js";

const packageVersion = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
).version;

const mailTools = [
  "mail_get_setup",
  "mail_create_mailbox",
  "mail_list_mailboxes",
  "mail_get_mailbox",
  "mail_list_threads",
  "mail_read_thread",
  "mail_list_drafts",
  "mail_get_draft",
  "mail_save_draft",
  "mail_attachment",
  "mail_list_tasks",
  "mail_get_task",
  "mail_update_signature",
  "mail_update_thread",
  "mail_delete_email",
  "mail_trash_thread",
  "mail_update_thread_tags",
  "mail_tags",
  "mail_delete_draft",
  "mail_forward_draft",
  "mail_send_task",
  "mail_stop_task",
  "mail_create_followup",
  "mail_manage_followups",
];

test("installs, skips unchanged content, and repairs a modified skill", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-skill-"));
  const clients = ["codex", "claude", "cursor"];
  const installed = await syncSkill({ home, clients });
  assert.equal(installed.updated, true);
  assert.equal(installed.version, packageVersion);

  for (const client of clients) {
    const skill = await readFile(
      join(clientSkillPath(home, client), "SKILL.md"),
      "utf8",
    );
    assert.equal(skill, await readFile(new URL("../skills/hicreator/SKILL.md", import.meta.url), "utf8"));
  }

  const unchanged = await syncSkill({ home, clients });
  assert.equal(unchanged.updated, false);

  const codexSkill = join(clientSkillPath(home, "codex"), "SKILL.md");
  await writeFile(codexSkill, "damaged\n");
  const repaired = await syncSkill({ home, clients });
  assert.equal(repaired.updated, true);
  assert.match(await readFile(codexSkill, "utf8"), /name: hicreator/u);

  const manifest = JSON.parse(
    await readFile(join(home, ".hicreator", "manifest.json"), "utf8"),
  );
  assert.equal(manifest.version, packageVersion);
  assert.equal(manifest.checksum.length, 64);
});

test("installs the platform and SMTP mailbox guide with all documented tools", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-mail-skill-"));
  await syncSkill({ home, clients: ["codex"] });
  const reference = await readFile(
    join(clientSkillPath(home, "codex"), "references", "mail.md"),
    "utf8",
  );
  assert.equal(
    reference,
    await readFile(
      new URL("../skills/hicreator/references/mail.md", import.meta.url),
      "utf8",
    ),
  );
  const catalog = [...reference.matchAll(/^\| `(mail_\w+)` \| (core|full) \|/gmu)];
  assert.deepEqual(catalog.map(([, name]) => name).sort(), [...mailTools].sort());
  const core = catalog.filter(([, , profile]) => profile === "core").map(([, name]) => name);
  assert.equal(core.length, 11);
  assert.ok(core.includes("mail_get_setup"));
  assert.ok(!core.includes("mail_create_mailbox"));
  const skill = await readFile(
    join(clientSkillPath(home, "codex"), "SKILL.md"),
    "utf8",
  );
  for (const text of [skill, reference]) {
    assert.match(text, /mail_get_setup/u);
    assert.match(text, /mail_create_mailbox/u);
    assert.match(text, /terms_url/u);
    assert.match(text, /terms_accepted: true/u);
    assert.match(text, /smtp_setup_url/u);
    assert.match(text, /Never inspect or fill in/u);
    assert.match(text, /SMTP mailbox/u);
    assert.match(text, /Gmail and Outlook OAuth accounts/u);
    assert.match(text, /process or retain (?:your )?messages, contacts and attachments/u);
    assert.match(text, /without (?:asking for )?a separate acknowledgment/u);
    assert.match(text, /300.+Web and Skill.+replies/u);
    assert.match(text, /explicit confirmation/u);
    assert.match(text, /reply draft.*`replyToMessageId` = `message_id_header`/u);
    assert.match(text, /`mail_manage_followups`.*`list`.*`configure`.*sent message.*`messageId` = `message_id_header`/u);
    assert.match(text, /`mail_attachment`.*`mail_forward_draft`.*`messageId` = `id`.*`messageKey` = `message_key`/u);
    assert.match(text, /`MAIL_MESSAGE_AMBIGUOUS`.*`mail_read_thread`.*[Nn]ever guess/u);
    assert.match(text, /`mail_update_thread`.*`mark_read`.*`mark_unread`/u);
  }
  assert.match(skill, /references\/mail\.md/u);
});

test("does not downgrade an installed skill newer than the bundled package", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-newer-"));
  const clients = ["codex"];
  await syncSkill({ home, clients });
  const manifestPath = join(home, ".hicreator", "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.version = "99.0.0";
  await writeFile(manifestPath, JSON.stringify(manifest));

  const codexSkill = join(clientSkillPath(home, "codex"), "SKILL.md");
  const installed = await readFile(codexSkill, "utf8");
  const result = await syncSkill({ home, clients });

  assert.equal(result.updated, false);
  assert.equal(result.version, "99.0.0");
  assert.equal(await readFile(codexSkill, "utf8"), installed);
});

test("serializes concurrent prepare operations with a local lock", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-lock-"));
  const results = await Promise.all([
    syncSkill({ home, clients: ["codex"] }),
    syncSkill({ home, clients: ["codex"] }),
  ]);
  assert.equal(results.filter((result) => result.updated).length, 1);
  assert.match(
    await readFile(join(clientSkillPath(home, "codex"), "SKILL.md"), "utf8"),
    /name: hicreator/u,
  );
});
