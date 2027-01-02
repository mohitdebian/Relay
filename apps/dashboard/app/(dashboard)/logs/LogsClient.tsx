'use client';

import React, { useState, useMemo } from 'react';
import { FilterDropdown } from '@/app/components/FilterDropdown';
import LocalTime from '@/app/components/LocalTime';

type RequestLog = {
  id: number | string;
  time: string;
  method: string;
  path: string;
  status: number;
  latency: string;
  api: string | null;
};

export default function LogsClient({ initialLogs }: { initialLogs: RequestLog[] }) {
  const [apiFilter, setApiFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const apiOptions = useMemo(
    () => [
      { label: 'All APIs', value: 'all' },
      ...Array.from(new Set(initialLogs.flatMap((log) => (log.api ? [log.api] : []))))
        .sort()
        .map((api) => ({ label: api, value: `api:${api}` })),
    ],
    [initialLogs]
  );

  const methodOptions = useMemo(
    () => [
      { label: 'All Methods', value: 'all' },
      ...Array.from(new Set(initialLogs.map((log) => log.method.toUpperCase())))
        .sort()
        .map((method) => ({ label: method, value: method })),
    ],
    [initialLogs]
  );

  const statusOptions = [
    { label: 'All Statuses', value: 'all' },
    { label: 'Success (2xx)', value: 'success' },
    { label: 'Error (4xx/5xx)', value: 'error' },
  ];

  const filteredLogs = useMemo(
    () =>
      initialLogs.filter((log) => {
        if (apiFilter !== 'all' && `api:${log.api}` !== apiFilter) return false;
        if (methodFilter !== 'all' && log.method.toUpperCase() !== methodFilter) return false;
        if (statusFilter === 'success' && (log.status < 200 || log.status >= 300)) return false;
        if (statusFilter === 'error' && (log.status < 400 || log.status >= 600)) return false;
        return true;
      }),
    [initialLogs, apiFilter, methodFilter, statusFilter]
  );

  return (
    <>
      <div className="filter-bar">
        <FilterDropdown
          label="API"
          value={apiFilter}
          onChange={setApiFilter}
          options={apiOptions}
        />
        <FilterDropdown
          label="Method"
          value={methodFilter}
          onChange={setMethodFilter}
          options={methodOptions}
        />
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={statusOptions}
        />
      </div>

      <div className="panel">
        <div className="row row-head" style={{ gridTemplateColumns: '100px 70px 1.6fr 70px 70px' }}>
          <div>TIME</div>
          <div>METHOD</div>
          <div>PATH</div>
          <div className="c-right">STATUS</div>
          <div className="c-right">LATENCY</div>
        </div>

        {filteredLogs.length === 0 && (
          <div style={{ padding: '16px', color: 'var(--text-secondary)' }}>
            No logs found matching filters.
          </div>
        )}

        {filteredLogs.map((log) => (
          <div
            key={log.id}
            className="row log-row"
            style={{ gridTemplateColumns: '100px 70px 1.6fr 70px 70px' }}
          >
            <span className="c-secondary mono">
              <LocalTime time={log.time} />
            </span>
            <span className={`method ${log.method.toLowerCase()}`}>{log.method}</span>
            <span
              className="mono"
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={log.path}
            >
              {log.path}
            </span>
            <span className={`mono c-right ${log.status >= 400 ? 'status failing' : 'status ok'}`}>
              {log.status}
            </span>
            <span className="mono c-secondary c-right">{log.latency}</span>
          </div>
        ))}
      </div>
    </>
  );
}
