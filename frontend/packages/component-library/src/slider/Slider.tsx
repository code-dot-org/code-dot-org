import {
  IconButton as MuiIconButton,
  IconButtonProps as MuiIconButtonProps,
  Typography as MuiTypography,
} from '@mui/material';
import classnames from 'classnames';
import {
  ChangeEvent,
  HTMLAttributes,
  useCallback,
  useEffect,
  useId,
  useState,
} from 'react';

import {ComponentSizeXSToL} from '@/common/types';
import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import moduleStyles from './slider.module.scss';

export interface SliderProps extends HTMLAttributes<HTMLInputElement> {
  /** Slider onChange handler
   * @param {ChangeEvent<HTMLInputElement>} event - The change event triggered by the slider. */
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  /** The name attribute specifies the name of an input element.
   * The name attribute is used to reference elements in JavaScript,
   * or to reference form data after a form is submitted.
   * Note: Only form elements with a name attribute will have their values passed when submitting a form. */
  name: string;
  /** The value attribute specifies the value of an input element. Value is always converted to number.
   *  String type here is only for ChangeEvent<HTMLInputElement> support */
  value: number | string;
  /** Slider label */
  label?: string;
  /** Size of the label, value and helper text
   * @default 'm' */
  size?: ComponentSizeXSToL;
  /** Text between the label and the track; hidden while `errorMessage` is set. */
  helperMessage?: string;
  /** Font Awesome icon before `helperMessage`, hidden from assistive technology. */
  helperIcon?: FontAwesomeV6IconProps;
  /** Error text in place of `helperMessage`, after a `circle-xmark` icon. Colours the
   * track and knob as an error, except on `white`, and sets `aria-invalid`. */
  errorMessage?: string;
  /** Is Slider disabled */
  disabled?: boolean;
  /** Color of the slider track
   * @default 'black'* */
  color?: 'black' | 'brand' | 'white' | 'aqua';
  /** Is the slider centered
   * @default false */
  isCentered?: boolean;
  /** Is the slider in percent mode
   * @default false */
  isPercentMode?: boolean;
  /** Is the slider value hidden
   * @default false */
  hideValue?: boolean;
  /** Step value for the slider
   * @default 1 */
  step?: number;
  // TODO: Uncomment when working on adding steps support
  // /** [WIP] Array of step values for the slider */
  // steps?: number[];
  /** Is the slider in right-to-left mode
   * @default false */
  isRtl?: boolean;
  /** Minimum value for the slider
   * @default 0 */
  minValue?: number;
  /** Maximum value for the slider
   * @default 100 */
  maxValue?: number;
  /** Props for the left control button (MUI IconButton) */
  leftButtonProps?: MuiIconButtonProps;
  /** Props for the right control button (MUI IconButton) */
  rightButtonProps?: MuiIconButtonProps;
  /** Custom class name */
  className?: string;
}

const defaultSliderButtonProps: Partial<MuiIconButtonProps> = {
  variant: 'outlined',
  color: 'secondary',
  size: 'extraSmall',
};

const LABEL_VARIANTS = {
  l: 'label1',
  m: 'label2',
  s: 'label3',
  xs: 'label4',
} as const;
// No theme variant is 10px regular; slider.module.scss sets xs.
const TEXT_VARIANTS = {
  l: 'body2',
  m: 'body3',
  s: 'body4',
  xs: 'body4',
} as const;

// Set per colour and state by slider.module.scss.
const FILL_COLOR = 'var(--slider-fill)';
const EMPTY_COLOR = 'var(--slider-empty)';
const TRACK_BORDER_COLOR = 'var(--slider-track-border)';

/**
 * ### Production-ready Checklist:
 * * (✔) implementation of component approved by design team;
 * * (✔) has storybook, covered with stories and documentation;
 * * (✔) has tests: test every prop, every state and every interaction that's js related;
 * * (see ./__tests__/Slider.test.tsx)
 * * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: Slider Component.
 * Can be used to render a slider or as a part of bigger/more complex components (e.g. some forms).
 */
