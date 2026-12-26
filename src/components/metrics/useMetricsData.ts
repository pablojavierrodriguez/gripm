import { useMemo } from 'react';
import type { BacklogItem, Sprint, Release } from '../../types';

type BacklogItemWithLegacyDates = BacklogItem & {
  created_date?: string;
  updated_date?: string;
};

export type StatusLabelKey =
  | 'status.draft'
  | 'status.doing'
  | 'status.review'
  | 'status.ready'
  | 'status.done';

export type TypeLabelKey =
  | 'type.feature'
  | 'type.bug'
  | 'type.ux'
  | 'type.tech_debt'
  | 'type.epic'
  | 'type.initiative';

export interface ThroughputMetrics {
  count: number;
  total: number;
  percentage: number;
  doneOnly: number;
  readyOnly: number;
}

export interface CycleTimeMetrics {
  averageDays: string;
  count: number;
}

export interface AcHealthMetrics {
  totalAc: number;
  checkedAc: number;
  percentage: number;
}

export interface WipMetrics {
  doing: number;
  review: number;
  totalWip: number;
}

export interface DistributionEntry<K extends string = string> {
  id: string;
  labelKey: K;
  color: string;
  hex: string;
  count: number;
  pct: number;
}

export interface SprintAcStat {
  id: string;
  name: string;
  status: string;
  itemCount: number;
  totalAc: number;
  checkedAc: number;
  pct: number;
}

export interface ReleaseAcStat {
  id: string;
  version: string;
  title?: string;
  status: string;
  itemCount: number;
  totalAc: number;
  checkedAc: number;
  pct: number;
}

