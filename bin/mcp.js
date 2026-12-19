'use strict';

const readline = require('readline');
const { name, version } = require('../package.json');
const { id: modelId, text: nonblank } = require('../data/models.schema.json').$defs;

const versions = ['2025-06-18', '2025-03-26', '2024-11-05'];
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

function tool(name, description, properties, required, run) {
  const schema = {
    name, description,
    inputSchema: { type: 'object', properties, required: [required], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  };
  return { schema, run };
}

// Keep validation in sync with the two property types advertised by tools/list.
function argumentError({ properties, required }, args) {
  if (!object(args)) return 'Expected an object for arguments';
  for (const field of required) {
    if (args[field] === undefined) return 'Missing argument: ' + field;
  }
  for (const [key, value] of Object.entries(args)) {
    if (!Object.prototype.hasOwnProperty.call(properties, key)) return 'Unexpected tool argument';
    const rule = properties[key];
    if (rule.type === 'integer') {
      if (!Number.isInteger(value) || value < rule.minimum || value > rule.maximum) {
        return key + ' must be an integer between ' + rule.minimum + ' and ' + rule.maximum;
      }
    } else if (typeof value !== 'string' || !new RegExp(rule.pattern).test(value)) {
      return 'Invalid argument: ' + key;
    }
  }
}

module.exports = function serve(engine) {
  let protocolVersion;
  const tools = [
    tool('cdm_get_model', '按稳定 ID（如 finance.liquidity）读取完整模型。', { id: modelId }, 'id',
      ({ id }) => engine.get(id)),
    tool('cdm_search', '按名称、关键词或 ID 搜索本地模型库，返回匹配的模型。', {
      query: nonblank, limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
    }, 'query', ({ query, limit }) => engine.search(query, limit)),
    tool('cdm_related', '沿有向关联查找模型，返回模型、深度和 ID 路径。', {
      id: modelId, depth: { type: 'integer', minimum: 1, maximum: 3, default: 1 },
    }, 'id', ({ id, depth }) => engine.get(id) && engine.related(id, depth)),
    tool('cdm_recommend', '根据问题推荐跨学科模型，返回主题、模型与推荐理由。', { question: nonblank }, 'question',
      ({ question }) => engine.route(question)),
  ];

  function respond(message) {
    if (!object(message) || message.jsonrpc !== '2.0' || !text(message.method)) {
      return error(null, -32600, 'Invalid request');
    }
    const { id, method, params = {} } = message;
    // This server never initiates requests. Notifications need no response.
    if (id === undefined) return;
    if (typeof id !== 'string' && !Number.isSafeInteger(id)) return error(null, -32600, 'Invalid request ID');
    if (!object(params) || (params._meta !== undefined && !object(params._meta))) {
      return error(id, -32602, 'Expected objects for params and optional _meta');
    }
    const reply = result => ({ jsonrpc: '2.0', id, result });
    if (method === 'ping') return reply({});
    if (method === 'initialize') {
      if (protocolVersion) return error(id, -32600, 'Already initialized');
      const { clientInfo, capabilities } = params;
      if (!text(params.protocolVersion) || (capabilities !== undefined && !object(capabilities)) ||
          (clientInfo !== undefined && (!object(clientInfo) || !text(clientInfo.name) || !text(clientInfo.version)))) {
        return error(id, -32602, 'Invalid initialize parameters');
      }
      protocolVersion = versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0];
      return reply({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version } });
    }
    if (!protocolVersion) return error(id, -32002, 'Server not initialized');
    if (method === 'tools/list') {
      // The complete list fits in one page, so no continuation cursor is valid.
      if (params.cursor !== undefined) return error(id, -32602, 'Invalid cursor');
      return reply({ tools: tools.map(t => t.schema) });
    }
    if (method === 'tools/call') {
      const tool = tools.find(t => t.schema.name === params.name);
      if (!tool) return error(id, -32602, 'Unknown tool');
      const issue = argumentError(tool.schema.inputSchema, params.arguments);
      if (issue) return error(id, -32602, issue);
      try {
        const value = tool.run(params.arguments);
        const isError = value === undefined;
        const body = isError ? { error: 'Unknown model ID' } : value;
        return reply({ isError, content: [{ type: 'text', text: JSON.stringify(body) }] });
      } catch {
        return error(id, -32603, 'Internal tool error');
      }
    }
    return error(id, -32601, 'Method not found');
  }

  function handleLine(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return error(null, -32700, 'Parse error');
    }
    if (!Array.isArray(message)) return respond(message);
    // Batching was added in March 2025 and removed in June.
    if (protocolVersion !== '2025-03-26' || !message.length) return error(null, -32600, 'Invalid batch');
    const replies = message.map(respond).filter(Boolean);
    if (replies.length) return replies;
  }

  const input = readline.createInterface({ input: process.stdin, terminal: false, crlfDelay: Infinity });
  input.on('line', line => {
    const response = handleLine(line);
    if (response) process.stdout.write(JSON.stringify(response) + '\n');
  });
};
