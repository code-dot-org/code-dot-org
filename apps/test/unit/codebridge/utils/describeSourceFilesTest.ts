import {
  describeSourceFiles,
  hiddenFilePaths,
} from '@codebridge/utils/describeSourceFiles';

import {MultiFileSource, ProjectFileType} from '@cdo/apps/lab2/types';

const source: MultiFileSource = {
  folders: {f1: {id: 'f1', name: 'css', parentId: '0'}},
  files: {
    a: {id: 'a', name: 'index.html', contents: '<p>hi</p>', folderId: '0'},
    b: {id: 'b', name: 'style.css', contents: 'p{}', folderId: 'f1'},
    c: {
      id: 'c',
      name: 'check.js',
      contents: 'x',
      folderId: '0',
      type: ProjectFileType.VALIDATION,
    },
    d: {id: 'd', name: 'cat.png', contents: '', folderId: '0', url: 'http://i'},
    e: {id: 'e', name: 'notes.txt', contents: 'n', folderId: '0'},
  },
};

describe('describeSourceFiles', () => {
  it('fences each readable file under its path and names images by path', () => {
    expect(describeSourceFiles(source)).toBe(
      [
        'filename: index.html\n```\n<p>hi</p>\n```',
        'filename: /css/style.css\n```\np{}\n```',
        'image: cat.png',
        'filename: notes.txt\n```\nn\n```',
      ].join('\n\n')
    );
  });

  it('fences nothing for an empty file', () => {
    const empty: MultiFileSource = {
      folders: {},
      files: {a: {id: 'a', name: 'blank.css', contents: '', folderId: '0'}},
    };
    expect(describeSourceFiles(empty)).toBe('filename: blank.css\n');
  });

  it('always leaves out validation and system support files', () => {
    const withSystemSupport: MultiFileSource = {
      folders: {},
      files: {
        ...source.files,
        f: {
          id: 'f',
          name: 'grid.json',
          contents: '[]',
          folderId: '0',
          type: ProjectFileType.SYSTEM_SUPPORT,
        },
      },
    };
    const out = describeSourceFiles(withSystemSupport);
    expect(out).not.toContain('check.js');
    expect(out).not.toContain('grid.json');
  });

  describe('support files', () => {
    const withSupport: MultiFileSource = {
      folders: source.folders,
      files: {
        a: {id: 'a', name: 'script.js', contents: 'go();', folderId: '0'},
        b: {
          id: 'b',
          name: 'helpers.js',
          contents: 'function go() {}',
          folderId: 'f1',
          type: ProjectFileType.SUPPORT,
        },
        c: {
          id: 'c',
          name: 'hero.png',
          contents: '',
          folderId: '0',
          url: 'http://i',
          type: ProjectFileType.SUPPORT,
        },
        d: {
          id: 'd',
          name: 'plan.md',
          contents: 'plan',
          folderId: '0',
          type: ProjectFileType.SUPPORT,
        },
      },
    };

    it('marks them as not visible to the student', () => {
      expect(
        describeSourceFiles(withSupport, {excludeExtensions: ['md']})
      ).toBe(
        [
          'filename: script.js\n```\ngo();\n```',
          '/css/helpers.js is not visible to the student:\nfilename: /css/helpers.js\n```\nfunction go() {}\n```',
          'hero.png is not visible to the student:\nimage: hero.png',
        ].join('\n\n')
      );
    });

    it('lists the paths of the ones it describes', () => {
      expect(hiddenFilePaths(withSupport, ['md'])).toEqual([
        '/css/helpers.js',
        'hero.png',
      ]);
      expect(hiddenFilePaths(source)).toEqual([]);
    });
  });

  it('leaves out excluded extensions', () => {
    expect(
      describeSourceFiles(source, {excludeExtensions: ['txt']})
    ).not.toContain('notes.txt');
  });

  it('truncates each file and stops at the total budget', () => {
    const out = describeSourceFiles(source, {
      maxFileChars: 3,
      maxTotalChars: 60,
    });
    expect(out).toContain('```\n<p>\n```');
    expect(out).not.toContain('style.css');
  });
});