export function useMetricsData(
  items: BacklogItem[],
  sprints: Sprint[],
  releases: Release[],
  scopeFilter: 'all' | 'sprint' | 'release',
  selectedSprintFilter: string,
  selectedReleaseFilter: string
) {
  // Filter out soft-deleted items
  const activeItems = useMemo(() => {
    let pool = items.filter((it) => !it.isDeleted);
    if (scopeFilter === 'sprint' && selectedSprintFilter) {
      pool = pool.filter(
        (it) =>
          it.sprint === selectedSprintFilter ||
          it.targetSprint === selectedSprintFilter ||
          it.sprints?.includes(selectedSprintFilter)
      );
    } else if (scopeFilter === 'release' && selectedReleaseFilter) {
      pool = pool.filter(
        (it) =>
          it.release === selectedReleaseFilter ||
          it.targetRelease === selectedReleaseFilter ||
          it.releases?.includes(selectedReleaseFilter)
      );
    }
    return pool;
  }, [items, scopeFilter, selectedSprintFilter, selectedReleaseFilter]);

  // 1. KPI: Throughput (Completed & Ready)
  const throughputMetrics = useMemo<ThroughputMetrics>(() => {
    const completedTasks = activeItems.filter(
      (it) => it.status === 'done' || it.status === 'ready'
    );
    const count = completedTasks.length;
    const total = activeItems.length;
    const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
    const doneOnly = activeItems.filter((it) => it.status === 'done').length;
    const readyOnly = activeItems.filter((it) => it.status === 'ready').length;

    return { count, total, percentage, doneOnly, readyOnly };
  }, [activeItems]);

  // 2. KPI: Cycle Time Promedio
  const cycleTimeMetrics = useMemo<CycleTimeMetrics>(() => {
    const completedTasks = activeItems.filter(
      (it) => it.status === 'done' || it.status === 'ready'
    );
    const validDiffs: number[] = [];

    completedTasks.forEach((it) => {
      const itemWithDates: BacklogItemWithLegacyDates = it;
      const createdStr = itemWithDates.createdAt || itemWithDates.created_date;
      const resolvedStr = itemWithDates.completedAt || itemWithDates.updated_date || itemWithDates.updatedAt;
      if (createdStr && resolvedStr) {
        const createdMs = Date.parse(createdStr);
        const resolvedMs = Date.parse(resolvedStr);
        if (!Number.isNaN(createdMs) && !Number.isNaN(resolvedMs) && resolvedMs >= createdMs) {
          const diffDays = (resolvedMs - createdMs) / (1000 * 60 * 60 * 24);
          validDiffs.push(diffDays);
        }
      }
    });

    if (validDiffs.length === 0) {
      return { averageDays: '-', count: 0 };
    }

    const sum = validDiffs.reduce((acc, curr) => acc + curr, 0);
    const avg = sum / validDiffs.length;
    return {
      averageDays: avg < 1 ? '< 1' : avg.toFixed(1),
      count: validDiffs.length,
    };
  }, [activeItems]);

  // 3. KPI: AC Health (Criterios de Aceptación)
  const acHealthMetrics = useMemo<AcHealthMetrics>(() => {
    let totalAc = 0;
    let checkedAc = 0;

    activeItems.forEach((it) => {
      if (it.acceptanceCriteriaList && Array.isArray(it.acceptanceCriteriaList)) {
        totalAc += it.acceptanceCriteriaList.length;
        checkedAc += it.acceptanceCriteriaList.filter((ac) => ac.checked).length;
      }
    });

    const percentage = totalAc > 0 ? Math.round((checkedAc / totalAc) * 100) : 0;
    return { totalAc, checkedAc, percentage };
  }, [activeItems]);

  // 4. KPI: Active WIP (doing + review)
  const wipMetrics = useMemo<WipMetrics>(() => {
    const doing = activeItems.filter((it) => it.status === 'doing').length;
    const review = activeItems.filter((it) => it.status === 'review').length;
    const totalWip = doing + review;
    return { doing, review, totalWip };
  }, [activeItems]);

  // 5. Distribution by Status
  const statusDistribution = useMemo<DistributionEntry<StatusLabelKey>[]>(() => {
    const configStatuses: { id: string; labelKey: StatusLabelKey; color: string; hex: string }[] = [
      { id: 'draft', labelKey: 'status.draft', color: 'bg-indigo-500', hex: '#6366f1' },
      { id: 'doing', labelKey: 'status.doing', color: 'bg-amber-500', hex: '#f59e0b' },
      { id: 'review', labelKey: 'status.review', color: 'bg-purple-500', hex: '#a855f7' },
      { id: 'ready', labelKey: 'status.ready', color: 'bg-teal-500', hex: '#14b8a6' },
      { id: 'done', labelKey: 'status.done', color: 'bg-emerald-500', hex: '#10b981' },
    ];

    const total = activeItems.length || 1;
    return configStatuses.map((st) => {
      const count = activeItems.filter((it) => it.status === st.id).length;
      const pct = Math.round((count / total) * 100);
      return { ...st, count, pct };
    });
  }, [activeItems]);

  // 6. Distribution by Type
  const typeDistribution = useMemo<DistributionEntry<TypeLabelKey>[]>(() => {
    const types: { id: string; labelKey: TypeLabelKey; color: string; hex: string }[] = [
      { id: 'feature', labelKey: 'type.feature', color: 'bg-blue-500', hex: '#3b82f6' },
      { id: 'bug', labelKey: 'type.bug', color: 'bg-rose-500', hex: '#f43f5e' },
      { id: 'ux', labelKey: 'type.ux', color: 'bg-violet-500', hex: '#8b5cf6' },
      { id: 'tech_debt', labelKey: 'type.tech_debt', color: 'bg-amber-500', hex: '#f59e0b' },
      { id: 'epic', labelKey: 'type.epic', color: 'bg-emerald-500', hex: '#10b981' },
      { id: 'initiative', labelKey: 'type.initiative', color: 'bg-cyan-500', hex: '#06b6d4' },
    ];

    const total = activeItems.length || 1;
    return types.map((tp) => {
      const count = activeItems.filter((it) => it.type === tp.id).length;
      const pct = Math.round((count / total) * 100);
      return { ...tp, count, pct };
    });
  }, [activeItems]);

  // 7. AC Health by Sprint
  const sprintAcStats = useMemo<SprintAcStat[]>(() => {
    return sprints.map((s) => {
      const sprintItems = activeItems.filter(
        (it) =>
          it.sprint === s.name ||
          it.targetSprint === s.name ||
          it.sprints?.includes(s.name)
      );

      let totalAc = 0;
      let checkedAc = 0;
      sprintItems.forEach((it) => {
        if (it.acceptanceCriteriaList) {
          totalAc += it.acceptanceCriteriaList.length;
          checkedAc += it.acceptanceCriteriaList.filter((ac) => ac.checked).length;
        }
      });

      const pct = totalAc > 0 ? Math.round((checkedAc / totalAc) * 100) : 0;
      return {
        id: s.id,
        name: s.name,
        status: s.status,
        itemCount: sprintItems.length,
        totalAc,
        checkedAc,
        pct,
      };
    });
  }, [sprints, activeItems]);

  // 8. AC Health by Release
  const releaseAcStats = useMemo<ReleaseAcStat[]>(() => {
    return releases.map((r) => {
      const releaseItems = activeItems.filter(
        (it) =>
          it.release === r.version ||
          it.targetRelease === r.version ||
          it.releases?.includes(r.version) ||
          r.itemCodes?.includes(it.code)
      );

      let totalAc = 0;
      let checkedAc = 0;
      releaseItems.forEach((it) => {
        if (it.acceptanceCriteriaList) {
          totalAc += it.acceptanceCriteriaList.length;
          checkedAc += it.acceptanceCriteriaList.filter((ac) => ac.checked).length;
        }
      });

      const pct = totalAc > 0 ? Math.round((checkedAc / totalAc) * 100) : 0;
      return {
        id: r.id,
        version: r.version,
        title: r.title,
        status: r.status || 'unreleased',
        itemCount: releaseItems.length,
        totalAc,
        checkedAc,
        pct,
      };
    });
  }, [releases, activeItems]);

  return {
    activeItems,
    throughputMetrics,
    cycleTimeMetrics,
    acHealthMetrics,
    wipMetrics,
    statusDistribution,
    typeDistribution,
    sprintAcStats,
    releaseAcStats,
  };
}
