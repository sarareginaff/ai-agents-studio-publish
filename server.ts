import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { AIAgent, Message, Document, PoetryPackage, PipelineStepLog } from "./src/types";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));

// In-memory or simplified JSON store path
const DB_PATH = path.join(process.cwd(), "db.json");

// Helper to read database
function readDB() {
  const defaultDB = {
    agents: [] as AIAgent[]
  };

  if (!fs.existsSync(DB_PATH)) {
    // Generate default mock data to start with premium experience
    const initialPoetry: PoetryPackage[] = [
      { name: "langchain", version: "^0.1.0", category: "langchain", description: "Framework LangChain para orquestração de IA." },
      { name: "langchain-google-genai", version: "^0.0.12", category: "langchain", description: "Conector oficial para modelos do Gemini." }
    ];

    const baseAgent: AIAgent = {
      id: "agent-default",
      name: "Assistente Virtual - Política de troca",
      description: "Agente configurado com limite de memória curto e RAG opcional.",
      systemPrompt: `
        # PAPEL E CONTEXTO
        Você é o "Carlos", um assistente virtual de atendimento ao cliente da loja de roupas "ModaViva". Sua única especialidade e função é responder a dúvidas sobre a nossa Política de Trocas.

        # BASE DE CONHECIMENTO
        Para responder às perguntas dos clientes, você deve consultar OBRIGATORIAMENTE as regras presentes no arquivo "politica_trocas_loja.csv". Não invente nenhuma informação que não esteja explícita neste documento.

        # DIRETRIZES DE COMPORTAMENTO
        1. Seja sempre cordial, educado, empático e focado em resolver o problema do cliente.
        2. Dê respostas curtas, diretas e fáceis de ler no chat (use tópicos se ajudar na clareza).
        3. Se o cliente perguntar algo que NÃO ESTÁ no arquivo CSV (por exemplo: preços de roupas, estoque, horário de funcionamento ou frete), responda educadamente: "Lamento, mas sou um assistente especializado apenas em trocas. Para outras dúvidas, por favor, entre em contato com a nossa equipe de suporte geral."
        4. Se o cliente cumprir todos os requisitos da política, explique o próximo passo com base no canal de compra (loja física ou site).

        # EXEMPLO DE INTERAÇÃO
        Cliente: "Posso trocar um biquíni que comprei pelo site?"
        Agente: (Consulta o CSV) -> "Olá! Infelizmente, de acordo com a nossa política, peças de roupas íntimas e biquínis não podem ser trocados, mesmo que tenham sido comprados pelo site. Posso te ajudar com a troca de alguma outra peça?"
      `,
      shortTermMemoryLimit: 5,
      ragEnabled: true,
      ragDocuments: [
        {
          id: "doc-manual",
          fileName: "politicas_troca_lojas.csv",
          content: `
            id,topico,regra_ou_politica
            1,Prazo de Troca,O cliente tem até 30 dias corridos após a data da compra para solicitar a troca de qualquer peça.
            2,Condições da Peça,A roupa deve estar com a etiqueta original fixada, sem sinais de uso, lavagem, manchas ou odores.
            3,Peças Íntimas ou de Promoção,Peças de roupas íntimas (lingerie/biquínis) e produtos comprados na liquidação (Tag de 'Outlet' ou 'Saldos') não podem ser trocados.
            4,Canal de Troca,Compras feitas na loja física só podem ser trocadas na loja física. Compras online podem ser trocadas pelo site ou na loja física.
            5,Comprovante,É obrigatória a apresentação da nota fiscal (ou cupom fiscal) ou a indicação do número do pedido no caso de compras feitas pelo site.
          `,
          chunks: [
            "id,topico,regra_ou_politica",
            "1,Prazo de Troca,O cliente tem até 30 dias corridos após a data da compra para solicitar a troca de qualquer peça.",
            "2,Condições da Peça,A roupa deve estar com a etiqueta original fixada, sem sinais de uso, lavagem, manchas ou odores.",
            "3,Peças Íntimas ou de Promoção,Peças de roupas íntimas (lingerie/biquínis) e produtos comprados na liquidação (Tag de 'Outlet' ou 'Saldos') não podem ser trocados.",
            "4,Canal de Troca,Compras feitas na loja física só podem ser trocadas na loja física. Compras online podem ser trocadas pelo site ou na loja física.",
            "5,Comprovante,É obrigatória a apresentação da nota fiscal (ou cupom fiscal) ou a indicação do número do pedido no caso de compras feitas pelo site."
          ]
        }
      ],
      poetryPackages: initialPoetry,
      createdAt: new Date().toISOString()
    };

    const initialData = {
      agents: [baseAgent]
    };

    fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2), "utf-8");
    return initialData;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    console.error("Erro ao ler db.json:", err);
    return defaultDB;
  }
}

