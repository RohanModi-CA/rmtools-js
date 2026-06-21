import { AIRequestError } from "./errors.js";
import {
  basename,
  base64ToText,
  filePartFromSource,
  inferMimeType,
  joinPath,
  readJson,
  readText,
  textPart,
  triggerDownload,
  writeToHandle,
} from "./io.js";

function isObject(value) {
  return typeof value === "object" && value !== null;
}

function isBoolean(value) {
  return typeof value === "boolean";
}

function cloneEntry(entry) {
  return JSON.parse(JSON.stringify(entry));
}

function normalizeUrlHeaders(headers) {
  return new Headers(headers);
}

export class AI_Instance {
  _model_selector(model = "") {
    if (!model) {
      model = "openai/gpt-4o-mini";
      console.log(`rmAI: No Model Specified, Defaulting to ${model}`);
    }
    return model;
  }

  _resolve_openrouter_key(openrouter_api_key = "") {
    const key = String(openrouter_api_key || "").trim() || String(globalThis.OPENROUTER_API_KEY || "").trim();
    return key;
  }

  _current_openrouter_key() {
    const key = String(this._openrouter_api_key || "").trim() || String(globalThis.OPENROUTER_API_KEY || "").trim();
    if (!key) {
      throw new Error("rmAI: Set auth with set_auth_token(token) or openrouter_api_key.");
    }
    return key;
  }

  _normalize_tool_defs(tools) {
    const normalized = [];
    for (const tool of tools) {
      if (tool?.type !== "function") {
        throw new Error("rmAI: Only function tools are supported.");
      }

      const name = String(tool?.function?.name || "").trim();
      if (!name) {
        throw new Error("rmAI: Each tool must have a function name.");
      }

      normalized.push(tool);
    }
    return normalized;
  }

  _tool_name(tool) {
    return String(tool?.function?.name || "");
  }

  _normalize_function_aliases(function_aliases) {
    const aliases = {};
    for (const [name, func] of function_aliases || []) {
      if (name in aliases) {
        throw new Error(`rmAI: Duplicate function alias: ${name}`);
      }
      aliases[name] = func;
    }
    return aliases;
  }

  async _load_tool_schema(schema_filepath, schema_str) {
    if (schema_filepath && schema_str) {
      throw new Error("rmtools.ai: Function calling takes a filepath OR the string of the JSON, not both.");
    }

    const json_str = schema_filepath ? await readText(schema_filepath) : schema_str || "";
    if (!json_str) {
      return null;
    }

    const schema = JSON.parse(json_str);
    if (Array.isArray(schema)) {
      return this._normalize_tool_defs(schema);
    }

    if (isObject(schema) && Array.isArray(schema.tools)) {
      return this._normalize_tool_defs(schema.tools);
    }

    if (isObject(schema) && "tools" in schema) {
      throw new Error("rmAI: tools must be a list.");
    }

    throw new Error("rmAI: Function calling schema must be a tools array or an object with a tools key.");
  }

  _validate_function_calling(tools, aliases, forced) {
    const tool_names = tools.map((tool) => this._tool_name(tool));

    const missing_aliases = tool_names.filter((name) => !(name in aliases));
    if (missing_aliases.length) {
      throw new Error(`rmAI: Missing callables for tools: ${missing_aliases.join(", ")}`);
    }

    const extra_aliases = Object.keys(aliases).filter((name) => !tool_names.includes(name));
    if (extra_aliases.length) {
      console.warn(`rmAI: Ignoring function aliases not present in the schema: ${extra_aliases.join(", ")}`);
    }

    const unknown_forced = forced.filter((name) => !tool_names.includes(name));
    if (unknown_forced.length) {
      throw new Error(`rmAI: Forced function names not present in the schema: ${unknown_forced.join(", ")}`);
    }
  }

  _reset_function_calling() {
    this._function_tools = [];
    this._function_aliases = {};
    this._forced_function_names = [];
    this._parallel_tool_calls = null;
    this._pause_after_tool_execution = false;
    this._function_calling_enabled = false;
  }

  _stringify_tool_result(result) {
    if (typeof result === "string") {
      return result;
    }

    try {
      return JSON.stringify(result);
    } catch {
      throw new TypeError("rmAI: Tool results must be JSON serializable or plain strings.");
    }
  }

  _force_tool_choice() {
    if (!this._forced_function_names.length) {
      return null;
    }

    if (this._forced_function_names.length === 1) {
      return {
        type: "function",
        function: {
          name: this._forced_function_names[0],
        },
      };
    }

    return "required";
  }

