import OpenAI from "openai";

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

  const response = await client.chat.completions.create({
    model: "anthropic/claude-haiku-4.5",
    messages: [{ role: "user", content: prompt }],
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
        }
    ],
  });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  } else {
    const toolCall = response.choices[0].message.tool_calls?.[0].type == "function" ? response.choices[0].message.tool_calls[0] : undefined;
    if (!toolCall) {
      throw new Error("no tool call in response");
    }
    const functionCall = toolCall.function;
    if (!functionCall) {
      throw new Error("no function call in tool call");
    }
    if (functionCall.name !== "Read") {
      throw new Error("unsupported tool call function");
    }
    const argumentsObj = JSON.parse(functionCall.arguments);
    if (!argumentsObj.file_path) {
      throw new Error("file_path argument missing in function call");
    }
    const fileReader = new FileReader();
    fileReader.readAsText(argumentsObj.file_path);
    console.log(fileReader.result)
  }

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");

  console.log(response.choices[0].message.content);
}

main();
