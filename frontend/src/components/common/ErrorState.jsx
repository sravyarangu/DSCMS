import { AlertCircle } from 'lucide-react';

export default function ErrorState({ title = 'Unable to load information', message, onRetry }) {
  return (
    <section className="state-panel state-panel--error" role="alert">
      <AlertCircle size={20} aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
      </div>
      {onRetry && <button className="button button--outline" type="button" onClick={onRetry}>Retry</button>}
    </section>
  );
}
