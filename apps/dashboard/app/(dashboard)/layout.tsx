import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { fetchAPI } from '../lib/api';
import ConnectionError from '../components/ConnectionError';

const isRedirectError = (e: unknown): boolean =>
  Boolean(
    e &&
    typeof e === 'object' &&
    (('message' in e && (e as { message?: string }).message === 'NEXT_REDIRECT') ||
      ('digest' in e &&
        typeof (e as { digest?: unknown }).digest === 'string' &&
        (e as { digest: string }).digest.startsWith('NEXT_REDIRECT')))
  );

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();

  let result: { workspaces: Array<{ id: number; name: string }> | null; error: string | null };
  try {
    result = { ...(await fetchAPI('/workspaces')), error: null };
  } catch (error: unknown) {
    if (isRedirectError(error)) throw error;
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('DashboardLayout fetchAPI error:', message);
    result = { workspaces: null, error: message };
  }

  const { workspaces, error: fetchError } = result;

  if (fetchError) {
    return <ConnectionError error={fetchError} />;
  }

  if (!workspaces || workspaces.length === 0) {
    redirect('/onboarding');
  }

  const activeWorkspaceId =
    cookieStore.get('relay_active_workspace')?.value || workspaces[0].id.toString();

  return (
    <div className="shell">
      <Sidebar workspaces={workspaces} activeWorkspaceId={activeWorkspaceId} />
      <div className="main-col">
        <Topbar />
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
