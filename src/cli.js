import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, sep } from "node:path";

import {
  DEFAULT_MCP_URL,
  SUPPORTED_CLIENTS,
} from "./constants.js";
import {
  configureClients,
  detectClients,
  inspectClientConfig,
  parseClients,
  removeClientConfig,
} from "./configure.js";
import {
  inspectSkill,
  installedClients,
  removeInstallation,
  syncSkill,
} from "./install-skill.js";
import { verifyMcp } from "./mcp-check.js";
import {
  readMaskedSecret,
  resolveSetupConnection,
} from "./setup-flow.js";

const packageVersion = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
).version;

function parseOptions(argv) {
  const [command, ...rest] = argv;
  const options = { command, json: false, skipVerify: false };
  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];
    if (argument === "--json") options.json = true;
    else if (argument === "--skip-verify") options.skipVerify = true;
    else if (argument === "--clients" || argument === "--mcp-url") {
      const value = rest[index + 1];
      if (!value) throw new Error(`${argument} requires a value.`);
      options[argument === "--clients" ? "clients" : "mcpUrl"] = value;
      index += 1;
    } else if (argument === "--api-key" || argument?.startsWith("--api-key=")) {
      throw new Error("Do not pass API keys as command arguments.");
    } else {
      throw new Error(`Unknown option: ${argument}`);
    }
  }
  return options;
}

function validateMcpUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid MCP URL.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    throw new Error("The MCP URL must use HTTPS unless it targets localhost.");
  }
  if (url.username || url.password || url.hash) {
    throw new Error("The MCP URL cannot contain credentials or a fragment.");
  }
  return url.href;
}

function printResult(result, json) {
  if (json) process.stdout.write(`${JSON.stringify(result)}\n`);
  else {
    const configurations = result.clients
      .map((client) => `- ${client}: ${result.configPaths[client]}`)
      .join("\n");
    process.stdout.write([
      `hiCreator ${result.version} is ready.`,
      result.verified
        ? `MCP tools: ${result.toolCount} verified.`
        : "MCP tools: verification skipped.",
      "Configured clients:",
      configurations,
      "",
    ].join("\n"));
  }
}

export async function setup(options = {}) {
  const home = options.home ?? homedir();
  const output = options.output ?? process.stderr;
  const report = options.report ?? ((message) => output.write(`${message}\n`));
  report("[1/5] Detecting supported clients...");
  const clients = options.clients
    ?? await detectClients(options.pathValue);
  if (clients.length === 0) {
    throw new Error(
      `No supported client found. Install one of: ${SUPPORTED_CLIENTS.join(", ")}.`,
    );
  }
  report(`[ok] Found: ${clients.join(", ")}.`);

  report("[2/5] Reading the API Key...");
  const mcpUrl = validateMcpUrl(options.mcpUrl ?? DEFAULT_MCP_URL);
  const suppliedApiKey = options.apiKey ?? process.env.HICREATOR_API_KEY;
  const prompt = suppliedApiKey === undefined
    ? ({ attempt, maxAttempts }) => readMaskedSecret({
        input: options.input ?? process.stdin,
        output,
        label: attempt === 1
          ? "hiCreator API Key: "
          : `hiCreator API Key (${attempt}/${maxAttempts}): `,
      })
    : undefined;
  const { apiKey, connection } = await resolveSetupConnection({
    initialApiKey: suppliedApiKey,
    prompt: options.prompt ?? prompt,
    verify: options.verify ?? ((value) => verifyMcp(mcpUrl, value, {
      clientVersion: packageVersion,
    })),
    report,
    sleep: options.sleep,
    skipVerify: options.skipVerify,
  });
  if (options.skipVerify) report("[3/5] MCP connection verification skipped.");

  report("[4/5] Installing the hiCreator Skill...");
  const skill = await syncSkill({ home, clients });
  report(`[ok] Skill ${skill.updated ? "installed or updated" : "is already current"} (${skill.version}).`);

  report("[5/5] Configuring clients...");
  const configPaths = await configureClients({
    home,
    clients,
    apiKey,
    mcpUrl,
  });
  report(`[ok] Configured: ${clients.join(", ")}.`);
  return {
    ...skill,
    clients,
    configPaths,
    mcpUrl,
    toolCount: connection?.tools.length ?? 0,
    verified: Boolean(connection),
  };
}

export async function prepare(options = {}) {
  const home = options.home ?? homedir();
  const clients = options.clients ?? await installedClients(home);
  if (clients.length === 0) {
    throw new Error("hiCreator is not installed. Run setup first.");
  }
  return syncSkill({ home, clients });
}

function displayPath(path, home) {
  if (!path) return "";
  const prefix = `${home}${sep}`;
  return path.startsWith(prefix)
    ? `~${sep}${path.slice(prefix.length)}`
    : path;
}