  constructor(model = "", openrouter_api_key = "", thinking = null) {
    if (isObject(model) && !Array.isArray(model)) {
      ({ model = "", openrouter_api_key = "", thinking = null } = model);
    }
    this._openrouter_api_key = this._resolve_openrouter_key(openrouter_api_key);
    this.model = this._model_selector(model);
    this.config = {};
    this.thinking = null;
    this.transcript = [];
    this._reset_function_calling();
    this.set_thinking(thinking);
  }

  /**
   * Set the auth token used by later OpenRouter requests.
   */
  set_auth_token(openrouter_api_key = "") {
    this._openrouter_api_key = this._resolve_openrouter_key(openrouter_api_key);
    return this;
  }

  _text_part(text) {
    return textPart(text);
  }

  async _file_part(pathtofile) {
    return await filePartFromSource(pathtofile);
  }

  _append_message(transcript, role, parts) {
    transcript.push({ role, parts });
  }

  _pending_transcript(message = "") {
    const transcript = this.transcript.map((entry) => cloneEntry(entry));
    if (message) {
      this._append_message(transcript, "user", [this._text_part(message)]);
    }
    return transcript;
  }

  _retry_after_ms_from_headers(headers) {
    if (!headers) {
      return 0;
    }

    const retry_after = headers.get?.("Retry-After") || headers.get?.("retry-after") || "";
    if (!retry_after) {
      return 0;
    }

    const parsed = Number.parseFloat(retry_after);
    return Number.isFinite(parsed) ? Math.trunc(parsed * 1000) : 0;
  }

  async _http_json_request(url, payload, headers) {
    const response = await fetch(url, {
      method: "POST",
      headers: normalizeUrlHeaders(headers),
      body: JSON.stringify(payload),
    });

    const body = await response.text();
    if (!response.ok) {
      throw new AIRequestError(`rmAI: HTTP request failed with status ${response.status}`, response.status, this._retry_after_ms_from_headers(response.headers), body);
    }

    return JSON.parse(body);
  }

  _openrouter_messages(transcript) {
    const messages = [];
    for (const entry of transcript) {
      const content_parts = [];
      const text_chunks = [];

      for (const part of entry.parts) {
        if (part.kind === "text") {
          text_chunks.push(part.text);
          continue;
        }

        if (part.kind === "file") {
          if (String(part.mime_type || "").startsWith("text/")) {
            const text = base64ToText(part.data_b64 || "");
            text_chunks.push(text);
          } else if (String(part.mime_type || "").startsWith("image/")) {
            content_parts.push({
              type: "image_url",
              image_url: {
                url: `data:${part.mime_type};base64,${part.data_b64}`,
              },
            });
          } else {
            throw new Error("rmAI: OpenRouter file attachments are only supported for text/* and image/* files.");
          }
          continue;
        }

        throw new Error("rmAI: Unknown transcript part kind.");
      }

      let content;
      if (content_parts.length) {
        if (text_chunks.length) {
          content_parts.unshift({ type: "text", text: text_chunks.join("\n") });
        }
        content = content_parts;
      } else {
        content = text_chunks.join("\n");
      }

      const message = { role: entry.role, content };
      if (entry.role === "assistant" && entry.tool_calls) {
        message.tool_calls = entry.tool_calls;
        if (!content) {
          message.content = null;
        }
      }
      if (entry.role === "tool" && entry.tool_call_id) {
        message.tool_call_id = entry.tool_call_id;
      }
      messages.push(message);
    }
    return messages;
  }

  _function_calling_request_payload(allow_force = true) {
    const payload = {};
    if (!this._function_calling_enabled) {
      return payload;
    }

    let tools = this._function_tools;
    if (this._forced_function_names.length) {
      const forced_names = new Set(this._forced_function_names);
      tools = tools.filter((tool) => forced_names.has(this._tool_name(tool)));
    }

    if (tools.length) {
      payload.tools = tools;
    }

    const tool_choice = allow_force ? this._force_tool_choice() : null;
    if (tool_choice !== null) {
      payload.tool_choice = tool_choice;
    }

    if (this._parallel_tool_calls !== null) {
      payload.parallel_tool_calls = this._parallel_tool_calls;
    }

    return payload;
  }

  _response_message_text(message) {
    const content = message?.content ?? "";
    if (Array.isArray(content)) {
      return content.filter((part) => isObject(part)).map((part) => String(part.text || "")).join("");
    }
    if (content === null) {
      return "";
    }
    return String(content);
  }

