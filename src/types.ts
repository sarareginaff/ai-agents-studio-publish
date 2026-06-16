export interface Document {
  id: string;
  fileName: string;
  content: string;
  chunks: string[];
}

export interface PoetryPackage {
  name: string;
  version: string;
  category: 'core' | 'langchain' | 'custom';
  description: string;
}

export interface AIAgent {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  shortTermMemoryLimit: number; // 0 to 10
  ragEnabled: boolean;
  ragDocuments: Document[];
  poetryPackages: PoetryPackage[];
  createdAt: string;
}

export interface PipelineStepLog {
  title: string;
  details: string;
  type: 'info' | 'success' | 'warn';
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  pipelineLogs?: PipelineStepLog[];
}

export interface ChatSession {
  agentId: string;
  messages: Message[];
}
