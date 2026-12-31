import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import EmptyState from '../common/EmptyState.jsx';
import { formatNumber } from '../../utils/formatters.js';

const COLORS = ['#194f73', '#287297', '#438aa9', '#68a1b8', '#8db9c9', '#466986', '#b0cbd5'];

export default function InventoryPieChart({ entries = [], title, hint, centerValue }) {
  const chartEntries = entries.filter((entry) => entry.itemCount > 0);
  return (
    <section className="panel chart-panel">
      <div className="panel__heading">
        <div><h2>{title}</h2>{hint && <p>{hint}</p>}</div>
      </div>
      {chartEntries.length === 0 ? (
        <EmptyState title="No inventory data yet" message="Distribution will appear when inventory records are added." />
      ) : (
        <div className="chart-layout">
          <div className="chart-wrap" role="img" aria-label={`${title} pie chart`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartEntries} dataKey="itemCount" nameKey="name" innerRadius={62} outerRadius={96} paddingAngle={2}>
                  {chartEntries.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [formatNumber(value), name]} />
              </PieChart>
            </ResponsiveContainer>
            {centerValue !== undefined && <div className="chart-center"><strong>{formatNumber(centerValue)}</strong><span>Total items</span></div>}
          </div>
          <ul className="chart-legend">
            {chartEntries.map((entry, index) => (
              <li key={entry.name}>
                <span className="legend-dot" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                <span className="legend-name">{entry.name}</span>
                <strong>{formatNumber(entry.itemCount)}</strong>
                <small>{entry.percentage}%</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
