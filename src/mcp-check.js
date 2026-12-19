const PROTOCOL_VERSION = "2025-06-18";
const EXPECTED_TOOLS = [
  "search_creators_ai",
  "find_similar_creators",
  "find_creator_email",
  "find_creators_by_email",
  "get_creator_detail",
  "get_creator_recent_posts",
  "get_video_detail",
  "create_audience_analysis",
  "create_fake_follower_check",
  "get_creator_report",
  "create_creator_folder",
  "list_creator_folders",
  "get_creator_folder",
  "rename_creator_folder",
  "delete_creator_folder",
  "list_creators_in_folder",
  "add_creators_to_folder",
  "remove_creator_from_folder",
  "remove_creators_from_folder",
  "set_creator_folder_sharing",
  "export_creator_folder",
  "get_creator_folder_export",
];

export class McpConnectionError extends Error {
  constructor(message, { kind, status, cause } = {}) {
    super(message, { cause });
    this.name = "McpConnectionError";
    this.kind = kind;
    this.status = status;
  }
}

function parseMcpPayload(text) {
  if (text.trimStart().startsWith("{")) return JSON.parse(text);
  const data = text.split("\n").find((line) => line.startsWith("data: "));
  if (!data) throw new Error("MCP response did not contain a JSON result.");
  return JSON.parse(data.slice("data: ".length));
}

async function request(mcpUrl, apiKey, id, method, params) {
  let response;
  try {
    response = await fetch(mcpUrl, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method,
        ...(params ? { params } : {}),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError"
      || error?.name === "AbortError";
    throw new McpConnectionError(
      timedOut
        ? "The hiCreator MCP connection timed out."
        : "Could not reach the hiCreator MCP server.",
      { kind: "transient", cause: error },
    );
  }
  if (!response.ok) {
    const status = response.status;
    if (status === 401 || status === 403) {
      throw new McpConnectionError(
        `The API Key was rejected (HTTP ${status}). It may be invalid, disabled, or deleted.`,
        { kind: "auth", status },
      );
    }
    const transient = status === 408 || status === 429 || status >= 500;
    throw new McpConnectionError(
      transient
        ? `The hiCreator MCP server is temporarily unavailable (HTTP ${status}).`
        : `The hiCreator MCP server rejected the connection check (HTTP ${status}).`,
      { kind: transient ? "transient" : "protocol", status },
    );
  }
  try {
    return parseMcpPayload(await response.text());
  } catch (error) {
    throw new McpConnectionError(
      "The hiCreator MCP server returned an unreadable response.",
      { kind: "protocol", cause: error },
    );
  }
}

export async function verifyMcp(mcpUrl, apiKey, { clientVersion = "unknown" } = {}) {
  const initialized = await request(mcpUrl, apiKey, 1, "initialize", {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "hicreator-agent-setup", version: clientVersion },
  });
  if (initialized.error || initialized.result?.serverInfo?.name !== "hicreator") {
    throw new McpConnectionError(
      "The hiCreator MCP server returned an unexpected initialize response.",
      { kind: "protocol" },
    );
  }
  const listed = await request(mcpUrl, apiKey, 2, "tools/list");
  const tools = listed.result?.tools?.map((tool) => tool.name);
  if (!Array.isArray(tools)
      || EXPECTED_TOOLS.some((tool) => !tools.includes(tool))) {
    throw new McpConnectionError(
      "The hiCreator MCP server did not advertise the complete toolset.",
      { kind: "protocol" },
    );
  }
  return { server: initialized.result.serverInfo, tools };
}

function validateDiscoveryUrl(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new McpConnectionError(
      `The hiCreator MCP server returned an invalid ${label}.`,
      { kind: "protocol" },
    );
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new McpConnectionError(
      `The hiCreator MCP server returned an invalid ${label}.`,
      { kind: "protocol" },
    );
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    throw new McpConnectionError(
      `The hiCreator MCP server advertised an insecure ${label}.`,
      { kind: "protocol" },
    );
  }
  if (url.username || url.password || url.hash) {
    throw new McpConnectionError(
      `The hiCreator MCP server returned an invalid ${label}.`,
      { kind: "protocol" },
    );
  }
  return url.href;
}

function extractResourceMetadataUrl(wwwAuthenticate) {
  if (typeof wwwAuthenticate !== "string") return null;
  const quoted = /\bresource_metadata="([^"]+)"/iu.exec(wwwAuthenticate);
  if (quoted) return quoted[1];
  const bare = /\bresource_metadata=([^\s,;]+)/iu.exec(wwwAuthenticate);
  return bare ? bare[1] : null;
}

