import { useState } from 'react';

export function PrReviewForm({ onReview }: { onReview: (pr: string) => void }) {
  const [prNumber, setPrNumber] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prNumber.trim()) return;
    setLoading(true);
    onReview(prNumber);
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="pr-form">
      <h2>Review a Pull Request</h2>
      <label>
        PR Number
        <input
          type="number"
          value={prNumber}
          onChange={(e) => setPrNumber(e.target.value)}
          placeholder="e.g., 42"
          required
        />
      </label>
      <button type="submit" disabled={loading}>
        {loading ? 'Reviewing...' : 'Review PR'}
      </button>
    </form>
  );
}