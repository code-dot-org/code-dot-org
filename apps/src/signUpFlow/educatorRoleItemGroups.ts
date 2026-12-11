import {EducatorRoles} from '@cdo/generated-scripts/sharedConstants';

import locale from './locale';

// Kept out of FinishTeacherAccount.tsx: importing that page pulls in
// signUpFlowStyles.module.scss, whose bare element selectors restyle every
// label and input on the importing page.
export const roleItemGroups = [
  {
    label: '',
    groupItems: [{value: '', text: locale.select_a_role()}],
  },
  ...Object.entries(
    EducatorRoles.reduce((groups, {category, value}) => {
      const text = locale[value]?.() ?? '';
      const categoryLabel = locale[category]?.() ?? '';
      groups[categoryLabel] = groups[categoryLabel] ?? [];
      groups[categoryLabel].push({value, text});
      return groups;
    }, {} as Record<string, {value: string; text: string}[]>)
  ).map(([label, groupItems]) => ({label, groupItems})),
];
