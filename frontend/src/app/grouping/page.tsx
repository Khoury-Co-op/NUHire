'use client';
import { useState, type ReactNode } from 'react';
import NavbarAdmin from '@/app/components/navbar-admin';
import Tabs from '@/app/components/tabs';
import { StudentCSVTab } from '@/app/components/StudentCSVTab';
import { ManageGroupsTab } from '@/app/components/ManageGroupsTab';
import { useAuth } from '@/app/components/AuthContext';
import { PageLoader } from '@/app/components/spinner';

// Each tab sits centred in at least 60vh and only as wide as its content, the
// way the page has always looked.
const tabContent = (content: ReactNode) => (
  <div className="flex min-h-[60vh] items-center justify-center">
    <div>
      <div className="w-full max-h-[calc(100vh-200px)] overflow-y-auto border-4 border-black rounded-lg">
        {content}
      </div>
    </div>
  </div>
);

const Grouping = () => {
  const { user, loading: userloading } = useAuth();
  const [tab, setTab] = useState<'manage' | 'csv'>('manage');

  if (userloading) {
    return <PageLoader />;
  }

  if (!user || user.affiliation !== 'admin') {
    return <div>This account is not authorized for this page</div>;
  }

  return (
    <div className="flex flex-col h-screen bg-white">
      <NavbarAdmin />
      <div className="flex-1 p-4 overflow-hidden flex flex-col">
        <Tabs
          selected={tab}
          onSelect={setTab}
          tabs={[
            {
              id: 'manage',
              label: 'Manage Groups',
              content: tabContent(<ManageGroupsTab />),
            },
            {
              id: 'csv',
              label: 'CSV Group Assignment',
              content: tabContent(<StudentCSVTab />),
            },
          ]}
        />
      </div>
    </div>
  );
};

export default Grouping;
