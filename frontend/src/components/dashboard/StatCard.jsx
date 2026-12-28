export default function StatCard({ label, value, note, icon: Icon }) {
  return (
    <article className="stat-card">
      <div className="stat-card__top">
        <span>{label}</span>
        {Icon && <span className="stat-card__icon"><Icon size={19} aria-hidden="true" /></span>}
      </div>
      <strong className="stat-card__value">{value}</strong>
      {note && <span className="stat-card__note">{note}</span>}
    </article>
  );
}
