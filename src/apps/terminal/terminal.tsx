import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { all, create } from "mathjs";
import nerdamer from "nerdamer";
import "nerdamer/Algebra";
import "nerdamer/Calculus";
import { useAppManager } from "../../context/useAppManager";
import { AboutStiyaOS, MathsInfo, SystemInformation } from "../../utils/constant";

const math = create(all);
const mathFunctions = new Set([
  "abs", "acos", "asin", "atan", "atan2", "ceil", "cos", "cosh", "cbrt",
  "exp", "floor", "ln", "log", "log10", "log2", "max", "min", "mod", "nthRoot",
  "pow", "round", "sign", "sin", "sinh", "sqrt", "tan", "tanh", "trunc",
]);

const commands = [
  ["help", "Show commands and keyboard shortcuts"],
  ["apps", "List Stiya apps and their command IDs"],
  ["run <app>", "Open a Stiya app by name or ID"],
  ["history", "Show commands entered in this window"],
  ["clear", "Clear the output"],
  ["copy", "Copy terminal output to the clipboard"],
  ["echo <text>", "Print text"],
  ["math <expression>", "Evaluate an expression, for example sqrt(81)"],
  ["maths", "Open guided maths, including algebra and calculus"],
  ["date / time / fdate", "Show the date, time, or both"],
  ["about / system", "Show information about StiyaOS"],
  ["stiya / stiya -build", "Show Stiya commands or build information"],
  ["stiya -init / stiya -acc", "Sign in or show account information"],
  ["developer / author / portfolio", "Open the Developer app"],
  ["kill / kill -<id> / kill -all", "List or close Terminal windows"],
  ["exit", "Close this Terminal window"],
] as const;

const commandNames = [
  ...new Set(commands.flatMap(([usage]) => usage.split(" / ").map(item => item.split(" ")[0]))),
  "hello", "sti", "cls",
];

const helpText = commands.map(([usage, description]) => usage + "\n  " + description).join("\n\n")
  + "\n\nUp / Down: recall commands  ·  Tab: complete  ·  Ctrl+L: clear  ·  Ctrl+C: cancel";

type Entry = { command?: string; output?: string; error?: boolean };
type Mode = { kind: "command" | "math-category" | "username" } |
  { kind: "math-equation"; category: string } | { kind: "password"; username: string };

function typeOutput(output: string, onProgress: (text: string, finished: boolean) => void) {
  const characters = Array.from(output);
  let index = 0;
  let visible = "";
  let nextCharacterAt = performance.now() + 10;
  let frame = requestAnimationFrame(tick);

  function tick(now: number) {
    const startIndex = index;
    while (index < characters.length && now >= nextCharacterAt) {
      const character = characters[index++];
      visible += character;
      nextCharacterAt += character === "\n" ? 50 : 10;
    }
    const finished = index === characters.length;
    if (index !== startIndex) onProgress(visible, finished);
    if (!finished) frame = requestAnimationFrame(tick);
  }

  return () => cancelAnimationFrame(frame);
}

