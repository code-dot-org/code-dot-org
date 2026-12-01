import {Typography} from '@mui/material';
import {createFileRoute, notFound, useRouter} from '@tanstack/react-router';
import {useCallback, useMemo, useState} from 'react';

import {
  DashboardApiClient,
  coursesKeys,
  levelsKeys,
} from '@code-dot-org/core/api';
import {Lab} from '@code-dot-org/lab/host';

import {useAuth} from '@/modules/auth';
import FullHeightLabFrame from '@/modules/labs/router/FullHeightLabFrame';
import {getLabEntrypointByAppName} from '@/modules/labs/router/getLabEntrypointByAppName';
import LevelNavigation from '@/modules/labs/router/LevelNavigation';
import {
  CourseLevelNotFoundError,
  nextDestination,
  resolveCourseLevel,
} from '@/modules/labs/router/resolveCourseLevel';
import {cacheCourseResources} from '@/modules/offline/courseCache';
import {getCourseResourceUrls} from '@/modules/offline/courseResources';
import DownloadCourseButton from '@/modules/offline/DownloadCourseButton';
import queryClient from '@/modules/router/queryClient';
// Register fish/standalone_video level kinds before the loader fetches level
// properties, so per-level fields (mode, displayName) survive the parse.
import '@/modules/labs/oceans/levelKinds';

// Lazy, once. Memoizing the promise — rather than a boolean flipped before the
// await resolves — means concurrent callers await the same in-flight
// registration instead of racing past a half-set flag.
const registration: {promise?: Promise<void>} = {};
function registerCourseFixtures(): Promise<void> {
  return (registration.promise ??= (async () => {
    const [{registerMockFixture}, {oceansCourseFixtures}] = await Promise.all([
      import('@code-dot-org/core/api/mocks'),
      import('@/modules/labs/oceans/fixtures'),
    ]);
    oceansCourseFixtures.forEach(route => registerMockFixture(route));
  })());
}

export const Route = createFileRoute(
  '/courses/$courseName/units/$unitPosition/lessons/$lessonPosition/levels/$levelPosition',
)({
  loader: async ({params}) => {
    const {
      courseName,
      lessonPosition: lessonPosStr,
      levelPosition: levelPosStr,
    } = params;
    const unitPosition = parseInt(params.unitPosition, 10);
    const lessonPosition = parseInt(lessonPosStr, 10);
    const levelPosition = parseInt(levelPosStr, 10);
    if (
      !Number.isInteger(unitPosition) ||
      !Number.isInteger(lessonPosition) ||
      !Number.isInteger(levelPosition)
    ) {
      throw notFound();
    }

    if (import.meta.env.VITE_API_MODE === 'msw') {
      await registerCourseFixtures();
    }

    const structure = await queryClient.ensureQueryData({
      queryKey: coursesKeys.structure(courseName, unitPosition),
      queryFn: () =>
        DashboardApiClient.courses.getScriptStructure({
          course: courseName,
          unitPosition,
        }),
    });

    const scriptName = structure.lessons.find(
      l => l.position === lessonPosition,
    )?.script_name;
    if (!scriptName) {
      throw notFound();
    }

    // Keyed by lesson so every level in the lesson shares one cached fetch.
    const levelPropertiesMap = await queryClient.ensureQueryData({
      queryKey: levelsKeys.properties(
        undefined,
        undefined,
        scriptName,
        lessonPosition,
      ),
      queryFn: () =>
        DashboardApiClient.levels.getLevelProperties({
          scriptName,
          lessonPosition,
        }),
    });

    if (courseName === 'oceans') {
      const lessonLevels = structure.lessons.find(
        lesson => lesson.position === lessonPosition,
      )?.levels;
      if (lessonLevels) {
        const resourceUrls = getCourseResourceUrls({
          courseName,
          unitPosition,
          lessonPosition,
          scriptName,
          levels: lessonLevels,
        });
        await cacheCourseResources(resourceUrls, [
          {url: resourceUrls[0], data: structure},
          {url: resourceUrls[1], data: levelPropertiesMap},
        ]).catch(() => undefined);
      }
    }

    const resolved = (() => {
      try {
        return resolveCourseLevel(
          structure,
          levelPropertiesMap,
          lessonPosition,
          levelPosition,
        );
      } catch (error) {
        // Only a genuine position-not-found becomes a 404; unexpected errors
        // (bugs, malformed data) propagate instead of masquerading as notFound.
        if (error instanceof CourseLevelNotFoundError) {
          throw notFound();
        }
        throw error;
      }
    })();

    const LabEntrypoint = getLabEntrypointByAppName(
      resolved.properties.appName,
    );

    return {resolved, LabEntrypoint};
  },
  // The lab is full-bleed and fills the viewport itself (FullHeightLabFrame);
  // suppress the global StudioFooter so it doesn't sit below the fold.
  staticData: {hideFooter: true},
  // Preserve the whole query string. The oceans lab reads its own URL flags
  // (?guide, ?testFreeze, ?tts) straight from location.search, so we must not
  // strip to a known subset — pass search through untouched.
  validateSearch: (search: Record<string, unknown>) => search,
  // Title is set here, not in a component effect: HeadContent manages it per
  // matched route, so it needs no cleanup and is restored on navigation.
  head: ({loaderData}) => {
    const props = loaderData?.resolved.properties as
      | {displayName?: string}
      | undefined;
    const name =
      props?.displayName ?? loaderData?.resolved.scriptTitle ?? 'CodeAI';
    return {meta: [{title: `${name} | CodeAI`}]};
  },
  component: CourseLevelRoute,
  notFoundComponent: () => (
    // h1: this is the only heading on the page when the not-found state renders.
    <Typography variant="h5" component="h1" sx={{p: 4}}>
      Level not found.
    </Typography>
  ),
});

