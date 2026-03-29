import {
  PieChart,
  Pie,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
} from "recharts";
import { useEffect, useState } from "react";
import axios from "axios";

export default function Analytics({ summary, chartType }) {
  const [categoryData, setCategoryData] = useState([]);
  const [monthlyData, setMonthlyData] = useState([]);

  const COLORS = ["#4F46E5", "#22C55E", "#F59E0B", "#EF4444", "#06B6D4"];

  // ✅ RESET STATE WHEN CHART CHANGES
  useEffect(() => {
    setCategoryData([]);
    setMonthlyData([]);
  }, [chartType]);

  // ✅ FETCH DATA
  useEffect(() => {
    if (chartType === "category") {
      axios
        .get("http://127.0.0.1:8000/category_summary")
        .then((res) => {
          const formatted = res.data.data.map(([name, value]) => ({
            name,
            value,
          }));
          setCategoryData(formatted);
        })
        .catch((err) => console.error(err));
    }

    if (chartType === "monthly") {
      axios
        .get("http://127.0.0.1:8000/monthly_trends")
        .then((res) => {
          const formatted = res.data.data.map(([month, amount]) => ({
            month: new Date(month).toLocaleDateString("en-IN", {
              month: "short",
            }),
            amount,
          }));
          setMonthlyData(formatted);
        })
        .catch((err) => console.error(err));
    }
  }, [chartType]);

  // 🔥 CALCULATE USAGE %
  const usagePercent =
    summary.total_income > 0
      ? Math.min(
          (summary.total_expense / summary.total_income) * 100,
          100
        )
      : 0;

  return (
    <div className="bg-gray-900 p-6 rounded-xl">
      <h2 className="text-lg mb-4">Analytics</h2>

      {/* 🔥 ALWAYS VISIBLE: SALARY USAGE BAR */}
      <div className="mb-6">
        <h3 className="text-md mb-2">Salary Usage</h3>

        {summary.total_income > 0 ? (
          <>
            <div className="w-full bg-gray-700 rounded-full h-6">
              <div
                className={`h-6 rounded-full transition-all duration-500 ${
                  usagePercent > 80
                    ? "bg-red-500"
                    : usagePercent > 50
                    ? "bg-yellow-400"
                    : "bg-green-500"
                }`}
                style={{ width: `${usagePercent}%` }}
              ></div>
            </div>

            <div className="mt-2 text-sm text-gray-400">
              {Math.round(usagePercent)}% of your income used
            </div>
          </>
        ) : (
          <div className="text-gray-400">Add income to see usage</div>
        )}
      </div>

      {/* 📊 SUMMARY */}
      {chartType === "summary" && (
        <div className="space-y-2 mb-6">
          <div>💰 Income: ₹{summary.total_income}</div>
          <div>💸 Expense: ₹{summary.total_expense}</div>
          <div>🪙 Remaining: ₹{summary.remaining}</div>
        </div>
      )}

      {/* 🥧 CATEGORY PIE + INSIGHTS */}
      {chartType === "category" && categoryData.length > 0 && (
        <>
          <PieChart width={300} height={300}>
            <Pie
              data={categoryData}
              dataKey="value"
              nameKey="name"
              outerRadius={100}
            >
              {categoryData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>

          {/* 🔥 PERCENTAGE BREAKDOWN */}
          <div className="mt-4 text-sm space-y-1">
            {(() => {
              const total = categoryData.reduce(
                (sum, d) => sum + d.value,
                0
              );

              return categoryData.map((item, index) => {
                const percent = ((item.value / total) * 100).toFixed(1);

                return (
                  <div key={index} className="flex justify-between">
                    <span>{item.name}</span>
                    <span>{percent}%</span>
                  </div>
                );
              });
            })()}
          </div>

          {/* 🔥 HIGHEST SPENDING CATEGORY */}
          <div className="mt-3 text-gray-400 text-sm">
            {(() => {
              const max = categoryData.reduce((prev, curr) =>
                curr.value > prev.value ? curr : prev
              );

              return `Highest spending: ${max.name}`;
            })()}
          </div>
        </>
      )}

      {/* ⏳ LOADING STATE */}
      {chartType === "category" && categoryData.length === 0 && (
        <div className="text-gray-400">Loading category chart...</div>
      )}

      {/* 📈 MONTHLY LINE */}
      {chartType === "monthly" && monthlyData.length > 0 && (
        <LineChart width={400} height={300} data={monthlyData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis />
          <Tooltip />
          <Line
            type="monotone"
            dataKey="amount"
            stroke="#4F46E5"
            strokeWidth={3}
          />
        </LineChart>
      )}
    </div>
  );
}