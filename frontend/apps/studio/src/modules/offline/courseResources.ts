interface CourseLevelPath {
  path: string;
}

interface CourseResourceParams {
  courseName: string;
  unitPosition: number;
  lessonPosition: number;
  scriptName: string;
  levels: readonly CourseLevelPath[];
}

const STUDIO_BASE_PATH = '/frontend-studio';

/** Build the public curriculum URLs needed to reopen one course lesson. */
export function getCourseResourceUrls({
  courseName,
  unitPosition,
  lessonPosition,
  scriptName,
  levels,
}: CourseResourceParams): string[] {
  const levelPaths = levels.map(({path}) => {
    const routePath = path.startsWith('/') ? path : `/${path}`;
    return `${STUDIO_BASE_PATH}${routePath}`;
  });

  return [
    `/api/script_structure/courses/${encodeURIComponent(courseName)}/units/${unitPosition}`,
    `/s/${encodeURIComponent(scriptName)}/lessons/${lessonPosition}/level_properties`,
    ...levelPaths,
  ];
}