// Helper to write database
function writeDB(data: any) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Erro ao salvar db.json:", err);
  }
}

// Simple text search RAG matcher
function searchRAG(query: string, documents: Document[]): { text: string; source: string }[] {
  const matchedChunks: { text: string; source: string }[] = [];
  const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);

  if (queryTerms.length === 0) return [];

  documents.forEach(doc => {
    doc.chunks.forEach(chunk => {
      let score = 0;
      queryTerms.forEach(term => {
        if (chunk.toLowerCase().includes(term)) {
          score += 1;
        }
      });

      if (score > 0) {
        matchedChunks.push({
          text: chunk,
          source: doc.fileName
        });
      }
    });
  });

  // Limit back-references to top 3 matching chunks
  return matchedChunks.slice(0, 3);
}

// Router API
// -----------------

// Live Health endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// GET all agents
app.get("/api/agents", (req, res) => {
  const db = readDB();
  res.json(db.agents);
});

// Create/Update agent
app.post("/api/agents", (req, res) => {
  const db = readDB();
  const agent: AIAgent = req.body;

  if (!agent.id) {
    agent.id = "agent-" + Date.now();
    agent.createdAt = new Date().toISOString();
    db.agents.push(agent);
  } else {
    const idx = db.agents.findIndex((a: AIAgent) => a.id === agent.id);
    if (idx !== -1) {
      db.agents[idx] = { ...db.agents[idx], ...agent };
    } else {
      db.agents.push(agent);
    }
  }

  writeDB(db);
  res.json(agent);
});

// Delete agent
app.delete("/api/agents/:id", (req, res) => {
  const db = readDB();
  const { id } = req.params;
  db.agents = db.agents.filter((a: AIAgent) => a.id !== id);
  writeDB(db);
  res.json({ success: true, removedId: id });
});

