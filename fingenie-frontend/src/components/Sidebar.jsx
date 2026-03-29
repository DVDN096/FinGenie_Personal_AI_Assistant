import { useEffect, useState } from "react";
import axios from "axios";

export default function Sidebar({ clearChat, getAdvice, setSessionId }) {
  const [sessions, setSessions] = useState([]);

  const loadSessions = () => {
    axios
      .get("http://127.0.0.1:8000/all_sessions")
      .then((res) => setSessions(res.data.sessions))
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const newChat = () => {
    const newId = crypto.randomUUID();
    localStorage.setItem("session_id", newId);
    setSessionId(newId);
    loadSessions(); // ✅ refresh sidebar instantly
  };

  return (
    <div className="w-64 bg-gray-900 p-4 space-y-4">

      <h2 className="text-2xl font-bold text-blue-400">
        FinGenie Pro
      </h2>

      <button
        onClick={getAdvice}
        className="w-full bg-green-600 p-2 rounded hover:bg-green-700"
      >
        AI Advice
      </button>

      <button
        onClick={clearChat}
        className="w-full bg-red-600 p-2 rounded hover:bg-red-700"
      >
        Clear Chat
      </button>

      <button
        onClick={newChat}
        className="w-full bg-green-500 p-2 rounded hover:bg-green-600"
      >
        + New Chat
      </button>

      <div className="space-y-2">
        {sessions.map((id, i) => (
          <div
            key={id}
            onClick={() => {
              localStorage.setItem("session_id", id);
              setSessionId(id);
            }}
            className="p-2 bg-gray-800 rounded cursor-pointer hover:bg-gray-700"
          >
            Chat {i + 1}
          </div>
        ))}
      </div>

    </div>
  );
}