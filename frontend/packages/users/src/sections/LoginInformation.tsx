import {Box, Button, Typography} from '@mui/material';
import {useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Field, useField} from '@code-dot-org/component-library/form';
import {MuiTextField as TextField} from '@code-dot-org/component-library/textField';

import CreatePasswordModal from '../components/CreatePasswordModal';
import UpdateEmailModal from '../components/UpdateEmailModal';
import UpdatePasswordModal from '../components/UpdatePasswordModal';
import {providerName} from '../util/providerName';

import Section from './Section';
import type {SectionProps} from './types';

// Masked values are visual only; the aria-labels carry meaning for screen readers.
const MASKED_PASSWORD = '••••••••••••';

// Controlled disabled fields still want an onChange.
const NOOP = () => {};

const EditIcon = () => <FontAwesomeV6Icon iconName="pencil" aria-hidden />;

export default function LoginInformation({settings}: SectionProps) {
  const username = useField('username');
  const [emailOpen, setEmailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [createPasswordOpen, setCreatePasswordOpen] = useState(false);

  const providers =
    settings.authenticationOptions
      .map(option => providerName(option.credentialType))
      .join(', ') || 'SSO';

  // Legacy parity: students never see their real email.
  const isStudent = settings.userType === 'student';
  const emailValue = isStudent ? '***encrypted***' : (settings.email ?? '');

  return (
    <Section id="login-information" title="Login Information">
      <Box sx={{display: 'flex', flexDirection: 'column', gap: 2}}>
        <Field>
          <TextField
            label="Username"
            name="username"
            value={username.value}
            onChange={event => username.onChange(event.target.value)}
            errorMessage={username.errors[0]}
            aria-invalid={username.errors.length > 0 || undefined}
          />
        </Field>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
          }}
        >
          <Field>
            <TextField
              label="Email address"
              name="email-display"
              value={emailValue}
              onChange={NOOP}
              disabled
              aria-label={isStudent ? 'Email address, encrypted' : undefined}
              helperMessage={
                isStudent
                  ? undefined
                  : 'Make sure you can receive notifications at the email provided.'
              }
            />
          </Field>
          {!isStudent && settings.hasPassword && (
            <Typography
              variant="body3"
              sx={{color: 'var(--text-neutral-secondary)', mt: 0.5}}
            >
              Your password is needed to update your email.
            </Typography>
          )}
          {settings.shouldSeeEditEmailLink && (
            <>
              <Button
                onClick={() => setEmailOpen(true)}
                startIcon={<EditIcon />}
                sx={{px: 0}}
              >
                Update email
              </Button>
              <UpdateEmailModal
                open={emailOpen}
                onClose={() => setEmailOpen(false)}
                isTeacher={!isStudent}
                requiresPassword={settings.hasPassword}
              />
            </>
          )}
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
          }}
        >
          <Field>
            <TextField
              label="Password"
              name="password-display"
              value={settings.hasPassword ? MASKED_PASSWORD : ''}
              onChange={NOOP}
              disabled
              aria-label={
                settings.hasPassword
                  ? 'Password, set'
                  : `Password, none set — signed in with ${providers}`
              }
              helperMessage={
                settings.hasPassword ? undefined : `Signed in with ${providers}`
              }
            />
          </Field>
          {/* Server-granted entitlement, not inferred from hasPassword: an
              oauth-only student without it gets neither button. */}
          {settings.hasPassword && settings.canEditPassword && (
            <>
              <Button
                onClick={() => setPasswordOpen(true)}
                startIcon={<EditIcon />}
                sx={{px: 0}}
              >
                Update password
              </Button>
              <UpdatePasswordModal
                open={passwordOpen}
                onClose={() => setPasswordOpen(false)}
              />
            </>
          )}
          {!settings.hasPassword && settings.shouldSeeAddPasswordForm && (
            <>
              <Button onClick={() => setCreatePasswordOpen(true)} sx={{px: 0}}>
                Create password
              </Button>
              <CreatePasswordModal
                open={createPasswordOpen}
                onClose={() => setCreatePasswordOpen(false)}
              />
            </>
          )}
        </Box>
      </Box>
    </Section>
  );
}
