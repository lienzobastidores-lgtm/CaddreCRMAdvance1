
import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, Loader2, Trash2 } from 'lucide-react';
import { sendMessageToAssistant } from '../services/geminiService';

interface AssistantProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

const CHAT_HISTORY_KEY = 'lienzo_chat_history';

const Assistant: React.FC<AssistantProps> = ({ isOpen, onClose }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load History on Mount
  useEffect(() => {
    const saved = localStorage.getItem(CHAT_HISTORY_KEY);
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch (e) {
        console.error("Error parsing chat history", e);
        setDefaultMessage();
      }
    } else {
      setDefaultMessage();
    }
  }, []);

  const setDefaultMessage = () => {
    setMessages([
      { id: 1, role: 'assistant', text: 'Hola, soy tu estratega de ventas. ¿Necesitas ayuda para cerrar una cotización o responderle a un cliente difícil? Recuerdo nuestras conversaciones anteriores.' }
    ]);
  };

  // Save History whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages));
    }
    scrollToBottom();
  }, [messages, isOpen]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg = input;
    setInput('');
    const newMsg: Message = { id: Date.now(), role: 'user', text: userMsg };
    
    // Optimistic update
    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    setIsLoading(true);

    // Pass the last few messages as context if needed, but currently GeminiService handles RAG with current DB data
    // We pass the user message. The service injects the System Prompt + DB Context.
    // Ideally, for "conversation memory", we should pass the history to the API.
    // For now, we rely on the prompt context and persistent UI. 
    
    // To make it truly "conversational" with history in the API call, 
    // we would need to adjust geminiService to accept history. 
    // For this implementation, we persist the UI and send the latest query with full DB context.
    
    const responseText = await sendMessageToAssistant(userMsg, messages); // Passing history
    
    setMessages(prev => [...prev, { id: Date.now() + 1, role: 'assistant', text: responseText }]);
    setIsLoading(false);
  };

  const handleClearHistory = () => {
    if (confirm("¿Borrar historial de chat?")) {
      localStorage.removeItem(CHAT_HISTORY_KEY);
      setDefaultMessage();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSend();
  };

  // Styles
  const inputClass = "flex-1 p-2 bg-white text-black border border-black rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-medium placeholder-gray-500";

  return (
    <div 
      className={`fixed top-0 right-0 h-full w-full md:w-96 bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out border-l border-gray-200 flex flex-col ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      {/* Header */}
      <div className="p-4 bg-slate-900 text-white flex justify-between items-center shadow-md">
        <div className="flex items-center space-x-2">
          <Bot size={20} className="text-blue-400" />
          <h3 className="font-bold">Asistente IA (Memoria)</h3>
        </div>
        <div className="flex items-center space-x-2">
            <button onClick={handleClearHistory} className="hover:text-red-400 transition-colors" title="Borrar Memoria">
                <Trash2 size={18} />
            </button>
            <button onClick={onClose} className="hover:text-gray-300 transition-colors">
                <X size={20} />
            </button>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div 
              className={`max-w-[85%] rounded-lg p-3 text-sm shadow-sm whitespace-pre-wrap ${
                msg.role === 'user' 
                  ? 'bg-blue-600 text-white rounded-br-none' 
                  : 'bg-white text-gray-800 border border-gray-200 rounded-bl-none'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white p-3 rounded-lg rounded-bl-none border border-gray-200 shadow-sm">
              <Loader2 size={16} className="animate-spin text-blue-600" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 bg-white border-t border-gray-200">
        <div className="flex items-center space-x-2">
          <input
            type="text"
            className={inputClass}
            placeholder="Escribe tu consulta..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
          />
          <button 
            onClick={handleSend}
            disabled={isLoading}
            className="p-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Assistant;
