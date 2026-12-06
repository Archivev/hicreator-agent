import { access, readFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { delimiter, join } from "node:path";

import { SERVER_NAME, SUPPORTED_CLIENTS } from "./constants.js";
import { readJson, writeFileAtomic, writeJsonAtomic } from "./files.js";

const CODEX_BLOCK_START = "# BEGIN hicreator-agent managed MCP";
const CODEX_BLOCK_END = "# END hicreator-agent managed MCP";

function tomlString(value) {
  return JSON.stringify(value);
}

async function configureCodex(home, apiKey, mcpUrl) {
  const path = join(home, ".codex", "config.toml");
  const existing = await readFile(path, "utf8").catch((error) => {
    if (error?.code === "ENOENT") return "";
    throw error;
  });
  const managedPattern = new RegExp(
    `\\n?${CODEX_BLOCK_START}[\\s\\S]*?${CODEX_BLOCK_END}\\n?`,
    "g",
  );
  const withoutManaged = existing.replace(managedPattern, "\n").trimEnd();
  if (/^\[mcp_servers\.(?:hicreator|"hicreator")\]/mu.test(withoutManaged)) {
    throw new Error(
      "Codex already has an unmanaged hicreator MCP entry. Remove it and run setup again.",
    );
  }
  const block = [
    CODEX_BLOCK_START,
    `[mcp_servers.${SERVER_NAME}]`,
    `url = ${tomlString(mcpUrl)}`,
    `http_headers = { Authorization = ${tomlString(`Bearer ${apiKey}`)} }`,
    "enabled = true",
    CODEX_BLOCK_END,
  ].join("\n");
  await writeFileAtomic(
    path,
    `${withoutManaged ? `${withoutManaged}\n\n` : ""}${block}\n`,
  );
  return path;
}

async function configureClaude(home, apiKey, mcpUrl) {
  const path = join(home, ".claude.json");
  const config = await readJson(path, {});
  config.mcpServers = {
    ...(config.mcpServers ?? {}),
    [SERVER_NAME]: {
      type: "http",
      url: mcpUrl,
      headers: { Authorization: `Bearer ${apiKey}` },
    },
  };
  await writeJsonAtomic(path, config);
  return path;
}

async function configureCursor(home, apiKey, mcpUrl) {
  const path = join(home, ".cursor", "mcp.json");
  const config = await readJson(path, {});
  config.mcpServers = {
    ...(config.mcpServers ?? {}),
    [SERVER_NAME]: {
      url: mcpUrl,
      headers: { Authorization: `Bearer ${apiKey}` },
    },
  };
  await writeJsonAtomic(path, config);
  return path;
}

const configurators = {
  codex: configureCodex,
  claude: configureClaude,
  cursor: configureCursor,
};

export async function configureClients({ home, clients, apiKey, mcpUrl }) {
  const paths = {};
  for (const client of clients) {
    paths[client] = await configurators[client](home, apiKey, mcpUrl);
  }
  return paths;
}

const CODEX_SERVER_SECTION = /^\[mcp_servers\.(?:hicreator|"hicreator")\]\s*$/u;
const CODEX_SERVER_SUBSECTION =
  /^\[mcp_servers\.(?:hicreator|"hicreator")\.[^\]]+\]\s*$/u;

export function clientConfigPath(home, client) {
  if (client === "codex") return join(home, ".codex", "config.toml");
  if (client === "claude") return join(home, ".claude.json");
  return join(home, ".cursor", "mcp.json");
}

function codexServerBlock(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => CODEX_SERVER_SECTION.test(line));
  if (start === -1) return null;
  const block = [lines[start]];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\[/u.test(line) && !CODEX_SERVER_SUBSECTION.test(line)) break;
    block.push(line);
  }
  return block.join("\n");
}

function parseCodexEntry(block) {
  const urlMatch = /^\s*url\s*=\s*"([^"]*)"/mu.exec(block);
  const inlineHeaders = /^\s*http_headers\s*=\s*\{([^}]*)\}/mu.exec(block);
  const inlineAuthorization = inlineHeaders
    ? /Authorization\s*=\s*"([^"]*)"/u.exec(inlineHeaders[1])
    : null;
  const authorization = inlineAuthorization
    ?? /^\s*Authorization\s*=\s*"([^"]*)"/mu.exec(block);
  return {
    url: urlMatch?.[1] ?? null,
    authorization: authorization?.[1] ?? null,
  };
}

