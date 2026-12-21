/**
 * SimpleDropdown behavior: the DSCO SimpleDropdown tests, ported, then the
 * DOM and ARIA contract consumers and UI tests rely on, including what the
 * deleted DSCO component rendered. Styling is checked by the stories.
 */
import {ThemeProvider} from '@mui/material';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ChangeEvent, useState} from 'react';
import {vi} from 'vitest';

import CdoTheme from '@/themes/code.org';

import SimpleDropdown, {SimpleDropdownProps} from './../index';

const ITEMS = [
  {value: 'option-1', text: 'option1'},
  {value: 'option-2', text: 'option2'},
  {value: 'option-3', text: 'option3'},
];

const renderSimpleDropdown = (props: Partial<SimpleDropdownProps> = {}) =>
  render(
    <ThemeProvider theme={CdoTheme}>
      <SimpleDropdown
        name="dropdown"
        labelText="Label"
        items={ITEMS}
        onChange={() => {}}
        {...props}
      />
    </ThemeProvider>,
  );

const getSelect = () => screen.getByRole<HTMLSelectElement>('combobox');

describe('Design System - SimpleDropdown', () => {
  describe('DSCO SimpleDropdown tests, ported', () => {
    const renderDropdown = (props: Partial<SimpleDropdownProps>) => {
      const Wrapper: React.FC = () => {
        const [dropdownValue, setDropdownValue] = useState<string>(
          props.selectedValue || '',
        );

        const handleChange = (e: ChangeEvent<HTMLSelectElement>) => {
          setDropdownValue(e.target.value);
          props.onChange?.(e);
        };

        return (
          <SimpleDropdown
            {...props}
            name={props.name || 'test-dropdown'}
            labelText={props.labelText || 'Dropdown label'}
            selectedValue={dropdownValue}
            onChange={handleChange}
          />
        );
      };

      return render(
        <ThemeProvider theme={CdoTheme}>
          <Wrapper />
        </ThemeProvider>,
      );
    };

    it('renders with correct text and options', () => {
      renderDropdown({
        name: 'test1-dropdown',
        items: ITEMS,
        labelText: 'Dropdown label',
      });

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(screen.getByText('option1')).toBeInTheDocument();
      expect(screen.getByText('option2')).toBeInTheDocument();
      expect(screen.getByText('option3')).toBeInTheDocument();
    });

    it('renders a helper message', () => {
      renderDropdown({items: ITEMS, helperMessage: 'Helper message'});

      expect(screen.getByText(/helper message/i)).toBeInTheDocument();
    });

    it('renders an error message', () => {
      renderDropdown({items: ITEMS, errorMessage: 'Error message'});

      expect(screen.getByText(/error message/i)).toBeInTheDocument();
    });

    it('renders an error message instead of a helper message if both are passed', () => {
      renderDropdown({
        items: ITEMS,
        errorMessage: 'Error message',
        helperMessage: 'Helper message',
      });

      expect(screen.getByText(/error message/i)).toBeInTheDocument();
      expect(screen.queryByText(/helper message/i)).toBeNull();
    });

    it('changes selected value when one is selected', async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderDropdown({
        name: 'test2-dropdown',
        items: ITEMS,
        labelText: 'Dropdown2 label',
        onChange: spyOnChange,
      });

      const selectElement = getSelect();
      expect(selectElement).toHaveValue('option-1');

      await user.selectOptions(selectElement, 'option-1');
      expect(selectElement).toHaveValue('option-1');
      expect(spyOnChange).toHaveBeenCalledTimes(1);
      expect(spyOnChange).toHaveBeenCalledWith(
        expect.objectContaining({
          target: expect.objectContaining({value: 'option-1'}),
        }),
      );

      await user.selectOptions(selectElement, 'option-2');
      expect(selectElement).toHaveValue('option-2');
      expect(spyOnChange).toHaveBeenCalledTimes(2);
      expect(spyOnChange).toHaveBeenCalledWith(
        expect.objectContaining({
          target: expect.objectContaining({value: 'option-2'}),
        }),
      );
    });

    it("doesn't change value when disabled", async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderDropdown({disabled: true, items: ITEMS, onChange: spyOnChange});

      const selectElement = getSelect();
      expect(selectElement).toBeDisabled();

      await user.selectOptions(selectElement, 'option-2');
      expect(spyOnChange).not.toHaveBeenCalled();
      expect(selectElement).toHaveValue('option-1');
    });

    it("doesn't change value when item is disabled", async () => {
      const user = userEvent.setup();
      const spyOnChange = vi.fn();

      renderDropdown({
        items: [
          {value: 'option-1', text: 'option1'},
          {value: 'option-2', text: 'option2', disabled: true},
          {value: 'option-3', text: 'option3'},
        ],
        onChange: spyOnChange,
      });

      const selectElement = getSelect();
      expect(selectElement.options[1]).toBeDisabled();

      await user.selectOptions(selectElement, 'option-2');
      expect(spyOnChange).not.toHaveBeenCalled();
      expect(selectElement).toHaveValue('option-1');

      await user.selectOptions(selectElement, 'option-3');
      expect(spyOnChange).toHaveBeenCalled();
      expect(selectElement).toHaveValue('option-3');
    });

    it('renders grouped items with correct structure', () => {
      renderDropdown({
        itemGroups: [
          {
            label: 'Group1',
            groupItems: [
              {value: 'option-1', text: 'option1'},
              {value: 'option-2', text: 'option2'},
            ],
          },
          {label: 'Group2', groupItems: [{value: 'option-3', text: 'option3'}]},
        ],
      });

      expect(screen.getByText('Dropdown label')).toBeInTheDocument();
      expect(screen.getAllByRole('group')).toHaveLength(2);
      expect(screen.getByText('option1')).toBeInTheDocument();
      expect(screen.getByText('option2')).toBeInTheDocument();
      expect(screen.getByText('option3')).toBeInTheDocument();
    });
  });

  describe('wrapping label', () => {
    it('wraps the label text, the select and the helper text in one <label>', () => {
      renderSimpleDropdown({helperMessage: 'Help'});

      const label = getSelect().closest('label') as HTMLLabelElement;
      expect(label).toContainElement(screen.getByText('Label'));
      expect(label).toContainElement(screen.getByText('Help'));
    });

    it('wraps the error text in the same <label>', () => {
      renderSimpleDropdown({errorMessage: 'Err'});

      const label = getSelect().closest('label') as HTMLLabelElement;
      expect(label).toContainElement(screen.getByText('Err'));
    });

    it('names the select by the label text', () => {
      renderSimpleDropdown({selectedValue: 'option-2'});

      expect(
        screen.getByRole('combobox', {name: /^Label\b/}),
      ).toBeInTheDocument();
    });

    it('focuses the select when the label text is clicked', async () => {
      const user = userEvent.setup();
      renderSimpleDropdown();

      await user.click(screen.getByText('Label'));
      expect(getSelect()).toHaveFocus();
    });

    it('adds no for, htmlFor or id', () => {
      const {container} = renderSimpleDropdown({helperMessage: 'Help'});

      expect(container.querySelectorAll('[id]')).toHaveLength(0);
      expect(container.querySelectorAll('[for]')).toHaveLength(0);
    });

    it('gives the select only the id the caller passes', () => {
      const {container} = renderSimpleDropdown({id: 'my-select'});

      expect(getSelect()).toHaveAttribute('id', 'my-select');
      expect(container.querySelectorAll('[id]')).toHaveLength(1);
    });

    it('puts className on the wrapping <label>, not on the select', () => {
      renderSimpleDropdown({className: 'consumer-class'});

      const label = getSelect().closest('label') as HTMLLabelElement;
      expect(label).toHaveClass('consumer-class');
      expect(getSelect()).not.toHaveClass('consumer-class');
    });

    it('puts no aria-describedby on the <label>', () => {
      renderSimpleDropdown({'aria-describedby': 'hint', errorMessage: 'Err'});

      const label = getSelect().closest('label') as HTMLLabelElement;
      expect(label).not.toHaveAttribute('aria-describedby');
    });
  });

  describe('select attributes', () => {
    it('passes name, id and selectedValue to the select', () => {
      renderSimpleDropdown({
        name: 'pick',
        id: 'pick-id',
        selectedValue: 'option-2',
      });

      const select = getSelect();
      expect(select).toHaveAttribute('name', 'pick');
      expect(select).toHaveAttribute('id', 'pick-id');
      expect(select).toHaveValue('option-2');
    });

    it('lets a value attribute win over selectedValue', () => {
      renderSimpleDropdown({selectedValue: 'option-2', value: 'option-3'});

      expect(getSelect()).toHaveValue('option-3');
    });

    it('passes style, data, aria and title attributes to the select', () => {
      renderSimpleDropdown({
        style: {width: '5rem'},
        title: 'Pick one',
        'aria-labelledby': 'heading',
        ...({'data-testid': 'the-select'} as object),
      });

      const select = getSelect();
      expect(select).toBe(screen.getByTestId('the-select'));
      expect(select).toHaveStyle({width: '5rem'});
      expect(select).toHaveAttribute('title', 'Pick one');
      expect(select).toHaveAttribute('aria-labelledby', 'heading');
    });

    it('marks the select required without drawing a marker', () => {
      renderSimpleDropdown({required: true});

      expect(getSelect()).toBeRequired();
      expect(screen.queryByText('*')).toBeNull();
      expect(
        (getSelect().closest('label') as HTMLLabelElement).textContent,
      ).not.toContain('*');
    });

    it.each(['xs', 's', 'm', 'l'] as const)(
      'sets no size, color or thickness attribute at size %s',
      size => {
        renderSimpleDropdown({
          size,
          color: 'gray',
          dropdownTextThickness: 'thin',
        });

        const select = getSelect();
        expect(select).not.toHaveAttribute('size');
        expect(select).not.toHaveAttribute('color');
        expect(select).not.toHaveAttribute('dropdownTextThickness');
      },
    );

    it.each([
      [
        'xs',
        'black',
        'MuiInputBase-sizeExtraSmall',
        'MuiInputBase-colorPrimary',
      ],
      ['s', 'gray', 'MuiInputBase-sizeSmall', 'MuiInputBase-colorSecondary'],
      // MUI adds no size class for medium, its default.
      ['m', 'white', undefined, 'MuiInputBase-colorWhite'],
      ['l', 'black', 'MuiInputBase-sizeLarge', 'MuiInputBase-colorPrimary'],
    ] as const)(
      'maps size %s and color %s to the MUI classes',
      (size, color, sizeClass, colorClass) => {
        renderSimpleDropdown({size, color});

        const root = getSelect().parentElement as HTMLElement;
        expect(root).toHaveClass(colorClass);
        expect(
          [...root.classList].filter(c => c.startsWith('MuiInputBase-size')),
        ).toEqual(sizeClass ? [sizeClass] : []);
      },
    );

    it('drops the error state while read-only', () => {
      renderSimpleDropdown({readOnly: true, errorMessage: 'Err'});

      expect(getSelect().parentElement).not.toHaveClass('Mui-error');
    });

    it('renders the items as options, in order', () => {
      renderSimpleDropdown();

      expect(
        within(getSelect())
          .getAllByRole('option')
          .map(option => [option.getAttribute('value'), option.textContent]),
      ).toEqual(ITEMS.map(({value, text}) => [value, text]));
    });

    it('ignores items when itemGroups has an entry', () => {
      renderSimpleDropdown({
        items: ITEMS,
        itemGroups: [
          {label: 'Only', groupItems: [{value: 'g-1', text: 'grouped'}]},
        ],
      });

      expect(screen.getByRole('group', {name: 'Only'})).toBeInTheDocument();
      expect(within(getSelect()).getAllByRole('option')).toHaveLength(1);
      expect(screen.queryByText('option1')).toBeNull();
    });

    it('renders items when itemGroups is empty', () => {
      renderSimpleDropdown({items: ITEMS, itemGroups: []});

      expect(within(getSelect()).getAllByRole('option')).toHaveLength(3);
      expect(screen.queryByRole('group')).toBeNull();
    });
  });

  describe('hidden label', () => {
    it('draws no label text and names the select by labelText', () => {
      renderSimpleDropdown({isLabelVisible: false, labelText: 'Hidden'});

      expect(getSelect()).toHaveAttribute('aria-label', 'Hidden');
      expect(
        (getSelect().closest('label') as HTMLLabelElement).textContent,
      ).not.toContain('Hidden');
    });

    it("lets the caller's aria-label win", () => {
      renderSimpleDropdown({
        isLabelVisible: false,
        labelText: 'Hidden',
        'aria-label': 'Caller',
      });

      expect(getSelect()).toHaveAttribute('aria-label', 'Caller');
    });

    it('sets no aria-label while the label is visible', () => {
      renderSimpleDropdown();

      expect(getSelect()).not.toHaveAttribute('aria-label');
    });
  });

  describe('events and focus', () => {
    it('calls onChange with the native change event of the select', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderSimpleDropdown({onChange});

      await user.selectOptions(getSelect(), 'option-2');

      const [event] = onChange.mock.calls[0];
      expect(event.type).toBe('change');
      expect(event.target).toBe(getSelect());
      expect(event.nativeEvent).toBeInstanceOf(Event);
    });

    it('calls onKeyDown, onFocus, onBlur and onClick from the select', async () => {
      const user = userEvent.setup();
      const handlers = {
        onKeyDown: vi.fn(),
        onFocus: vi.fn(),
        onBlur: vi.fn(),
        onClick: vi.fn(),
      };
      renderSimpleDropdown(handlers);

      await user.tab();
      await user.keyboard('{ArrowDown}');
      await user.tab();
      await user.click(getSelect());

      expect(handlers.onFocus).toHaveBeenCalled();
      expect(handlers.onKeyDown).toHaveBeenCalled();
      expect(handlers.onBlur).toHaveBeenCalled();
      expect(handlers.onClick).toHaveBeenCalled();
      expect(handlers.onKeyDown.mock.calls[0][0].target).toBe(getSelect());
    });

    it('lets Tab reach the select and nothing else', async () => {
      const user = userEvent.setup();
      renderSimpleDropdown({
        helperMessage: 'Help',
        iconLeft: {iconName: 'smile'},
      });

      await user.tab();
      expect(getSelect()).toHaveFocus();
      await user.tab();
      expect(document.body).toHaveFocus();
    });

    it('takes no initial focus', () => {
      renderSimpleDropdown();

      expect(document.body).toHaveFocus();
    });

    it('logs no warning or error on render', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      renderSimpleDropdown({
        helperMessage: 'Help',
        helperIcon: {iconName: 'info-circle'},
        iconLeft: {iconName: 'smile'},
        size: 'xs',
        color: 'gray',
      });

      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      warn.mockRestore();
      error.mockRestore();
    });

    it('warns once that the white variant is deprecated', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const {rerender} = renderSimpleDropdown({color: 'white'});
      rerender(
        <ThemeProvider theme={CdoTheme}>
          <SimpleDropdown
            name="dropdown"
            labelText="Label"
            items={ITEMS}
            onChange={() => {}}
            color="white"
            helperMessage="Rerendered"
          />
        </ThemeProvider>,
      );

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/`white` variant is deprecated/);
      warn.mockRestore();
    });
  });

  describe('icons', () => {
    it('hides the chevron from assistive technology', () => {
      renderSimpleDropdown();

      const chevron = getSelect().nextElementSibling as HTMLElement;
      expect(chevron).toHaveAttribute('aria-hidden', 'true');
      expect(chevron).toBeEmptyDOMElement();
    });

    it('hides iconLeft from assistive technology, before the select', () => {
      renderSimpleDropdown({iconLeft: {iconName: 'smile'}});

      const icon = screen.getByTestId('font-awesome-v6-icon');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon.nextElementSibling).toBe(getSelect());
    });

    it('shows the helper text after its icon, the icon hidden', () => {
      renderSimpleDropdown({
        helperMessage: 'Help',
        helperIcon: {iconName: 'info-circle'},
      });

      const icon = screen.getByTestId('font-awesome-v6-icon');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon.nextElementSibling).toBe(screen.getByText('Help'));
    });

    it('shows the helper icon without a helper message', () => {
      renderSimpleDropdown({helperIcon: {iconName: 'info-circle'}});

      expect(screen.getByTestId('font-awesome-v6-icon')).toBeInTheDocument();
    });

    it("keeps a caller's aria-hidden on the helper icon", () => {
      renderSimpleDropdown({
        helperMessage: 'Help',
        helperIcon: {
          iconName: 'info-circle',
          'aria-hidden': false,
          title: 'Info',
        },
      });

      expect(screen.getByTestId('font-awesome-v6-icon')).toHaveAttribute(
        'aria-hidden',
        'false',
      );
    });

    it('hides the error icon from assistive technology', () => {
      renderSimpleDropdown({errorMessage: 'Err'});

      expect(screen.getByTestId('font-awesome-v6-icon')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    });
  });

  describe('helper and error text', () => {
    it('replaces the helper text with the error text', () => {
      renderSimpleDropdown({helperMessage: 'Help', errorMessage: 'Err'});

      expect(screen.getByText('Err')).toBeVisible();
      expect(screen.queryByText('Help')).toBeNull();
    });

    it('names the select with the error text once and marks it invalid', () => {
      renderSimpleDropdown({errorMessage: 'Err'});

      expect(getSelect()).toHaveAccessibleName(/^Label\b.*\bErr$/);
      expect(getSelect()).toHaveAccessibleDescription('');
      expect(getSelect()).toHaveAttribute('aria-invalid', 'true');
    });

    it.each([
      ['error', {errorMessage: 'Err'}, 'Err'],
      ['helper', {helperMessage: 'Help'}, 'Help'],
      [
        'error over helper',
        {errorMessage: 'Err', helperMessage: 'Help'},
        'Err',
      ],
    ] as const)(
      'describes the select by the %s text when the label is hidden',
      (_, props, text) => {
        renderSimpleDropdown({
          ...props,
          isLabelVisible: false,
          'aria-describedby': 'x',
        });

        expect(getSelect()).toHaveAccessibleName('Label');
        const ids = (getSelect().getAttribute('aria-describedby') ?? '').split(
          ' ',
        );
        expect(document.getElementById(ids[0])).toHaveTextContent(text);
        expect(ids.slice(1)).toEqual(['x']);
      },
    );

    it("keeps only the caller's aria-describedby with an error", () => {
      renderSimpleDropdown({
        errorMessage: 'Err',
        'aria-describedby': 'hint-1 hint-2',
      });

      expect(getSelect()).toHaveAttribute('aria-describedby', 'hint-1 hint-2');
    });

    it("keeps the caller's aria-describedby and aria-invalid without an error", () => {
      renderSimpleDropdown({
        'aria-describedby': 'hint',
        'aria-invalid': 'true',
      });

      expect(getSelect()).toHaveAttribute('aria-describedby', 'hint');
      expect(getSelect()).toHaveAttribute('aria-invalid', 'true');
    });

    it('leaves aria-invalid and aria-describedby off without an error', () => {
      renderSimpleDropdown({helperMessage: 'Help'});

      expect(getSelect()).not.toHaveAttribute('aria-invalid');
      expect(getSelect()).not.toHaveAttribute('aria-describedby');
    });
  });

  describe('disabled and read-only', () => {
    it('disables the select and keeps the helper text', () => {
      renderSimpleDropdown({disabled: true, helperMessage: 'Help'});

      expect(getSelect()).toBeDisabled();
      expect(screen.getByText('Help')).toBeVisible();
    });

    it('skips the disabled select when tabbing', async () => {
      const user = userEvent.setup();
      renderSimpleDropdown({disabled: true});

      await user.tab();
      expect(document.body).toHaveFocus();
    });

    it('renders read-only as a disabled select with no readonly attribute', () => {
      renderSimpleDropdown({readOnly: true});

      expect(getSelect()).toBeDisabled();
      expect(getSelect()).not.toHaveAttribute('readonly');
    });

    it('keeps a read-only select out of reach of the user', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderSimpleDropdown({readOnly: true, onChange});

      await user.tab();
      expect(document.body).toHaveFocus();
      await user.selectOptions(getSelect(), 'option-2');
      expect(onChange).not.toHaveBeenCalled();
      expect(getSelect()).toHaveValue('option-1');
    });

    it('still shows and names a read-only error', () => {
      renderSimpleDropdown({readOnly: true, errorMessage: 'Err'});

      expect(screen.getByText('Err')).toBeVisible();
      expect(getSelect()).toHaveAccessibleName(/\bErr$/);
      expect(getSelect()).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('styleAsFormField', () => {
    it('keeps the select, its value and its name', () => {
      renderSimpleDropdown({
        styleAsFormField: true,
        selectedValue: 'option-2',
        helperMessage: 'Help',
      });

      expect(getSelect()).toHaveValue('option-2');
      expect(getSelect()).toHaveAttribute('name', 'dropdown');
      expect(screen.getByText('Help')).toBeVisible();
    });
  });

  describe('matches what the DSCO SimpleDropdown rendered', () => {
    // aria-describedby and aria-invalid are the legacy defect fixes; the tests
    // above pin them.
    const contract = (container: HTMLElement) => {
      const select = container.querySelector('select') as HTMLSelectElement;
      const attributes = Object.fromEntries(
        [...select.attributes]
          .filter(
            a =>
              !['class', 'aria-describedby', 'aria-invalid'].includes(a.name),
          )
          .map(a => [a.name, a.value]),
      );
      let name = '';
      within(container).getByRole('combobox', {
        name: (computed: string) => ((name = computed), true),
      });
      const label = select.closest('label') as HTMLLabelElement;
      return {
        attributes,
        name,
        value: select.value,
        options: [...select.querySelectorAll('optgroup, option')].map(o =>
          [o.tagName, o.getAttribute('label'), o.textContent].join('|'),
        ),
        labelText: label.textContent,
        labelHasClass: label.classList.contains('c'),
        focusable: select.tabIndex >= 0 && !select.disabled,
      };
    };

    type Contract = ReturnType<typeof contract>;

    // Recorded from the DSCO component before its source was deleted.
    const DSCO: Contract = {
      attributes: {name: 'dropdown'},
      name: 'Label',
      value: 'option-1',
      options: ['OPTION||option1', 'OPTION||option2', 'OPTION||option3'],
      labelText: 'Labeloption1option2option3',
      labelHasClass: false,
      focusable: true,
    };

    it.each<[string, Partial<SimpleDropdownProps>, Partial<Contract>]>([
      ['default', {}, {}],
      [
        'hidden label',
        {isLabelVisible: false},
        {
          attributes: {name: 'dropdown', 'aria-label': 'Label'},
          labelText: 'option1option2option3',
        },
      ],
      [
        'error',
        {errorMessage: 'Err'},
        {name: 'Label Err', labelText: 'Labeloption1option2option3Err'},
      ],
      [
        'hidden label and aria-label',
        {isLabelVisible: false, 'aria-label': 'A'},
        {
          attributes: {name: 'dropdown', 'aria-label': 'A'},
          name: 'A',
          labelText: 'option1option2option3',
        },
      ],
      [
        'helper',
        {helperMessage: 'Help'},
        {name: 'Label Help', labelText: 'Labeloption1option2option3Help'},
      ],
      [
        'helper icon',
        {helperMessage: 'Help', helperIcon: {iconName: 'info-circle'}},
        {name: 'Label Help', labelText: 'Labeloption1option2option3Help'},
      ],
      [
        'error and helper',
        {errorMessage: 'Err', helperMessage: 'Help'},
        {name: 'Label Err', labelText: 'Labeloption1option2option3Err'},
      ],
      [
        'disabled',
        {disabled: true},
        {attributes: {name: 'dropdown', disabled: ''}, focusable: false},
      ],
      [
        'read-only',
        {readOnly: true, errorMessage: 'Err'},
        {
          attributes: {name: 'dropdown', disabled: ''},
          name: 'Label Err',
          labelText: 'Labeloption1option2option3Err',
          focusable: false,
        },
      ],
      [
        'required',
        {required: true},
        {attributes: {name: 'dropdown', required: ''}},
      ],
      ['iconLeft', {iconLeft: {iconName: 'smile'}}, {}],
      [
        'groups',
        {
          itemGroups: [
            {label: 'G1', groupItems: [{value: 'a', text: 'A'}]},
            {
              label: 'G2',
              groupItems: [{value: 'b', text: 'B', disabled: true}],
            },
          ],
        },
        {
          value: 'a',
          options: ['OPTGROUP|G1|A', 'OPTION||A', 'OPTGROUP|G2|B', 'OPTION||B'],
          labelText: 'LabelAB',
        },
      ],
      [
        'everything else',
        {
          id: 'f',
          selectedValue: 'option-2',
          size: 'xs',
          color: 'gray',
          dropdownTextThickness: 'thin',
          styleAsFormField: true,
          className: 'c',
          style: {width: '5rem'},
          title: 't',
          'aria-describedby': 'x',
        },
        {
          attributes: {
            name: 'dropdown',
            id: 'f',
            style: 'width: 5rem;',
            title: 't',
          },
          value: 'option-2',
          labelHasClass: true,
        },
      ],
    ])('%s', (_, props, dsco) => {
      const {container} = renderSimpleDropdown(props);

      expect(contract(container)).toEqual({...DSCO, ...dsco});
    });
  });

  describe('shared globals', () => {
    it('leaves <html> and <body> as it found them when two dropdowns unmount out of order', () => {
      const before = {
        html: document.documentElement.getAttributeNames(),
        body: document.body.getAttributeNames(),
        bodyStyle: document.body.getAttribute('style'),
      };
      const first = renderSimpleDropdown({name: 'a'});
      const second = renderSimpleDropdown({name: 'b'});

      first.unmount();
      second.unmount();

      expect({
        html: document.documentElement.getAttributeNames(),
        body: document.body.getAttributeNames(),
        bodyStyle: document.body.getAttribute('style'),
      }).toEqual(before);
    });
  });

  describe('exports', () => {
    it('exports the wrapper under its plain names only', async () => {
      const subpath = await import('./../index');
      const entry = await import('./../../index');

      expect(Object.keys(subpath).sort()).toEqual([
        'SimpleDropdown',
        'default',
      ]);
      expect(subpath.default).toBe(SimpleDropdown);
      expect(entry.SimpleDropdown).toBe(SimpleDropdown);
      expect(Object.keys(entry)).not.toContain('MuiSimpleDropdown');
    });
  });
});