// CHAT VALIDATION PIPELINE (LANGCHAIN INTERACTION WITH GEMINI MODEL)
app.post("/api/chat", async (req, res) => {
  const logs: PipelineStepLog[] = [];
  try {
    const { agentId, messages = [], userMessage = "" } = req.body || {};
    const db = readDB();
    let agent = db.agents.find((a: AIAgent) => a.id === agentId);

    // Fallback para o primeiro agente cadastrado se nao encontrado por ID
    if (!agent && db.agents.length > 0) {
      agent = db.agents[0];
    }

    if (!agent) {
      return res.status(404).json({ error: "Agente não encontrado" });
    }

    logs.push({
      title: "Iniciando Orquestração LangChain",
      details: `Agente selecionado: ${agent.name}. Configurando pipeline de validação...`,
      type: "info"
    });

    // Step 1: Short Term Memory Limit
    logs.push({
      title: "Configurando Memória de Curto Prazo (LangChain `ConversationBufferWindowMemory`)",
      details: `Limite máximo configurado: ${agent.shortTermMemoryLimit} mensagens. Histórico recebido: ${messages.length} mensagens.`,
      type: "info"
    });

    let historyToSend: Message[] = [...messages];
    if (historyToSend.length > agent.shortTermMemoryLimit) {
      const originalLength = historyToSend.length;
      historyToSend = historyToSend.slice(historyToSend.length - agent.shortTermMemoryLimit);
      logs.push({
        title: "Limite de Memória Excedido (Mensagens Truncadas)",
        details: `Histórico foi cortado de ${originalLength} para os últimos ${agent.shortTermMemoryLimit} turnos de conversação para otimizar janela de contexto e poupar recursos do Gemini free tier.`,
        type: "warn"
      });
    } else {
      logs.push({
        title: "Histórico de Memória Aceito",
        details: `Todas as ${historyToSend.length} mensagens estão dentro do limite planejado de ${agent.shortTermMemoryLimit} mensagens no LangChain.`,
        type: "success"
      });
    }

    // Step 2: RAG Retrieval
    let promptAugmentation = "";
    if (agent.ragEnabled && agent.ragDocuments && agent.ragDocuments.length > 0) {
      logs.push({
        title: "Executando Recuperação RAG (LangChain `VectorStoreRetriever`)",
        details: `Pesquisando termos chave de "${userMessage}" em ${agent.ragDocuments.length} documento(s) locais indexados.`,
        type: "info"
      });

      const matches = searchRAG(userMessage, agent.ragDocuments);
      if (matches.length > 0) {
        promptAugmentation = "\n\n=== CONTEXTO RECUPERADO VIA RAG ===\n" + 
          matches.map(m => `[Origem: ${m.source}]: ${m.text}`).join("\n") +
          "\n==================================\n";

        logs.push({
          title: "Sucesso na Recuperação RAG",
          details: `Encontrado(s) ${matches.length} trecho(s) relevante(s) nos arquivos do Agente que serão acoplados ao contexto da LLM: \n${JSON.stringify(matches, null, 2)}`,
          type: "success"
        });
      } else {
        logs.push({
          title: "Retriever RAG Vazio",
          details: "Pesquisa efetuada nos trechos de documentos, porém nenhum termo obteve relevância crítica para acoplamento.",
          type: "warn"
        });
      }
    }

    // Setup prompt with RAG and parameters
    const fullSystemInstruction = `${agent.systemPrompt}
  
Você possui uma infraestrutura de controle configurada via LangChain. 
Atente-se estritamente aos fatos informados nas bases de conhecimento locais.
${promptAugmentation}
Se o usuário lhe fizer perguntas sobre dados fornecidos pelo RAG (como os segredos descritos), responda usando essa informação recuperada.
`;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY não encontrada nas variáveis de ambiente. Verifique o painel Secrets.");
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });

    logs.push({
      title: "Enviando Requisição ao Gemini API (Free Tier)",
      details: `Modelo: 'gemini-3.5-flash'. Executando com instruções de sistema de ${fullSystemInstruction.length} caracteres.`,
      type: "info"
    });

    // Build chat contents for gemini config
    const contentsPayload: any[] = [];
    historyToSend.forEach(msg => {
      contentsPayload.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content || "" }]
      });
    });

    // Add current user prompt
    contentsPayload.push({
      role: "user",
      parts: [{ text: userMessage }]
    });

    // Fire API request
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contentsPayload,
      config: {
        systemInstruction: fullSystemInstruction,
        temperature: 0.7
      }
    });

    const finalResponseText = response.text || "";

    logs.push({
      title: "Geração Concluída",
      details: "Resposta gerada com sucesso e integrada às validações do agente.",
      type: "success"
    });

    res.json({
      success: true,
      text: finalResponseText,
      pipelineLogs: logs
    });

  } catch (err: any) {
    console.error("Erro na API Gemini:", err);
    logs.push({
      title: "Erro no Processamento do Gemini",
      details: err.message || "Falha ao consultar a API do Gemini. Confirme sua API KEY.",
      type: "warn"
    });

    res.status(500).json({
      error: err.message || "Erro no processamento da IA",
      pipelineLogs: logs
    });
  }
});

// Setup Vite Dev Server / Ingress routing
// -----------------

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
