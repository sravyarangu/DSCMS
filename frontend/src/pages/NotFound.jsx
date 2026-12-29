import { Link } from 'react-router-dom';
import ApplicationHeader from '../components/common/ApplicationHeader.jsx';

export default function NotFound() {
  return (
    <div className="app-shell">
      <ApplicationHeader />
      <main className="not-found">
        <strong>404</strong>
        <h1>Page not found</h1>
        <p>The page you requested does not exist.</p>
        <Link className="button button--primary" to="/">Go to Home</Link>
      </main>
      <footer className="app-footer">Digital Spare and Consumables Management System · SDSC SHAR</footer>
    </div>
  );
}
