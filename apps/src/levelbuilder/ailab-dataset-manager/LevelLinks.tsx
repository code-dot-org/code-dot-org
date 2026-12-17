import Link from '@code-dot-org/component-library/link';
import React from 'react';

import styles from './level-links.module.scss';

export interface NamingLevel {
  name: string;
  editPath: string;
  isLegacy: boolean;
}

interface LevelLinksProps {
  levels: NamingLevel[];
}

const LevelLinks: React.FunctionComponent<LevelLinksProps> = ({levels}) => {
  const links = levels.map(level => (
    <Link
      key={level.editPath}
      href={level.editPath}
      text={level.isLegacy ? `${level.name} (legacy)` : level.name}
      size="s"
    />
  ));

  if (links.length === 0) {
    return <>None</>;
  }
  if (links.length === 1) {
    return links[0];
  }
  return (
    <details>
      <summary>{links.length} levels</summary>
      <ul className={styles.levels}>
        {links.map(link => (
          <li key={link.key}>{link}</li>
        ))}
      </ul>
    </details>
  );
};

export default LevelLinks;