  _response_message_to_transcript_entry(message) {
    const entry = { role: message?.role || "assistant", parts: [] };
    const text = this._response_message_text(message);
    if (text) {
      entry.parts = [this._text_part(text)];
    }
    if (message?.tool_calls) {
      entry.tool_calls = message.tool_calls;
    }
    return entry;
  }

  _tool_result_entry(tool_call_id, result) {
    return {
      role: "tool",
      tool_call_id,
      parts: [this._text_part(this._stringify_tool_result(result))],
    };
  }

  async _execute_tool_call(tool_call) {
    const functionDef = tool_call?.function || {};
    const tool_name = String(functionDef.name || "");
    if (!(tool_name in this._function_aliases)) {
      throw new Error(`rmAI: No callable registered for tool: ${tool_name}`);
    }

    let argumentsObject = functionDef.arguments ?? {};
    if (typeof argumentsObject === "string") {
      argumentsObject = JSON.parse(argumentsObject || "{}");
    }

    if (!isObject(argumentsObject) || Array.isArray(argumentsObject)) {
      throw new Error("rmAI: Tool arguments must be a JSON object.");
    }

    return await this._function_aliases[tool_name](argumentsObject);
  }

  async _append_tool_calls(transcript, tool_calls) {
    let paused = false;
    for (const tool_call of tool_calls) {
      const result = await this._execute_tool_call(tool_call);
      transcript.push(this._tool_result_entry(tool_call?.id || "", result));
      paused = paused || this._pause_after_tool_execution;
    }
    return paused;
  }

  _commit_transcript(transcript) {
    this.transcript = transcript.map((entry) => cloneEntry(entry));
  }

  _openrouter_response_format() {
    if (!this.config || !this.config.response_json_schema) {
      return null;
    }

    return {
      type: "json_schema",
      json_schema: {
        name: "rmtools",
        strict: true,
        schema: this.config.response_json_schema,
      },
    };
  }

  _commit_response(transcript, response_text) {
    const committed = transcript.map((entry) => cloneEntry(entry));
    this._append_message(committed, "assistant", [this._text_part(response_text)]);
    this.transcript = committed;

    if (this.config && this.config.response_json_schema) {
      try {
        return JSON.parse(response_text);
      } catch {
        throw new AIRequestError("rmAI: Invalid model output.", 0, 0, response_text);
      }
    }

    return response_text;
  }

  async _send_openrouter_message(transcript, allow_force = true) {
    const payload = {
      model: this.model,
      messages: this._openrouter_messages(transcript),
    };

    const response_format = this._openrouter_response_format();
    if (response_format) {
      payload.response_format = response_format;
    }

    const function_calling_payload = this._function_calling_request_payload(allow_force);
    if (Object.keys(function_calling_payload).length) {
      Object.assign(payload, function_calling_payload);
    }

    const headers = {
      Authorization: `Bearer ${this._current_openrouter_key()}`,
      "Content-Type": "application/json",
    };

    const http_referer = String(globalThis.OPENROUTER_HTTP_REFERER || "").trim();
    const app_title = String(globalThis.OPENROUTER_APP_TITLE || "").trim();
    if (http_referer) {
      headers["HTTP-Referer"] = http_referer;
    }
    if (app_title) {
      headers["X-Title"] = app_title;
    }

    const response = await this._http_json_request("https://openrouter.ai/api/v1/chat/completions", payload, headers);
    const choices = response?.choices || [];
    if (!choices.length) {
      throw new Error("rmAI: Could not read model response text.");
    }

    const message = choices[0]?.message;
    if (!isObject(message)) {
      throw new Error("rmAI: Could not read model response text.");
    }
    return message;
  }

  async _send_message(message = "") {
    const transcript = this._pending_transcript(message);
    let allow_force = true;
    while (true) {
      const message_dict = await this._send_openrouter_message(transcript, allow_force);
      allow_force = false;
      const tool_calls = message_dict.tool_calls || [];

      if (tool_calls.length) {
        transcript.push(this._response_message_to_transcript_entry(message_dict));
        this._commit_transcript(transcript);
        const paused = await this._append_tool_calls(transcript, tool_calls);
        this._commit_transcript(transcript);
        if (paused) {
          return null;
        }
        continue;
      }

      const response_text = this._response_message_text(message_dict);
      return this._commit_response(transcript, response_text);
    }
  }