const Slider: React.FunctionComponent<SliderProps> = ({
  label,
  size = 'm',
  helperMessage,
  helperIcon,
  errorMessage,
  onChange,
  name,
  value,
  disabled = false,
  color = 'black',
  isCentered = false,
  isPercentMode = false,
  hideValue = false,
  step = 1,
  // TODO: Uncomment when working on adding steps support
  // steps,
  isRtl = document.documentElement.dir === 'rtl',
  minValue = 0,
  maxValue = 100,
  leftButtonProps,
  rightButtonProps,
  className,
  'aria-describedby': describedBy,
  'aria-invalid': ariaInvalid,
  ...HTMLInputAttributes
}) => {
  const labelId = `${name}-label`;
  const helperId = useId();
  const helperText = errorMessage || helperMessage;
  const describedByIds =
    [helperText ? helperId : undefined, describedBy]
      .filter(Boolean)
      .join(' ') || undefined;
  const gradientDirection = isRtl ? 'left' : 'right';

  const [backgroundStyle, setBackgroundStyle] = useState('');
  const [borderGradientStyle, setBorderGradientStyle] = useState('');

  // Override min and max values for percent mode
  const minSliderValue = isPercentMode && minValue === undefined ? 0 : minValue;
  const maxSliderValue =
    isPercentMode && minValue === undefined ? 100 : maxValue;

  // TODO: Uncomment when working on adding steps support OR working on adding center mark
  // // Calculate the center value based on min and max values
  // const centerValue = (Number(minValue) + Number(maxValue)) / 2;

  // Calculate percentage fill for gradient
  const calculateFillPercent = useCallback(
    (value: number) => {
      const center = (Number(minSliderValue) + Number(maxSliderValue)) / 2;
      if (isCentered) {
        if (value >= center) {
          // Value is on the right side of the center
          return {
            fillPercent:
              ((value - center) / (Number(maxSliderValue) - center)) * 50 + 50,
            leftFill: false, // No left fill, fill right side only
          };
        } else {
          // Value is on the left side of the center
          return {
            fillPercent:
              50 - ((center - value) / (center - Number(minSliderValue))) * 50,
            leftFill: true, // Left fill from center
          };
        }
      } else {
        // Regular fill calculation
        return {
          fillPercent:
            (100 * (value - Number(minSliderValue))) /
            (Number(maxSliderValue) - Number(minSliderValue)),
          leftFill: false,
        };
      }
    },
    [isCentered, minSliderValue, maxSliderValue],
  );

  // TODO: Uncomment when working on adding steps support
  // // Function to snap the value to the nearest step in the steps array
  // const snapToStep = (value: number) => {
  //   if (!steps || steps.length === 0) {
  //     return value; // If no steps are provided, return the value as is
  //   }
  //   return steps.reduce((prev, curr) =>
  //     Math.abs(curr - value) < Math.abs(prev - value) ? curr : prev
  //   );
  // };

  // Update the value on input change and snap it to the nearest step
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    // TODO: Uncomment when working on adding steps support
    // const snappedValue = snapToStep(Number(event.target.value));

    const snappedValue = Number(event.target.value);
    onChange({...event, target: {...event.target, value: `${snappedValue}`}});
  };

  const handleControlButtonClick = useCallback(
    (operation: 'subtract' | 'add') => {
      const newValue = operation === 'subtract' ? +value - step : +value + step;

      if (newValue >= minValue && newValue <= maxValue) {
        onChange({
          target: {value: `${newValue}`},
        } as ChangeEvent<HTMLInputElement>);
      }
    },
    [maxValue, minValue, onChange, step, value],
  );

  // TODO: Uncomment when working on adding steps support
  // // Function to calculate the position of a step as a percentage
  // const calculateStepPosition = (stepValue: number) => {
  //   const percentage =
  //     ((stepValue - Number(minValue)) / (Number(maxValue) - Number(minValue))) *
  //     100;
  //   return `${percentage}%`;
  // };

  // Update the background gradient style based on the slider value
  useEffect(() => {
    const {fillPercent, leftFill} = calculateFillPercent(Number(value));
    // The border follows the fill too, so the unfilled side keeps its border.
    const gradient = (rest: string) => {
      if (!isCentered) {
        return `linear-gradient(to ${gradientDirection}, ${FILL_COLOR} ${fillPercent}%, ${rest} ${fillPercent}%)`;
      }
      // Centered mode: fill from the center outwards
      return leftFill
        ? `linear-gradient(to ${gradientDirection}, ${rest} ${fillPercent}%, ${FILL_COLOR} ${fillPercent}%, ${FILL_COLOR} 50%, ${rest} 50%)`
        : `linear-gradient(to ${gradientDirection}, ${rest} 50%, ${FILL_COLOR} 50%, ${FILL_COLOR} ${fillPercent}%, ${rest} ${fillPercent}%)`;
    };
    setBackgroundStyle(gradient(EMPTY_COLOR));
    setBorderGradientStyle(gradient(TRACK_BORDER_COLOR));
  }, [
    value,
    minSliderValue,
    maxSliderValue,
    calculateFillPercent,
    isCentered,
    gradientDirection,
    isRtl,
  ]);

  const showLabelSection = label || !hideValue;

  const iconButtonColor =
    color === 'white' || color === 'aqua' ? 'white' : 'secondary';
  // White keeps its pre-Figma look, text buttons included.
  const iconButtonVariant = color === 'white' ? 'text' : 'outlined';

  return (
    <div
      className={classnames(
        moduleStyles.slider,
        moduleStyles[`slider-${color}`],
        moduleStyles[`slider-size-${size}`],
        errorMessage && moduleStyles.hasError,
        disabled && moduleStyles.isDisabled,
        className,
      )}
    >
      {showLabelSection && (
        <div className={moduleStyles.sliderLabelSection}>
          {label && (
            <MuiTypography
              variant={LABEL_VARIANTS[size]}
              component="label"
              id={labelId}
              className={moduleStyles.sliderLabel}
            >
              {label}
            </MuiTypography>
          )}

          {/* Display the value with a % sign if percentMode is true */}
          {!hideValue && (
            <MuiTypography
              component="span"
              variant={TEXT_VARIANTS[size]}
              className={moduleStyles.sliderValue}
            >
              {isPercentMode ? `${value}%` : value}
            </MuiTypography>
          )}
        </div>
      )}

      {helperText && (
        <MuiTypography
          component="div"
          variant={TEXT_VARIANTS[size]}
          id={helperId}
          className={moduleStyles.sliderHelper}
        >
          {errorMessage ? (
            <FontAwesomeV6Icon iconName="circle-xmark" aria-hidden="true" />
          ) : (
            helperIcon && (
              <FontAwesomeV6Icon aria-hidden="true" {...helperIcon} />
            )
          )}
          <span>{helperText}</span>
        </MuiTypography>
      )}

      <div className={moduleStyles.sliderMainContainer}>
        {leftButtonProps && (
          <MuiIconButton
            {...defaultSliderButtonProps}
            color={iconButtonColor}
            variant={iconButtonVariant}
            onClick={() => handleControlButtonClick('subtract')}
            disabled={disabled}
            {...leftButtonProps}
          />
        )}
        <div className={moduleStyles.sliderWrapper}>
          <input
            type="range"
            name={name}
            min={minSliderValue}
            max={maxSliderValue}
            value={value}
            step={step}
            disabled={disabled}
            onChange={handleChange}
            aria-labelledby={labelId}
            aria-describedby={describedByIds}
            aria-invalid={errorMessage ? true : ariaInvalid}
            style={
              {
                background: backgroundStyle,
                '--slider-background': backgroundStyle,
                '--slider-border-gradient': borderGradientStyle,
              } as React.CSSProperties
            } // Apply dynamic background gradient style
            {...HTMLInputAttributes}
          />
          {/* // TODO: Uncomment when working on adding steps support OR working on adding center mark*/}
          {/*/!* Render center mark *!/*/}
          {/*{isCentered && (*/}
          {/*  <div*/}
          {/*    className={moduleStyles.centerMark}*/}
          {/*    data-testid="slider-center-mark"*/}
          {/*    style={{*/}
          {/*      left: `calc(${*/}
          {/*        ((centerValue - Number(minSliderValue)) /*/}
          {/*          (Number(maxSliderValue) - Number(minSliderValue))) **/}
          {/*        100*/}
          {/*      }% - 1px)`,*/}
          {/*    }}*/}
          {/*  />*/}
          {/*)}*/}

          {/*// TODO: Uncomment when working on adding steps support*/}
          {/*/!* Render visual step marks *!/*/}
          {/*{steps && steps.length > 0 && (*/}
          {/*  <div className={moduleStyles.stepMarksContainer}>*/}
          {/*    {steps.map((stepValue, index) => (*/}
          {/*      <div*/}
          {/*        key={index}*/}
          {/*        className={moduleStyles.stepMark}*/}
          {/*        style={{left: calculateStepPosition(stepValue)}}*/}
          {/*      />*/}
          {/*    ))}*/}
          {/*  </div>*/}
          {/*/!*)}*!/*/}
        </div>
        {rightButtonProps && (
          <MuiIconButton
            {...defaultSliderButtonProps}
            color={iconButtonColor}
            variant={iconButtonVariant}
            onClick={() => handleControlButtonClick('add')}
            disabled={disabled}
            {...rightButtonProps}
          />
        )}
      </div>
    </div>
  );
};

export default Slider;
