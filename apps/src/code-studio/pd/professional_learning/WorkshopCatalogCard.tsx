import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Tags from '@code-dot-org/component-library/tags';
import {Button as MuiButton, Tooltip, Typography} from '@mui/material';
import classNames from 'classnames';
import React, {Fragment} from 'react';

import {EVENTS} from '@cdo/apps/metrics/AnalyticsConstants';
import analyticsReporter from '@cdo/apps/metrics/AnalyticsReporter';
import {navigateToHref} from '@cdo/apps/utils';

import {getSessionDate, getSessionTimes} from '../sessionDateUtils';
import {SessionInfo} from '../workshops/types';

import {CatalogWorkshop} from './workshopCatalogTypes';

import style from './workshopCatalogCard.module.scss';

const ALL_GRADES = [
  'K',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
];

const sessionDateAndTime = (session: SessionInfo) => {
  const date = getSessionDate({
    session,
    format: 'MM/DD/YY',
    isLocal: session.is_local,
  });
  const {startTime, endTime} = getSessionTimes({
    session,
    format: 'h:mmA',
    isLocal: session.is_local,
  });
  return `${date} (${startTime}-${endTime})`;
};

const workshopStartText = (sessions: SessionInfo[]) => {
  const first = sessionDateAndTime(sessions[0]);
  return sessions.length > 1 ? `${first} +${sessions.length - 1}` : first;
};

// For screen readers, e.g. "K through 2, 5": the band shows grades only by color.
const gradeRangesText = (gradeLevels: string[]) => {
  const runs: string[][] = [];
  ALL_GRADES.forEach((grade, i) => {
    if (!gradeLevels.includes(grade)) {
      return;
    }
    const lastRun = runs[runs.length - 1];
    if (lastRun && lastRun[lastRun.length - 1] === ALL_GRADES[i - 1]) {
      lastRun.push(grade);
    } else {
      runs.push([grade]);
    }
  });
  return runs
    .map(run =>
      run.length === 1 ? run[0] : `${run[0]} through ${run[run.length - 1]}`
    )
    .join(', ');
};

function GradeBand({gradeLevels}: {gradeLevels: string[]}) {
  return (
    <div className={style.gradeBand} aria-hidden>
      {ALL_GRADES.map(grade => (
        <div
          key={grade}
          className={classNames(
            style.grade,
            gradeLevels.includes(grade) && style.supportedGrade
          )}
        >
          <Typography variant="body4" className={style.gradeLabel}>
            {grade}
          </Typography>
        </div>
      ))}
    </div>
  );
}

function InfoLine({
  iconName,
  children,
}: {
  iconName: string;
  children: React.ReactNode;
}) {
  return (
    <div className={style.infoLine}>
      <span className={style.infoIcon}>
        <FontAwesomeV6Icon iconName={iconName} aria-hidden />
      </span>
      <Typography variant="body3" className={style.infoText}>
        {children}
      </Typography>
    </div>
  );
}

interface WorkshopCatalogCardProps {
  workshop: CatalogWorkshop;
}

export default function WorkshopCatalogCard({
  workshop,
}: WorkshopCatalogCardProps) {
  const {id, course, subject, name, format, fee, grade_levels} = workshop;
  const sessions = workshop.sessions || [];
  const seatsRemaining = workshop.capacity - workshop.num_enrollments;
  const isFull = seatsRemaining <= 0;
  const seatsText = isFull ? 'Full' : `${seatsRemaining} seats remaining`;
  const titleId = `workshop-${id}-title`;

  const handleClickLearnMore = () => {
    analyticsReporter.sendEvent(
      EVENTS.REGIONAL_WS_CATALOG_LEARN_MORE_CLICK_EVENT,
      {
        workshop_id: id,
        workshop_course: course,
        workshop_subject: subject,
        workshop_format: format,
      }
    );
    navigateToHref(`/professional-learning/workshops/${id}`);
  };

  return (
    <article className={style.card} aria-labelledby={titleId}>
      <div className={style.header}>
        <div className={style.titleRow}>
          <Typography
            variant="body2"
            component="h2"
            id={titleId}
            className={style.title}
          >
            {name || `${course}: ${subject}`}
          </Typography>
          <Tags
            size="s"
            className={style.seatTag}
            tagsList={[
              {
                label: isFull ? 'Full' : `${seatsRemaining}`,
                ariaLabel: seatsText,
                tooltipContent: seatsText,
                tooltipId: `workshop-${id}-seats`,
                color: isFull ? 'neutral' : 'default',
                icon: {
                  iconName: isFull ? 'user-xmark' : 'user-plus',
                  iconStyle: 'solid',
                  placement: 'left',
                },
              },
            ]}
          />
        </div>
        {grade_levels && grade_levels.length > 0 && (
          <div className={style.grades}>
            <Typography variant="overline3" className={style.gradesLabel}>
              For teachers of grades:
            </Typography>
            <span className={style.visuallyHidden}>
              {gradeRangesText(grade_levels)}
            </span>
            <GradeBand gradeLevels={grade_levels} />
          </div>
        )}
      </div>
      <div className={style.body}>
        {sessions.length > 0 && (
          <Tooltip
            placement="top"
            title={sessions.map(session => {
              const text = sessionDateAndTime(session);
              return (
                <Fragment key={session.id}>
                  {text}
                  <br />
                </Fragment>
              );
            })}
          >
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip lists every session, the visible text only the first */}
            <div tabIndex={0} className={style.sessionLine}>
              <InfoLine iconName="calendar">
                {workshopStartText(sessions)}
              </InfoLine>
            </div>
          </Tooltip>
        )}
        <InfoLine iconName="screen-users">{`${format} workshop`}</InfoLine>
        <InfoLine iconName="dollar-circle">{fee || 'Free'}</InfoLine>
        <InfoLine iconName="arrow-up-wide-short">
          {workshop.has_prereq ? 'Has prerequisites' : 'No prerequisites'}
        </InfoLine>
      </div>
      <div className={style.footer}>
        <MuiButton
          variant="contained"
          color="primary"
          size="medium"
          disabled={isFull}
          onClick={handleClickLearnMore}
          aria-describedby={titleId}
          className={style.learnMore}
          type="button"
        >
          Learn more
        </MuiButton>
      </div>
    </article>
  );
}
