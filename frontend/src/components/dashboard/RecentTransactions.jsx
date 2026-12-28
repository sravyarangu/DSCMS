import EmptyState from '../common/EmptyState.jsx';
import { formatDate, formatNumber } from '../../utils/formatters.js';

export default function RecentTransactions({ transactions }) {
  return (
    <section className="panel">
      <div className="panel__heading">
        <div><h2>Recent activity</h2><p>Latest stock movements recorded in the system</p></div>
      </div>
      {!transactions.length ? (
        <EmptyState title="No recent transactions" message="Recorded receipts, issues and transfers will appear here." />
      ) : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Transaction ID</th><th>Type</th><th>Item</th><th>Quantity</th><th>Section / System</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>{transactions.map((transaction) => (
              <tr key={transaction.id}>
                <td className="table-id">{transaction.id}</td>
                <td>{transaction.transactionType.replaceAll('_', ' ')}</td>
                <td>{transaction.itemName}</td>
                <td>{formatNumber(transaction.quantity)}</td>
                <td>{[transaction.section, transaction.system].filter(Boolean).join(' / ') || '—'}</td>
                <td>{formatDate(transaction.createdAt)}</td>
                <td><span className={`status-pill status-pill--${transaction.status}`}>{transaction.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
