export default function Loading({ label = 'Loading…', fullPage = false }) {
  return (
    <div className={`loading ${fullPage ? 'loading--page' : ''}`} role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
