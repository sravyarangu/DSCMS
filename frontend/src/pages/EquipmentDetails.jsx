import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import ItemHelpLookup from '../components/common/ItemHelpLookup.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import SearchableSelect from '../components/common/SearchableSelect.jsx';
import { usePermission } from '../hooks/usePermission.js';
import { equipmentService } from '../services/equipmentService.js';

const EMPTY_FORM = {
  purchaseOrderId: '',
  receiptId: '',
  itemId: '',
  storageLocationId: '',
  make: '',
  serialNumber: '',
  warrantyDate: '',
  mainCategoryId: '',
  subcategoryId: '',
  model: '',
  partNumber: '',
  itemCondition: '',
  remarks: '',
  count: '1',
};

function toDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

function getErrorMessage(error) {
  return error.response?.data?.message || 'The equipment operation could not be completed.';
}

export default function EquipmentDetails() {
  const navigate = useNavigate();
  const [options, setOptions] = useState({
    receipts: [],
    purchaseOrders: [],
    items: [],
    itemCategories: [],
    itemSubcategories: [],
    storageLocations: [],
  });
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedId, setSelectedId] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [search, setSearch] = useState('');
  const [showItemHelp, setShowItemHelp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canCreate = usePermission('equipment.create');
  const canEdit = usePermission('equipment.edit');
  const canWrite = selectedId ? canEdit : canCreate;

  const selectedReceipt = useMemo(
    () => options.receipts.find((receipt) => receipt._id === form.receiptId) || selectedRecord?.receipt,
    [form.receiptId, options.receipts, selectedRecord],
  );
  const receiptLines = (selectedReceipt?.items || []).filter((line) => line.type === 'Asset');
  const selectedItem = options.items.find((item) => item._id === form.itemId);
  const itemOptions = receiptLines.map((line) => {
    const item = options.items.find((entry) => entry._id === line.item);
    return item ? { id: item._id, label: `${item.itemCode} — ${item.description}` } : null;
  }).filter(Boolean);
  const selectedPurchaseOrder = options.purchaseOrders.find((order) => order._id === form.purchaseOrderId)
    || selectedRecord?.purchaseOrder;
  const purchaseOrders = selectedPurchaseOrder && !options.purchaseOrders.some((order) => order._id === selectedPurchaseOrder._id)
    ? [...options.purchaseOrders, selectedPurchaseOrder]
    : options.purchaseOrders;
  const receipts = options.receipts.filter((receipt) => (
    !form.purchaseOrderId || receipt.purchaseOrder?._id === form.purchaseOrderId
  ));
  const locationsForReceipt = receiptLines.map((line) => {
    const locationId = typeof line.storageLocation === 'string' ? line.storageLocation : line.storageLocation?._id;
    return options.storageLocations.find((location) => location._id === locationId);
  }).filter(Boolean);
  const availableLocations = selectedId
    ? options.storageLocations
    : locationsForReceipt;
  const mainCategoryOptions = options.itemCategories.map((entry) => ({ id: entry._id, label: `${entry.categoryCode} — ${entry.name}` }));
  const subcategoryOptions = options.itemSubcategories
    .filter((entry) => !form.mainCategoryId || entry.mainCategory === form.mainCategoryId || entry.mainCategory?._id === form.mainCategoryId)
    .map((entry) => ({ id: entry._id, label: `${entry.subcategoryCode} — ${entry.name}` }));
  const noPostedReceipts = !loading && options.receipts.length === 0;

  async function loadRecords(query = search) {
    setRecords(await equipmentService.list(query));
  }

  useEffect(() => {
    let active = true;
    Promise.all([equipmentService.getOptions(), equipmentService.list()])
      .then(([equipmentOptions, equipmentRecords]) => {
        if (!active) return;
        setOptions(equipmentOptions);
        setRecords(equipmentRecords);
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm(clearSearch = false) {
    setForm(EMPTY_FORM);
    setSelectedId('');
    setSelectedRecord(null);
    setShowItemHelp(false);
    setError('');
    setMessage('');
    if (clearSearch) {
      setSearch('');
      loadRecords('').catch((requestError) => setError(getErrorMessage(requestError)));
    }
  }

  function fillForm(record) {
    setForm({
      purchaseOrderId: record.purchaseOrder?._id || '',
      receiptId: record.receipt?._id || '',
      itemId: record.item?._id || '',
      storageLocationId: record.storageLocation?._id || '',
      make: record.make || '',
      serialNumber: record.serialNumber || '',
      warrantyDate: toDateInput(record.warrantyDate),
      mainCategoryId: record.mainCategory?._id || '',
      subcategoryId: record.subcategory?._id || '',
      model: record.model || '',
      partNumber: record.partNumber || '',
      itemCondition: record.itemCondition || '',
      remarks: record.remarks || '',
      count: String(record.count || 1),
    });
  }

  function selectRecord(record) {
    setSelectedId(record._id);
    setSelectedRecord(record);
    fillForm(record);
    setError('');
    setMessage('');
  }

  function buildPayload() {
    return {
      receiptId: form.receiptId,
      itemId: form.itemId,
      storageLocationId: form.storageLocationId,
      make: form.make,
      serialNumber: form.serialNumber,
      warrantyDate: form.warrantyDate,
      mainCategoryId: form.mainCategoryId,
      subcategoryId: form.subcategoryId,
      model: form.model,
      partNumber: form.partNumber,
      itemCondition: form.itemCondition,
      remarks: form.remarks,
      count: Number(form.count),
    };
  }

  async function saveEquipment(event, update = false) {
    if (event) event.preventDefault();
    setError('');
    setMessage('');
    if (!form.receiptId || !form.itemId || !form.storageLocationId) {
      return setError('Select a posted receipt, its asset item and a storage location.');
    }
    if (update && !selectedId) return setError('Select an equipment record before updating.');
    if (!update && selectedId) return setError('Clear the selected record before creating another equipment record.');
    setSaving(true);
    try {
      const equipment = update
        ? await equipmentService.update(selectedId, buildPayload())
        : await equipmentService.create(buildPayload());
      setSelectedId(equipment._id);
      setSelectedRecord(equipment);
      fillForm(equipment);
      await loadRecords();
      setMessage(update ? 'Equipment details updated.' : 'Equipment record created.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function handleSearch(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loadRecords(search);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function handleItemHelpSelect(item) {
    const line = receiptLines.find((entry) => {
      const id = typeof entry.item === 'string' ? entry.item : entry.item?._id;
      return id === item._id;
    });
    if (!line) {
      setError('The selected item is not an Asset on the selected posted receipt.');
      return;
    }
    const itemId = typeof line.item === 'string' ? line.item : line.item._id;
    const locationId = typeof line.storageLocation === 'string' ? line.storageLocation : line.storageLocation?._id;
    setForm((current) => ({
      ...current,
      itemId,
      storageLocationId: locationId,
      mainCategoryId: item.mainCategory?._id || '',
      subcategoryId: item.subcategory?._id || '',
    }));
    setShowItemHelp(false);
    setError('');
  }

  const receiptOptions = receipts.map((receipt) => ({
    id: receipt._id,
    label: `${receipt.receiptId} — ${receipt.purchaseOrder?.poNumber || 'Purchase Order'}`,
  }));
  const itemLocationOptions = availableLocations.map((location) => ({
    id: location._id,
    label: `${location.locationCode} — ${location.name}`,
  }));

  if (loading && !records.length) return <Loading label="Loading equipment records…" />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Equipment Details"
        eyebrow="ITHASST"
        description="Maintain equipment identity and details linked to posted asset receipts."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Equipment Details' }]}
      />
      {error && <ErrorState message={error} />}
      {message && <p className="form-success" role="status">{message}</p>}
      {noPostedReceipts && <div className="alert alert--info" role="status">No posted receipts are available. Equipment records are created from authorized asset receipt posting.</div>}

      <section className="panel">
        <div className="panel__heading">
          <div><h2>Equipment Information</h2><p>Equipment IDs are generated by the backend and remain linked to their posted receipt.</p></div>
        </div>
        <form className="form-grid" onSubmit={(event) => saveEquipment(event)}>
          <div className="field">
            <label htmlFor="equipmentId">Equipment ID</label>
            <input id="equipmentId" value={selectedRecord?.equipmentId || 'Assigned by backend'} readOnly />
          </div>
          <div className="field">
            <label htmlFor="equipmentPo">PO Number &amp; Description</label>
            <SearchableSelect
              id="equipmentPo"
              value={form.purchaseOrderId}
              options={purchaseOrders.map((order) => ({ id: order._id, label: `${order.poNumber} — ${order.itemDescription}` }))}
              onChange={(value) => setForm((current) => ({ ...current, purchaseOrderId: value, receiptId: '', itemId: '', storageLocationId: '' }))}
              placeholder="Search purchase orders"
              disabled={!canWrite || Boolean(selectedId) || !purchaseOrders.length}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="equipmentReceipt">Receipt ID <span aria-hidden="true">*</span></label>
            <SearchableSelect id="equipmentReceipt" value={form.receiptId} options={receiptOptions} onChange={(value) => {
              const receipt = options.receipts.find((entry) => entry._id === value);
              setForm((current) => ({
                ...current,
                purchaseOrderId: receipt?.purchaseOrder?._id || '',
                receiptId: value,
                itemId: '',
                storageLocationId: '',
              }));
            }} placeholder="Select posted receipt" disabled={!canWrite || Boolean(selectedId) || !receiptOptions.length} required />
          </div>
          <div className="field">
            <label htmlFor="equipmentItem">Item Code <span aria-hidden="true">*</span></label>
            <div className="field-inline">
              <SearchableSelect id="equipmentItem" value={form.itemId} options={itemOptions} onChange={(value) => {
                const item = options.items.find((entry) => entry._id === value);
                const line = receiptLines.find((entry) => {
                  const id = typeof entry.item === 'string' ? entry.item : entry.item?._id;
                  return id === value;
                });
                const locationId = line ? (typeof line.storageLocation === 'string' ? line.storageLocation : line.storageLocation?._id) : '';
                setForm((current) => ({
                  ...current,
                  itemId: value,
                  storageLocationId: locationId,
                  mainCategoryId: item?.mainCategory?._id || '',
                  subcategoryId: item?.subcategory?._id || '',
                }));
              }} placeholder="Select an asset on the receipt" disabled={!canWrite || Boolean(selectedId) || !itemOptions.length} required />
              <button className="button button--outline" type="button" onClick={() => setShowItemHelp((visible) => !visible)} disabled={!canWrite || Boolean(selectedId)}>Item Help</button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="equipmentMake">Make</label>
            <input id="equipmentMake" value={form.make} onChange={(event) => updateForm('make', event.target.value)} disabled={!canWrite} maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="equipmentSerial">Equipment Serial Number</label>
            <input id="equipmentSerial" value={form.serialNumber} onChange={(event) => updateForm('serialNumber', event.target.value)} disabled={!canWrite} maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="equipmentWarranty">Warranty Date</label>
            <input id="equipmentWarranty" type="date" value={form.warrantyDate} onChange={(event) => updateForm('warrantyDate', event.target.value)} disabled={!canWrite} />
          </div>
          <div className="field">
            <label htmlFor="equipmentLocation">Storage Location</label>
            <SearchableSelect id="equipmentLocation" value={form.storageLocationId} options={itemLocationOptions} onChange={(value) => updateForm('storageLocationId', value)} placeholder="Select storage location" disabled={!canWrite || (!selectedId && !itemLocationOptions.length)} required />
          </div>
          <div className="field">
            <label htmlFor="equipmentMainCategory">Main Category</label>
            <SearchableSelect id="equipmentMainCategory" value={form.mainCategoryId} options={mainCategoryOptions} onChange={(value) => setForm((current) => ({ ...current, mainCategoryId: value, subcategoryId: '' }))} placeholder="Search main category" disabled={!canWrite || Boolean(selectedItem?.mainCategory)} />
          </div>
          <div className="field">
            <label htmlFor="equipmentSubcategory">Subcategory Code</label>
            <SearchableSelect id="equipmentSubcategory" value={form.subcategoryId} options={subcategoryOptions} onChange={(value) => updateForm('subcategoryId', value)} placeholder="Search related subcategory" disabled={!canWrite || Boolean(selectedItem?.subcategory) || !form.mainCategoryId} />
          </div>
          <div className="field">
            <label htmlFor="equipmentModel">Model</label>
            <input id="equipmentModel" value={form.model} onChange={(event) => updateForm('model', event.target.value)} disabled={!canWrite} maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="equipmentPartNumber">Part Number</label>
            <input id="equipmentPartNumber" value={form.partNumber} onChange={(event) => updateForm('partNumber', event.target.value)} disabled={!canWrite} maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="equipmentCondition">Item Condition</label>
            <select id="equipmentCondition" value={form.itemCondition} onChange={(event) => updateForm('itemCondition', event.target.value)} disabled={!canWrite}>
              <option value="">Select condition</option><option value="Good">Good</option><option value="Bad">Bad</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="equipmentCount">Count</label>
            <input id="equipmentCount" type="number" min="1" step="1" value={form.count} onChange={(event) => updateForm('count', event.target.value)} disabled={!canWrite} required />
          </div>
          <div className="field field--wide">
            <label htmlFor="equipmentRemarks">Remarks</label>
            <textarea id="equipmentRemarks" rows="2" value={form.remarks} onChange={(event) => updateForm('remarks', event.target.value)} disabled={!canWrite} maxLength={2000} />
          </div>
          {canWrite && (
            <div className="form-actions field--wide">
              <button className="button button--primary" type="submit" disabled={saving || Boolean(selectedId) || noPostedReceipts || !form.receiptId || !form.itemId || !form.storageLocationId}>Save</button>
              <button className="button button--outline" type="button" onClick={() => saveEquipment(null, true)} disabled={saving || !selectedId || !form.receiptId || !form.itemId || !form.storageLocationId}>Update</button>
              <button className="button button--outline" type="button" onClick={() => resetForm(true)} disabled={saving}>Clear</button>
              <button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button>
            </div>
          )}
          {!canWrite && <div className="form-actions field--wide"><button className="button button--quiet" type="button" onClick={() => navigate('/')}>Close</button></div>}
        </form>
      </section>

      {showItemHelp && <ItemHelpLookup onSelect={handleItemHelpSelect} selectedId={form.itemId} />}

      <section className="panel">
        <div className="panel__heading"><div><h2>Equipment Records</h2><p>Equipment placeholders and completed details are stored separately from consumable stock.</p></div></div>
        <form className="table-search" onSubmit={handleSearch}>
          <label htmlFor="equipmentSearch">Search by Equipment ID, serial number, item code, make or model</label>
          <input id="equipmentSearch" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button--outline" type="submit" disabled={loading}>Search</button>
        </form>
        {loading ? <Loading label="Searching equipment…" /> : records.length === 0 ? (
          <EmptyState title="No equipment records" message="Equipment created from posted asset receipts will appear here." />
        ) : (
          <div className="table-scroll">
            <table className="records-table">
              <thead><tr><th>Equipment ID</th><th>PO Number</th><th>Receipt ID</th><th>Item Code</th><th>Serial Number</th><th>Storage Location</th><th>Warranty Date</th><th>Condition</th><th>Count</th><th>Action</th></tr></thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record._id} className={selectedId === record._id ? 'is-selected' : ''}>
                    <td>{record.equipmentId}</td><td>{record.purchaseOrder?.poNumber || '—'}</td><td>{record.receipt?.receiptId || '—'}</td>
                    <td>{record.itemCode}</td><td>{record.serialNumber || '—'}</td><td>{record.storageLocation?.name || '—'}</td>
                    <td>{formatDate(record.warrantyDate)}</td><td>{record.itemCondition || '—'}</td><td>{record.count}</td>
                    <td><button className="button button--quiet" type="button" onClick={() => selectRecord(record)}>Select</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
