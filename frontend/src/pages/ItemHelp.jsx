import { useState } from 'react';
import ItemHelpLookup from '../components/common/ItemHelpLookup.jsx';
import PageHeader from '../components/common/PageHeader.jsx';

export default function ItemHelp() {
  const [selectedItem, setSelectedItem] = useState(null);
  return (
    <div className="page-stack">
      <PageHeader
        title="Item Help Details"
        eyebrow="LOOKUP"
        description="Find and view item records from MongoDB."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Item Help Details' }]}
      />
      <ItemHelpLookup onSelect={setSelectedItem} selectedId={selectedItem?._id} />
      {selectedItem && (
        <section className="panel">
          <div className="panel__heading"><div><h2>Selected Item</h2><p>The actual database record selected from Item Help.</p></div></div>
          <dl className="detail-list">
            <div><dt>Item Code</dt><dd>{selectedItem.itemCode}</dd></div>
            <div><dt>Item Description</dt><dd>{selectedItem.description}</dd></div>
            <div><dt>Unit of Measure</dt><dd>{selectedItem.unitOfMeasure}</dd></div>
            <div><dt>Item Type</dt><dd>{selectedItem.itemType}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
