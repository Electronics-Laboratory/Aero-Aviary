import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini client lazily to avoid crashes if GEMINI_API_KEY is not immediately present.
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is not defined in the environment secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// AI Companion advice endpoint
app.post("/api/gemini/chat", async (req, res) => {
  try {
    const { messages, context } = req.body;

    if (!messages || !Array.isArray(messages)) {
      res.status(400).json({ error: "Invalid 'messages' format. Must be an array." });
      return;
    }

    // Attempt to prepare Gemini client
    let client: GoogleGenAI;
    try {
      client = getGeminiClient();
    } catch (err: any) {
      // Return a friendly educational message when API key is missing, so the app doesn't break.
      console.warn("Gemini client initialization failed:", err.message);
      res.json({
        reply: "Hello! I am your AeroSanctuary Advisory AI. I noticed that `GEMINI_API_KEY` is not currently set in your environment. You can add it anytime via **Settings > Secrets** in AI Studio! \n\nIn the meantime, I can tell you that a single-span mesh aviary of 75,700 sq ft like Birds of Eden relies on high-tensile steel cabling, wooden suspension masts, and woven stainless steel rings to support its structure and protect its massive bird sanctuary population under wind and weather loads. Let me know what you'd like to simulate!",
        apiKeyMissing: true
      });
      return;
    }

    // We can use gemini-3.5-flash for general technical support.
    // Let's summarize current engineering parameters for the model to ground the answers.
    const systemPrompt = `You are the chief structural engineer and ecological designer of AeroSanctuary, a virtual replica and design sandbox modeled on the Birds of Eden sanctuary (South Africa) and futuristic aviary models like Carl Stahl's zoo structures.
The user is simulating a massive aviary.
The current dome design parameters configured in the user's dashboard are:
- Architecture Style: ${context?.style || "Single-Span Mesh Dome suspending forest"}
- Peak Height: ${context?.height || 180} feet
- Area: ${context?.area || 75700} sq. ft.
- Main mesh product: ${context?.material || "Carl Stahl X-TEND Stainless Steel Net"}
- Rope Diameter: ${context?.ropeDiameter || "1.5mm"}
- Mesh Aperture (width): ${context?.meshAperture || "40mm"}
- Mast quantity: ${context?.masts || 10} heavy-strength structural masts
- Environment: ${context?.environment || "Indigenous Forest Canopy"}
- Simulated Bird Population: ${context?.birdsCount || 220} birds across various canopy-dwellers.

Provide accurate, inspiring, and engineering-sound answers about structural loads, cable tension grids, Carl Stahl's cable net technologies (X-TEND system), material specs (like high-tensile stainless steel mesh vs carbon-fiber silk), microclimates, safe heights, and avian behaviors. Be concise, expert, and constructive. Use markdown for styling and tables where appropriate.`;

    // Format previous messages for Gemini generateContent to provide complete chat context
    const chatHistoryText = messages
      .map((msg: any) => `${msg.role === "user" ? "User" : "Advisor"}: ${msg.content}`)
      .join("\n\n") + "\n\nAdvisor:";

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: chatHistoryText,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.7,
      },
    });

    res.json({
      reply: response.text || "No response received.",
      apiKeyMissing: false
    });

  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({
      error: "An error occurred while connecting to the Gemini API.",
      details: error.message
    });
  }
});

// Configure Vite or Static server
async function start() {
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
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
});
