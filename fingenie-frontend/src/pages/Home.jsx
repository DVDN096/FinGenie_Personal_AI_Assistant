import { useEffect, useState } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import ChatBox from "../components/ChatBox";
import Analytics from "../components/Analytics";

export default function Home() {
  const [summary, setSummary] = useState({
    total_income: 0,
    total_expense: 0,
    remaining: 0,
  });

  const [messages, setMessages] = useState([]);
  const [chartType, setChartType] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  const fetchSummary = async () => {
    try {
      const res = await axios.get("http://127.0.0.1:8000/summary");
      setSummary(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const clearChat = () => {
    const newId = crypto.randomUUID();
    localStorage.setItem("session_id", newId);
    setSessionId(newId);
    setMessages([]); // ✅ instant clear
  };

  const getAdvice = async () => {
    const response = await axios.get(
      "http://127.0.0.1:8000/financial_advice"
    );

    setMessages((prev) => [
      ...prev,
      { role: "assistant", text: response.data.advice }
    ]);
  };

  // ✅ INIT SESSION
  useEffect(() => {
    let id = localStorage.getItem("session_id");

    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("session_id", id);
    }

    setSessionId(id);
    fetchSummary();
  }, []);

  // ✅ FIX: CLEAR CHAT WHEN SESSION CHANGES
  useEffect(() => {
    if (!sessionId) return;
    setMessages([]);
  }, [sessionId]);

  return (
    <div className="flex h-screen bg-gray-950 text-white">

      <Sidebar
        clearChat={clearChat}
        getAdvice={getAdvice}
        setSessionId={setSessionId}
      />

      <div className="flex-1 p-6 space-y-6 overflow-y-auto">

        <Analytics summary={summary} chartType={chartType} />

        <ChatBox
          messages={messages}
          setMessages={setMessages}
          refreshSummary={fetchSummary}
          setChartType={setChartType}
          sessionId={sessionId}
        />

      </div>
    </div>
  );
}