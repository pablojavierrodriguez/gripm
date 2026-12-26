import { useMemo } from 'react';
import type { BacklogItem, ItemType } from '../types';
import { useParentCombobox } from '../components/item-modal/useParentCombobox';

export function useItemRelations(
  item: BacklogItem | null,
  allItems: BacklogItem[],
  type: ItemType,
  parentId: string
) {
  const currentId = item?.id || '';
  const currentCode = item?.code || '';

  const otherItems = useMemo(
    () => (allItems || []).filter((it) => it.id !== currentId && it.code !== currentCode),
    [allItems, currentId, currentCode]
  );

  const candidateParents = useMemo(
    () => otherItems.filter((it) => it.type === 'epic' || it.type === 'initiative'),
    [otherItems]
  );

  const childTasks = useMemo(
    () =>
      otherItems.filter(
        (it) =>
          (currentId && (it.parentId === currentId || it.epic === currentId)) ||
          (currentCode && (it.parentId === currentCode || it.epic === currentCode))
      ),
    [otherItems, currentId, currentCode]
  );

  const showChildTasks = type === 'epic' || type === 'initiative' || childTasks.length > 0;

  const formatRelation = (relationId: string) => {
    const relatedItem = otherItems.find((it) => it.code === relationId || it.id === relationId);
    return relatedItem ? `${relatedItem.code || relatedItem.id} · ${relatedItem.title}` : relationId;
  };

  const availableLabels = useMemo(
    () => Array.from(new Set(allItems.flatMap((it) => it.labels || []))).filter(Boolean),
    [allItems]
  );

  const availableAssignees = useMemo(
    () => Array.from(new Set(allItems.flatMap((it) => it.assignees || []))).filter(Boolean),
    [allItems]
  );

  const {
    parentSearchQuery,
    setParentSearchQuery,
    isParentDropdownOpen,
    setIsParentDropdownOpen,
    parentDropdownContainerRef,
    parentSearchInputRef,
    filteredCandidateParents,
  } = useParentCombobox(candidateParents);

  const isLegacyParent = Boolean(
    parentId && !candidateParents.some((cand) => (cand.code || cand.id) === parentId || cand.id === parentId)
  );

  const selectedParentItem = candidateParents.find(
    (c) => (c.code || c.id) === parentId || c.id === parentId
  );

  return {
    currentId,
    currentCode,
    otherItems,
    candidateParents,
    childTasks,
    showChildTasks,
    formatRelation,
    availableLabels,
    availableAssignees,
    parentSearchQuery,
    setParentSearchQuery,
    isParentDropdownOpen,
    setIsParentDropdownOpen,
    parentDropdownContainerRef,
    parentSearchInputRef,
    isLegacyParent,
    selectedParentItem,
    filteredCandidateParents
  };
}
