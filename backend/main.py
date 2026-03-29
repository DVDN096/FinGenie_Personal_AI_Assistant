from fastapi import FastAPI
from pydantic import BaseModel
from decimal import Decimal
from db import get_connection
from llm_parser import extract_transaction
from groq import Groq
import os
from datetime import datetime
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# =========================
# MODELS
# =========================

class ExpenseRequest(BaseModel):
    user_id: int
    amount: Decimal
    category: str
    description: str


class IncomeRequest(BaseModel):
    user_id: int
    amount: Decimal


class ChatRequest(BaseModel):
    user_message: str
    session_id: str   # ✅ ADDED


# =========================
# CHAT MEMORY
# =========================

def save_message(session_id, role, message):
    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            INSERT INTO chats (session_id, role, message)
            VALUES (%s, %s, %s)
        """, (session_id, role, message))
        conn.commit()
    finally:
        cursor.close()
        conn.close()


# =========================
# ADD EXPENSE
# =========================

@app.post("/add_expense")
def add_expense(expense: ExpenseRequest):

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
        INSERT INTO expenses (user_id, amount, category, description)
        VALUES (%s, %s, %s, %s)
        """, (
            expense.user_id,
            expense.amount,
            expense.category,
            expense.description
        ))
        conn.commit()

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE user_id=%s", (expense.user_id,))
        total_spent = cursor.fetchone()[0]

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM income WHERE user_id=%s", (expense.user_id,))
        total_income = cursor.fetchone()[0]

        remaining = total_income - total_spent

        warning = None
        if total_income > 0 and total_spent > Decimal("0.8") * total_income:
            warning = "⚠️ You have crossed 80% of your income!"

        cursor.execute("""
            SELECT category, SUM(amount)
            FROM expenses
            WHERE user_id=%s
            GROUP BY category
            ORDER BY SUM(amount) DESC
            LIMIT 1
        """, (expense.user_id,))

        top_category = cursor.fetchone()
        category_warning = None

        if top_category:
            category_warning = f"📊 Highest spending: {top_category[0]}"

        current_day = datetime.now().day
        daily_avg = total_spent / current_day if current_day > 0 else 0
        next_7_days = daily_avg * 7

        trajectory = f"📈 At this pace, you may spend ₹{int(next_7_days)} in next 7 days."

        return {
            "reply": f"✅ Logged ₹{expense.amount} under {expense.category}",
            "total_income": float(total_income),
            "total_expense": float(total_spent),
            "remaining": float(remaining),
            "warning": warning,
            "category_warning": category_warning,
            "trajectory": trajectory
        }

    finally:
        cursor.close()
        conn.close()


# =========================
# ADD INCOME
# =========================

@app.post("/add_income")
def add_income(income: IncomeRequest):

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
        INSERT INTO income (user_id, amount, income_date)
        VALUES (%s, %s, CURRENT_DATE)
        """, (income.user_id, income.amount))

        conn.commit()

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM income WHERE user_id=%s", (income.user_id,))
        total_income = cursor.fetchone()[0]

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE user_id=%s", (income.user_id,))
        total_spent = cursor.fetchone()[0]

        remaining = total_income - total_spent

        return {
            "reply": f"💰 Logged income ₹{income.amount}",
            "total_income": float(total_income),
            "total_expense": float(total_spent),
            "remaining": float(remaining)
        }

    finally:
        cursor.close()
        conn.close()


# =========================
# CHAT (ONLY MEMORY ADDED)
# =========================

@app.post("/chat")
def chat(request: ChatRequest):

    message = request.user_message.lower()
    session_id = request.session_id

    # ✅ SAVE USER MESSAGE
    save_message(session_id, "user", request.user_message)

    # =========================
    # 🔥 HANDLE BALANCE FIRST
    # =========================
    if any(word in message for word in ["balance", "remaining", "left", "money"]):
        result = current_balance(user_id=1)
        save_message(session_id, "assistant", result["reply"])
        return result

    # =========================
    # 📊 CHART DETECTION
    # =========================
    if any(word in message for word in ["show", "see", "display", "give", "visualize"]):

        if any(word in message for word in ["monthly", "trend"]):
            reply = "📊 Showing monthly trends..."
            save_message(session_id, "assistant", reply)
            return {"type": "chart", "chart": "monthly"}

        if any(word in message for word in ["spending", "spend", "expense", "breakdown"]):
            reply = "📊 Showing category breakdown..."
            save_message(session_id, "assistant", reply)
            return {"type": "chart", "chart": "category"}

        if any(word in message for word in ["summary", "report"]):
            reply = "📊 Showing summary..."
            save_message(session_id, "assistant", reply)
            return {"type": "chart", "chart": "summary"}

    # =========================
    # 💰 TRANSACTION PARSING
    # =========================
    try:
        data = extract_transaction(request.user_message)
    except Exception:
        reply = "🤖 I can log income or expenses. Try: 'Spent 500 on food' or 'Salary 30000'"
        save_message(session_id, "assistant", reply)
        return {"reply": reply, "remaining": 0}

    if data.get("type") == "expense":
        result = add_expense(ExpenseRequest(
            user_id=1,
            amount=data.get("amount", 0),
            category=data.get("category") or "other",
            description=data.get("description") or "general"
        ))
        save_message(session_id, "assistant", result["reply"])
        return result

    elif data.get("type") == "income":
        result = add_income(IncomeRequest(
            user_id=1,
            amount=data.get("amount", 0)
        ))
        save_message(session_id, "assistant", result["reply"])
        return result

    reply = "Sorry, I didn't understand that."
    save_message(session_id, "assistant", reply)

    return {"reply": reply, "remaining": 0}


# =========================
# CHAT HISTORY
# =========================

@app.get("/chat_history")
def get_chat_history(session_id: str):

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT role, message
            FROM chats
            WHERE session_id = %s
            ORDER BY created_at
        """, (session_id,))

        data = cursor.fetchall()

        return {
            "messages": [
                {"role": r, "text": m} for r, m in data
            ]
        }

    finally:
        cursor.close()
        conn.close()


