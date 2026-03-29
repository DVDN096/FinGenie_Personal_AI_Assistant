export default function BalanceCard({ title, amount, color }) {
  return (
    <div className={`p-6 rounded-xl ${color}`}>
      <h3 className="text-sm opacity-70">{title}</h3>
      <p className="text-2xl font-bold mt-2">₹{amount}</p>
    </div>
  );
}