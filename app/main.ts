import OpenAI from "openai";
import fs from "fs";
import * as child_process from "node:child_process";

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY_PROJECT ?? process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  const messages: OpenAI.Chat.ChatCompletionCreateParams["messages"] = [
    { role: "system", content: "You are a helpful assistant." },
    { role: "user", content: prompt },
  ];

  while (true) {
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages: messages,
      tools: [
        {
          type: "function",
          function: {
            name: "Read",
            description: "Read and return the contents of a file.",
            parameters: {
              type: "object",
              properties: {
                file_path: {
                  type: "string",
                  description: "The path to the file to read."
                }
              },
              required: ["file_path"]
            }
          }
        },
        {
          type: "function",
          function: {
            name: "Write",
            description: "Write content to a file",
            parameters: {
              type: "object",
              required: ["file_path", "content"],
              properties: {
                file_path: {
                  type: "string",
                  description: "The path of the file to write to"
                },
                content: {
                  type: "string",
                  description: "The content to write to the file"
                }
              }
            }
          }
        },
        {
          type: "function",
          function: {
            name: "Bash",
            description: "Execute a shell command",
            parameters: {
              type: "object",
              required: ["command"],
              properties: {
                command: {
                  type: "string",
                  description: "The command to execute"
                }
              }
            }
          }
        }
      ],
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    const message = response.choices[0].message;
    messages.push(message);

    const toolCalls = message.tool_calls;

    if (toolCalls && toolCalls.length > 0) {
      const toolCall = toolCalls[0];
      if (toolCall.type !== "function") {
        throw new Error("unsupported tool call type");
      }
      const functionCall = toolCall.function;
      if (!functionCall) {
        throw new Error("no function call in tool call");
      }

      const argumentsObj = JSON.parse(functionCall.arguments);
      if (typeof argumentsObj !== 'object') {
        throw new Error("function call arguments must be a non-null object");
      }

      switch (functionCall.name) {
        case "Read":
          if (!argumentsObj.file_path) {
            throw new Error("file_path argument missing in function call");
          }
          const fileContent = fs.readFileSync(argumentsObj.file_path, "utf-8");
          // Add the tool result to the messages
          messages.push({ role: "tool", tool_call_id: toolCall.id, content: fileContent });
          break;
        case "Write":
          if (!argumentsObj.file_path) {
            throw new Error("file_path argument missing in function call");
          }
          if (!argumentsObj.content) {
            throw new Error("content argument missing in function call");
          }
          fs.writeFileSync(argumentsObj.file_path, argumentsObj.content, "utf-8");
          // Re-read the file and add the tool result to the messages
          const newContent = fs.readFileSync(argumentsObj.file_path, "utf-8");
          messages.push({ role: "tool", tool_call_id: toolCall.id, content: newContent });
          break;
        case "Bash":
          if (!argumentsObj.command) {
            throw new Error("command argument missing in function call");
          }
          const result = child_process.spawnSync(argumentsObj.command, { shell: true, encoding: 'utf-8' });
          const content = result.stdout || result.stderr || "No output";
          messages.push({ role: "tool", tool_call_id: toolCall.id, content });
          break;
        default:
          throw new Error("unsupported tool call function");
      }
    } else {
      // No tool calls -> print to stdout and end loop
      console.log(message.content);
      break;
    }
  }
}

main();