# =========================
# CATEGORY SUMMARY (UNCHANGED)
# =========================

@app.get("/category_summary")
def category_summary(user_id: int = 1):

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT category, SUM(amount)
        FROM expenses
        WHERE user_id=%s
        GROUP BY category
    """, (user_id,))

    data = cursor.fetchall()

    return {"data": data}


# =========================
# MONTHLY TRENDS (UNCHANGED)
# =========================

@app.get("/monthly_trends")
def monthly_trends(user_id: int = 1):

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT DATE_TRUNC('month', CURRENT_DATE) as month,
               SUM(amount)
        FROM expenses
        WHERE user_id=%s
        GROUP BY month
        ORDER BY month
    """, (user_id,))

    data = cursor.fetchall()

    return {"data": data}


# =========================
# FINANCIAL ADVICE (UNCHANGED)
# =========================

@app.get("/financial_advice")
def financial_advice(user_id: int = 1):

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE user_id=%s", (user_id,))
    total_spent = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount),0) FROM income WHERE user_id=%s", (user_id,))
    total_income = cursor.fetchone()[0]

    remaining = total_income - total_spent

    spending_ratio = (total_spent / total_income * 100) if total_income > 0 else 0

    cursor.execute("""
        SELECT category, SUM(amount)
        FROM expenses
        WHERE user_id=%s
        GROUP BY category
        ORDER BY SUM(amount) DESC
    """, (user_id,))

    categories = cursor.fetchall()

    category_text = ""
    for cat, amt in categories:
        percent = (amt / total_income * 100) if total_income > 0 else 0
        category_text += f"{cat}: ₹{amt} ({percent:.1f}%)\n"

    advice = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        temperature=0.4,
        max_tokens=400,
        messages=[
            {"role": "system", "content": "You are a financial advisor."},
            {"role": "user", "content": category_text}
        ]
    )

    cursor.close()
    conn.close()

    return {"advice": advice.choices[0].message.content}


# =========================
# CURRENT BALANCE + SUMMARY (UNCHANGED)
# =========================

@app.get("/current_balance")
def current_balance(user_id: int = 1):

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM income WHERE user_id=%s", (user_id,))
        total_income = cursor.fetchone()[0]

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE user_id=%s", (user_id,))
        total_spent = cursor.fetchone()[0]

        remaining = total_income - total_spent

        return {
            "reply": f"💰 Your current balance is ₹{remaining}",
            "total_income": float(total_income),
            "total_expense": float(total_spent),
            "remaining": float(remaining)
        }

    finally:
        cursor.close()
        conn.close()


@app.get("/summary")
def get_summary(user_id: int = 1):

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM income WHERE user_id=%s", (user_id,))
        total_income = cursor.fetchone()[0]

        cursor.execute("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE user_id=%s", (user_id,))
        total_expense = cursor.fetchone()[0]

        remaining = total_income - total_expense

        return {
            "total_income": float(total_income),
            "total_expense": float(total_expense),
            "remaining": float(remaining)
        }

    finally:
        cursor.close()
        conn.close()

@app.get("/all_sessions")
def get_sessions():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT DISTINCT session_id
        FROM chats
        ORDER BY session_id
    """)

    sessions = cursor.fetchall()

    return {
        "sessions": [s[0] for s in sessions]
    }