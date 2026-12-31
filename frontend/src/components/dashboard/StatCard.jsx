export default function StatCard({ label, value, note, icon: Icon, tone = 'blue' }) {
  return (
    <article className={`stat-card stat-card--${tone}`}>
      <div className="stat-card__top">
        <span>{label}</span>
        {Icon && <span className="stat-card__icon"><Icon size={19} aria-hidden="true" /></span>}
      </div>
      <strong className="stat-card__value">{value}</strong>
      {note && <span className="stat-card__note">{note}</span>}
    </article>
  );
}
