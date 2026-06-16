import { useState } from 'react';
import { Terminal, Package, Cpu, ArrowRight, Play, CheckCircle } from 'lucide-react';
import { AIAgent, PoetryPackage } from '../types';

interface PoetryConsoleProps {
  agent: AIAgent;
  onUpdatePackages: (packages: PoetryPackage[]) => void;
}

export default function PoetryConsole({ agent, onUpdatePackages }: PoetryConsoleProps) {
  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    '# Poetry workspace initialized for agent: ' + agent.name,
    '# Type standard commands or use the helper tools below to add packages.'
  ]);
  const [isInstalling, setIsInstalling] = useState(false);
  const [customPackageName, setCustomPackageName] = useState('');

  // Available packages to simulate installing
  const libraryOptions = [
    { name: 'langgraph', version: '^0.0.15', category: 'langchain', description: 'Orquestração de múltiplos agentes cíclicos em grafo.' },
    { name: 'chromadb', version: '^0.4.24', category: 'core', description: 'Banco de dados vetorial leve e embarcado para RAG.' },
    { name: 'crewai', version: '^0.28.8', category: 'custom', description: 'Framework avançado para cooperação multi-agente.' },
    { name: 'wikipedia', version: '^1.4.0', category: 'custom', description: 'API wrapper para buscas rápidas na enciclopédia online.' },
    { name: 'pandas', version: '^2.2.0', category: 'core', description: 'Análise de dados e tabelas estruturadas parágrafos do RAG.' }
  ];

  const runTerminalCommand = (cmd: string, action: () => void) => {
    if (isInstalling) return;
    setIsInstalling(true);
    setTerminalLogs(prev => [...prev, `\n$ ${cmd}`]);

    let step = 0;
    const interval = setInterval(() => {
      setTerminalLogs(prev => {
        if (step === 0) {
          step++;
          return [...prev, `Creating virtualenv in /home/user/.cache/pypoetry/virtualenvs/agent-env`        ];
        } else if (step === 1) {
          step++;
          return [...prev, `Using python3.11 from /usr/bin/python3.11\nPending dependencies resolution...`];
        } else if (step === 2) {
          step++;
          return [...prev, `Package operations: 1 install, 0 updates, 0 removals\n\n  • Installing package...`];
        } else {
          clearInterval(interval);
          setIsInstalling(false);
          action();
          return [...prev, `✔ Successfully synchronized poetry environment!`, `Pyproject.toml has been updated.`];
        }
      });
    }, 800);
  };

  const handleAddPackage = (pkg: { name: string; version: string; category: string; description: string }) => {
    if (agent.poetryPackages.some(p => p.name === pkg.name)) {
      setTerminalLogs(prev => [...prev, `Package '${pkg.name}' is already installed.`]);
      return;
    }

    runTerminalCommand(`poetry add ${pkg.name}@${pkg.version}`, () => {
      const updated = [...agent.poetryPackages, pkg as PoetryPackage];
      onUpdatePackages(updated);
    });
  };

  const handleRemovePackage = (pkgName: string) => {
    runTerminalCommand(`poetry remove ${pkgName}`, () => {
      const updated = agent.poetryPackages.filter(p => p.name !== pkgName);
      onUpdatePackages(updated);
    });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl" id="poetry-console-widget">
      {/* Header */}
      <div className="bg-slate-950 p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Terminal className="text-emerald-400 size-5" />
          <h3 className="font-display font-medium text-slate-100">Gerenciador Poetry & Dependências</h3>
        </div>
        <span className="text-xs bg-emerald-500/10 text-emerald-400 font-mono px-2 py-0.5 rounded border border-emerald-500/20">
          poetry.lock ativo
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Package Selector / Manifest */}
        <div className="p-5 border-r border-slate-800 flex flex-col gap-5">
          <div>
            <h4 className="text-sm font-semibold text-slate-300 flex items-center gap-1.5 mb-2">
              <Package className="size-4 text-indigo-400" />
              Pacotes Sugeridos do Framework
            </h4>
            <p className="text-xs text-slate-400 mb-3">
              Adicione extensões para LangChain, banco vetorial (ChromaDB) ou conectores de busca MCP.
            </p>

            <div className="grid grid-cols-1 gap-2.5 max-h-[170px] overflow-y-auto pr-1">
              {libraryOptions.map(lib => {
                const isSelected = agent.poetryPackages.some(p => p.name === lib.name);
                return (
                  <div
                    key={lib.name}
                    className={`p-2.5 rounded-lg border transition-all text-left flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-indigo-950/20 border-indigo-500/30'
                        : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono text-xs font-semibold text-slate-200">{lib.name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{lib.version}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1">{lib.description}</p>
                    </div>
                    <button
                      onClick={() => handleAddPackage(lib)}
                      disabled={isInstalling || isSelected}
                      className={`text-xs px-2 py-1 rounded font-medium transition-colors ${
                        isSelected
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-750 text-white'
                      }`}
                    >
                      {isSelected ? 'Instalado' : 'Adicionar'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active pyproject.toml display */}
          <div className="flex-1 flex flex-col">
            <h4 className="text-sm font-semibold text-slate-300 flex items-center gap-1.5 mb-2">
              <Cpu className="size-4 text-emerald-400" />
              pyproject.toml do Agente
            </h4>
            <div className="relative bg-slate-950/80 rounded-lg p-3 border border-slate-800 flex-1 min-h-[150px] font-mono text-[11px] text-slate-300 overflow-y-auto select-none">
              <span className="text-indigo-400">[tool.poetry]</span>
              <br />
              name = <span className="text-emerald-400">&quot;agent-validation-suite&quot;</span>
              <br />
              version = <span className="text-emerald-400">&quot;0.1.0&quot;</span>
              <br />
              description = <span className="text-emerald-400">&quot;Suite de teste com LangChain e MCP&quot;</span>
              <br />
              <br />
              <span className="text-indigo-400">[tool.poetry.dependencies]</span>
              <br />
              python = <span className="text-emerald-400">&quot;^3.11&quot;</span>
              {agent.poetryPackages.map(pkg => (
                <div key={pkg.name} className="flex items-center justify-between group">
                  <span>
                    <span className="text-sky-400">{pkg.name}</span> = <span className="text-emerald-400">&quot;{pkg.version}&quot;</span>
                  </span>
                  <button
                    onClick={() => handleRemovePackage(pkg.name)}
                    disabled={isInstalling}
                    className="text-[10px] text-rose-400 opacity-0 group-hover:opacity-100 hover:underline px-1 py-0.5 ml-2 rounded transition-opacity"
                    title="Remover pacote"
                  >
                    Excluir
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Real-time Linux Terminal */}
        <div className="bg-slate-950 p-4 font-mono text-xs flex flex-col h-[380px]">
          <div className="flex items-center justify-between text-slate-500 border-b border-slate-900 pb-2 mb-2">
            <span>bash / poetry-cli</span>
            <div className="flex gap-1.5">
              <span className="size-2 rounded-full bg-rose-500"></span>
              <span className="size-2 rounded-full bg-amber-500"></span>
              <span className="size-2 rounded-full bg-emerald-500"></span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto flex flex-col gap-1.5 text-slate-300 pr-1 select-text selection:bg-indigo-500/20 scrollbar-thin">
            {terminalLogs.map((log, i) => (
              <div key={i} className={`whitespace-pre-wrap ${log.startsWith('$') ? 'text-emerald-400 font-semibold' : log.startsWith('✔') ? 'text-teal-400' : 'text-slate-400'}`}>
                {log}
              </div>
            ))}
            {isInstalling && (
              <div className="flex items-center gap-2 text-indigo-400 text-xs animate-pulse">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-ping"></span>
                Efetuando lock de ambiente e resolvendo hashes pip...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
