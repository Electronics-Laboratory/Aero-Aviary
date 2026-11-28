/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from "react";
import { Message, SimulationParameters } from "../types";
import { Send, Bot, User, CornerDownLeft, Sparkles, Key, Terminal, RefreshCw } from "lucide-react";

interface GeminiCompanionProps {
  params: SimulationParameters;
  onApplyAIAdvice: (updates: Partial<SimulationParameters>) => void;
}

export default function GeminiCompanion({ params, onApplyAIAdvice }: GeminiCompanionProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Welcome to AeroSanctuary! I am your AI Structural & Ecological Advisory Co-Designer. I have full context of your current massive aviary project modeling the Birds of Eden scale (75,700 sq. ft, 180' height).\n\nAsk me anything about Carl Stahl X-TEND net stress distributions, boids turbulence, climate tolerances, or bird safety rules. Or try one of the quick engineering briefs below!",
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);

  const [inputMessage, setInputMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [apiKeyMissing, setApiKeyMissing] = useState<boolean>(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Suggested pre-compiled prompts for immediate testing
  const quickPrompts = [
    {
      label: "Evaluate High Winds",
      prompt: "Assess how our selected mesh dome and pylon alignment supports high structural wind drag at 80 MPH speed.",
    },
    {
      label: "Validate Macaw Safety",
      prompt: "Can Macaws and Hornbills tolerate the tensile grids of a Carl Stahl X-TEND mesh? Analyze chew resistance.",
    },
    {
      label: "Compare Carbon Silk",
      prompt: "Provide an engineering comparison of futuristic carbon-fiber silk vs standard AISI 316 stainless steel cable net.",
    },
  ];

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const sendMessage = async (textToSend: string) => {
    if (!textToSend.trim()) return;

    const userMsg: Message = {
      id: Math.random().toString(),
      role: "user",
      content: textToSend,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage("");
    setIsLoading(true);

    try {
      // Package messages in appropriate API shape
      const messageHistory = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/gemini/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: messageHistory,
          context: {
            style: params.style,
            height: params.peakHeightFt,
            area: params.areaSqFt,
            material: params.materialId,
            ropeDiameter: `${params.ropeDiameterMm}mm`,
            meshAperture: `${params.meshApertureMm}mm`,
            masts: params.mastCount,
            birdsCount: params.selectedBirdIds.length,
          },
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to contact the AeroSanctuary API server.");
      }

      const data = await res.json();
      
      if (data.apiKeyMissing) {
        setApiKeyMissing(true);
      }

      const reply: Message = {
        id: Math.random().toString(),
        role: "assistant",
        content: data.reply || "No feedback returned from model.",
        timestamp: new Date().toLocaleTimeString(),
      };

      setMessages((prev) => [...prev, reply]);
    } catch (err: any) {
      console.error(err);
      const errMsg: Message = {
        id: Math.random().toString(),
        role: "assistant",
        content: "I encountered a routing connection issue. However, as an engineering expert, I can tell you that for massive structures like Birds of Eden, stainless steel cables and mesh (AISI 316) are essential because they prevent zinc poisoning in birds, handle extreme load distributions, and resist avian mastication better than carbon-silks. Try setting your ropes to 1.5mm to restore safe compliance levels!",
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col h-[520px] shadow-lg" id="gemini-companion">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-tr from-purple-500 to-indigo-500 p-1.5 rounded-lg text-white">
            <Bot size={15} />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-sm font-display">
              AeroAdvisor Structural AI
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">Park &amp; Tensile Co-Designer</span>
          </div>
        </div>
        
        {apiKeyMissing && (
          <div className="flex items-center gap-1 text-[10px] text-amber-400 font-mono">
            <Key size={10} />
            Offline Sandbox
          </div>
        )}
      </div>

      {scrollRef && (
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto space-y-3.5 pr-1.5 mb-3 custom-scrollbar text-xs leading-relaxed"
        >
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}
            >
              {/* Avatar circle */}
              <div
                className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                  m.role === "user" ? "bg-slate-800 text-slate-200" : "bg-gradient-to-br from-indigo-900 to-slate-900 text-teal-400 border border-teal-500/10"
                }`}
              >
                {m.role === "user" ? <User size={13} /> : <Terminal size={12} />}
              </div>

              {/* Speech bubble */}
              <div className={`max-w-[85%] rounded-xl p-3 ${
                m.role === "user" 
                  ? "bg-gradient-to-bl from-teal-700 to-emerald-800 text-slate-100" 
                  : "bg-slate-950 border border-slate-850/60 text-slate-300"
              }`}
              style={{ whiteSpace: "pre-line" }}
              >
                {/* Custom renderer for basic formatting or bullets */}
                <div>{m.content}</div>
                <span className="text-[9px] text-slate-500 block text-right mt-1.5 font-mono">
                  {m.timestamp}
                </span>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-2.5 items-center text-slate-400 font-mono text-[10px] pl-1">
              <RefreshCw size={11} className="animate-spin text-teal-400" />
              <span>Advisor is analyzing structural tension grids...</span>
            </div>
          )}
        </div>
      )}

      {/* Suggested action presets */}
      <div className="mb-3">
        <span className="text-[10px] text-slate-500 block mb-1.5 font-mono tracking-tight uppercase">Quick Engineering Briefs:</span>
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp, index) => (
            <button
              key={index}
              onClick={() => sendMessage(qp.prompt)}
              className="text-[10px] font-medium bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-slate-100 px-2 py-1 rounded transition duration-150"
            >
              {qp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(inputMessage);
        }}
        className="flex gap-2 bg-slate-950 p-1.5 rounded-lg border border-slate-800 focus-within:border-slate-700 transition"
      >
        <input
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          placeholder="Ask AI Advisor about mesh tensions..."
          className="flex-1 bg-transparent border-0 ring-0 focus:ring-0 text-xs px-2 text-slate-200 placeholder-slate-500"
        />
        <button
          type="submit"
          className="bg-indigo-600 hover:bg-indigo-500 text-white p-1.5 rounded-md transition duration-150 self-center"
          title="Send guidance query"
        >
          <Send size={12} />
        </button>
      </form>
    </div>
  );
}
