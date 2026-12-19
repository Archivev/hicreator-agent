import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { setup, status, uninstall } from "../src/cli.js";
import { pathExists } from "../src/files.js";

const packageVersion = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
).version;
const fakeKey = "hc_status_test_key_not_a_real_credential";
const tools = Array.from({ length: 22 }, (_, index) => ({
  name: `tool_${index}`,
}));

async function temporaryHome() {
  return mkdtemp(join(tmpdir(), "hicreator-agent-commands-"));
}

test("status reports a managed install and connection without leaking the key", async () => {
  const home = await temporaryHome();
  await setup({
    home,
    clients: ["codex"],
    apiKey: fakeKey,
    verify: async () => ({ tools }),
    report: () => {},
  });

  const seen = [];
  const result = await status({
    home,
    clients: ["codex"],
    env: {},
    verify: async (url, apiKey) => {
      seen.push({ url, apiKey });
      return { tools };
    },
  });

  assert.equal(result.version, packageVersion);
  assert.equal(result.manifest.version, packageVersion);
  assert.equal(result.clients.codex.state, "managed");
  assert.equal(result.clients.codex.skill.state, "current");
  assert.equal(result.connection.verified, true);
  assert.equal(result.connection.toolCount, 22);
  assert.equal(result.credentialSource, "codex");
  assert.deepEqual(seen, [{
    url: "https://mcp.hicreator.ai/mcp",
    apiKey: fakeKey,
  }]);
  assert.ok(!JSON.stringify(result).includes(fakeKey));

  await writeFile(
    join(home, ".codex", "skills", "hicreator", "SKILL.md"),
    "damaged\n",
  );
  const modified = await status({
    home,
    clients: ["codex"],
    env: {},
    skipVerify: true,
  });
  assert.equal(modified.clients.codex.skill.state, "modified");
  assert.equal(modified.connection, null);
});

test("status reads an unmanaged Codex entry without claiming ownership", async () => {
  const home = await temporaryHome();
  await mkdir(join(home, ".codex"), { recursive: true });
  await writeFile(
    join(home, ".codex", "config.toml"),
    [
      "[mcp_servers.hicreator]",
      'url = "https://old.example.com/mcp"',
      "",
      "[mcp_servers.hicreator.http_headers]",
      `Authorization = "Bearer ${fakeKey}"`,
      "",
      "[unrelated]",
      'value = "keep"',
      "",
    ].join("\n"),
  );

  const result = await status({
    home,
    clients: ["codex"],
    env: {},
    verify: async (url, apiKey) => {
      assert.equal(url, "https://old.example.com/mcp");
      assert.equal(apiKey, fakeKey);
      return { tools };
    },
  });

  assert.equal(result.clients.codex.state, "unmanaged");
  assert.equal(result.clients.codex.url, "https://old.example.com/mcp");
  assert.equal(result.connection.toolCount, 22);
});

test("status is safe on a machine without hiCreator", async () => {
  const home = await temporaryHome();
  const result = await status({ home, clients: ["codex"], env: {} });

  assert.equal(result.manifest, null);
  assert.equal(result.clients.codex.state, "missing");
  assert.equal(result.clients.codex.skill.state, "missing");
  assert.equal(result.credentialSource, null);
  assert.equal(result.connection, null);
});

test("uninstall removes managed entries, Skills, and state idempotently", async () => {
  const home = await temporaryHome();
  await setup({
    home,
    clients: ["codex", "claude"],
    apiKey: fakeKey,
    verify: async () => ({ tools }),
    report: () => {},
  });
  const claudePath = join(home, ".claude.json");
  const claude = JSON.parse(await readFile(claudePath, "utf8"));
  claude.mcpServers.unrelated = { command: "keep-me" };
  await writeFile(claudePath, JSON.stringify(claude));

  const result = await uninstall({ home, clients: ["codex", "claude"] });
  assert.equal(result.ok, true);
  assert.equal(result.clients.codex.state, "removed");
  assert.equal(result.clients.claude.state, "removed");
  assert.deepEqual(result.skills, ["codex", "claude"]);
  assert.equal(result.stateRemoved, true);

  const codex = await readFile(join(home, ".codex", "config.toml"), "utf8");
  assert.equal(codex.trim(), "");
  const updatedClaude = JSON.parse(await readFile(claudePath, "utf8"));
  assert.equal(updatedClaude.mcpServers.hicreator, undefined);
  assert.deepEqual(updatedClaude.mcpServers.unrelated, {
    command: "keep-me",
  });
  assert.equal(
    await pathExists(join(home, ".codex", "skills", "hicreator")),
    false,
  );
  assert.equal(
    await pathExists(join(home, ".claude", "skills", "hicreator")),
    false,
  );
  assert.equal(await pathExists(join(home, ".hicreator")), false);

  const again = await uninstall({ home, clients: ["codex", "claude"] });
  assert.equal(again.ok, true);
  assert.equal(again.clients.codex.state, "absent");
  assert.equal(again.clients.claude.state, "absent");
  assert.deepEqual(again.skills, []);
  assert.equal(again.stateRemoved, false);
});

test("uninstall leaves an unmanaged Codex entry untouched", async () => {
  const home = await temporaryHome();
  await mkdir(join(home, ".codex"), { recursive: true });
  const path = join(home, ".codex", "config.toml");
  const content = [
    "[mcp_servers.hicreator]",
    'url = "https://old.example.com/mcp"',
    "",
    "[unrelated]",
    'value = "keep"',
    "",
  ].join("\n");
  await writeFile(path, content);

  const result = await uninstall({ home, clients: ["codex"] });

  assert.equal(result.ok, true);
  assert.equal(result.clients.codex.state, "skipped_unmanaged");
  assert.deepEqual(result.skills, []);
  assert.equal(result.stateRemoved, false);
  assert.equal(await readFile(path, "utf8"), content);
  assert.equal(await pathExists(join(home, ".hicreator")), false);
});

test("status verifies OAuth installs without an API key and uninstall cleans them up", async () => {
  const home = await temporaryHome();
  await setup({
    home,
    env: {},
    clients: ["codex", "claude"],
    verifyOAuth: async () => ({
      authMode: "oauth",
      authorizationServer: "https://app.example.com",
    }),
    report: () => {},
  });

  const checked = [];
  const inspected = await status({
    home,
    clients: ["codex", "claude"],
    env: {},
    verifyOAuth: async (url) => {
      checked.push(url);
      return { authMode: "oauth", authorizationServer: "https://app.example.com" };
    },
  });

  assert.equal(inspected.authMode, "oauth");
  assert.equal(inspected.credentialSource, null);
  assert.equal(inspected.clients.codex.state, "managed");
  assert.equal(inspected.clients.codex.authMode, "oauth");
  assert.equal(inspected.clients.claude.state, "configured");
  assert.equal(inspected.clients.claude.authMode, "oauth");
  assert.equal(inspected.connection.verified, true);
  assert.equal(inspected.connection.authMode, "oauth");
  assert.deepEqual(checked, ["https://mcp.hicreator.ai/mcp"]);

  const removed = await uninstall({ home, clients: ["codex", "claude"] });
  assert.equal(removed.ok, true);
  assert.equal(removed.clients.codex.state, "removed");
  assert.equal(removed.clients.claude.state, "removed");
});
