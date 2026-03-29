import { useState, useEffect } from "react";
import axios from "axios";

export default function ChatBox({
  messages,
  setMessages,
  refreshSummary,
  setChartType,
  sessionId
}) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // ✅ LOAD CHAT WHEN SESSION CHANGES
  useEffect(() => {
    if (!sessionId) return;

    axios
      .get(`http://127.0.0.1:8000/chat_history?session_id=${sessionId}`)
      .then((res) => {
        setMessages(
          res.data.messages.map((msg) => ({
            role: msg.role,
            text: msg.text || msg.message
          }))
        );
      })
      .catch((err) => console.error(err));
  }, [sessionId]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMessage = { role: "user", text: input };
    setMessages(prev => [...prev, userMessage]);

    setLoading(true);

    try {
      const response = await axios.post(
        "http://127.0.0.1:8000/chat",
        {
          user_message: input,
          session_id: sessionId
        }
      );

      const data = response.data;

      if (data.type === "chart") {
        setChartType(data.chart);

        setMessages(prev => [
          ...prev,
          {
            role: "assistant",
            text: `📊 Showing ${data.chart} chart...`
          }
        ]);

        setLoading(false);
        setInput("");
        return;
      }

      const botMessage = {
        role: "assistant",
        text: data.reply
      };

      setMessages(prev => [...prev, botMessage]);

      await refreshSummary();

    } catch (error) {
      console.error("Chat error:", error);

      setMessages(prev => [
        ...prev,
        { role: "assistant", text: "⚠️ Something went wrong." }
      ]);
    }

    setLoading(false);
    setInput("");
  };

  return (
    <div className="bg-gray-900 p-6 rounded-xl">
      <h2 className="text-lg mb-4">AI Financial Assistant</h2>

      <div className="h-64 overflow-y-auto mb-4 space-y-2">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`p-3 rounded-lg ${
              msg.role === "user"
                ? "bg-blue-600 text-right"
                : "bg-gray-800"
            }`}
          >
            {msg.role === "assistant" ? (
              <div className="space-y-2">
                {msg.text.split("\n").map((line, index) => {
                  const cleaned = line.trim();

                  if (cleaned.startsWith("*")) {
                    return (
                      <div key={index} className="flex items-start">
                        <span className="mr-2">•</span>
                        <span>{cleaned.replace("*", "").trim()}</span>
                      </div>
                    );
                  }

                  return cleaned ? (
                    <div key={index}>{cleaned}</div>
                  ) : null;
                })}
              </div>
            ) : (
              msg.text
            )}
          </div>
        ))}

        {loading && (
          <div className="p-3 rounded-lg bg-gray-800 animate-pulse">
            Typing...
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <input
          className="flex-1 p-2 rounded bg-gray-800"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter expense or income..."
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
        />
        <button
          onClick={sendMessage}
          className="bg-blue-600 px-4 rounded hover:bg-blue-700 transition"
        >
          Send
        </button>
      </div>
    </div>
  );
}