  async send_message(message) {
    return await this._send_message(message);
  }

  set_thinking(thinking = null) {
    if (thinking === null || thinking === undefined) {
      this.thinking = null;
      return;
    }

    if (!(Number(thinking) >= 0 && Number(thinking) <= 1)) {
      throw new Error("rmAI: thinking must be between 0 and 1.");
    }

    this.thinking = Number(thinking);
  }

  async function_calling(function_aliases = null, schema_filepath = null, schema_str = null, force_function_calling = null, parallel_tool_calls = null, pause_after_tool_execution = false) {
    const tools = await this._load_tool_schema(schema_filepath, schema_str);
    if (tools === null) {
      const has_aliases = Array.isArray(function_aliases) ? function_aliases.length > 0 : Boolean(function_aliases);
      const has_forced = Array.isArray(force_function_calling) ? force_function_calling.length > 0 : Boolean(force_function_calling);
      if (has_aliases || has_forced || parallel_tool_calls !== null || pause_after_tool_execution) {
        throw new Error("rmAI: Function aliases and forcing require a function schema.");
      }
      this._reset_function_calling();
      return;
    }

    const aliases = this._normalize_function_aliases(function_aliases);
    const forced = [...new Set(force_function_calling || [])];
    if (parallel_tool_calls !== null && !isBoolean(parallel_tool_calls)) {
      throw new Error("rmAI: parallel_tool_calls must be True, False, or None.");
    }
    if (!isBoolean(pause_after_tool_execution)) {
      throw new Error("rmAI: pause_after_tool_execution must be True or False.");
    }

    this._validate_function_calling(tools, aliases, forced);

    this._function_tools = tools;
    this._function_aliases = aliases;
    this._forced_function_names = forced;
    this._parallel_tool_calls = parallel_tool_calls;
    this._pause_after_tool_execution = pause_after_tool_execution;
    this._function_calling_enabled = true;
  }

  _infer_mime_type(path) {
    return inferMimeType(path);
  }

  async attach_file(pathtofile) {
    const filePart = await this._file_part(pathtofile);
    this._append_message(this.transcript, "user", [filePart]);
  }

  async structured_output(schema_filepath = null, schema_str = null) {
    if (schema_filepath && schema_str) {
      throw new Error("rmtools.ai: Structured output takes a filepath OR the string of the JSON, not both.");
    }

    if (!schema_filepath && !schema_str) {
      this.config = {};
      return;
    }

    const json_str = schema_filepath ? await readText(schema_filepath) : schema_str;
    this.config = {
      response_mime_type: "application/json",
      response_json_schema: JSON.parse(json_str),
    };
  }

  async attach_text(text = null, text_filepath = null) {
    if ((!text && !text_filepath) || (text_filepath && text)) {
      throw new Error("rmAI: You must specify either text or text filepath to attach.");
    }

    if (text_filepath) {
      text = await readText(text_filepath);
      if (!String(text).trim()) {
        throw new Error(`rmAI: ${text_filepath} is empty.`);
      }
    }

    this._append_message(this.transcript, "user", [this._text_part(String(text))]);
  }

  async load_prompt(prompt_name, prompts_dir_path = "prompts") {
    const filepath = joinPath(prompts_dir_path, `${prompt_name}.txt`);
    await this.attach_text(null, filepath);
  }

  async context_save(save_filepath = "", file_preserving_path = "") {
    const data = {
      transcript: this.transcript,
      config: this.config,
      thinking: this.thinking,
    };
    const json_str = JSON.stringify(data);

    if (!save_filepath) {
      return json_str;
    }

    if (typeof save_filepath === "string") {
      triggerDownload(basename(save_filepath), json_str);
      return json_str;
    }

    if (save_filepath && typeof save_filepath.createWritable === "function") {
      await writeToHandle(save_filepath, json_str);
      return json_str;
    }

    if (file_preserving_path) {
      triggerDownload(basename(file_preserving_path), json_str);
      return json_str;
    }

    throw new TypeError("rmAI: Unsupported save target.");
  }

  async context_load(load_filepath) {
    let data;
    if (typeof load_filepath === "string" && (load_filepath.trim().startsWith("{") || load_filepath.trim().startsWith("["))) {
      data = JSON.parse(load_filepath);
    } else {
      data = await readJson(load_filepath);
    }

    this.transcript = data.transcript || [];
    this.config = data.config || {};
    this.thinking = data.thinking ?? null;
  }
}
