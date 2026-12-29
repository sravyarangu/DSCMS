import { useState } from 'react';
import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';
import Loading from './Loading.jsx';
import { itemService } from '../../services/itemService.js';

export default function ItemHelpLookup({ onSelect, selectedId = '' }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSearch(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await itemService.search(query.trim());
      setItems(result.items);
      setHasMore(result.hasMore);
      setSearched(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Item records could not be searched.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel item-help">
      <div className="panel__heading"><div><h2>Item Help Details</h2><p>Search actual item records by partial item code or description.</p></div></div>
      {error && <ErrorState message={error} />}
      <form className="table-search" onSubmit={handleSearch}>
        <label htmlFor="itemHelpSearch">Item Code or Item Description</label>
        <input id="itemHelpSearch" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button className="button button--outline" type="submit" disabled={loading}>Search</button>
      </form>
      {loading ? <Loading label="Searching item records…" /> : !items.length ? (
        searched ? <EmptyState title="No items found" message="No matching database item records were found." /> : null
      ) : (
        <>
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Item Code</th><th>Item Description</th><th>View</th></tr></thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id} className={selectedId === item._id ? 'is-selected' : ''}>
                    <td>{item.itemCode}</td><td>{item.description}</td>
                    <td><button className="button button--quiet" type="button" onClick={() => onSelect(item)} aria-label={`View item ${item.itemCode}`}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore && <p className="field-hint">More matching records exist. Refine the search to narrow the results.</p>}
        </>
      )}
    </section>
  );
}
