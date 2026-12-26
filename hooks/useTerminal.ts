"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { processes, type AppId, type AppState } from "@/lib/types";
import { canRollback, incidentCommands, labReducer, labStatus, maxPods, podNames, podStatus, readyPods } from "@/lib/lab";
import type { LabSession } from "@/hooks/useDevOpsLab";
import { pageTiming } from "@/lib/pageTiming";

export type TerminalTone = "accent" | "muted" | "success" | "warning" | "error";

export type TerminalLine =
  | { kind: "command"; command: string; prompt?: string }
  | { kind: "fetch" }
  | { kind: "text"; text: string; tone?: TerminalTone }
  | { kind: "group"; lines: string[]; tone?: TerminalTone }
  | { kind: "link"; label: string; href: string; text: string }
  | { kind: "empty" };

type TerminalOptions = {
  onLaunch: (app: AppId) => void;
  apps: Record<AppId, AppState>;
  labSession: LabSession;
};

type Theme = (typeof themes)[number];
type CommandContext = LabSession & {
  args: string[];
  cwd: string;
  previousDir?: string;
  changeDirectory: (path: string) => void;
  activeTheme: Theme;
  setActiveTheme: (theme: Theme) => void;
  apps: Record<AppId, AppState>;
  history: string[];
};

type CommandResult = TerminalLine[] | { launch: AppId } | "clear";

type CommandDefinition = {
  description: string;
  aliases?: string[];
  usage?: string;
  detail?: string;
  run: (context: CommandContext) => CommandResult;
};

const home = "/home/poko/portfolio";
const maxHistory = 100;
const maxScrollback = 300;
const themes = ["aqua", "violet", "mono", "light", "dark"] as const;
const appIds = processes.map(({ id }) => id);
const portfolioLinks = {
  facebook: "https://www.facebook.com/pokomiko",
  x: "https://x.com/Poko_miko",
  vrchat: "https://vrchat.com/home/user/usr_21c3ad19-5da2-4f9b-b373-0d0d8af38c7a"
};
const openTargets = [...appIds, ...Object.keys(portfolioLinks)];

function text(textValue: string, tone?: TerminalTone): TerminalLine {
  return { kind: "text", text: textValue, tone };
}

function group(lines: string[], tone?: TerminalTone): TerminalLine {
  return { kind: "group", lines, tone };
}

function empty(): TerminalLine {
  return { kind: "empty" };
}

function socialLink(name: keyof typeof portfolioLinks, label: string): TerminalLine {
  return { kind: "link", label, href: portfolioLinks[name], text: `open ${name}` };
}

const skills = {
  Core: "Linux, shell scripting, networking basics, Windows operations",
  "DevOps focus": "Docker, CI/CD, Git workflows, infrastructure-as-code",
  Observability: "CPU/RAM monitoring, uptime checks, log-first debugging",
  "Frontend support": "Next.js, React, Tailwind, static deployment, asset optimization"
};
const socials = {
  "facebook.url": [socialLink("facebook", "Facebook")],
  "x.url": [socialLink("x", "X")],
  "vrchat.url": [socialLink("vrchat", "VRChat")]
};

