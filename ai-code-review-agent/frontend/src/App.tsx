import { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { CredentialsForm } from './components/CredentialsForm';
import { ReviewForm } from './components/ReviewForm';
import { ReviewResults } from './components/ReviewResults';
import { useAuthStore } from './store/authStore';
import type { ReviewResponse } from './types';

function App() {
  const { isAuthenticated, hasCredentials } = useAuthStore();
  const [showResults, setShowResults] = useState(false);
  const [reviewResult, setReviewResult] = useState<ReviewResponse | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (hasCredentials()) {
      setInitialized(true);
    }
  }, [hasCredentials]);

  const handleReviewComplete = (result: ReviewResponse) => {
    setReviewResult(result);
    setShowResults(true);
  };

  const handleCloseResults = () => {
    setShowResults(false);
    setReviewResult(null);
  };

  if (!initialized) {
    return (
      <Layout>
        <CredentialsForm onSuccess={() => {}} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-8">
        {!isAuthenticated ? (
          <CredentialsForm onSuccess={() => window.location.reload()} />
        ) : (
          <>
            <ReviewForm onReviewComplete={handleReviewComplete} />
            {showResults && reviewResult && (
              <ReviewResults result={reviewResult} onClose={handleCloseResults} />
            )}
          </>
        )}
      </div>
    </Layout>
  );
}

export default App;