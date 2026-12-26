"use client";

import { memo, useEffect } from "react";
import {
  CircleQuestionMark, CodeXml, CornerDownLeft, FolderCode, UserRound,
  Terminal, Trash2, ExternalLink, ChevronRight, Rocket, Boxes, Siren
} from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import { useTerminal, type TerminalLine } from "@/hooks/useTerminal";
import type { LabSession } from "@/hooks/useDevOpsLab";
import { labStatus, readyPods } from "@/lib/lab";
import type { AppId, AppState, AppWindowProps } from "@/lib/types";

type PortfolioTerminalProps = AppWindowProps & {
  onLaunch: (app: AppId) => void;
  apps: Record<AppId, AppState>;
  labSession: LabSession;
};

const shortcuts = [
  { name: "whoami", Icon: UserRound },
  { name: "skills", Icon: CodeXml },
  { name: "projects", Icon: FolderCode },
  { name: "help", Icon: CircleQuestionMark }
];

function Prompt({ value }: { value: string }) {
  const [user, path] = value.split(":");
  return <span className="terminal-prompt">{user}<span>:</span><b>{path.slice(0, -1)}</b><span>$</span></span>;
}

const TerminalLineView = memo(function TerminalLineView({ line, onFortune }: { line: TerminalLine; onFortune?: () => void }) {
  switch (line.kind) {
    case "command":
      return <div className="command-line"><Prompt value={line.prompt ?? "poko@poko-os:~$"} /> {line.command}</div>;
    case "fetch":
      return (
        <div className="neofetch">
          <button className="fetch-mark" title="Poko's DevOps fortune" aria-label="Poko's DevOps fortune" onClick={onFortune}>
            <img src="/images/poko-shell.svg" width={168} height={144} alt="" draggable={false} />
          </button>
          <div className="fetch-info">
            <strong>poko<span>@</span>poko-os</strong>
            <dl>
              <dt>OS</dt><dd>PokoOS</dd>
              <dt>Role</dt><dd>System Engineer</dd>
              <dt>Focus</dt><dd>DevOps &amp; Automation</dd>
              <dt>Stack</dt><dd>Linux, Docker, CI/CD</dd>
              <dt>Shell</dt><dd>poko-sh</dd>
            </dl>
            <div className="palette" aria-hidden="true">
              {["#6a81aa", "#f597ad", "#76d7be", "#f8ce83", "#7dbdfb", "#bbabf2", "#71d9ed", "#d4e3f0"]
                .map((color) => <span key={color} style={{ backgroundColor: color }} />)}
            </div>
          </div>
        </div>
      );
    case "group":
      return <div className={line.tone}>{line.lines.join("\n")}</div>;
    case "link":
      return <a href={line.href} target="_blank" rel="noopener noreferrer">{line.label} <ExternalLink size={13} /></a>;
    case "empty":
      return <br />;
    case "text":
      return <div className={line.tone}>{line.text}</div>;
  }
});

export function PortfolioTerminal({ apps, onLaunch, labSession, ...props }: PortfolioTerminalProps) {
  const { lab } = labSession;
  const {
    prompt, cmdInput, setCmdInput, inputRef, contentRef, terminalLines, activeTheme,
    runCommand, focusCommandInput, scrollToBottom, handleKeydown
  } = useTerminal({ onLaunch, apps, labSession });

  useEffect(() => {
    if (props.state === "open" && props.active) {
      if (window.matchMedia("(pointer: fine)").matches) focusCommandInput();
      scrollToBottom();
    } else {
      inputRef.current?.blur();
    }
  }, [props.state, props.active, props.layoutVersion, focusCommandInput, scrollToBottom, inputRef]);

  return (
    <PokoWindow
      key={props.layoutVersion}
      {...props}
      id="terminal"
      title="Terminal"
      actions={<button title="Clear terminal" aria-label="Clear terminal" onClick={() => runCommand("clear")}><Trash2 size={16} /></button>}
    >
      <div className="terminal-app" data-accent={activeTheme}>
        <div
          ref={contentRef}
          className="terminal-output"
          onClick={(event) => {
            if (!window.getSelection()?.toString() && !(event.target as Element).closest("a, button")) focusCommandInput();
          }}
        >
          <div role="log" aria-label="Terminal output">
            {terminalLines.map((line, index) => (
              <TerminalLineView key={index} line={line} onFortune={line.kind === "fetch" ? () => runCommand("fortune") : undefined} />
            ))}
          </div>
          <form className="terminal-input" onSubmit={(event) => { event.preventDefault(); runCommand(); }}>
            <label>
              <Prompt value={prompt} />
              <span className="input-wrap">
                <input
                  ref={inputRef}
                  value={cmdInput}
                  onChange={(event) => setCmdInput(event.target.value)}
                  aria-label="Terminal command"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  enterKeyHint="send"
                  spellCheck={false}
                  onKeyDown={handleKeydown}
                  maxLength={1024}
                />
                {!cmdInput && <span className="cursor" />}
              </span>
            </label>
            <button className="send-command" title="Run command" aria-label="Run command"><CornerDownLeft size={16} /></button>
          </form>
        </div>
        <div className="lab-strip">
          <button className="lab-link" onClick={() => onLaunch("lab")} data-state={readyPods(lab) < lab.replicas ? "failed" : lab.status}
            title="Open DevOps Lab simulation">
            <Rocket size={16} />DevOps Lab
            <span>{labStatus(lab)}</span>
            <b><Boxes size={15} />{readyPods(lab)}/{lab.replicas} ready</b>
            <ChevronRight size={15} />
          </button>
          {!lab.drill && lab.status !== "running" && lab.status !== "failed" &&
            <button className="drill-shortcut" title="Start on-call drill" onClick={() => {
              labSession.dispatch({ type: "incident", command: "start" });
              onLaunch("lab");
            }}>
              <Siren size={15} />On-call
            </button>}
        </div>
        <footer className="shortcuts">
          <Terminal size={17} aria-hidden="true" />
          {shortcuts.map(({ name, Icon }) => (
            <button key={name} onClick={() => runCommand(name)}><Icon size={15} />{name}</button>
          ))}
        </footer>
      </div>
    </PokoWindow>
  );
}