// Files contain display lines; directories contain only other virtual entries.
type Directory = { [name: string]: Directory | TerminalLine[] };
const portfolio = {
  "about.txt": [
    text("poko", "accent"),
    group([
      "System Engineer portfolio owner.",
      "Focus: Linux operations, DevOps fundamentals, monitoring, automation, and reliable web systems.",
      "Current lane: sharpening CI/CD, containers, infrastructure-as-code, and observability."
    ])
  ],
  "devops.yml": [group([
    "containers: [Docker, Compose]",
    "delivery: [Git, CI/CD]",
    "infrastructure: infrastructure-as-code",
    "observability: [metrics, logs, alerts]"
  ])],
  "skills.json": [group(JSON.stringify(skills, null, 2).split("\n"))],
  "vrchat.url": socials["vrchat.url"],
  projects: {
    "README.md": [group([
      "[live] Poko Website        OS-style Next.js profile shell",
      "[live] Client Monitor      browser-side CPU/RAM dashboard",
      "[live] VRChat Gallery      optimized WebP media library",
      "[demo] DevOps Lab          CI/CD and pod simulator (open lab)"
    ])],
    "poko-os.txt": [text("PokoOS: a Next.js desktop with a portfolio shell, gallery and client monitor.")]
  },
  gallery: {
    "README.md": [group([
      "VRChat gallery: optimized WebP captures with separate thumbnails.",
      "Launch: open gallery"
    ])]
  },
  monitoring: {
    "README.md": [group([
      "CPU: estimated main-thread load from delayed samples, with long-task or timer fallback",
      "RAM: JS heap when available",
      "Launch: top"
    ])]
  },
  socials
} satisfies Directory;
const root: Directory = { home: { poko: { portfolio } } };

function resolvePath(cwd: string, input: string) {
  const path = input === "~" || input.startsWith("~/") ? home + input.slice(1) : input;
  const absolute = path.startsWith("/") ? path : `${cwd}/${path}`;
  const parts: string[] = [];
  const parents: Directory[] = [];
  let entry: Directory | TerminalLine[] = root;

  for (const part of absolute.split("/")) {
    if (Array.isArray(entry)) {
      return { error: "Not a directory" } as const;
    }
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
      entry = parents.pop() ?? root;
      continue;
    }
    if (!Object.hasOwn(entry, part)) {
      return { error: "No such file or directory" } as const;
    }
    parents.push(entry);
    parts.push(part);
    entry = entry[part];
  }

  return { path: `/${parts.join("/")}`, entry };
}

function listEntries(directory: Directory, onlyDirectories = false) {
  return Object.entries(directory).flatMap(([name, entry]) => {
    if (!Array.isArray(entry)) return [`${name}/`];
    return onlyDirectories ? [] : [name];
  });
}

