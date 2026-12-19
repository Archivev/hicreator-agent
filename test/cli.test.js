import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { setup } from "../src/cli.js";
import { McpConnectionError } from "../src/mcp-check.js";

test("does not write Skill or client configuration before verification", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-no-write-"));
  await assert.rejects(() => setup({
    home,
    clients: ["codex"],
    apiKey: "hc_rejected_key_long_enough",
    verify: async () => {
      throw new McpConnectionError("The API Key was rejected (HTTP 401).", {
        kind: "auth",
        status: 401,
      });
    },
    report: () => {},
  }), /rejected/u);

  await assert.rejects(
    () => readFile(join(home, ".codex", "config.toml")),
    { code: "ENOENT" },
  );
  await assert.rejects(
    () => readFile(join(home, ".codex", "skills", "hicreator", "SKILL.md")),
    { code: "ENOENT" },
  );
});

test("defaults to OAuth mode when no API key is set and writes no static Authorization header", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-oauth-default-"));
  const result = await setup({
    home,
    env: {},
    clients: ["codex", "claude", "cursor"],
    verifyOAuth: async () => ({
      authMode: "oauth",
      authorizationServer: "https://app.example.com",
    }),
    report: () => {},
  });

  assert.equal(result.authMode, "oauth");
  assert.equal(result.verified, true);
  assert.equal(result.toolCount, null);
  assert.equal(result.authorizationServer, "https://app.example.com");

  const codex = await readFile(join(home, ".codex", "config.toml"), "utf8");
  assert.match(codex, /url = "https:\/\/mcp\.hicreator\.ai\/mcp"/u);
  assert.doesNotMatch(codex, /Authorization|http_headers/u);

  const claude = JSON.parse(await readFile(join(home, ".claude.json"), "utf8"));
  assert.deepEqual(claude.mcpServers.hicreator, {
    type: "http",
    url: "https://mcp.hicreator.ai/mcp",
  });

  const cursor = JSON.parse(
    await readFile(join(home, ".cursor", "mcp.json"), "utf8"),
  );
  assert.deepEqual(cursor.mcpServers.hicreator, {
    url: "https://mcp.hicreator.ai/mcp",
  });
});

test("explicit authMode oauth overrides ambient HICREATOR_API_KEY and blocks writes on failed discovery", async () => {
  const home = await mkdtemp(join(tmpdir(), "hicreator-agent-oauth-override-"));
  await assert.rejects(() => setup({
    home,
    env: { HICREATOR_API_KEY: "hc_ambient_key_long_enough" },
    authMode: "oauth",
    clients: ["codex"],
    verifyOAuth: async () => {
      throw new McpConnectionError("OAuth discovery unavailable.", {
        kind: "protocol",
      });
    },
    report: () => {},
  }), /OAuth discovery unavailable/u);

  await assert.rejects(
    () => readFile(join(home, ".codex", "config.toml")),
    { code: "ENOENT" },
  );
});
