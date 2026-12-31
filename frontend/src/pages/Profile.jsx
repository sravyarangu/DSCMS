import { useAuth } from '../hooks/useAuth.js';
import PageHeader from '../components/common/PageHeader.jsx';

export default function Profile() {
  const { user } = useAuth();
  const details = [
    ['Name', user?.name], ['User ID', user?.userId], ['Role', user?.role],
    ['Designation', user?.designation], ['Department / Section', user?.section || user?.department], ['Email', user?.email],
  ];
  return <div className="page-stack"><PageHeader title="Profile" eyebrow="ACCOUNT" description="Your DSCMS account details." breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Settings' }, { label: 'Profile' }]} /><section className="panel"><div className="panel__heading"><div><h2>Account information</h2><p>Contact an administrator if these details need correction.</p></div></div><dl className="profile-details">{details.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section></div>;
}