function normalizeCommand(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function distance(a: string, b: string) {
  const matrix = Array.from({ length: b.length + 1 }, (_, index) => [index]);

  for (let index = 0; index <= a.length; index += 1) {
    matrix[0][index] = index;
  }

  for (let row = 1; row <= b.length; row += 1) {
    for (let column = 1; column <= a.length; column += 1) {
      matrix[row][column] = b[row - 1] === a[column - 1]
        ? matrix[row - 1][column - 1]
        : Math.min(
          matrix[row - 1][column - 1] + 1,
          matrix[row][column - 1] + 1,
          matrix[row - 1][column] + 1
        );
    }
  }

  return matrix[b.length][a.length];
}

function createCommands() {
  const commands: Record<string, CommandDefinition> = {
    help: {
      aliases: ["?", "commands"],
      description: "List available commands",
      usage: "help [command]",
      detail: "Display command descriptions. Use help -d <command> for a focused description.",
      run({ args }) {
        const detailTarget = args[0] === "-d" ? args[1] : args[0];

        if (detailTarget) {
          const target = resolveCommand(detailTarget);

          if (!target) {
            return [text(`help: no help topics match "${detailTarget}"`, "warning")];
          }

          const command = commands[target];
          return [
            text(`${target} - ${command.description}`, "accent"),
            text(`usage: ${command.usage ?? target}`, "muted"),
            text(command.detail ?? command.description)
          ];
        }

        return [
          text("PokoOS shell · System Engineer portfolio", "accent"),
          group(commandNames.map((name) => `${name.padEnd(11)} ${commands[name].description}`)),
          empty(),
          text("Try: lab, deploy, pods, ls, cd projects, cat README.md, gallery, top, theme light", "muted")
        ];
      }
    },
    clear: {
      aliases: ["cls"],
      description: "Clear the terminal screen",
      detail: "Clear visible output while keeping the session alive.",
      run() {
        return "clear";
      }
    },
    whoami: {
      aliases: ["me", "about"],
      description: "Show Poko profile",
      usage: "whoami",
      detail: "Print the profile owner and a short personal intro.",
      run() {
        return portfolio["about.txt"];
      }
    },
    profile: {
      aliases: ["bio", "card"],
      description: "Print a compact portfolio card",
      run() {
        return [group([
          "Name: Poko",
          "Role: System Engineer",
          "Focus: Linux, DevOps, monitoring, automation",
          "Status: online",
          "Shell: PokoOS terminal"
        ], "accent")];
      }
    },
    pwd: {
      description: "Print current directory",
      run({ cwd }) {
        return [text(cwd)];
      }
    },
    cd: {
      description: "Change directory",
      usage: "cd [directory|-]",
      detail: "Use ~ for home, .. for the parent directory or - for the previous directory.",
      run({ args, cwd, previousDir, changeDirectory }) {
        if (args.length > 1) return [text("cd: too many arguments", "warning")];

        const path = args[0] === "-" ? previousDir : args[0] ?? "~";
        if (!path) return [text("cd: OLDPWD not set", "warning")];

        const result = resolvePath(cwd, path);
        if (result.error || Array.isArray(result.entry)) {
          return [text(`cd: ${path}: ${result.error ?? "Not a directory"}`, "warning")];
        }

        changeDirectory(result.path);
        return args[0] === "-" ? [text(result.path)] : [];
      }
    },
    ls: {
      aliases: ["dir"],
      description: "List portfolio files",
      usage: "ls [path ...]",
      run({ args, cwd }) {
        const paths = args.length ? args : ["."];
        return paths.flatMap((path) => {
          const result = resolvePath(cwd, path);
          if (result.error) return [text(`ls: ${path}: ${result.error}`, "warning")];
          if (Array.isArray(result.entry)) return [text(path)];

          const entries = group(listEntries(result.entry));
          return paths.length > 1 ? [text(`${path}:`, "accent"), entries] : [entries];
        });
      }
    },
    cat: {
      description: "Read a portfolio file",
      usage: "cat <file> ...",
      run({ args, cwd }) {
        if (!args.length) return [text("usage: cat <file> ...", "warning")];

        return args.flatMap((path) => {
          const result = resolvePath(cwd, path);
          if (result.error || !Array.isArray(result.entry)) {
            return [text(`cat: ${path}: ${result.error ?? "Is a directory"}`, "warning")];
          }
          return result.entry;
        });
      }
    },
    skills: {
      aliases: ["stack", "tools"],
      description: "Show tools and strengths",
      run() {
        return [group(Object.entries(skills).map(([key, value]) => `${key}: ${value}`))];
      }
    },
    projects: {
      aliases: ["work", "portfolio"],
      description: "List featured projects",
      run() {
        return portfolio.projects["README.md"];
      }
    },
    experience: {
      aliases: ["exp", "timeline"],
      description: "Show work style timeline",
      run() {
        return [group([
          "2026  Building PokoOS as a System Engineer portfolio interface.",
          "2025  Optimized media assets and rebuilt the site around terminal workflows.",
          "Now   Focusing DevOps: containers, pipelines, monitoring, repeatable deploys."
        ])];
      }
    },
    socials: {
      aliases: ["links", "contact"],
      description: "Show social links",
      run() {
        return [text("Known links:", "accent"), ...Object.values(socials).flat()];
      }
    },
    open: {
      aliases: ["go"],
      description: "Open a PokoOS app or social link",
      usage: `open <${openTargets.join("|")}>`,
      run({ args }) {
        const target = args[0]?.toLowerCase();
        const app = appIds.find((id) => id === target);
        if (app) return { launch: app };

        if (!target || !Object.hasOwn(portfolioLinks, target)) {
          return [text(`open: choose ${openTargets.join(", ")}`, "warning")];
        }

        window.open(portfolioLinks[target as keyof typeof portfolioLinks], "_blank", "noopener,noreferrer");
        return [text(`Opening ${target} in a new tab...`, "success")];
      }
    },
    vrchat: {
      aliases: ["vrc"],
      description: "Show VRChat profile note",
      run() {
        return [
          text("VRChat presence detected.", "accent"),
          text("Poko keeps the social portal in the dock and terminal."),
          text("Try: open vrchat", "muted")
        ];
      }
    },
    gallery: {
      aliases: ["photos", "slideshow"],
      description: "Open the VRChat gallery",
      run() {
        return { launch: "gallery" };
      }
    },
    theme: {
      aliases: ["themes", "colors"],
      description: "Switch terminal or OS theme",
      usage: "theme [aqua|violet|mono|light|dark]",
      run({ args, activeTheme, setActiveTheme }) {
        const theme = args[0] as Theme | undefined;

        if (!theme) {
          return [text(`Active terminal theme: ${activeTheme}. Available: ${themes.join(", ")}`, "accent")];
        }

        if (!themes.includes(theme)) {
          return [text(`theme: "${theme}" is not available. Try ${themes.join(", ")}`, "warning")];
        }

        if (theme === "light" || theme === "dark") {
          window.dispatchEvent(new CustomEvent("poko:set-theme", { detail: { mode: theme } }));
          return [text(`PokoOS switched to ${theme} mode.`, "success")];
        }

        setActiveTheme(theme);
        return [text(`Terminal accent switched to ${theme}.`, "success")];
      }
    },
    now: {
      aliases: ["status", "currently"],
      description: "Show current site status",
      run() {
        return [group([
          "Status: online",
          "Mode: PokoOS desktop",
          "Current focus: DevOps foundations, monitoring, automation, and clean deployment flows"
        ])];
      }
    },
    neofetch: {
      aliases: ["fetch"],
      description: "Show PokoOS system card",
      run() {
        return [{ kind: "fetch" }];
      }
    },
    devops: {
      aliases: ["focus", "roadmap"],
      description: "Show current DevOps focus",
      run() {
        return [group([
          "Learning track:",
          "- Docker images, Compose workflows, and container networking",
          "- CI/CD pipelines with repeatable checks before deploy",
          "- Infrastructure-as-code concepts and environment hygiene",
          "- Monitoring, logs, alerts, and performance baselines"
        ])];
      }
    },
    infra: {
      aliases: ["systems", "ops"],
      description: "Show systems engineering stack",
      run() {
        return [group([
          "OS: Linux-first mindset, Windows support when needed",
          "Network: DNS, HTTP, ports, firewalls, reverse proxy basics",
          "Runtime: Node/Next.js, static hosting, build artifacts",
          "Practice: document, automate, observe, improve"
        ])];
      }
    },
    monitor: {
      aliases: ["top", "htop"],
      description: "Open the system monitor (top)",
      run() {
        return { launch: "monitor" };
      }
    },
    lab: {
      aliases: ["pipeline"],
      description: "Open the DevOps simulator",
      detail: "Local simulation only. Try incident, deploy, deploy fail, pods, scale 3, logs and rollback.",
      run() {
        return { launch: "lab" };
      }
    },
    incident: {
      description: "Start a local on-call drill",
      usage: `incident [${incidentCommands.join("|")}]`,
      detail: "Inspect web-01, apply a repair, then verify readiness. Reset returns to the pipeline.",
      run({ args, lab, dispatch }) {
        const command = args[0]?.toLowerCase() ?? "start";
        if (args.length > 1 || !incidentCommands.includes(command)) {
          return [text(`usage: incident [${incidentCommands.join("|")}]`, "warning")];
        }
        if (!args.length && lab.drill) return { launch: "lab" };
        const action = { type: "incident", command } as const;
        const next = labReducer(lab, action);
        if (next === lab) {
          if (!lab.drill) return [text(lab.status === "running" || lab.status === "failed"
            ? "Finish or roll back the deployment first." : "Start a drill with incident.", "warning")];
          return [text("Step unavailable. Check pods and logs, or use incident reset.", "warning")];
        }
        dispatch(action);
        if (!args.length) return { launch: "lab" };
        const message = next.events.at(-1)!;
        return [
          text(`Lab: ${labStatus(next)} | ${readyPods(next)}/${next.replicas} ready`, "accent"),
          text(message.message, message.tag === "Error" ? "error" : undefined)
        ];
      }
    },
    deploy: {
      description: "Run a simulated CI/CD pipeline",
      usage: "deploy [fail|cancel]",
      detail: "Deploy a demo release, simulate a failed readiness probe, or cancel a running rollout.",
      run({ args, lab, dispatch }) {
        if (lab.drill) return [text("Exit the drill first: incident reset", "warning")];
        if (args.length > 1 || (args.length && !["fail", "cancel"].includes(args[0]))) {
          return [text("usage: deploy [fail|cancel]", "warning")];
        }
        if (args[0] === "cancel") {
          if (lab.status !== "running") return [text("No rollout in progress.", "warning")];
          dispatch({ type: "cancel" });
          return [text("Lab: rollout cancelled.", "muted")];
        }
        if (lab.status === "running") return [text("Lab: already running. Try logs or deploy cancel.", "warning")];
        dispatch({ type: "run", badProbe: args[0] === "fail" });
        return { launch: "lab" };
      }
    },
    pods: {
      description: "List simulated Kubernetes pods",
      run({ lab }) {
        return [
          text(`Lab: ${labStatus(lab)} | Active image: poko-portfolio:v${lab.version}`, "accent"),
          group(["NAME      READY   STATUS             PORT", ...podNames(lab).map((name) => {
            const status = podStatus(lab, name);
            return `${name}    ${status === "Ready" ? 1 : 0}/1     ${status.padEnd(18)} 3000`;
          })])
        ];
      }
    },
    scale: {
      description: "Scale the simulated deployment",
      usage: `scale <1-${maxPods}>`,
      run({ args, lab, dispatch }) {
        if (lab.drill) return [text("Exit the drill first: incident reset", "warning")];
        const replicas = Number(args[0]);
        if (args.length !== 1 || !Number.isInteger(replicas) || replicas < 1 || replicas > maxPods) {
          return [text(`usage: scale <1-${maxPods}>`, "warning")];
        }
        dispatch({ type: "scale", replicas });
        return [text(`Lab: ${replicas}/${replicas} ready on port 3000.`, "success")];
      }
    },
    logs: {
      description: "Read recent DevOps Lab events",
      run({ lab }) {
        return [
          text(`Lab: ${labStatus(lab)}`, "accent"),
          ...lab.events.slice(-10).map(({ tag, message }) => text(`[${tag}] ${message}`, tag === "Error" ? "error" : undefined))
        ];
      }
    },
    rollback: {
      description: "Restore the last stable lab release",
      run({ lab, dispatch }) {
        if (lab.drill) return [text("Exit the drill first: incident reset", "warning")];
        if (!canRollback(lab)) {
          return [text(lab.status === "running" ? "Lab: cancel the rollout first." : "Lab: no release to roll back.", "warning")];
        }
        dispatch({ type: "rollback" });
        return [text(`Lab: restored v${lab.status === "failed" ? lab.version : lab.previous}.`, "success")];
      }
    },
    uname: {
      description: "Print kernel-style name",
      run() {
        return [text("PokoOS portfolio-kernel web-client")];
      }
    },
    perf: {
      description: "Show browser navigation timings",
      run() {
        const timings = pageTiming();
        if (!timings.length) return [text("Navigation timing unavailable in this browser.", "muted")];
        return [text("Browser timings since navigation", "accent"),
          group(timings.map(({ name, label }) => `${name.padEnd(11)} ${label}`))];
      }
    },
    uptime: {
      description: "Show browser session uptime",
      run() {
        return [text(`up ${Math.floor(performance.now() / 1000)} seconds, 1 visitor, load average: client-side`)];
      }
    },
    ps: {
      description: "List running PokoOS apps",
      run({ apps }) {
        return [group([
          "PID   APP              STATE",
          ...processes.filter(({ id }) => apps[id] !== "closed")
            .map(({ id, pid, name }) => `${pid}   ${name.padEnd(16)} ${apps[id]}`)
        ])];
      }
    },
    date: {
      aliases: ["time"],
      description: "Show local date and time",
      run() {
        return [text(new Intl.DateTimeFormat("en-GB", {
          dateStyle: "full",
          timeStyle: "medium"
        }).format(new Date()))];
      }
    },
    history: {
      aliases: ["hist"],
      description: "Show command history",
      run({ history }) {
        if (history.length === 0) {
          return [text("No commands in history yet.", "muted")];
        }

        return [group(history.map((item, index) => `${String(index + 1).padStart(2, "0")}  ${item}`))];
      }
    },
    echo: {
      description: "Print text back to the terminal",
      usage: "echo <text>",
      run({ args }) {
        return [text(args.join(" "))];
      }
    },
    random: {
      aliases: ["fortune", "quote"],
      description: "Print a tiny status line",
      run() {
        const lines = [
          "My happy place? A green pipeline and a quiet pager.",
          "A backup is a promise. A restore test is proof.",
          "Tiny deploys, tiny blast radius. Ship a little at a time.",
          "If I do it three times, it gets a shell script.",
          "Today's puzzle: deploy fail. Hint: compare the ports in logs."
        ];

        return [text(lines[Math.floor(Math.random() * lines.length)], "accent")];
      }
    },
    info: {
      description: "Show command metadata",
      usage: "info <command>",
      run({ args }) {
        const target = resolveCommand(args[0] ?? "");

        if (!target) {
          return [text(`info: ${args[0] || "<command>"}: not found`, "warning")];
        }

        return [text(`'${target}' ${commands[target].description.toLowerCase()}.`)];
      }
    }
  };

  const commandNames = Object.keys(commands).sort();
  const aliases = new Map<string, string>();
  for (const name of commandNames) {
    aliases.set(name, name);
    commands[name].aliases?.forEach((alias) => aliases.set(alias, name));
  }

  function resolveCommand(value: string) {
    return aliases.get(value.toLowerCase());
  }

  return { commands, resolveCommand, allCommandTokens: [...aliases.keys()].sort() };
}

const { commands, resolveCommand, allCommandTokens } = createCommands();

function unknownCommand(token: string): TerminalLine[] {
  const output = [text(`poko-shell: ${token}: command not found`, "error")];
  const value = token.toLowerCase();
  const [suggestion] = allCommandTokens
    .filter((name) => Math.abs(name.length - value.length) <= 3)
    .map((name) => ({ name, score: distance(value, name) }))
    .filter((item) => item.score <= 3)
    .sort((a, b) => a.score - b.score);

  if (suggestion) {
    output.push(text(`Did you mean "${suggestion.name}"?`, "warning"));
  }
  return output;
}

function completions(words: string[], word: string, cwd: string) {
  const command = resolveCommand(words[0] ?? "");
  if (!words.length || command === "help" || command === "info") {
    return allCommandTokens.filter((name) => name.startsWith(word.toLowerCase()));
  }
  if (command === "open" || command === "theme" || command === "deploy" || command === "incident") {
    const options = { open: openTargets, theme: themes, deploy: ["fail", "cancel"], incident: incidentCommands };
    return options[command].filter((name) => name.startsWith(word.toLowerCase()));
  }
  if (command !== "cd" && command !== "cat" && command !== "ls") return [];
  if (word === "~" || word === "." || word === "..") return [`${word}/`];

  const prefix = word.slice(0, word.lastIndexOf("/") + 1);
  const result = resolvePath(cwd, prefix || ".");
  if (result.error || Array.isArray(result.entry)) return [];
  return listEntries(result.entry, command === "cd")
    .map((name) => prefix + name)
    .filter((name) => name.startsWith(word));
}

export function useTerminal({ onLaunch, apps, labSession }: TerminalOptions) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const history = useRef<string[]>([]);
  const historyCursor = useRef(0);
  const draft = useRef("");
  const [cmdInput, setCmdInput] = useState("");
  const [activeTheme, setActiveTheme] = useState<Theme>("aqua");
  const [cwd, setCwd] = useState(home);
  const previousDir = useRef<string | undefined>(undefined);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([
    { kind: "command", command: "neofetch" },
    { kind: "fetch" }
  ]);
  const path = cwd === home || cwd.startsWith(home + "/") ? "~" + cwd.slice(home.length) : cwd;
  const prompt = `poko@poko-os:${path}$`;

  const focusCommandInput = useCallback(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const scrollToBottom = useCallback(() => {
    const content = contentRef.current;
    if (content) content.scrollTop = content.scrollHeight;
  }, []);

  useEffect(scrollToBottom, [scrollToBottom, terminalLines]);

  function appendOutput(...lines: TerminalLine[]) {
    setTerminalLines((current) => current.concat(lines).slice(-maxScrollback));
  }

  function resetInput() {
    historyCursor.current = history.current.length;
    draft.current = "";
    setCmdInput("");
  }

  function runCommand(raw = cmdInput) {
    const command = normalizeCommand(raw);
    if (!command) {
      resetInput();
      return;
    }

    const [token, ...args] = command.split(" ");
    const name = resolveCommand(token);
    const result = name ? commands[name].run({
      ...labSession,
      args,
      cwd,
      previousDir: previousDir.current,
      changeDirectory(path) {
        previousDir.current = cwd;
        setCwd(path);
      },
      activeTheme,
      setActiveTheme,
      apps,
      history: history.current
    }) : unknownCommand(token);

    history.current.push(command);
    if (history.current.length > maxHistory) history.current.shift();
    resetInput();
    if (result === "clear") {
      setTerminalLines([]);
    } else {
      const output = Array.isArray(result) ? result : [];
      appendOutput({ kind: "command", command, prompt }, ...output);
      if (!Array.isArray(result)) {
        inputRef.current?.blur();
        onLaunch(result.launch);
        return;
      }
    }
    focusCommandInput();
  }

  function moveHistory(direction: -1 | 1) {
    const entries = history.current;
    const cursor = historyCursor.current;
    const next = Math.min(Math.max(cursor + direction, 0), entries.length);
    if (next === cursor) return;

    if (cursor === entries.length) draft.current = cmdInput;
    historyCursor.current = next;
    setCmdInput(entries[next] ?? draft.current);
    window.requestAnimationFrame(() => {
      const input = inputRef.current;
      input?.setSelectionRange(input.value.length, input.value.length);
    });
  }

  function autocomplete() {
    const end = inputRef.current?.selectionStart ?? cmdInput.length;
    const before = cmdInput.slice(0, end);
    const words = before.trimStart().split(/\s+/);
    const word = words.pop() ?? "";
    const matches = completions(words, word, cwd);

    if (matches.length === 1) {
      const completed = before.slice(0, end - word.length) + matches[0];
      setCmdInput(completed + cmdInput.slice(end));
      if (end < cmdInput.length) {
        window.requestAnimationFrame(() => {
          inputRef.current?.setSelectionRange(completed.length, completed.length);
        });
      }
    } else if (matches.length > 1) {
      appendOutput(text(matches.join("  "), "muted"));
    }
  }

  function handleKeydown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      setTerminalLines([]);
    } else if (event.ctrlKey && event.key.toLowerCase() === "c" && !window.getSelection()?.toString()
      && event.currentTarget.selectionStart === event.currentTarget.selectionEnd) {
      event.preventDefault();
      appendOutput({ kind: "command", command: `${cmdInput}^C`, prompt });
      resetInput();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveHistory(-1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveHistory(1);
    } else if (event.key === "Tab" && !event.shiftKey && cmdInput.trim()) {
      event.preventDefault();
      autocomplete();
    }
  }

  return {
    prompt,
    cmdInput,
    setCmdInput,
    inputRef,
    contentRef,
    terminalLines,
    activeTheme,
    runCommand,
    focusCommandInput,
    scrollToBottom,
    handleKeydown
  };
}
