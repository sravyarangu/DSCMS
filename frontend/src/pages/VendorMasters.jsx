import { useEffect, useRef, useState } from 'react';
import ErrorState from '../components/common/ErrorState.jsx';
import Loading from '../components/common/Loading.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import { masterDataService } from '../services/masterDataService.js';

function download(blob) {
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = 'vendor-template.xlsx'; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}

export default function VendorMasters() {
  const input = useRef(null);
  const [file, setFile] = useState(null); const [rows, setRows] = useState([]);
  const [vendors, setVendors] = useState([]); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [working, setWorking] = useState(false);
  async function refreshVendors() {
    try { setVendors(await masterDataService.listVendors()); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Vendor records could not be loaded.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { refreshVendors(); }, []);
  async function preview() {
    setError(''); setMessage(''); setWorking(true);
    try { setRows(await masterDataService.previewVendorImport(file)); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Vendor workbook could not be previewed.'); }
    finally { setWorking(false); }
  }
  async function submit() {
    setError(''); setMessage(''); setWorking(true);
    try { const result = await masterDataService.importVendors(file); setMessage(result.message); setRows([]); setFile(null); if (input.current) input.current.value = ''; await refreshVendors(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Vendor workbook could not be imported.'); }
    finally { setWorking(false); }
  }
  async function updateVendor(vendor, changes, successMessage) {
    setError(''); setMessage(''); setWorking(true);
    try { await masterDataService.updateVendor(vendor._id, changes); setMessage(successMessage); await refreshVendors(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Vendor status could not be updated.'); }
    finally { setWorking(false); }
  }
  async function approveVendor(vendor) {
    setError(''); setMessage(''); setWorking(true);
    try { await masterDataService.approveVendor(vendor._id); setMessage(`${vendor.vendorCode} approved. Activate it before using it in a Purchase Order.`); await refreshVendors(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Vendor could not be approved.'); }
    finally { setWorking(false); }
  }
  const invalid = rows.some((row) => row.errors.length);
  return <div className="page-stack">
    <PageHeader title="Vendor Master" eyebrow="ADMINISTRATION" description="Maintain vendor records used by Purchase Orders. Imports use the existing Vendor Code and Vendor Name fields." breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Generics' }, { label: 'Vendors' }]} />
    {error && <ErrorState message={error} />}{message && <p className="form-success" role="status">{message}</p>}
    <section className="panel"><div className="panel__heading"><div><h2>Import vendor workbook</h2><p>New records are imported pending approval and inactive. A vendor must be approved and activated before Purchase Order use.</p></div><button type="button" className="button button--outline" disabled={working} onClick={async () => { try { download(await masterDataService.downloadVendorImportTemplate()); } catch (e) { setError(e.response?.data?.message || 'Template could not be downloaded.'); } }}>Download Excel template</button></div>
      <div className="form-grid"><label className="field">Vendor workbook (.xlsx)<input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={working} onChange={(event) => { setFile(event.target.files?.[0] || null); setRows([]); setError(''); }} /></label><div className="form-actions"><button type="button" className="button button--primary" disabled={!file || working} onClick={preview}>{working ? 'Working…' : 'Preview workbook'}</button></div></div>
      {rows.length > 0 && <><div className="table-scroll"><table className="records-table"><thead><tr><th>Row</th><th>Vendor Code</th><th>Vendor Name</th><th>Validation</th></tr></thead><tbody>{rows.map((row) => <tr key={row.rowNumber}><td>{row.rowNumber}</td><td>{row.vendorCode}</td><td>{row.vendorName}</td><td>{row.errors.length ? row.errors.join(' ') : 'Ready'}</td></tr>)}</tbody></table></div><div className="form-actions"><span className="field-hint">{rows.length} row(s); import is all-or-nothing.</span><button type="button" className="button button--primary" disabled={working || invalid} onClick={submit}>Import vendors</button></div></>}
    </section>
    <section className="panel"><div className="panel__heading"><div><h2>Vendor records</h2><p>Approval and activation are managed independently. Only active, approved vendors appear in Purchase Orders.</p></div></div>
      {loading ? <Loading label="Loading vendor records…" /> : vendors.length === 0 ? <p className="muted">No vendor records are available.</p> : <div className="table-scroll"><table className="records-table"><thead><tr><th>Vendor Code</th><th>Vendor Name</th><th>Approval</th><th>Activation</th><th>Actions</th></tr></thead><tbody>{vendors.map((vendor) => { const approvalStatus = vendor.approvalStatus || 'pending'; return <tr key={vendor._id}><td>{vendor.vendorCode}</td><td>{vendor.vendorName}</td><td><span className={`status-pill status-pill--${approvalStatus}`}>{approvalStatus}</span></td><td><span className={`status-pill status-pill--${vendor.isActive ? 'active' : 'inactive'}`}>{vendor.isActive ? 'Active' : 'Inactive'}</span></td><td className="table-actions">{approvalStatus !== 'approved' && <button className="button button--outline" type="button" onClick={() => approveVendor(vendor)} disabled={working}>Approve</button>}{approvalStatus === 'approved' && <button className="button button--outline" type="button" onClick={() => updateVendor(vendor, { isActive: !vendor.isActive }, `${vendor.vendorCode} ${vendor.isActive ? 'deactivated' : 'activated'}.`)} disabled={working}>{vendor.isActive ? 'Deactivate' : 'Activate'}</button>}</td></tr>; })}</tbody></table></div>}
    </section>
  </div>;
}