function authorizationServerMetadataUrls(authorizationServer) {
  const url = new URL(authorizationServer);
  const path = url.pathname.replace(/\/+$/u, "");
  if (!path) {
    return [
      `${url.origin}/.well-known/oauth-authorization-server`,
      `${url.origin}/.well-known/openid-configuration`,
    ];
  }
  return [
    `${url.origin}/.well-known/oauth-authorization-server${path}`,
    `${url.origin}/.well-known/openid-configuration${path}`,
    `${url.origin}${path}/.well-known/openid-configuration`,
  ];
}

async function fetchDiscoveryJson(url, label) {
  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError"
      || error?.name === "AbortError";
    throw new McpConnectionError(
      timedOut
        ? `The hiCreator ${label} request timed out.`
        : `Could not reach the hiCreator ${label} endpoint.`,
      { kind: "transient", cause: error },
    );
  }
  if (!response.ok) {
    const status = response.status;
    const transient = status === 408 || status === 429 || status >= 500;
    throw new McpConnectionError(
      transient
        ? `The hiCreator ${label} endpoint is temporarily unavailable (HTTP ${status}).`
        : `The hiCreator ${label} endpoint failed (HTTP ${status}).`,
      { kind: transient ? "transient" : "protocol", status },
    );
  }
  try {
    return await response.json();
  } catch (error) {
    throw new McpConnectionError(
      `The hiCreator ${label} endpoint returned unreadable JSON.`,
      { kind: "protocol", cause: error },
    );
  }
}

export async function verifyMcpOAuth(mcpUrl, { clientVersion = "unknown" } = {}) {
  let response;
  try {
    response = await fetch(mcpUrl, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: "hicreator-agent-setup", version: clientVersion },
        },
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError"
      || error?.name === "AbortError";
    throw new McpConnectionError(
      timedOut
        ? "The hiCreator MCP connection timed out."
        : "Could not reach the hiCreator MCP server.",
      { kind: "transient", cause: error },
    );
  }

  const status = response.status;
  if (status === 408 || status === 429 || status >= 500) {
    throw new McpConnectionError(
      `The hiCreator MCP server is temporarily unavailable (HTTP ${status}).`,
      { kind: "transient", status },
    );
  }
  if (status !== 401) {
    throw new McpConnectionError(
      `The hiCreator MCP server did not request OAuth authorization (HTTP ${status}).`,
      { kind: "protocol", status },
    );
  }

  const rawMetadataUrl = extractResourceMetadataUrl(
    response.headers.get("www-authenticate"),
  );
  if (!rawMetadataUrl) {
    throw new McpConnectionError(
      "The hiCreator MCP server did not advertise OAuth discovery metadata.",
      { kind: "protocol", status },
    );
  }
  const resourceMetadataUrl = validateDiscoveryUrl(
    rawMetadataUrl,
    "OAuth resource metadata URL",
  );
  const resourceMetadata = await fetchDiscoveryJson(
    resourceMetadataUrl,
    "OAuth resource metadata",
  );
  const servers = resourceMetadata?.authorization_servers;
  if (!Array.isArray(servers) || servers.length === 0) {
    throw new McpConnectionError(
      "The hiCreator MCP OAuth metadata did not list an authorization server.",
      { kind: "protocol" },
    );
  }
  const authorizationServer = validateDiscoveryUrl(
    servers[0],
    "OAuth authorization server URL",
  );

  let authServerMetadata = null;
  let lastError = null;
  for (const metadataUrl of authorizationServerMetadataUrls(authorizationServer)) {
    try {
      authServerMetadata = await fetchDiscoveryJson(
        metadataUrl,
        "OAuth authorization server metadata",
      );
      break;
    } catch (error) {
      lastError = error;
      if (error?.status !== 404) throw error;
    }
  }
  if (!authServerMetadata) {
    throw lastError ?? new McpConnectionError(
      "Could not load hiCreator OAuth authorization server metadata.",
      { kind: "protocol" },
    );
  }

  const authorizationEndpoint = validateDiscoveryUrl(
    authServerMetadata.authorization_endpoint,
    "OAuth authorization endpoint",
  );
  const tokenEndpoint = validateDiscoveryUrl(
    authServerMetadata.token_endpoint,
    "OAuth token endpoint",
  );
  const registrationEndpoint = authServerMetadata.registration_endpoint
    ? validateDiscoveryUrl(
        authServerMetadata.registration_endpoint,
        "OAuth registration endpoint",
      )
    : null;

  return {
    authMode: "oauth",
    resource: typeof resourceMetadata.resource === "string"
      ? resourceMetadata.resource
      : mcpUrl,
    authorizationServer: typeof authServerMetadata.issuer === "string"
      ? authServerMetadata.issuer
      : authorizationServer,
    authorizationEndpoint,
    tokenEndpoint,
    registrationEndpoint,
  };
}
