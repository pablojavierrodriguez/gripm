import { useState } from 'react';
import type { AcceptanceCriterion, AcCheckSpec } from '../types';

export function useAcceptanceCriteria() {
  const [acceptanceCriteriaList, setAcceptanceCriteriaList] = useState<AcceptanceCriterion[]>([]);

  const handleAddCriterion = () => {
    const nextIndex =
      acceptanceCriteriaList.length > 0
        ? Math.max(...acceptanceCriteriaList.map((c) => c.index)) + 1
        : 1;
    setAcceptanceCriteriaList([
      ...acceptanceCriteriaList,
      { index: nextIndex, text: '', checked: false },
    ]);
  };

  const handleUpdateCriterionText = (index: number, text: string) => {
    setAcceptanceCriteriaList(
      acceptanceCriteriaList.map((c) => (c.index === index ? { ...c, text } : c))
    );
  };

  const handleUpdateCriterionCheck = (index: number, check?: AcCheckSpec) => {
    setAcceptanceCriteriaList(
      acceptanceCriteriaList.map((c) =>
        c.index === index ? (check ? { ...c, check } : { index: c.index, text: c.text, checked: c.checked }) : c
      )
    );
  };

  const handleToggleCriterion = (index: number) => {
    setAcceptanceCriteriaList(
      acceptanceCriteriaList.map((c) => (c.index === index ? { ...c, checked: !c.checked } : c))
    );
  };

  const handleRemoveCriterion = (index: number) => {
    setAcceptanceCriteriaList(acceptanceCriteriaList.filter((c) => c.index !== index));
  };

  const acChecked = acceptanceCriteriaList.filter((c) => c.checked).length;
  const acTotal = acceptanceCriteriaList.length;

  return {
    acceptanceCriteriaList,
    setAcceptanceCriteriaList,
    acChecked,
    acTotal,
    handleAddCriterion,
    handleUpdateCriterionText,
    handleUpdateCriterionCheck,
    handleToggleCriterion,
    handleRemoveCriterion
  };
}
