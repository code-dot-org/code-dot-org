import {shallow, mount} from 'enzyme'; // eslint-disable-line no-restricted-imports
import React from 'react';

import EnhancedSafeMarkdown, {
  ClickableTextWrapper,
  ExpandableImagesWrapper,
  UnconnectedExpandableImagesWrapper,
} from '@cdo/apps/templates/EnhancedSafeMarkdown';
import SafeMarkdown from '@cdo/apps/templates/SafeMarkdown';
import * as expandableImages from '@cdo/apps/templates/utils/expandableImages';

describe('EnhancedSafeMarkdown', () => {
  it('renders SafeMarkdown by default', () => {
    const wrapper = shallow(<EnhancedSafeMarkdown markdown="test" />);
    expect(wrapper.equals(<SafeMarkdown markdown="test" />)).toBe(true);
  });

  it('renders SafeMarkdown by default with class name', () => {
    const wrapper = shallow(
      <EnhancedSafeMarkdown markdown="test" className="class test" />
    );
    expect(
      wrapper.equals(<SafeMarkdown markdown="test" className="class test" />)
    ).toBe(true);
  });

  it('wraps output in enhancements as specified', () => {
    const wrapper = shallow(
      <EnhancedSafeMarkdown markdown="test" expandableImages />
    );
    expect(
      wrapper.equals(
        <ExpandableImagesWrapper>
          <SafeMarkdown markdown="test" />
        </ExpandableImagesWrapper>
      )
    ).toBe(true);
  });

  describe('ClickableTextWrapper', () => {
    const pressKey = (element, key) => {
      const event = new KeyboardEvent('keydown', {key, cancelable: true});
      element.dispatchEvent(event);
      return event;
    };

    it('activates on Enter and Space, and Space does not scroll', () => {
      const onClick = jest.fn();
      const wrapper = mount(
        <ClickableTextWrapper handleInstructionsTextClick={onClick}>
          <div>
            <b className="clickable-text" data-id="hint" />
          </div>
        </ClickableTextWrapper>
      );
      const text = wrapper.getDOMNode().querySelector('b');
      expect(text.getAttribute('role')).toBe('button');

      pressKey(text, 'Enter');
      expect(onClick).toHaveBeenCalledWith('hint');

      const space = pressKey(text, ' ');
      expect(onClick).toHaveBeenCalledTimes(2);
      expect(space.defaultPrevented).toBe(true);

      pressKey(text, 'a');
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('is plain text while disabled', () => {
      const onClick = jest.fn();
      const wrapper = mount(
        <ClickableTextWrapper handleInstructionsTextClick={onClick} disabled>
          <div>
            <b className="clickable-text" data-id="hint" />
          </div>
        </ClickableTextWrapper>
      );
      const text = wrapper.getDOMNode().querySelector('b');
      expect(text.getAttribute('role')).toBeNull();
      expect(text.getAttribute('tabIndex')).toBeNull();
      expect(text.className).toContain('clickable-text-inert');
      text.click();
      pressKey(text, 'Enter');
      expect(onClick).not.toHaveBeenCalled();

      wrapper.setProps({disabled: false});
      expect(text.getAttribute('role')).toBe('button');
      expect(text.className).not.toContain('clickable-text-inert');
      text.click();
      expect(onClick).toHaveBeenCalledWith('hint');
    });
  });

  describe('ExpandableImagesWrapper', () => {
    it('renders expandable images', () => {
      const renderSpy = jest
        .spyOn(expandableImages, 'renderExpandableImages')
        .mockClear();
      // We use mount rather than shallow here because renderExpandableImages
      // expects an actual node as an argument
      mount(
        <UnconnectedExpandableImagesWrapper showImageDialog={() => {}}>
          <span className="expandable-image" />
        </UnconnectedExpandableImagesWrapper>
      );
      expect(renderSpy).toHaveBeenCalledTimes(1);
      renderSpy.mockRestore();
    });
  });
});
