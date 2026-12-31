import {Typography} from '@mui/material';
import PropTypes from 'prop-types';
import React from 'react';

import CurriculumCatalogCard from '@cdo/apps/templates/curriculumCatalog/CurriculumCatalogCard';

import style from './recommended-courses-banner.module.scss';

// The banner is laid out for one row of cards; the DCDO list can hold more.
const MAX_RECOMMENDED_COURSES = 3;

export default function RecommendedCoursesBanner({
  recommendedCourses,
  isEnglish,
  assignedCourseOfferingId,
  onAssignClick,
}) {
  // The catalog skips these too: a card needs grades and a course page.
  const displayableCourses = recommendedCourses
    .filter(course => !!course.grade_levels && !!course.course_version_path)
    .slice(0, MAX_RECOMMENDED_COURSES);
  if (displayableCourses.length === 0) {
    return null;
  }

  return (
    <div className={style.banner}>
      <Typography variant="body3" component="h4" className={style.heading}>
        Recommended for you
      </Typography>
      <div className={style.cards}>
        {displayableCourses.map(course => (
          <CurriculumCatalogCard
            key={course.key}
            courseKey={course.key}
            courseDisplayName={course.display_name}
            courseDisplayNameWithLatestYear={
              course.display_name_with_latest_year
            }
            imageSrc={course.image || undefined}
            duration={course.duration}
            gradesArray={course.grade_levels.split(',')}
            subjects={course.school_subject?.split(',').filter(Boolean)}
            topics={course.cs_topic?.split(',')}
            aiChatToolsDependency={course.ai_chat_tools_dependency}
            isTranslated={course.is_translated}
            isEnglish={isEnglish}
            pathToCourse={course.course_version_path}
            courseVersionId={course.course_version_id}
            courseId={course.course_id}
            courseOfferingId={course.course_offering_id}
            handleSetExpandedCardKey={() => {}}
            isSignedOut={false}
            isTeacher
            isRecommendedCard
            isRecommendedCardAssigned={
              course.course_offering_id === assignedCourseOfferingId
            }
            onRecommendedAssignClick={() => onAssignClick(course)}
          />
        ))}
      </div>
    </div>
  );
}

RecommendedCoursesBanner.propTypes = {
  // Course hashes from CourseOffering#summarize_for_catalog.
  recommendedCourses: PropTypes.arrayOf(PropTypes.object).isRequired,
  isEnglish: PropTypes.bool.isRequired,
  assignedCourseOfferingId: PropTypes.number,
  onAssignClick: PropTypes.func.isRequired,
};
