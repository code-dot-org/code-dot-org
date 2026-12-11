import Modal from '@code-dot-org/component-library/modal';
import TextField from '@code-dot-org/component-library/textField';
import {Typography, Button as MuiButton} from '@mui/material';
import React, {useState} from 'react';

import style from './workshopCatalogHeader.module.scss';

interface WorkshopCatalogHeaderProps {
  // the ZIP text field value
  zipCode: string;
  zipErrorMessage?: string;
  onZipCodeChange: (zipCode: string) => void;
  onSubmitZip: () => void;
  isSubmitting?: boolean;
  regionalPartnerText: string;
  regionalPartnerName?: string;
  regionalPartnerInfo?: string;
  // The ZIP the current partner was found for
  regionalPartnerZip?: string | null;
}

export default function WorkshopCatalogHeader({
  zipCode,
  zipErrorMessage,
  onZipCodeChange,
  onSubmitZip,
  isSubmitting,
  regionalPartnerText,
  regionalPartnerName,
  regionalPartnerInfo,
  regionalPartnerZip,
}: WorkshopCatalogHeaderProps) {
  const [showRPInfoDialog, setShowRPInfoDialog] = useState(false);

  const submitOnEnter = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      onSubmitZip();
    }
  };

  return (
    <section className={style.heroBanner}>
      {showRPInfoDialog && (
        <Modal
          title={regionalPartnerName}
          description={regionalPartnerInfo}
          primaryButtonProps={{
            children: 'Return to workshops',
            onClick: () => setShowRPInfoDialog(false),
          }}
        />
      )}
      <div className={style.content}>
        <div className={style.text}>
          <Typography variant="h1">Explore CodeAI Workshops</Typography>
          <Typography variant="body2">
            Enter your school ZIP code to find virtual and in-person
            professional learning workshops offered by your regional partner.
            National workshops are available for all U.S. teachers.
          </Typography>
        </div>
        <div className={style.regionalPartnerCard}>
          <div className={style.zipRow}>
            <TextField
              id="zipSearch"
              name="zipSearch"
              aria-label="zipSearch"
              label="School ZIP Code:"
              onChange={e => onZipCodeChange(e.target.value)}
              onKeyDown={submitOnEnter}
              value={zipCode}
              errorMessage={zipErrorMessage}
              maxLength={255}
              placeholder="12345"
              color="gray"
              className={style.zipInput}
            />
            <MuiButton
              variant="contained"
              color="primary"
              size="medium"
              loading={isSubmitting}
              onClick={onSubmitZip}
              aria-label="submitZip"
              type="button"
              className={style.submitButton}
            >
              {'Submit'}
            </MuiButton>
          </div>
          <div className={style.partnerRow}>
            <Typography className={style.eyebrow} variant="overline2">
              Your Regional Partner
            </Typography>
            <Typography
              className={
                regionalPartnerName
                  ? style.partnerName
                  : style.partnerNameMissing
              }
              variant="body2"
            >
              {regionalPartnerText}
            </Typography>
            {regionalPartnerName && (
              <div className={style.actionGroup}>
                <MuiButton
                  variant="outlined"
                  color="secondary"
                  size="extraSmall"
                  onClick={() => setShowRPInfoDialog(true)}
                  aria-label="partnerInfo"
                  type="button"
                >
                  {'Partner info'}
                </MuiButton>
                <MuiButton
                  variant="outlined"
                  color="secondary"
                  size="extraSmall"
                  id="rpContactLink"
                  href={`/professional-learning/contact-regional-partner?zip=${regionalPartnerZip}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {'Contact'}
                </MuiButton>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
