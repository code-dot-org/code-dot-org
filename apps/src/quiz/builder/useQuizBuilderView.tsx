import React, {useState} from 'react';

import {LabProps} from '@cdo/apps/lab2/types';

import {QuizLevelProperties, QuizViewContent} from '../types';
import {toBool} from '../utils';

import {
  QUIZ_LOAD_FAILED_REASON,
  QUIZ_LOADING_REASON,
  QUIZ_SAVING_REASON,
} from './constants';
import QuestionBankPanel from './QuestionBankPanel';
import QuizBuilderWorkspace from './QuizBuilderWorkspace';
import QuizConfigurationPanel from './QuizConfigurationPanel';
import {QuizConfigurationData} from './types';
import useQuizBuilderQuestions from './useQuizBuilderQuestions';

export default function useQuizBuilderView({
  levelProperties,
}: LabProps): QuizViewContent {
  const {id: levelId, ...props} = levelProperties as QuizLevelProperties;

  const [savedConfig, setSavedConfig] = useState<QuizConfigurationData>(() => ({
    ...props,
    showCorrectness: toBool(props.showCorrectness),
    revealAnswerExplanation: toBool(props.revealAnswerExplanation),
    showIntroScreen: toBool(props.showIntroScreen),
    allowMultipleAttempts: toBool(props.allowMultipleAttempts),
    showQuestionsAfterSubmit: toBool(props.showQuestionsAfterSubmit),
  }));
  // The configuration as edited in the panel and the intro screen card,
  // saved with Save quiz.
  const [configDraft, setConfigDraft] = useState(savedConfig);
  const questionsState = useQuizBuilderQuestions(levelId);
  const quizQuestionIds = new Set(
    questionsState.questions.map(question => question.id)
  );

  // A load replaces the layout, and a save may delete a question re-added
  // during it, so adding waits for both.
  const addDisabledReason = questionsState.isLoading
    ? QUIZ_LOADING_REASON
    : !questionsState.hasLoaded
    ? QUIZ_LOAD_FAILED_REASON
    : questionsState.isSavingQuiz
    ? QUIZ_SAVING_REASON
    : undefined;

  const updateConfig = (fields: Partial<QuizConfigurationData>) =>
    setConfigDraft(prev => ({...prev, ...fields}));

  return {
    resourcePanelProps: {
      extraTabs: [
        {
          id: 'questionBank',
          title: 'Question Bank',
          icon: 'clipboard-question',
          content: (
            <QuestionBankPanel
              levelId={levelId}
              quizQuestionIds={quizQuestionIds}
              pageCount={questionsState.pages.length}
              addDisabledReason={addDisabledReason}
              refreshKey={questionsState.bankRefreshKey}
              onAdd={questionsState.addBankQuestion}
            />
          ),
        },
        {
          id: 'configuration',
          title: 'Configuration',
          icon: 'wrench',
          content: (
            <QuizConfigurationPanel
              values={configDraft}
              onChange={updateConfig}
            />
          ),
        },
      ],
    },
    workspaceContent: (
      <QuizBuilderWorkspace
        questionsState={questionsState}
        quizTitle={configDraft.displayName || levelProperties.name}
        config={configDraft}
        savedConfig={savedConfig}
        onConfigChange={updateConfig}
        onConfigSaved={fields => setSavedConfig(prev => ({...prev, ...fields}))}
      />
    ),
  };
}
