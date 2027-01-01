import Typewriter from '@/app/components/Typewriter';
import { getWorkspaceAnalyticsAction, isAnalyticsRange } from '@/app/actions/analytics';
import AnalyticsClient from './AnalyticsClient';

const isRedirectError = (e: unknown): boolean => {
  if (typeof e === 'object' && e !== null && 'digest' in e) {
    const err = e as { digest: string };
    return typeof err.digest === 'string' && err.digest.startsWith('NEXT_REDIRECT');
  }
  return false;
};

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const params = await searchParams;
  const range = isAnalyticsRange(params.range) ? params.range : 'all_time';
  const { analytics } = await getWorkspaceAnalyticsAction(range).catch((e: unknown) => {
    if (isRedirectError(e)) throw e;
    return { analytics: null };
  });

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-title">
            <Typewriter text="ANALYTICS" />
          </div>
          <div className="page-sub">Workspace Overview</div>
        </div>
      </div>

      <AnalyticsClient analytics={analytics} range={range} />
    </>
  );
}
