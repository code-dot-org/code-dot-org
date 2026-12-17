import Tabs from '@code-dot-org/component-library/tabs';
import isEqual from 'lodash/isEqual';
import React, {useEffect, useRef, useState} from 'react';

import BuilderCard from '../BuilderCard';
import {QUESTION_TYPE_LABELS_ICONS} from '../constants';
import {
  isPendingQuestionId,
  QuizBuilderQuestion,
  QuizQuestionDraft,
  QuizQuestionPayload,
} from '../types';

import AnswersTab from './AnswersTab';
import QuestionTab from './QuestionTab';
import {sortStandards} from './StandardsField';
import UsageTab from './UsageTab';

import styles from './quiz-question-card.module.scss';

interface QuizQuestionCardProps {
  question: QuizBuilderQuestion;
  // The page the question is on in the quiz being built.
  page: number;
  isExpanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  error?: string | null;
  onSave: (
    id: number,
    payload: QuizQuestionPayload
  ) => Promise<number | undefined>;
  onRemove: (id: number) => Promise<boolean>;
  onDirtyChange?: (id: number, isDirty: boolean) => void;
  // The question card's options menu. isBusy is true while
  // the card is saving or removing the question.
  menu?: (isBusy: boolean) => React.ReactNode;
}

function toDraft(question: QuizBuilderQuestion): QuizQuestionDraft {
  const shared = {
    questionName: question.questionName,
    questionTitle: question.questionTitle,
    description: question.description,
    explanation: question.explanation,
    standards: sortStandards(question.standards),
  };
  switch (question.type) {
    case 'MultipleChoiceQuestion':
      return {
        ...shared,
        type: question.type,
        choices: question.choices,
        correctChoiceIds:
          question.correctChoiceId === null ? [] : [question.correctChoiceId],
      };
    case 'MultipleSelectQuestion':
      return {
        ...shared,
        type: question.type,
        choices: question.choices,
        correctChoiceIds: question.correctChoiceIds,
      };
    case 'FreeResponseQuestion':
      return {...shared, type: question.type};
    case 'MatchQuestion':
      return {...shared, type: question.type, pairs: question.pairs};
  }
}

function toPayload(draft: QuizQuestionDraft): QuizQuestionPayload {
  switch (draft.type) {
    case 'MultipleChoiceQuestion': {
      const {correctChoiceIds, ...rest} = draft;
      return {
        ...rest,
        type: draft.type,
        correctChoiceId: correctChoiceIds[0] ?? null,
      };
    }
    case 'MultipleSelectQuestion':
      return {...draft, type: draft.type};
    case 'FreeResponseQuestion':
    case 'MatchQuestion':
      return draft;
  }
}

// One row of the quiz outline. Collapsed, it's a read-only preview; expanded,
// it's a full editor (Question / Answers / Usage tabs) with its own draft
// state, saved or discarded independently of the rest of the outline.
const QuizQuestionCard: React.FunctionComponent<QuizQuestionCardProps> = ({
  question,
  page,
  isExpanded,
  onExpandedChange,
  error,
  onSave,
  onRemove,
  onDirtyChange,
  menu,
}) => {
  const [draft, setDraft] = useState(() => toDraft(question));
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const nameFieldRef = useRef<HTMLInputElement>(null);
  const isBusy = isSaving || isRemoving;
  // A pending question (see isPendingQuestionId) doesn't exist on the
  // server yet, so it counts as dirty even untouched - otherwise Save
  // would start out disabled with nothing to enable it.
  const isDirty =
    isPendingQuestionId(question.id) || !isEqual(draft, toDraft(question));

  // A save can fork the question into a new id (see
  // useQuizBuilderQuestions#saveQuestion) - resync the draft whenever the
  // identity of the question this card is editing changes.
  // Picking a type in the create dropdown disables or unmounts it, so
  // focus moves to new question's first field.
  useEffect(() => {
    if (isPendingQuestionId(question.id) && isExpanded) {
      nameFieldRef.current?.focus();
    }
    // Mount only: a later expand of an existing card shouldn't steal focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setDraft(toDraft(question));
  }, [question]);

  useEffect(() => {
    if (!isDirty || !onDirtyChange) {
      return;
    }
    onDirtyChange(question.id, true);
    return () => onDirtyChange(question.id, false);
  }, [onDirtyChange, question.id, isDirty]);

  const handleSave = async () => {
    setIsSaving(true);
    const updatedId = await onSave(question.id, toPayload(draft));
    setIsSaving(false);
    if (updatedId !== undefined) {
      onExpandedChange(false);
    }
  };

  const neverSaved = isPendingQuestionId(question.id);

  const handleDiscard = () => {
    setDraft(toDraft(question));
  };

  const handleRemove = async () => {
    setIsRemoving(true);
    await onRemove(question.id);
    setIsRemoving(false);
  };

  return (
    <BuilderCard
      iconName={QUESTION_TYPE_LABELS_ICONS[draft.type].iconName}
      name={draft.questionName}
      preview={draft.questionTitle}
      itemLabel="question"
      isExpanded={isExpanded}
      onExpandedChange={onExpandedChange}
      isDirty={isDirty}
      isSaving={isSaving}
      isRemoving={isRemoving}
      error={error}
      onSave={handleSave}
      onDiscard={handleDiscard}
      onRemove={handleRemove}
      menu={menu?.(isBusy)}
      nested
      neverSaved={neverSaved}
    >
      <Tabs
        name={`question-${question.id}-tabs`}
        defaultSelectedTabValue="question"
        tabsContainerClassName={styles.tabsRow}
        tabPanelsContainerClassName={styles.tabPanels}
        size="s"
        tabs={[
          {
            value: 'question',
            text: 'Question',
            tabContent: (
              <QuestionTab
                draft={draft}
                onChange={setDraft}
                disabled={isBusy}
                nameFieldRef={nameFieldRef}
              />
            ),
          },
          {
            value: 'answers',
            text: 'Answers',
            tabContent: (
              <AnswersTab draft={draft} onChange={setDraft} disabled={isBusy} />
            ),
          },
          {
            value: 'usage',
            text: 'Usage',
            tabContent: <UsageTab question={question} page={page} />,
          },
        ]}
        onChange={() => {}}
      />
    </BuilderCard>
  );
};

export default QuizQuestionCard;
