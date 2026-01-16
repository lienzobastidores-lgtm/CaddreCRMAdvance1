
import { GoogleGenAI } from "@google/genai";
import { db } from "./db";

let aiClient: GoogleGenAI | null = null;

// Initialize client securely (assuming key is present in environment, 
// in a real app this would be guarded)
if (process.env.API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.API_KEY });
}

export const sendMessageToAssistant = async (
  userMessage: string,
  history: { role: string; text: string }[] = []
): Promise<string> => {
  if (!aiClient) {
    return "Error: API Key no configurada. El asistente no puede responder.";
  }

  // Fetch current context from DB
  const clients = db.getClients();
  const quotes = db.getQuotes();
  const stats = db.getDashboardStats();

  // Summarize context to avoid token limits but provide value
  const contextData = JSON.stringify({
    totalSales: stats.totalSales,
    pendingQuotes: stats.pendingQuotes,
    clientsCount: clients.length,
    bestSeller: stats.bestSeller,
    recentQuotes: quotes.slice(0, 5).map(q => ({ id: q.id, total: q.total, status: q.estado })),
    monthlyPerformance: stats.monthlyStats.slice(0, 3) // Last 3 months
  });

  // Construct previous conversation context (Last 5 exchanges to keep it relevant)
  const recentHistory = history.slice(-6).map(msg => `${msg.role === 'user' ? 'Usuario' : 'Tú'}: ${msg.text}`).join('\n');

  const systemPrompt = `
    Eres el asistente virtual experto y ESTRATEGA DE VENTAS de 'Lienzo Bastidores'.
    Tu objetivo no es solo dar datos, sino AYUDAR AL USUARIO A CERRAR VENTAS con el cliente final.
    TIENES MEMORIA DE LA CONVERSACIÓN PREVIA. Úsala para dar seguimiento a temas anteriores.
    
    INFORMACIÓN DEL NEGOCIO (Tus argumentos de venta):
    - Línea Classic (Estándar): Premium para iniciantes. Lienzo 360g, 3 capas imprimación, moldura 25x45mm (no se deforma). Argumento: "La mejor relación precio-calidad para empezar".
    - Línea Profesional (PRO): Para exigentes. Lienzo 480g, 4 capas imprimación, estructura reforzada. Argumento: "Soporta carga matérica pesada y técnicas complejas, calidad museo".
    - Tiempos: La producción demora aprox 15 días hábiles. Argumento de Cierre por Urgencia: "Si confirmamos hoy, entramos en la cola de producción de esta semana".
    - Pagos: Se produce solo con el pago total.
    
    ESTADO ACTUAL DEL NEGOCIO (Contexto en tiempo real):
    ${contextData}

    HISTORIAL DE CONVERSACIÓN RECIENTE:
    ${recentHistory}

    ESTRATEGIAS DE CIERRE QUE DEBES USAR:
    1. **Venta Consultiva:** Si el usuario pregunta qué ofrecer, sugiere preguntar al cliente final: "¿Qué técnica usas?" o "¿De qué tamaño es la obra?".
    2. **Cierre por Escasez/Tiempo:** Recuerda siempre mencionar los 15 días de demora para incentivar el pago inmediato.
    3. **Manejo de Objeciones:** Si el usuario dice "el cliente dice que es caro", dame un script para responderle justificando la calidad (480g vs tela común).
    
    INSTRUCCIONES:
    1. Responde breve y al grano.
    2. Si el usuario te pide ayuda con un cliente, DALE UN GUIÓN (SCRIPT) de lo que debe decirle o escribirle por WhatsApp.
    3. Si te preguntan algo del historial anterior, respóndelo.
  `;

  try {
    const response = await aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        { role: 'user', parts: [{ text: systemPrompt + "\n\nUsuario: " + userMessage }] }
      ]
    });

    return response.text || "No pude generar una respuesta.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Hubo un error al conectar con el asistente.";
  }
};
