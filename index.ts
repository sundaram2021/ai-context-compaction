import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import fs from "fs";
import readline from "readline/promises";
import { stdin as input, stdout as output } from "process";

const client = new Anthropic({ apiKey: process.env["ANTHROPIC_API_KEY"] });
const MAX_TOKENS = 100;
const COMPACT_AT = 0.7; // compact when 70% full

let messages: Anthropic.MessageParam[] = [];

async function compact() {
  console.log("\n[Compacting context...]\n");

  // Ask Claude to summarize the whole conversation so far
  const res = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Summarize this conversation concisely:\n\n${messages
          .map(m => `${m.role}: ${typeof m.content === "string" ? m.content : (m.content as any[]).filter(b => b.type === "text").map((b: any) => b.text).join(" ")}`)
          .join("\n\n")}`,
      },
    ],
  });

  const summary = (res.content[0] as Anthropic.TextBlock).text;
  fs.appendFileSync("history.md", `---\n${summary}\n\n`);

  // Replace all messages with just the summary
  messages = [
    {
      role: "user",
      content: `Previous conversation summary:\n<summary>\n${summary}\n</summary>\n\nLet's continue.`,
    },
    { role: "assistant", content: "Got it, I have the summary. What's next?" },
  ];

  console.log("[Done] History saved to history.md\n");
}

async function chat(userInput: string) {
  messages.push({ role: "user", content: userInput });

  const res = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    messages,
  });

  const usage = res.usage.input_tokens / MAX_TOKENS;
  const reply = (res.content[0] as Anthropic.TextBlock).text;

  messages.push({ role: "assistant", content: res.content });

  console.log(`\nClaude: ${reply}`);
  console.log(`\n[Context: ${(usage * 100).toFixed(1)}%]`);

  // Auto-compact if over threshold
  if (usage >= COMPACT_AT) await compact();
}

async function main() {
  console.log("Chat started. Type 'exit' to quit.\n");
  const rl = readline.createInterface({ input, output });

  while (true) {
    const userInput = await rl.question("You: ");
    if (userInput.trim().toLowerCase() === "exit") break;
    if (!userInput.trim()) continue;
    await chat(userInput);
  }

  rl.close();
}

main();