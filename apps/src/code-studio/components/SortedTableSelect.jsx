import Checkbox from '@code-dot-org/component-library/checkbox';
import {MuiSimpleDropdown as SimpleDropdown} from '@code-dot-org/component-library/dropdown/simpleDropdown';
import {Typography} from '@mui/material';
import {orderBy} from 'lodash';
import PropTypes from 'prop-types';
import React from 'react';
import * as Table from 'reactabular-table';
import * as sort from 'sortabular';

import {
  tableLayoutStyles,
  sortableOptions,
} from '@cdo/apps/templates/tables/tableConstants';
import wrappedSortable from '@cdo/apps/templates/tables/wrapped_sortable';
import i18n from '@cdo/locale';

const PADDING = 20;
const TABLE_WIDTH = 300;
const CHECKBOX_CELL_WIDTH = 50;

const DEFAULT_SORT = {
  1: {
    direction: 'asc',
    position: 0,
  },
};

export default class SortedTableSelect extends React.Component {
  static propTypes = {
    rowData: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.number.isRequired,
        name: PropTypes.string.isRequired,
      })
    ).isRequired,
    onRowChecked: PropTypes.func.isRequired,
    options: PropTypes.array.isRequired,
    onChooseOption: PropTypes.func.isRequired,
    descriptionText: PropTypes.string,
    optionsDescriptionText: PropTypes.string,
    children: PropTypes.node,
    onSelectAll: PropTypes.func,
    tableDescriptionText: PropTypes.string,
  };

  state = {
    sortingColumns: DEFAULT_SORT,
    selectedOption: undefined,
  };

  areAllSelected = () => {
    const existsUncheckedRow = this.props.rowData.find(row => !row.isChecked);
    return !existsUncheckedRow;
  };

  toggleSelectAll = () => {
    this.props.onSelectAll(!this.areAllSelected());
  };

  selectedRowHeaderFormatter = () => {
    return (
      <div style={styles.checkboxWrapper}>
        <Checkbox
          name="select-all"
          checked={this.areAllSelected()}
          onChange={this.toggleSelectAll}
          ariaLabel={i18n.selectAll()}
          size="s"
        />
      </div>
    );
  };

  selectedRowFormatter = (_, {rowData}) => {
    const {onRowChecked} = this.props;
    return (
      <div style={styles.checkboxWrapper}>
        <Checkbox
          name={`select-row-${rowData.id}`}
          checked={!!rowData.isChecked}
          onChange={() => onRowChecked(rowData.id)}
          ariaLabel={rowData.name}
          size="s"
        />
      </div>
    );
  };

  getColumns = sortable => {
    return [
      {
        property: 'selected',
        header: {
          label: '',
          formatters: [this.selectedRowHeaderFormatter],
          props: {
            style: {
              ...tableLayoutStyles.headerCell,
              ...styles.checkboxCell,
            },
          },
        },
        cell: {
          formatters: [this.selectedRowFormatter],
          props: {
            style: {
              ...tableLayoutStyles.cell,
              ...styles.checkboxCell,
            },
          },
        },
      },
      {
        property: 'name',
        header: {
          label: i18n.name(),
          props: {
            style: {
              ...tableLayoutStyles.headerCell,
            },
          },
          transforms: [sortable],
        },
        cell: {
          props: {
            style: {
              ...tableLayoutStyles.cell,
            },
          },
        },
      },
    ];
  };

  getDropdownItems = () => {
    const {options} = this.props;
    return [
      {value: '', text: ''},
      ...options.map(option => ({
        value: String(option.id),
        text: option.name,
      })),
    ];
  };

  getSortingColumns = () => {
    return this.state.sortingColumns || {};
  };

  // The user requested a new sorting column. Adjust the state accordingly.
  onSort = selectedColumn => {
    this.setState({
      sortingColumns: sort.byColumn({
        sortingColumns: this.state.sortingColumns,
        // Custom sortingOrder removes 'no-sort' from the cycle
        sortingOrder: {
          FIRST: 'asc',
          asc: 'desc',
          desc: 'asc',
        },
        selectedColumn,
      }),
    });
  };

  render() {
    const {
      rowData,
      onChooseOption,
      descriptionText,
      optionsDescriptionText,
      children,
      tableDescriptionText,
    } = this.props;

    const sortingColumns = this.getSortingColumns();
    const sortable = wrappedSortable(
      this.getSortingColumns,
      this.onSort,
      sortableOptions
    );
    const columns = this.getColumns(sortable);
    const sortedRows = sort.sorter({
      columns,
      sortingColumns,
      sort: orderBy,
    })(rowData);
    return (
      <div className="ui-test-sortable-table-select">
        <div style={styles.container}>
          <div style={styles.leftColumn}>
            <Table.Provider columns={columns} style={styles.table}>
              <Table.Header />
              <Table.Body rows={sortedRows} rowKey="id" />
            </Table.Provider>
            {tableDescriptionText && (
              <i style={styles.italics}>{tableDescriptionText}</i>
            )}
          </div>
          <div style={styles.rightColumn}>
            {descriptionText && (
              <Typography variant="body2" sx={styles.infoText}>
                {descriptionText}
              </Typography>
            )}
            <SimpleDropdown
              name="selectOption"
              labelText={optionsDescriptionText || ''}
              isLabelVisible={!!optionsDescriptionText}
              items={this.getDropdownItems()}
              onChange={onChooseOption}
              size="s"
            />
            {children}
          </div>
        </div>
      </div>
    );
  }
}

const styles = {
  checkboxCell: {
    width: CHECKBOX_CELL_WIDTH,
  },
  checkboxWrapper: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    display: 'flex',
  },
  table: {
    width: TABLE_WIDTH,
    margin: 2,
  },
  leftColumn: {
    width: TABLE_WIDTH,
  },
  rightColumn: {
    flex: 1,
    paddingLeft: PADDING,
  },
  infoText: {
    paddingTop: PADDING / 4,
    paddingBottom: PADDING / 2,
  },
  italics: {
    color: 'var(--text-brand-purple-primary)',
  },
};