function evaluateMath(expression: string, category?: string): Entry {
  try {
    if (expression.length > 500 || !/^[\w\s+\-*/%^!().,?∫]+$/u.test(expression)) throw new Error();
    if ([...expression.matchAll(/([a-z][a-z0-9_]*)\s*\(/gi)].some(([, name]) => !mathFunctions.has(name))) throw new Error();
    if (category === "5") return { output: "Factorized: " + nerdamer("factor(" + expression + ")").text() };
    if (category === "6") {
      if (expression.endsWith("dx")) {
        return { output: "Derivative: " + nerdamer("diff(" + expression.slice(0, -2) + ", x)").text() };
      }
      if (expression.includes("?") || expression.includes("∫")) {
        return { output: "Integral: " + nerdamer("integrate(" + expression.replace(/[?∫]/g, "") + ", x)").text() + " + C" };
      }
      return { output: "Append dx to differentiate, or prefix ∫ to integrate.", error: true };
    }
    return { output: "Result: " + String(math.evaluate(expression.replace(/\bln\s*\(/g, "log("))) };
  } catch {
    return { output: "Invalid mathematical expression.", error: true };
  }
}

export default function TerminalBox() {
  const { allApps, openApp, closeApp, windowManager } = useAppManager();
  const [entries, setEntries] = useState<Entry[]>([{
    output: "Welcome to Stiya Terminal!\nType a command to begin. Type 'help' to see available commands.",
  }]);
  const [input, setInput] = useState("");
  const [commandsRun, setCommandsRun] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "command" });
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState<Entry | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const draft = useRef("");
  const loginRequest = useRef<AbortController | null>(null);
  const stopTyping = useRef<(() => void) | null>(null);
  const completion = useRef<{ choices: string[]; index: number } | null>(null);

  useEffect(() => () => {
    loginRequest.current?.abort();
    stopTyping.current?.();
  }, []);

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }, [entries, typing]);

  function append(entry: Entry) {
    setEntries(previous => [...previous.slice(-499), entry]);
  }

  function animate(entry: Entry) {
    if (!entry.output) {
      append(entry);
      return;
    }
    setTyping({ ...entry, output: "" });
    stopTyping.current = typeOutput(entry.output, (output, finished) => {
      if (finished) {
        stopTyping.current = null;
        append(entry);
        setTyping(null);
      } else {
        setTyping({ ...entry, output });
      }
    });
  }
  const apps = Object.entries(allApps);

  function resetInput() {
    setInput("");
    setHistoryIndex(null);
    draft.current = "";
    completion.current = null;
  }

  function clearOutput() {
    stopTyping.current?.();
    stopTyping.current = null;
    setTyping(null);
    setEntries([]);
  }

  async function signIn(name: string, password: string) {
    const request = new AbortController();
    loginRequest.current = request;
    setBusy(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, password }),
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        append({
          output: response.status === 401 || response.status === 403
            ? "Sign-in details were rejected."
            : "The Stiya sign-in service is unavailable.",
          error: true,
        });
        return;
      }
      setUsername(name);
      append({ output: "Signed in. Use stiya -acc to view your session." });
    } catch {
      if (!request.signal.aborted) append({ output: "The Stiya sign-in service is unavailable.", error: true });
    } finally {
      if (loginRequest.current === request && !request.signal.aborted) {
        loginRequest.current = null;
        setBusy(false);
      }
    }
  }

  function execute(command: string): Entry | undefined {
    const [, verb = "", argument = ""] = command.match(/^(\S+)(?:\s+(.*))?$/) ?? [];
    const action = verb.toLowerCase();
    const arg = argument.toLowerCase();
    const now = new Date();

    switch (action) {
      case "help": return { output: helpText };
      case "clear":
      case "cls":
        clearOutput();
        return;
      case "history":
        return { output: commandsRun.map((line, index) => (index + 1) + "  " + line).join("\n") || "No previous commands in this window." };
      case "copy":
        void copyOutput(command);
        return;
      case "echo": return { output: argument };
      case "about": return { output: AboutStiyaOS.trim() };
      case "system":
        return { output: [
          SystemInformation.version,
          "Author: " + SystemInformation.author,
          "Available apps: " + apps.length,
          "Updated: " + SystemInformation.lastUpdated,
        ].join("\n") };
      case "date": return { output: now.toLocaleDateString(undefined, { dateStyle: "full" }) };
      case "time": return { output: now.toLocaleTimeString() };
      case "fdate": return { output: now.toLocaleString() };
      case "math":
        return argument ? evaluateMath(argument) : { output: "Usage: math <expression>. Try math sqrt(81)." };
      case "maths":
        setMode({ kind: "math-category" });
        return { output: MathsInfo.split("\n").map(line => line.trim()).join("\n") };
      case "apps":
        return { output: apps.map(([id, app]) => app.name + "  [" + id + "]").sort((a, b) => a.localeCompare(b)).join("\n") };
      case "developer":
      case "author":
      case "portfolio":
        openApp("developer");
        return { output: "Opening Developer…" };
      case "run": {
        if (!argument) return { output: "Usage: run <app>. Use apps to see the available names and IDs." };
        const name = arg.replace(/^(["'])(.*)\1$/, "$2");
        const match = apps.find(([id]) => id.toLowerCase() === name)
          ?? apps.find(([, app]) => app.name.toLowerCase() === name);
        if (!match) return { output: "App not found: " + argument + ". Use apps to see what’s available.", error: true };
        openApp(match[0]);
        return { output: "Opening " + match[1].name + "…" };
      }
      case "exit": {
        const id = inputRef.current?.closest<HTMLElement>("[data-window-id]")?.dataset.windowId;
        if (id) closeApp(id);
        return;
      }
      case "kill": {
        const terminals = windowManager.getInstancesForApp("terminal");
        if (!argument) return {
          output: "Terminal windows\n" + terminals.map(({ instanceId }) => instanceId).join("\n")
            + "\n\nUse kill -<id> or kill -all.",
        };
        if (arg === "-all") {
          terminals.forEach(({ instanceId }) => closeApp(instanceId));
          return;
        }
        const target = terminals.find(({ instanceId }) => "-" + instanceId === argument);
        if (!target) return { output: "No Terminal window matches " + argument + ".", error: true };
        closeApp(target.instanceId);
        return { output: "Closed Terminal " + target.instanceId + "." };
      }
      case "hello": return { output: "Welcome to Stiya Terminal. Type help to get started." };
      case "sti":
      case "stiya":
        switch (arg) {
          case "": return { output: "Stiya commands: stiya -build, stiya -init, stiya -acc." };
          case "-build": return { output: SystemInformation.version + "\nBuild mode: " + import.meta.env.MODE };
          case "-init":
            setMode({ kind: "username" });
            return { output: "Enter your Stiya username to sign in. Ctrl+C cancels." };
          case "-acc":
            return username
              ? { output: "Current user: " + username + "\nSession: Active" }
              : { output: "Use stiya -init to sign in first.", error: true };
          case "-acc --pwd change":
            return { output: "Password changes are unavailable from Terminal.", error: true };
          default:
            return { output: "Unknown Stiya option. Enter stiya to see available options.", error: true };
        }
      default:
        return /^[\d+\-*/%^().\s]+$/.test(command) ? evaluateMath(command)
          : { output: "Command not found: " + command + "\nType help for available commands.", error: true };
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const command = input.trim();
    if (busy || typing || !command) return;
    resetInput();

    switch (mode.kind) {
      case "username":
        setMode({ kind: "password", username: command });
        animate({ output: "Enter your Stiya password." });
        return;
      case "password":
        setMode({ kind: "command" });
        void signIn(mode.username, input);
        return;
      case "math-category":
        if (!/^[1-6]$/.test(command)) {
          animate({ output: "Choose a category from 1 to 6.", error: true });
          return;
        }
        setMode({ kind: "math-equation", category: command });
        animate({ output: "Enter an expression. Press Ctrl+C to leave maths." });
        return;
      case "math-equation":
        setMode({ kind: "command" });
        animate({ command, ...evaluateMath(command, mode.category) });
        return;
      case "command": {
        if (commandsRun.at(-1) !== command) setCommandsRun(previous => [...previous.slice(-199), command]);
        const result = execute(command);
        if (result) animate({ command, ...result });
      }
    }
  }

  function cancel() {
    loginRequest.current?.abort();
    loginRequest.current = null;
    setBusy(false);
    setMode({ kind: "command" });
    if (typing && stopTyping.current) {
      stopTyping.current();
      stopTyping.current = null;
      append(typing);
      setTyping(null);
    }
    if (input || busy || typing || mode.kind !== "command") append({ output: "^C" });
    resetInput();
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (modifier && key === "l") {
      event.preventDefault();
      clearOutput();
      return;
    }
    if (modifier && key === "c") {
      if (event.currentTarget.selectionStart !== event.currentTarget.selectionEnd || window.getSelection()?.toString()) return;
      if (input || busy || typing || mode.kind !== "command") event.preventDefault();
      cancel();
      return;
    }
    if (mode.kind !== "command" || busy || typing || modifier || event.altKey) return;

    if (key === "tab" && !event.shiftKey && input.trim()) {
      const appPrefix = input.match(/^run\s+(.*)$/i);
      const choices = completion.current?.choices ?? (appPrefix
        ? apps.filter(([id, app]) => [id, app.name].some(value => value.toLowerCase().startsWith(appPrefix[1].toLowerCase())))
          .map(([id]) => "run " + id)
        : commandNames.filter(name => name.startsWith(input.toLowerCase())));
      if (!choices.length || (!completion.current && choices.length === 1 && choices[0] === input)) return;
      if (completion.current && choices.length === 1) return;
      event.preventDefault();
      const index = ((completion.current?.index ?? -1) + 1) % choices.length;
      completion.current = { choices, index };
      setInput(choices[index]);
      return;
    }

    if (key !== "arrowup" && key !== "arrowdown") return;
    if (!commandsRun.length || (key === "arrowdown" && historyIndex === null)) return;
    event.preventDefault();
    completion.current = null;
    if (historyIndex === null) draft.current = input;
    const next = Math.max(0, (historyIndex ?? commandsRun.length) + (key === "arrowup" ? -1 : 1));
    setHistoryIndex(next < commandsRun.length ? next : null);
    setInput(commandsRun[next] ?? draft.current);
  }

  async function copyOutput(command: string) {
    try {
      await navigator.clipboard.writeText(entries.map(({ command, output }) =>
        [command ? "stiya$ " + command : "", output].filter(Boolean).join("\n")).join("\n"));
      append({ command, output: "Copied terminal output." });
    } catch {
      append({ command, output: "Clipboard unavailable. Select the output to copy it manually.", error: true });
    }
  }

  const committedOutput = useMemo(() => entries.map(({ command, output }, index) => (
    <div key={index}>
      {command && <div>{"stiya$ "}{command}</div>}
      {output && <div>{output}</div>}
    </div>
  )), [entries]);
  const inputLabel = {
    command: "Terminal command",
    "math-category": "Math category",
    "math-equation": "Math expression",
    username: "Stiya username",
    password: "Stiya password",
  }[mode.kind];

  return (
    <div
      ref={scrollRef}
      className="text-gray-800 font-mono p-4 h-full overflow-y-auto scrollbar-hide text-sm/6 bg-gray-50"
      aria-label="Stiya Terminal"
      onClick={() => {
        if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
      }}
      onMouseDown={event => event.stopPropagation()}
      style={{ userSelect: "text", WebkitUserSelect: "text", MozUserSelect: "text", msUserSelect: "text" }}
    >
      <div role="log" aria-label="Terminal output" aria-busy={Boolean(typing)} style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {committedOutput}
        {typing && (
          <div>
            {typing.command && <div>{"stiya$ "}{typing.command}</div>}
            {typing.output && <div>{typing.output}</div>}
          </div>
        )}
      </div>
      <form className="flex items-center" onSubmit={submit}>
        <span className="text-green-700 font-bold" aria-hidden="true">stiya$ </span>
        <input
          ref={inputRef}
          className="text-gray-900 outline-none w-full ml-2 bg-transparent border-none placeholder:text-gray-400 placeholder:italic"
          aria-label={inputLabel}
          type={mode.kind === "password" ? "password" : "text"}
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          readOnly={busy || Boolean(typing)}
          placeholder={typing ? "Typing..." : busy ? "Signing in…" : undefined}
          maxLength={2000}
          value={input}
          onChange={event => { completion.current = null; setInput(event.target.value); }}
          onKeyDown={handleKeys}
        />
      </form>
    </div>
  );
}