function bearerToken(value) {
  if (typeof value !== "string") return null;
  return /^Bearer\s+(\S+)$/iu.exec(value.trim())?.[1] ?? null;
}

function isManagedCodexEntry(text, block) {
  const managed = new RegExp(
    `${CODEX_BLOCK_START}[\\s\\S]*?${CODEX_BLOCK_END}`,
    "u",
  ).exec(text);
  if (!managed) return false;
  const sectionStart = text.indexOf(block.split("\n")[0]);
  return sectionStart >= managed.index
    && sectionStart < managed.index + managed[0].length;
}

export async function inspectClientConfig({ home, client }) {
  const path = clientConfigPath(home, client);
  if (client === "codex") {
    const text = await readFile(path, "utf8").catch((error) => {
      if (error?.code === "ENOENT") return null;
      throw error;
    });
    if (text === null) return { path, state: "missing", url: null };
    const block = codexServerBlock(text);
    if (!block) return { path, state: "missing", url: null };
    const entry = parseCodexEntry(block);
    return {
      path,
      state: isManagedCodexEntry(text, block) ? "managed" : "unmanaged",
      url: entry.url,
      credential: bearerToken(entry.authorization),
    };
  }
  const config = await readJson(path, null);
  const entry = config?.mcpServers?.[SERVER_NAME];
  if (!entry || typeof entry !== "object") {
    return { path, state: "missing", url: null };
  }
  return {
    path,
    state: "configured",
    url: typeof entry.url === "string" ? entry.url : null,
    credential: bearerToken(entry.headers?.Authorization),
  };
}

export async function removeClientConfig({ home, client }) {
  const path = clientConfigPath(home, client);
  if (client === "codex") {
    const text = await readFile(path, "utf8").catch((error) => {
      if (error?.code === "ENOENT") return null;
      throw error;
    });
    if (text === null) return { path, state: "absent" };
    const managedPattern = new RegExp(
      `\\n?${CODEX_BLOCK_START}[\\s\\S]*?${CODEX_BLOCK_END}\\n?`,
      "g",
    );
    const withoutManaged = text.replace(managedPattern, "\n").trimEnd();
    if (withoutManaged !== text.trimEnd()) {
      await writeFileAtomic(
        path,
        withoutManaged ? `${withoutManaged}\n` : "",
      );
      return { path, state: "removed" };
    }
    return {
      path,
      state: codexServerBlock(text) ? "skipped_unmanaged" : "absent",
    };
  }
  const config = await readJson(path, null);
  if (!config?.mcpServers?.[SERVER_NAME]) return { path, state: "absent" };
  delete config.mcpServers[SERVER_NAME];
  await writeJsonAtomic(path, config);
  return { path, state: "removed" };
}

async function executableExists(command, pathValue = process.env.PATH ?? "") {
  const names = process.platform === "win32"
    ? [command, ...[".exe", ".cmd", ".bat"].map((extension) => `${command}${extension}`)]
    : [command];
  for (const directory of pathValue.split(delimiter)) {
    if (!directory) continue;
    for (const name of names) {
      try {
        await access(join(directory, name), fsConstants.X_OK);
        return true;
      } catch {
        // Continue through PATH entries and native Windows command shims.
      }
    }
  }
  return false;
}

export async function detectClients(pathValue) {
  const detected = [];
  for (const client of SUPPORTED_CLIENTS) {
    if (await executableExists(client, pathValue)) detected.push(client);
  }
  return detected;
}

export function parseClients(value) {
  if (value === "all") return [...SUPPORTED_CLIENTS];
  const clients = [...new Set(value.split(",").map((item) => item.trim())
    .filter(Boolean))];
  if (clients.length === 0) throw new Error("Select at least one client.");
  const unsupported = clients.filter((client) =>
    !SUPPORTED_CLIENTS.includes(client));
  if (unsupported.length > 0) {
    throw new Error(`Unsupported clients: ${unsupported.join(", ")}`);
  }
  return clients;
}
