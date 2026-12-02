'use client';
import Navbar from '@/app/components/navbar';
import NavbarAdmin from '@/app/components/navbar-admin';
import { useAuth } from '@/app/components/AuthContext';
import { PageLoader } from '@/app/components/spinner';
import { useLogout } from '@/hooks/useLogout';

export default function UserProfile() {
  const { user: authUser, loading: userloading } = useAuth();
  const { logout, loggingOut, failed: logoutFailed } = useLogout();

  if (userloading) {
    return <PageLoader />;
  }

  return (
    <div>
      {authUser?.affiliation !== 'admin' ? <Navbar /> : <NavbarAdmin />}
      <div className="bg-white flex flex-col items-center justify-center p-6 min-h-screen">
        <div className="bg-white p-8 rounded-2xl shadow-lg w-full max-w-lg border-2 border-black">
          <h1 className="text-4xl font-bold mb-4 text-neu-red text-center">User Profile</h1>

          {authUser && (
            <div className="space-y-6">
              <div className="p-4 rounded-lg border border-black">
                <h2 className="text-xl font-semibold text-neu-red mb-2">Personal Information</h2>
                <p className="text-black">
                  <span className="font-semibold">Name:</span> {authUser.f_name} {authUser.l_name}
                </p>
                <p className="text-black">
                  <span className="font-semibold">Email:</span> {authUser.email}
                </p>
                <p className="text-black">
                  <span className="font-semibold">Role:</span> {authUser.affiliation}
                </p>
                {authUser.group_id && (
                  <p className="text-black">
                    <span className="font-semibold">Group:</span> {authUser.group_id}
                  </p>
                )}
                {authUser.class && (
                  <p className="text-black">
                    <span className="font-semibold">Class:</span> {authUser.class}
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            onClick={logout}
            disabled={loggingOut}
            className="mt-6 px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 transition-all duration-300 rounded-lg shadow-md text-white font-semibold text-lg w-full border border-black"
          >
            {loggingOut ? 'Logging out…' : 'Logout'}
          </button>
          {logoutFailed && (
            <p role="alert" className="mt-2 text-center text-sm text-neu-red">
              Could not log out. Try again.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
