import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Typography} from '@mui/material';
import React from 'react';

import style from './workshopCatalogEmptyState.module.scss';

interface WorkshopCatalogEmptyStateProps {
  zipSearched: boolean;
}

export default function WorkshopCatalogEmptyState({
  zipSearched,
}: WorkshopCatalogEmptyStateProps) {
  return (
    <div className={style.emptyState}>
      <div className={style.iconWrap}>
        <FontAwesomeV6Icon iconName="calendar-xmark" aria-hidden />
      </div>
      <div className={style.text}>
        <Typography variant="h6" component="h2" className={style.heading}>
          No workshops found
        </Typography>
        <Typography variant="body3" className={style.description}>
          {zipSearched
            ? 'There are no upcoming regional or national workshops. Workshops are always being added, check back again soon.'
            : 'There are no upcoming national workshops. Enter your school ZIP code above to see if there are upcoming regional workshops.'}
        </Typography>
      </div>
    </div>
  );
}
