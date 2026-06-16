import React, { useState, useEffect, useRef, FormEvent } from 'react';
import { 
  Bot, 
  MessageSquare, 
  Settings, 
  Plus, 
  Trash2, 
  Layers, 
  Send, 
  Sparkles, 
  Cpu, 
  BookOpen, 
  FileText, 
  Sliders, 
  Code, 
  Terminal, 
  HardDrive, 
  RefreshCw, 
  PlusCircle, 
  Check, 
  HelpCircle,
  Clock,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  Copy,
  Upload
} from 'lucide-react';
import { AIAgent, Message, Document, PoetryPackage, PipelineStepLog } from './types';
import PoetryConsole from './components/PoetryConsole';

export default function App() {
  // Navigation & State
  const [activeTab, setActiveTab] = useState<'chat' | 'manage'>('chat');
  const [agents, setAgents] = useState<AIAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [loadingAgents, setLoadingAgents] = useState(true);

  // Chat playground parameters
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [currentPipelineLogs, setCurrentPipelineLogs] = useState<PipelineStepLog[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  // Agent Creation / Editing parameters
  const [editingAgent, setEditingAgent] = useState<Partial<AIAgent> | null>(null);
  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null);
  
  // Document manager state
  const [isDragActive, setIsDragActive] = useState(false);

  // System general feedback
  const [systemAlert, setSystemAlert] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load configuration initially
  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
    try {
      setLoadingAgents(true);
      const res = await fetch('/api/agents');
      if (res.ok) {
        const data = await res.json();
        setAgents(data);
        if (data.length > 0) {
          const exists = data.some((a: AIAgent) => a.id === selectedAgentId);
          if (!exists) {
            setSelectedAgentId(data[0].id);
          }
        } else {
          setSelectedAgentId('');
        }
      }
    } catch (err) {
      triggerNotification('error', 'Falha ao sincronizar agentes com o banco de dados local.');
    } finally {
      setLoadingAgents(false);
    }
  };

  const triggerNotification = (type: 'success' | 'error' | 'info', message: string) => {
    setSystemAlert({ type, message });
    setTimeout(() => {
      setSystemAlert(null);
    }, 5000);
  };

  // Scroll to bottom on chat update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  // Handle agent change (resetting messages if desired)
  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    setMessages([
      {
        id: 'welcome-msg',
        role: 'system',
        content: `Ambiente de teste sincronizado. Memória limpa para a nova conversa.`,
        timestamp: new Date().toLocaleTimeString()
      }
    ]);
    const current = agents.find(a => a.id === agentId);
    if (current) {
      setCurrentPipelineLogs([
        {
          title: 'Agente Carregado no Playground',
          details: `Nome: ${current.name}\nMemória Curta: ${current.shortTermMemoryLimit} mensagens\nRAG Ativo: ${current.ragEnabled ? 'Sim' : 'Não'}`,
          type: 'success'
        }
      ]);
    }
  };

  // Function to dispatch Chat message to pipeline
  const submitChatMessage = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim() || isSending || !selectedAgentId) return;

    const userText = inputMessage.trim();
    setInputMessage('');
    setIsSending(true);

    const newUserMsg: Message = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: userText,
      timestamp: new Date().toLocaleTimeString()
    };

    // Filter out welcome message/system notices for raw memory transmission
    const relevantHistory = messages.filter(m => m.role !== 'system');

    setMessages(prev => [...prev, newUserMsg]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          agentId: selectedAgentId,
          messages: relevantHistory,
          userMessage: userText
        })
      });

      let responseData: any = {};
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        responseData = await res.json();
      } else {
        const textResponse = await res.text();
        throw new Error(textResponse.slice(0, 150) || 'O servidor retornou uma resposta inválida não-JSON.');
      }
      
      if (res.ok) {
        const assistantMsg: Message = {
          id: 'msg-reply-' + Date.now(),
          role: 'assistant',
          content: responseData.text,
          timestamp: new Date().toLocaleTimeString(),
          pipelineLogs: responseData.pipelineLogs
        };
        setMessages(prev => [...prev, assistantMsg]);
        if (responseData.pipelineLogs) {
          setCurrentPipelineLogs(responseData.pipelineLogs);
        }
      } else {
        triggerNotification('error', responseData.error || 'Erro na resposta do agente.');
        if (responseData.pipelineLogs) {
          setCurrentPipelineLogs(responseData.pipelineLogs);
        }
      }
    } catch (err: any) {
      triggerNotification('error', 'Falha no processamento: ' + err.message);
    } finally {
      setIsSending(false);
    }
  };

  // Add agent creation defaults
  const initiateNewAgent = () => {
    setEditingAgent({
      name: '',
      description: '',
      systemPrompt: 'Você é um assistente proativo que auxilia na análise técnica.',
      shortTermMemoryLimit: 5,
      ragEnabled: false,
      ragDocuments: [],
      poetryPackages: [
        { name: 'langchain', version: '^0.1.0', category: 'langchain', description: 'Framework base' }
      ]
    });
  };

  // Remove document from agent editor list
  const removeDocumentFromEditor = (id: string) => {
    if (!editingAgent) return;
    setEditingAgent(prev => {
      const docs = prev?.ragDocuments || [];
      return {
        ...prev,
        ragDocuments: docs.filter(d => d.id !== id)
      };
    });
  };

  // Process file upload from computer (CSV / TXT support)
  const handleFileUpload = (file: File) => {
    if (!editingAgent) return;
    const reader = new FileReader();
    
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      let chunks: string[] = [];
      const fileName = file.name;

      if (fileName.toLowerCase().endsWith('.csv')) {
        // Simple but highly effective CSV parser
        const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);
        if (lines.length > 0) {
          // Detect separator (comma vs semicolon)
          const firstLine = lines[0];
          const commaCount = (firstLine.match(/,/g) || []).length;
          const semicolonCount = (firstLine.match(/;/g) || []).length;
          const separator = commaCount >= semicolonCount ? ',' : ';';

          // Helper to split line by separator while honoring optional double quotes
          const splitCSVLine = (line: string, sep: string) => {
            const result: string[] = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
              const char = line[i];
              if (char === '"') {
                inQuotes = !inQuotes;
              } else if (char === sep && !inQuotes) {
                result.push(current.trim().replace(/^"|"$/g, '').trim());
                current = '';
              } else {
                current += char;
              }
            }
            result.push(current.trim().replace(/^"|"$/g, '').trim());
            return result;
          };

          const headers = splitCSVLine(lines[0], separator);
          const hasManyColumns = headers.length > 1;

          if (hasManyColumns && lines.length > 1) {
            // Document has headers and multiple data rows
            for (let i = 1; i < lines.length; i++) {
              const cells = splitCSVLine(lines[i], separator);
              if (cells.length === 0 || (cells.length === 1 && !cells[0])) continue;
              
              const keyedParts: string[] = [];
              for (let j = 0; j < headers.length; j++) {
                if (cells[j] !== undefined && cells[j] !== '') {
                  keyedParts.push(`${headers[j]}: ${cells[j]}`);
                }
              }
              if (keyedParts.length > 0) {
                chunks.push(keyedParts.join(' | '));
              }
            }
          } else {
            // Single column CSV or raw row-by-row text
            lines.forEach(line => {
              const cells = splitCSVLine(line, separator);
              const contentRow = cells.join(' ').trim();
              if (contentRow.length > 10) {
                chunks.push(contentRow);
              }
            });
          }
        }
      } else {
        // Plain text, Markdown files, etc. Sentence-based chunk splitting
        chunks = text
          .split(/[.!?\n]+/)
          .map(sentence => sentence.trim())
          .filter(sentence => sentence.length > 15);
      }

      const newDoc: Document = {
        id: 'doc-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
        fileName: fileName,
        content: text,
        chunks: chunks
      };

      setEditingAgent(prev => {
        if (!prev) return prev;
        const docs = prev.ragDocuments || [];
        return {
          ...prev,
          ragDocuments: [...docs, newDoc]
        };
      });

      triggerNotification('success', `Documento '${fileName}' importado e indexado em ${newDoc.chunks.length} trechos RAG!`);
    };

    reader.readAsText(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      handleFileUpload(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      handleFileUpload(file);
    }
  };

  // Save full agent
  const handleSaveAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAgent || !editingAgent.name?.trim()) {
      triggerNotification('error', 'Forneça um nome elegante e representativo para o Agente.');
      return;
    }

    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editingAgent)
      });

      if (res.ok) {
        const saved = await res.json();
        triggerNotification('success', `Agente '${saved.name}' salvo com sucesso no banco de dados local!`);
        fetchAgents();
        setEditingAgent(null);
      }
    } catch (err) {
      triggerNotification('error', 'Falha ao salvar agente.');
    }
  };

  // Delete agent
  const handleDeleteAgent = async (id: string) => {
    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        triggerNotification('success', 'Agente removido da base.');
        if (selectedAgentId === id) {
          setSelectedAgentId('');
        }
        fetchAgents();
      }
    } catch (err) {
      triggerNotification('error', 'Falha ao deletar agente.');
    }
  };

  // Duplicate agent
  const handleDuplicateAgent = async (agent: AIAgent) => {
    try {
      const duplicatedAgent: Partial<AIAgent> = {
        ...agent,
        id: undefined, // Let backend generate a new ID
        name: `${agent.name} (Cópia)`,
        createdAt: new Date().toISOString()
      };

      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(duplicatedAgent)
      });

      if (res.ok) {
        const saved = await res.json();
        triggerNotification('success', `Agente '${saved.name}' duplicado com sucesso!`);
        fetchAgents();
      }
    } catch (err) {
      triggerNotification('error', 'Falha ao duplicar o agente.');
    }
  };

  const selectedAgent = agents.find(a => a.id === selectedAgentId) || agents[0];

  return (
    <div className="flex h-screen w-screen overflow-hidden text-slate-800 font-sans" id="agentflow-validator-root">
      
      {/* Dynamic alert toaster */}
      {systemAlert && (
        <div className={`fixed top-4 right-4 z-50 px-5 py-3 rounded-xl shadow-lg border animate-bounce flex items-center gap-3 text-sm ${
          systemAlert.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' :
          systemAlert.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' :
          'bg-blue-50 border-blue-200 text-blue-800'
        }`}>
          <div className="h-2 w-2 rounded-full animate-ping bg-current" />
          <span>{systemAlert.message}</span>
        </div>
      )}

      {/* Sidebar - Frosted Glass panel */}
      <aside className="w-[280px] glass-panel border-r border-slate-200/60 flex flex-col shrink-0" id="sidebar-panel">
        <div className="p-6">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 bg-gemini-blue rounded-xl flex items-center justify-center text-white font-bold shadow-md glow-blue">
              SF
            </div>
            <div>
              <h1 className="font-semibold text-lg tracking-tight text-slate-900 leading-tight">Agentia Labs</h1>
              <p className="text-[10px] text-slate-400 font-medium">Validador de Agentes IA</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            <button
              onClick={() => setActiveTab('chat')}
              id="nav-chat-tab"
              className={`w-full text-left px-4 py-3 rounded-xl flex items-center gap-3 cursor-pointer transition-all ${
                activeTab === 'chat' 
                  ? 'bg-blue-50/80 text-blue-700 shadow-sm border-l-4 border-blue-600 font-medium' 
                  : 'hover:bg-slate-200/50 text-slate-600 transition-colors'
              }`}
            >
              <MessageSquare className="size-4 shrink-0 text-blue-600" />
              <span className="text-sm">Laboratório de Chat</span>
            </button>

            <button
              onClick={() => setActiveTab('manage')}
              id="nav-manage-tab"
              className={`w-full text-left px-4 py-3 rounded-xl flex items-center gap-3 cursor-pointer transition-all ${
                activeTab === 'manage' 
                  ? 'bg-blue-50/80 text-blue-700 shadow-sm border-l-4 border-blue-600 font-medium' 
                  : 'hover:bg-slate-200/50 text-slate-600 transition-colors'
              }`}
            >
              <Settings className="size-4 shrink-0 text-indigo-600" />
              <span className="text-sm">Gerenciar Agentes</span>
            </button>
          </nav>
        </div>

        {/* System parameters section */}
        <div className="mt-auto p-6 space-y-4">


          <div className="flex items-center gap-3 px-2 border-t border-slate-200/50 pt-4">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-semibold shadow">
              SF
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 leading-tight">Painel de Testes</p>
              <p className="text-[10px] text-slate-400 truncate">Sessão Local Ativa</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <main className="flex-1 flex flex-col bg-slate-50 min-w-0 overflow-hidden" id="main-frame">
        
        {/* Navigation / Header */}
        <header className="h-auto min-h-16 py-3 px-6 md:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/50 bg-white/90 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            {activeTab === 'chat' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider shrink-0 hidden md:inline">Agente Ativo:</span>
                {loadingAgents ? (
                  <span className="text-xs text-slate-400 animate-pulse">Carregando...</span>
                ) : (
                  <select
                    value={selectedAgentId}
                    onChange={(e) => handleSelectAgent(e.target.value)}
                    className="bg-indigo-50 hover:bg-indigo-100/80 text-indigo-700 font-bold text-sm px-3 py-1.5 rounded-xl border border-indigo-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm max-w-[180px] sm:max-w-xs truncate"
                  >
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                    {agents.length === 0 && <option>Nenhum agente cadastrado</option>}
                  </select>
                )}
              </div>
            ) : (
              <h2 className="font-semibold text-slate-800 text-sm truncate">
                Configurações de Agentes de IA
              </h2>
            )}

          </div>
          
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {activeTab === 'chat' && (
              <>
                <button 
                  onClick={() => setShowLogs(!showLogs)} 
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors border flex items-center gap-1.5 ${
                    showLogs 
                      ? 'bg-slate-800 text-teal-400 border-slate-700 hover:bg-slate-750' 
                      : 'bg-indigo-50 border-indigo-200 hover:bg-indigo-100 text-indigo-700'
                  }`}
                >
                  <Terminal className="size-3.5 shrink-0" />
                  <span>{showLogs ? 'Ocultar Logs' : 'Mostrar Logs'}</span>
                </button>
                <button 
                  onClick={() => setMessages([])} 
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-150 rounded-lg transition-colors bg-slate-100 hover:text-slate-900 border border-slate-200"
                >
                  Limpar Contexto
                </button>
              </>
            )}
            <span className="text-xs text-slate-400 font-mono hidden xl:inline">Suíte de Validação v1.2</span>
          </div>
        </header>

        {/* Tab content renderer */}
        {activeTab === 'chat' ? (
          /* CHAT LABORATORY */
          <div className="flex-1 flex overflow-hidden min-w-0">
            {/* Left Agent Settings sidebar for Chat */}
            <div className="w-[300px] border-r border-slate-200/60 p-6 bg-white flex flex-col gap-6 overflow-y-auto shrink-0 select-none hidden lg:flex">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Agente Ativo para Testes</label>
                {loadingAgents ? (
                  <div className="text-xs text-slate-400 animate-pulse">Carregando agentes locais...</div>
                ) : (
                  <select
                    value={selectedAgentId}
                    onChange={(e) => handleSelectAgent(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-100 outline-none font-medium bg-slate-50 hover:bg-slate-100 transition-colors"
                  >
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                    {agents.length === 0 && <option>Nenhum agente cadastrado</option>}
                  </select>
                )}
              </div>

              {selectedAgent && (
                <>
                  <div className="border-t border-slate-100 pt-4">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Parâmetros Ativos de Orquestração</label>
                    
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="text-slate-500">Janela de Memória:</span>
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-bold">{selectedAgent.shortTermMemoryLimit} turnos</span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="text-slate-500">RAG de Documentos:</span>
                        <span className={`px-2 py-0.5 rounded font-bold ${selectedAgent.ragEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                          {selectedAgent.ragEnabled ? `${selectedAgent.ragDocuments?.length || 0} arquivos` : 'Inativo'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {selectedAgent.ragDocuments && selectedAgent.ragDocuments.length > 0 && (
                    <div className="border-t border-slate-100 pt-4">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Base de Conhecimento (RAG)</label>
                      <div className="space-y-1.5">
                        {selectedAgent.ragDocuments.map(doc => (
                          <div key={doc.id} className="p-2 rounded-lg bg-slate-50 border border-slate-150 text-[11px] text-slate-600 flex items-center gap-2">
                            <BookOpen className="size-3 text-indigo-500 shrink-0" />
                            <span className="truncate flex-1">{doc.fileName}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}


                </>
              )}
            </div>

            {/* Chat & Logs Panel */}
            <div className="flex-1 flex flex-col md:flex-row min-w-0">
              
              {/* Messages viewport */}
              <div className="flex-1 flex flex-col bg-white overflow-hidden min-w-0 h-full relative border-r border-slate-100">
                
                {/* Chat window viewport */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 select-none max-w-lg mx-auto">
                      <div className="h-14 w-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 mb-4 shadow">
                        <Sparkles className="size-6 shrink-0 text-gemini-blue animate-pulse" />
                      </div>
                      <h3 className="font-semibold text-slate-800 text-base">Inicie uma nova conversa</h3>
                      <p className="text-xs text-slate-500 mt-2 max-w-sm">
                        Envie mensagens para conversar com o agente.
                      </p>
                    </div>
                  )}

                  {messages.map((msg) => {
                    if (msg.role === 'system') {
                      return (
                        <div key={msg.id} className="flex justify-center my-3 select-none">
                          <div className="px-3 py-1 rounded bg-slate-100 text-[11px] text-slate-500 font-mono flex items-center gap-1.5 border border-slate-200">
                            <Sliders className="size-3 text-slate-400" />
                            <span>{msg.content}</span>
                          </div>
                        </div>
                      );
                    }

                    const isUser = msg.role === 'user';
                    return (
                      <div key={msg.id} className={`flex gap-3.5 ${isUser ? 'flex-row-reverse' : ''}`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${
                          isUser ? 'bg-gemini-blue text-white font-bold' : 'bg-slate-100 border border-slate-200 text-slate-700'
                        }`}>
                          {isUser ? 'U' : <Bot className="size-4" />}
                        </div>
                        <div className="max-w-[85%]">
                          <div className={`p-4 text-sm leading-relaxed shadow-sm ${
                            isUser ? 'chat-bubble-user' : 'chat-bubble-agent'
                          }`}>
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>
                          
                          {/* In-chat logs removed as requested, all logs remain synchronized in the parent real-time log panel */}
                        </div>
                      </div>
                    );
                  })}
                  
                  {isSending && (
                    <div className="flex gap-3.5">
                      <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <Bot className="size-4 animate-bounce text-indigo-500" />
                      </div>
                      <div className="chat-bubble-agent p-4 text-sm shadow-sm max-w-[85%] flex items-center gap-2">
                        <div className="flex space-x-1">
                          <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                          <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                          <span className="h-2 w-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input prompt bar */}
                <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                  <form onSubmit={submitChatMessage} className="max-w-3xl mx-auto flex gap-2.5">
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      placeholder={selectedAgentId ? "Faça uma pergunta para o agente" : "Selecione ou crie um agente..."}
                      disabled={!selectedAgentId || isSending}
                      className="flex-1 px-5 py-3.5 rounded-2xl border border-slate-200/80 bg-white shadow-sm focus:ring-2 focus:ring-blue-100 focus:outline-none text-sm transition-all"
                    />
                    <button
                      type="submit"
                      disabled={!selectedAgentId || isSending || !inputMessage.trim()}
                      className="p-3.5 rounded-2xl bg-gemini-blue hover:bg-blue-600 text-white shadow-md disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all flex items-center justify-center"
                    >
                      <Send className="size-4" />
                    </button>
                  </form>

                </div>
              </div>

              {/* Right Pipeline execution terminal (Real-time logs) */}
              {showLogs && (
                <div className="w-full md:w-[320px] bg-slate-900 text-slate-300 p-5 font-mono text-[11px] flex flex-col shrink-0 border-t md:border-t-0 md:border-l border-slate-800 animate-in fade-in slide-in-from-right duration-200">
                  <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-3 mb-4">
                    <div className="flex items-center gap-1.5">
                      <Terminal className="size-4 text-emerald-400" />
                      <span className="font-semibold text-slate-300 tracking-wide text-xs">LOG DE ORQUESTRAÇÃO</span>
                    </div>
                    <button 
                      onClick={() => setCurrentPipelineLogs([])}
                      className="text-[10px] text-slate-500 hover:text-slate-300 underline"
                    >
                      limpar console
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
                    {currentPipelineLogs.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 italic p-4 select-none">
                        Console ocioso. Envie uma mensagem de chat no playground para visualizar o encadeamento e validação de memória de seu agente.
                      </div>
                    ) : (
                      currentPipelineLogs.map((log, idx) => (
                        <div key={idx} className="border-l-2 border-indigo-500/50 pl-3 py-1 bg-slate-950/40 rounded p-2">
                          <div className={`font-semibold text-xs mb-1 ${
                            log.type === 'success' ? 'text-teal-400' :
                            log.type === 'warn' ? 'text-amber-400' :
                            log.type === 'tool' ? 'text-indigo-400' :
                            'text-slate-300'
                          }`}>
                            {log.title}
                          </div>
                          <p className="text-[10px] text-slate-400 leading-relaxed whitespace-pre-wrap">{log.details}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>
        ) : (
          /* MANAGE AGENTS TAB */
          <div className="flex-1 overflow-y-auto p-8 max-w-6xl mx-auto w-full space-y-8 select-none" id="agent-management-workspace">
            
            {/* Header control */}
            <div className="flex items-center justify-between">
              {editingAgent ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setEditingAgent(null)}
                    className="flex items-center gap-2 text-xs text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-2 rounded-xl border border-indigo-150 font-bold shadow-sm transition-all mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="size-4" />
                    Voltar para a Listagem de Agentes
                  </button>
                  <h3 className="font-semibold text-slate-900 text-lg">
                    {editingAgent.id ? 'Editar Agente' : 'Configurar Novo Agente'}
                  </h3>
                  <p className="text-xs text-slate-500">Ajuste o comportamento, premissas de sistema e base de conhecimento local RAG para validar seu agente.</p>
                </div>
              ) : (
                <div>
                  <h3 className="font-semibold text-slate-900 text-lg">Seus Agentes</h3>
                  <p className="text-xs text-slate-500">Cadastre premissas de comportamento e anexe documentos para RAG.</p>
                </div>
              )}
              
              {!editingAgent && (
                <button
                  type="button"
                  onClick={initiateNewAgent}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Plus className="size-4" />
                  Criar Novo Agente
                </button>
              )}
            </div>

            {/* Editing Box */}
            {editingAgent && (
              <form onSubmit={handleSaveAgent} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-md max-w-4xl space-y-6 animate-fade-in">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h4 className="font-semibold text-slate-800 text-sm">
                    {editingAgent.id ? 'Editar Agente' : 'Configurar Novo Agente'}
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Nome do Agente *</label>
                      <input
                        type="text"
                        required
                        value={editingAgent.name || ''}
                        onChange={(e) => setEditingAgent(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ex: Consultor Técnico Financeiro"
                        className="w-full p-2.5 rounded-lg border border-slate-200 text-xs font-semibold focus:ring-2 focus:ring-blue-100 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Descrição Curta</label>
                      <input
                        type="text"
                        value={editingAgent.description || ''}
                        onChange={(e) => setEditingAgent(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Ex: Agente para realizar previsões e conferir documentação contábil."
                        className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-blue-100 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Limite de Memória Curta: <span className="text-indigo-600 font-bold">{editingAgent.shortTermMemoryLimit || 0} mensagens</span></label>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="0"
                          max="10"
                          value={editingAgent.shortTermMemoryLimit || 0}
                          onChange={(e) => setEditingAgent(prev => ({ ...prev, shortTermMemoryLimit: Number(e.target.value) }))}
                          className="flex-1 accent-indigo-650 h-1 bg-slate-100 rounded-lg"
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">
                        Determina o limite máximo de mensagens anteriores repassadas para a janela de contexto.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600">Ativar Base de Conhecimento RAG</span>
                        <input
                          type="checkbox"
                          checked={editingAgent.ragEnabled || false}
                          onChange={(e) => setEditingAgent(prev => ({ ...prev, ragEnabled: e.target.checked }))}
                          className="accent-indigo-650 size-4"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Instruções de Sistema (System Prompt) *</label>
                    <textarea
                      required
                      rows={6}
                      value={editingAgent.systemPrompt || ''}
                      onChange={(e) => setEditingAgent(prev => ({ ...prev, systemPrompt: e.target.value }))}
                      placeholder="Instrua como o agente deve responder, comportar-se ou quais limites seguir..."
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-xs font-mono focus:ring-2 focus:ring-blue-100 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Local RAG Document Ingestion */}
                {editingAgent.ragEnabled && (
                  <div className="border-t border-slate-100 pt-5 space-y-4">
                    <h5 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <BookOpen className="size-4 text-indigo-500" />
                      Indexação de Documentos Locais para RAG
                    </h5>
                    
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Fazer Upload de CSV/TXT</label>
                        
                        <div
                          onDragEnter={handleDrag}
                          onDragOver={handleDrag}
                          onDragLeave={handleDrag}
                          onDrop={handleDrop}
                          className={`border-2 border-dashed rounded-xl p-5 text-center transition-all relative flex flex-col items-center justify-center min-h-[148px] cursor-pointer ${
                            isDragActive 
                              ? 'border-indigo-500 bg-indigo-50/70 scale-[1.01] shadow-inner' 
                              : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/40'
                          }`}
                        >
                          <input
                            type="file"
                            accept=".csv, .txt, .md"
                            onChange={handleFileInputChange}
                            id="rag-file-upload-input"
                            className="hidden"
                          />
                          <label htmlFor="rag-file-upload-input" className="cursor-pointer w-full h-full flex flex-col items-center justify-center gap-2">
                            <div className="p-3 bg-slate-50 rounded-full border border-slate-150/80 shadow-sm text-indigo-500 group-hover:scale-105 transition-transform animate-pulse">
                              <Upload className="size-5" />
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-slate-700">Arraste e solte o CSV ou TXT</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">ou <span className="text-indigo-650 font-bold hover:underline">clique para procurar</span> no computador</p>
                            </div>
                          </label>
                        </div>
                        <p className="text-[9.5px] text-slate-400 leading-normal">
                          Dica: Para arquivos CSV, dividiremos cada linha em um trecho RAG composto por chaves de colunas. Para TXT/MD, dividiremos por frases completas.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Documentos Indexados Atualmente</span>
                        <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                          {editingAgent.ragDocuments && editingAgent.ragDocuments.length > 0 ? (
                            editingAgent.ragDocuments.map(doc => (
                              <div key={doc.id} className="bg-white p-2 rounded border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="size-3.5 text-slate-400 shrink-0" />
                                  <span className="font-semibold text-slate-700 truncate">{doc.fileName}</span>
                                  <span className="text-[9px] text-emerald-600 font-bold bg-emerald-50 px-1 rounded">✓ {doc.chunks.length} trechos</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeDocumentFromEditor(doc.id)}
                                  className="text-rose-500 hover:text-rose-700 text-xs flex items-center justify-center font-bold px-1"
                                >
                                  ×
                                </button>
                              </div>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 italic">Nenhum documento cadastrado neste agente.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}



                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingAgent(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-xs font-semibold shadow-md"
                  >
                    Gravar e Publicar Agente
                  </button>
                </div>
              </form>
            )}

            {/* List / Grid of currently available agents */}
            {!editingAgent && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {loadingAgents ? (
                  <div className="col-span-full py-12 flex flex-col items-center justify-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
                    <p className="text-sm text-slate-500 font-medium">Carregando agentes...</p>
                  </div>
                ) : agents.length === 0 ? (
                  <div className="col-span-full text-center py-12 border border-dashed border-slate-200 bg-white rounded-2xl p-6">
                    <Bot className="size-8 mx-auto text-slate-400 mb-3" />
                    <p className="text-slate-600 font-semibold mb-2">Sem agentes cadastrados</p>
                    <p className="text-slate-400 text-xs max-w-sm mx-auto mb-4">Clique no botão superior para criar o primeiro agente de validação.</p>
                    <button
                      type="button"
                      onClick={initiateNewAgent}
                      className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
                    >
                      Adicionar Agente Base
                    </button>
                  </div>
                ) : (
                  agents.map(agent => (
                    <div key={agent.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-shadow relative flex flex-col">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-150 text-slate-600">
                          <Bot className="size-5" />
                        </div>
                        
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          {deletingAgentId === agent.id ? (
                            <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg p-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteAgent(agent.id);
                                  setDeletingAgentId(null);
                                }}
                                className="px-2 py-1 text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded transition-colors cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingAgentId(null)}
                                className="px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingAgent(agent)}
                                className="bg-slate-50 hover:bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-700 rounded border border-slate-150 hover:border-indigo-150 transition-colors cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateAgent(agent)}
                                className="bg-slate-50 hover:bg-sky-50 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-sky-700 rounded border border-slate-150 hover:border-sky-150 transition-colors cursor-pointer flex items-center gap-1"
                                title="Duplicar agente"
                              >
                                <Copy className="size-3" />
                                Duplicar
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingAgentId(agent.id)}
                                className="p-1 px-1.5 text-rose-500 hover:bg-rose-50 rounded cursor-pointer hover:text-rose-600"
                                title="Deletar agente"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <h4 className="font-semibold text-slate-800 text-base leading-tight mb-1">{agent.name}</h4>
                      <p className="text-xs text-slate-400 line-clamp-2 mb-4 leading-relaxed">{agent.description || 'Nenhuma descrição declarada.'}</p>

                      <div className="border-t border-slate-100 pt-3.5 mt-auto space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-slate-400">Memory Threshold:</span>
                          <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">{agent.shortTermMemoryLimit} turnos</span>
                        </div>
                        
                        <div className="flex flex-wrap gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            agent.ragEnabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-150'
                          }`}>
                            RAG {agent.ragEnabled ? 'Indexado' : 'Ausente'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

          </div>
        )}

      </main>

    </div>
  );
}