function CourseLevelRoute() {
  const {resolved, LabEntrypoint} = Route.useLoaderData();
  const {courseName, unitPosition, lessonPosition} = Route.useParams();
  const router = useRouter();
  const auth = useAuth();
  const [completedOffline, setCompletedOffline] = useState(false);
  const offlineUrls = useMemo(
    () =>
      getCourseResourceUrls({
        courseName,
        unitPosition: Number(unitPosition),
        lessonPosition: Number(lessonPosition),
        scriptName: resolved.scriptName,
        levels: resolved.levels,
      }),
    [
      courseName,
      lessonPosition,
      resolved.levels,
      resolved.scriptName,
      unitPosition,
    ],
  );

  const onContinue = useCallback(async () => {
    try {
      await DashboardApiClient.activities.reportMilestone({
        // `userId` is a required positional segment of the milestone route that
        // the controller never reads — identity comes from `current_user`
        // (session). Pass 0 so the real id is never exposed in a network
        // intercept. Dropping the segment from the route is a follow-up.
        userId: 0,
        scriptLevelId: resolved.scriptLevelId,
        levelId: resolved.levelId,
        result: true,
      });
    } catch {
      // Progress is best-effort: a failed report must not strand the user, so
      // fall through to navigation regardless.
    }

    const dest = nextDestination(resolved);
    if ('to' in dest) {
      router.navigate({to: dest.to});
    } else if (auth.status === 'offline') {
      setCompletedOffline(true);
    } else {
      window.location.href = dest.href;
    }
  }, [auth.status, resolved, router]);

  return (
    <FullHeightLabFrame>
      {courseName === 'oceans' && (
        <DownloadCourseButton
          courseName={resolved.scriptTitle}
          urls={offlineUrls}
        />
      )}
      {completedOffline && (
        <Typography role="status" sx={{px: 2, py: 1}}>
          Lesson complete. Progress was not saved while offline.
        </Typography>
      )}
      <LevelNavigation
        currentPosition={resolved.position}
        levels={resolved.levels}
      />
      <Lab
        levelId={resolved.levelId}
        levelPropertiesMap={{[String(resolved.levelId)]: resolved.properties}}
      >
        {LabEntrypoint ? (
          <LabEntrypoint onContinue={onContinue} />
        ) : (
          // h1: this is the only heading visible when no lab entrypoint exists.
          <Typography variant="h6" component="h1" sx={{p: 4}}>
            Unsupported level type: {resolved.properties.appName}
          </Typography>
        )}
      </Lab>
    </FullHeightLabFrame>
  );
}