export async function status(options = {}) {
  const home = options.home ?? homedir();
  const clients = options.clients ?? SUPPORTED_CLIENTS;
  const skill = await inspectSkill({ home, clients });
  const inspected = {};
  let credential = null;
  for (const client of clients) {
    try {
      const state = await inspectClientConfig({ home, client });
      inspected[client] = {
        path: state.path,
        state: state.state,
        url: state.url,
        skill: skill.targets[client],
      };
      if (!credential && state.credential) {
        credential = {
          source: client,
          url: state.url ?? DEFAULT_MCP_URL,
          apiKey: state.credential,
        };
      }
    } catch (error) {
      inspected[client] = {
        path: null,
        state: "error",
        error: error.message,
        skill: skill.targets[client],
      };
    }
  }

  const environment = options.env ?? process.env;
  const environmentKey = environment.HICREATOR_API_KEY;
  if (environmentKey) {
    credential = {
      source: "environment",
      url: credential?.url ?? DEFAULT_MCP_URL,
      apiKey: environmentKey,
    };
  }

  let connection = null;
  if (credential && !options.skipVerify) {
    try {
      const verify = options.verify ?? verifyMcp;
      const verified = await verify(credential.url, credential.apiKey, {
        clientVersion: packageVersion,
      });
      connection = { verified: true, toolCount: verified.tools.length };
    } catch (error) {
      connection = { verified: false, error: error.message };
    }
  }

  return {
    version: packageVersion,
    manifest: skill.manifest,
    bundledVersion: skill.bundledVersion,
    clients: inspected,
    connection,
    credentialSource: credential?.source ?? null,
  };
}

export async function uninstall(options = {}) {
  const home = options.home ?? homedir();
  const clients = options.clients ?? SUPPORTED_CLIENTS;
  const configurations = {};
  let ok = true;
  for (const client of clients) {
    try {
      const result = await removeClientConfig({ home, client });
      configurations[client] = { path: result.path, state: result.state };
    } catch (error) {
      configurations[client] = { path: null, state: "error", error: error.message };
      ok = false;
    }
  }
  const installation = await removeInstallation({ home, clients });
  return {
    ok,
    version: packageVersion,
    clients: configurations,
    skills: installation.skillRemoved,
    stateRemoved: installation.stateRemoved,
  };
}

function printStatus(result, json, home) {
  if (json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  const lines = [`hiCreator agent ${result.version}`];
  if (result.manifest) {
    lines.push(
      `Skill: ${result.manifest.version ?? "unknown"}`
      + ` · installed ${result.manifest.installedAt ?? "unknown"}`
      + ` · updated ${result.manifest.updatedAt ?? "unknown"}`,
    );
  } else {
    lines.push("Skill: not installed.");
  }
  lines.push("Clients:");
  for (const [client, state] of Object.entries(result.clients)) {
    const mcp = state.state
      + (state.url ? ` · ${state.url}` : "")
      + (state.error ? ` (${state.error})` : "");
    lines.push(
      `- ${client}: skill ${state.skill.state} · MCP ${mcp}`
      + ` · ${displayPath(state.skill.path, home)}`,
    );
  }
  if (!result.credentialSource) {
    lines.push(
      "MCP check: skipped (no API Key found; set HICREATOR_API_KEY or run setup).",
    );
  } else if (!result.connection) {
    lines.push("MCP check: skipped (--skip-verify).");
  } else if (result.connection.verified) {
    lines.push(
      `MCP check: connected · ${result.connection.toolCount} tools`
      + ` (key from ${result.credentialSource}).`,
    );
  } else {
    lines.push(`MCP check: failed (${result.connection.error}).`);
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

function printUninstall(result, json, home) {
  if (json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  const lines = ["hiCreator agent uninstalled."];
  for (const [client, state] of Object.entries(result.clients)) {
    const mcp = {
      removed: "MCP entry removed",
      absent: "no MCP entry",
      skipped_unmanaged: "MCP entry left untouched (unmanaged)",
      error: `MCP error: ${state.error ?? "unknown error"}`,
    }[state.state] ?? state.state;
    const skill = result.skills.includes(client)
      ? "skill removed"
      : "skill absent";
    lines.push(`- ${client}: ${mcp} · ${skill}`);
  }
  lines.push(
    result.stateRemoved
      ? `Local state removed (${displayPath(join(home, ".hicreator"), home)}).`
      : "No local state to remove.",
  );
  process.stdout.write(`${lines.join("\n")}\n`);
}

export async function runCli(argv) {
  try {
    const options = parseOptions(argv);
    if (options.command === "setup") {
      const result = await setup({
        clients: options.clients ? parseClients(options.clients) : undefined,
        mcpUrl: options.mcpUrl,
        skipVerify: options.skipVerify,
      });
      printResult(result, options.json);
      return;
    }
    if (options.command === "prepare") {
      const result = await prepare({
        clients: options.clients ? parseClients(options.clients) : undefined,
      });
      printResult({ ...result, clients: Object.keys(result.targets) }, options.json);
      return;
    }
    if (options.command === "status") {
      const result = await status({
        clients: options.clients ? parseClients(options.clients) : undefined,
        skipVerify: options.skipVerify,
      });
      printStatus(result, options.json, homedir());
      return;
    }
    if (options.command === "uninstall") {
      const result = await uninstall({
        clients: options.clients ? parseClients(options.clients) : undefined,
      });
      printUninstall(result, options.json, homedir());
      if (!result.ok) process.exitCode = 1;
      return;
    }
    throw new Error(
      "Usage: hicreator-agent <setup|prepare|status|uninstall> "
      + "[--clients codex,claude,cursor] [--json]",
    );
  } catch (error) {
    process.stderr.write(`hicreator-agent: ${error.message}\n`);
    process.exitCode = 1;
  }
}
